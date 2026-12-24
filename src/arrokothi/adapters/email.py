"""The trusted adapter for an email service that is reached over HTTP."""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from ..kernel.effects import NOT_STARTED, Evidence

# The service read the request and refused it, so it sent nothing and never will.
_REFUSED = {400, 401, 403, 422}
_AT_ONCE = 64  # calls under way at the same time; Python's shared pool would allow about a dozen


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:  # an email goes to the configured address or nowhere
        return None


_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect)


class EmailAdapter:
    name = "email"

    def __init__(self, url: str, account: str, *, timeout: float = 10) -> None:
        self.url, self.account, self.timeout = url.rstrip("/"), account, timeout
        self.threads = ThreadPoolExecutor(_AT_ONCE, "email")

    def _call(self, path: str, data: bytes | None = None, key: str | None = None) -> Any:
        headers = {"Content-Type": "application/json"} | ({"Idempotency-Key": key} if key else {})
        request = urllib.request.Request(self.url + path, data, headers)
        with _opener.open(request, timeout=self.timeout) as reply:
            return json.loads(reply.read(65536))

    def _send(self, payload: str, key: str, in_time: Callable[[], bool]) -> Evidence:
        if not in_time():
            return NOT_STARTED
        try:
            reply = self._call("/send", payload.encode("utf-8"), key)
            return Evidence("success", {"message_id": str(reply["message_id"])})
        except urllib.error.HTTPError as error:
            if error.code in _REFUSED:
                return Evidence("failure", note=f"the email service refused the request: HTTP {error.code}")
            return Evidence("unknown", note=f"the email service answered HTTP {error.code}")
        except (OSError, ValueError, KeyError, TypeError) as error:
            return Evidence("unknown", note=f"no usable answer: {type(error).__name__}")

    def _look_up(self, key: str) -> Evidence | None:
        try:
            reply = self._call(f"/sends/{urllib.parse.quote(key, safe='')}")
            if reply["status"] == "sent":
                return Evidence("success", {"message_id": str(reply["message_id"])})
        except (OSError, ValueError, KeyError, TypeError):
            pass
        return None  # "not found" proves nothing: the first request may still be on its way

    async def send(self, payload: str, key: str, in_time: Callable[[], bool]) -> Evidence:
        return await asyncio.get_running_loop().run_in_executor(self.threads, self._send, payload, key, in_time)

    async def look_up(self, payload: str, key: str) -> Evidence | None:
        return await asyncio.get_running_loop().run_in_executor(self.threads, self._look_up, key)
