"""The programs that the worker runs, and what they share."""

import os

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")  # otherwise it asks the internet for its newest version
