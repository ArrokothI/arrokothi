import pytest

from .send import send_sweep


@pytest.mark.parametrize("promise", ["none", "once", "lookup"])
def test_normal(template, promise):
    send_sweep(template, promise, "normal")
