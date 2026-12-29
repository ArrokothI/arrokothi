"""Accepting and comparing JSON values (docs/architecture/rules/values.md).

A value is refused, never repaired. Two values are equal exactly when their RFC 8785 bytes are.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Mapping
from typing import Any

import rfc8785
from jsonschema import Draft202012Validator

from .errors import Refused

type Value = None | bool | int | float | str | list[Value] | dict[str, Value]

MAX_BYTES = 256 * 1024  # one value
MAX_PROGRESS_BYTES = 4 * 1024 * 1024  # progress holds a whole conversation
MAX_DEPTH = 64
_SAFE_INTEGER = 2**53 - 1
_TOKENS = re.compile(rb'"(?:[^"\\]|\\.)*"|[\[{]|[\]}]', re.DOTALL)


def _invalid(why: str) -> Refused:
    return Refused("invalid", why)


def _number(text: str) -> float:
    number = float(text)
    if not math.isfinite(number):
        raise _invalid("a number is too large for a 64-bit float")
    return number


def _integer(text: str) -> int | float:
    return int(text) if len(text) < 16 else _number(text)


def _constant(text: str) -> Any:
    raise _invalid(f"{text} is not a JSON value")


def _object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise _invalid("an object names the same key twice")
    return result


def _said_twice(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = dict(pairs)
    if len(result) < len(pairs) and not all(equal(result[name], value) for name, value in pairs):
        raise _invalid("an object names the same key twice, with different values")
    return result


def read(data: bytes, limit: int = MAX_BYTES, *, by_model: bool = False) -> Value:
    """Read one value from the wire. Size and nesting are checked before anything is expanded.

    A model that writes a value can say the same thing twice. That does no harm, so with `by_model` it counts once.
    """
    if len(data) > limit:
        raise _invalid(f"a value is larger than {limit} bytes")
    depth = 0
    for token in _TOKENS.finditer(data):
        mark = token.group()[:1]
        if mark in b"[{":
            depth += 1
            if depth > MAX_DEPTH:
                raise _invalid(f"a value is nested deeper than {MAX_DEPTH} levels")
        elif mark in b"]}":
            depth -= 1
    try:
        value = json.loads(
            data.decode("utf-8"),
            object_pairs_hook=_said_twice if by_model else _object,
            parse_float=_number,
            parse_int=_integer,
            parse_constant=_constant,
        )
    except (ValueError, RecursionError) as error:
        raise _invalid(f"not valid JSON: {error}") from None
    return accept(value, limit)


def _plain(value: Any, depth: int) -> Value:
    if depth > MAX_DEPTH:
        raise _invalid(f"a value is nested deeper than {MAX_DEPTH} levels")
    if value is None or isinstance(value, bool):
        return value
    if type(value) is int:
        if abs(value) <= _SAFE_INTEGER:
            return value
        try:
            return float(value)
        except OverflowError:
            raise _invalid("a number is too large for a 64-bit float") from None
    if type(value) is float:
        if not math.isfinite(value):
            raise _invalid("a number is not finite")
        return value
    if type(value) is str:
        try:
            value.encode("utf-8")
        except UnicodeEncodeError:
            raise _invalid("a text is not valid Unicode") from None
        return value
    if type(value) is list:
        return [_plain(item, depth + 1) for item in value]
    if type(value) is dict:
        if not all(type(key) is str for key in value):
            raise _invalid("an object has a key that is not a text")
        return {_plain(key, depth): _plain(item, depth + 1) for key, item in value.items()}  # type: ignore[misc]
    raise _invalid(f"{type(value).__name__} is not a JSON value")


def canonical(value: Any) -> str:
    """The value's one exact text, by RFC 8785. Refuses what is not a value."""
    return rfc8785.dumps(_plain(value, 0)).decode("utf-8")  # type: ignore[arg-type]


def accept(value: Any, limit: int = MAX_BYTES) -> Value:
    """Check a value handed over inside this process, and return a copy of its own."""
    text = canonical(value)
    if len(text.encode("utf-8")) > limit:
        raise _invalid(f"a value is larger than {limit} bytes")
    return json.loads(text)


def equal(a: Any, b: Any) -> bool:
    return canonical(a) == canonical(b)


def fingerprint(value: Any) -> str:
    return hashlib.sha256(canonical(value).encode("utf-8")).hexdigest()


def example(schema: Any) -> Value:
    """A simple value for a schema, in place of an answer that nobody gave. Of a list of choices, it is the first.

    It never fails. If the schema asks for more than its type and its limits, the value may not fit.
    """
    if not isinstance(schema, Mapping):  # true and false are schemas, too
        return None
    if "const" in schema or schema.get("enum"):
        return schema["const"] if "const" in schema else schema["enum"][0]
    kind = schema.get("type", "object" if "properties" in schema else "null")
    match kind if isinstance(kind, str) else kind[0]:
        case "object":
            return {name: example(schema.get("properties", {}).get(name, {})) for name in schema.get("required", [])}
        case "array":
            return [example(schema.get("items", {})) for _ in range(schema.get("minItems", 0))]
        case "string":
            return "simulated".ljust(schema.get("minLength", 0), ".")[: schema.get("maxLength")]
        case "boolean":
            return True
        case "number" | "integer":
            return min(max(0, schema.get("minimum", 0)), schema.get("maximum", math.inf))
    return None


def misfit(schema: Mapping[str, Any], value: Any) -> str | None:
    """The first way in which a value does not fit its schema, or None."""
    error = next(iter(Draft202012Validator(schema).iter_errors(value)), None)
    return None if error is None else f"{'.'.join(map(str, error.path)) or 'value'}: {error.message}"[:300]
