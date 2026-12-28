"""The stand-in for a model answers one kind of request, and its tests count them. So the lab's agent saves no fields
here (src/arrokothi/agents/fields.py). A stand-in that can fill in a form will make this file unnecessary."""

import os

os.environ.setdefault("ARROKOTHI_FIELDS", "0")
