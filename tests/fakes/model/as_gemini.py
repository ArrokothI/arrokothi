"""The same fake behind Gemini's API. Its rules, its answers and its ledger stay in the words of the Messages API."""

import json

import gemini  # tests/gemini.py translates
import httpx2

from arrokothi.gateway.prices import GEMINI

from .fake_model import MODEL, Handler

NAME = "gemini-3.5-flash-lite"
_BUSY = gemini.quota("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "1s")


class GeminiHandler(Handler):
    prices = (GEMINI.prices[NAME].input, GEMINI.prices[NAME].output)

    def credential(self):
        return self.headers.get("x-goog-api-key")

    def understand(self, body):
        if self.path != f"/v1beta/models/{NAME}:generateContent":
            return None
        if gemini.wrong(body):
            return {}  # which the fake refuses as well
        return gemini.request(self.path, body) | {"model": MODEL, "thinking": {"type": "adaptive"}}

    def words(self, call):
        status, _, content = super().words(call)
        if call.mode == "429":
            response = gemini.error(429, call.answer["error"]["message"], details=_BUSY)
        else:
            response = gemini.answer(httpx2.Response(status, content=content))
        assert "type" not in json.loads(response.content), "not translated"
        return response.status_code, {}, response.content
