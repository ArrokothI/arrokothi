import pytest

from .send import send_sweep


@pytest.mark.parametrize("promise", ["none", "once", "lookup"])
def test_delay_then_commit(template, promise):
    send_sweep(template, promise, "delay_then_commit")
