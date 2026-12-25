"""Print the description of a web service (OpenAPI), from which the types of its page are made: `api` or `visitors`."""

import json
import sys
from typing import Any

from . import api, visitors


def describe(name: str) -> dict[str, Any]:
    service = {"api": api, "visitors": visitors}[name]
    return service.create_app(None).openapi()  # type: ignore[arg-type]


if __name__ == "__main__":
    print(json.dumps(describe(sys.argv[1]), indent=1))
