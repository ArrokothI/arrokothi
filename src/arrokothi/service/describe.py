"""Print the description of a web service (OpenAPI), from which the types of its page are made: `api` for the owner's,
or `visitors`."""

import json
import sys
from typing import Any

from . import building, visitors


def describe(name: str) -> dict[str, Any]:
    service = {"api": building, "visitors": visitors}[name]
    return service.create_app(None).openapi()  # type: ignore[arg-type]


if __name__ == "__main__":
    print(json.dumps(describe(sys.argv[1]), indent=1))
