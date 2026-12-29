"""The programs that the worker runs, and what they share."""

import os

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")  # otherwise it asks the internet for its newest version

# The most characters of what a person or the wizard writes for an agent, and the most questions to click.
MAX_TEXT, MAX_NAME, MAX_GREETING, MAX_QUESTION, MAX_ANSWER = 50_000, 100, 500, 100, 2000
MAX_QUESTIONS = 4
