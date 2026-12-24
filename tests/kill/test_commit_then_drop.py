import pytest

from .send import send_sweep


@pytest.mark.parametrize("promise", ["none", "once", "lookup"])
def test_commit_then_drop(template, promise):
    send_sweep(template, promise, "commit_then_drop")
