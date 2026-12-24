"""docs/architecture/rules/values.md"""

import datetime

import pytest

from arrokothi import values
from arrokothi.errors import Refused


@pytest.mark.parametrize(
    "text",
    [
        b'{"a": 1, "a": 2}',
        rb'{"a": 1, "\u0061": 2}',
        rb'"\ud800"',
        b'"\xff"',
        b"NaN",
        b"-Infinity",
        b"1e400",
        b"1" * 400,
        b"[" * 65 + b"]" * 65,
        b"[" * 200_000,
        b'"' + b"a" * values.MAX_BYTES + b'"',
        b"",
        b"[1] 2",
    ],
)
def test_refused_on_the_wire(text):
    with pytest.raises(Refused) as caught:
        values.read(text)
    assert caught.value.code == "invalid"


@pytest.mark.parametrize(
    "value",
    [float("nan"), float("inf"), 10**400, "\ud800", (1, 2), {1: "a"}, {"\ud800": 1}, datetime.date.today(), b"x", {1}],
)
def test_refused_in_the_process(value):
    with pytest.raises(Refused):
        values.accept(value)


@pytest.mark.parametrize(
    ("one", "other"),
    [
        (b'{"b": 1, "a": [37]}', b'{ "a":[37.0],"b":1e0 }'),
        (b"9007199254740993", b"9007199254740992"),
        (b"1000000000000000000000", b"1e21"),
        (b"-0", b"0"),
        (rb'"\u00eb"', '"ë"'.encode()),
    ],
)
def test_the_same_content_written_differently(one, other):
    assert values.equal(values.read(one), values.read(other))
    assert values.fingerprint(values.read(one)) == values.fingerprint(values.read(other))


@pytest.mark.parametrize(
    ("one", "other"), [([1, 2], [2, 1]), (37, "37"), ({"a": None}, {}), ("é", "e\u0301"), (True, 1), (0, False)]
)
def test_different_content(one, other):
    assert not values.equal(one, other)


def test_reading_back_changes_nothing():
    value = values.read(b'{"n": 9007199254740993, "f": 1.50, "t": "Zo\\u00eb", "deep": [[[]]]}')
    assert values.canonical(value) == values.canonical(values.read(values.canonical(value).encode()))
    values.read(b"[" * 64 + b"]" * 64)
    values.read(b'"[[[[' + b"[" * 100 + b'"')
