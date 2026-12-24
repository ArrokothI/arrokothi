import pytest

from .send import send_sweep


@pytest.mark.parametrize("promise", ["none", "once", "lookup"])
def test_fail_500(template, promise):
    send_sweep(template, promise, "fail_500")
