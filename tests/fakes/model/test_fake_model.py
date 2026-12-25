"""Exercise the fake over TCP without importing the gateway or a provider SDK."""

import copy
import http.client
import json
import unittest

from fake_model import MODEL, provider

KEY = "local-test-only"
LEAD = "I am Zoe. I need a quote. Call 555-0100."


def user(text):
    return {"role": "user", "content": text}


def post(server, messages, key=KEY, **options):
    client = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
    body = {"model": MODEL, "messages": messages, "max_tokens": 4096, **options}
    try:
        client.request("POST", "/v1/messages", json.dumps(body), {"x-api-key": key})
        response = client.getresponse()
        data = response.read()
        return response.status, data if response.status == 502 else json.loads(data)
    finally:
        client.close()


def extend(messages, answer):
    messages.append({"role": "assistant", "content": answer["content"]})
    results = [
        {"type": "tool_result", "tool_use_id": b["id"], "content": "Recorded as send_email-1"}
        for b in answer["content"]
        if b["type"] == "tool_use"
    ]
    if results:
        messages.append(user(results))


class TestProvider(unittest.TestCase):
    def test_conversation_and_replay(self):
        with provider(KEY) as server:
            messages = [user("I am Zoe. I need a quote.")]
            _, question = post(server, messages)
            self.assertIn("phone number", question["content"][0]["text"])
            extend(messages, question)
            messages.append(user("Call 555-0100"))
            _, first = post(server, messages)
            self.assertEqual(first["content"][0]["name"], "send_email")
            extend(messages, first)
            _, waiting = post(server, messages)
            extend(messages, waiting)
            messages.append(user("Correction, call 555-0200"))
            _, change = post(server, messages)
            undo, send = change["content"]
            self.assertEqual(undo["name"], "take_back")
            self.assertEqual(undo["input"], {"request": "send_email-1"})
            self.assertIn("555-0200", send["input"]["body"])
            self.assertEqual(post(server, messages[:3])[0], 200)
            for call in server.ledger:
                usage = call.answer["usage"]
                self.assertEqual(call.billed, 4000 * usage["input_tokens"] + 20000 * usage["output_tokens"])

    def test_rejections(self):
        with provider(KEY) as server:
            messages = [user(LEAD)]
            self.assertEqual(post(server, messages, "wrong")[0], 401)
            self.assertEqual(post(server, messages, stream=True)[0], 400)
            _, answer = post(server, messages, thinking={"type": "adaptive"})
            extend(messages, answer)
            self.assertEqual(post(server, messages[:-1] + [user("hello")])[0], 400)
            bad = copy.deepcopy(messages)
            bad[-1]["content"][0]["tool_use_id"] = "wrong"
            self.assertEqual(post(server, bad)[0], 400)
            self.assertEqual(post(server, messages, system="different instructions")[0], 400)
            messages[0] = user("I am Sam.")
            self.assertEqual(post(server, messages)[0], 400)
            self.assertEqual(sum(c.billed > 0 for c in server.ledger), 1)

    def test_faults(self):
        with provider(KEY, "drop", "half", "502", "401", "429", "500", "529") as server:
            messages = [user(LEAD)]
            with self.assertRaises(http.client.RemoteDisconnected):
                post(server, messages)
            with self.assertRaises(http.client.IncompleteRead):
                post(server, messages)
            self.assertEqual(post(server, messages), (502, b"<html>Bad Gateway</html>"))
            for code in (401, 429, 500, 529):
                status, error = post(server, messages)
                self.assertEqual((status, error["type"]), (code, "error"))
            self.assertEqual([c.billed > 0 for c in server.ledger], [True] * 3 + [False] * 4)

    def test_answer_after_client_left(self):
        with provider(KEY, "late") as server:
            client = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
            body = {"model": MODEL, "messages": [user(LEAD)], "max_tokens": 256}
            try:
                client.request("POST", "/v1/messages", json.dumps(body), {"Authorization": f"Bearer {KEY}"})
                self.assertTrue(server.received.wait(2))
                self.assertGreater(server.ledger[0].billed, 0)
                self.assertFalse(server.late_answer.is_set())
            finally:
                client.close()
            self.assertTrue(server.late_answer.wait(2))
