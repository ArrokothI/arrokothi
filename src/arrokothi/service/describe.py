"""Print the description of the web service (OpenAPI), from which the page's types are made."""

import json

from .api import create_app

if __name__ == "__main__":
    print(json.dumps(create_app(None).openapi(), indent=1))  # type: ignore[arg-type]
