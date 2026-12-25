"""The yes is a separate CLI command. The worker both sends and asks for closing words."""

import pytest

from .test_model_story import sweep

pytestmark = pytest.mark.usefixtures("played")  # once with Claude, once with Gemini


@pytest.mark.parametrize("stage", ["yes", "send"])
def test_approved(template, stage):
    sweep(template, stage)
