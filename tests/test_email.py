"""The email adapter against a service that is slow for everybody."""

import asyncio
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from arrokothi.adapters.email import EmailAdapter


class Slow(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        self.rfile.read(int(self.headers["Content-Length"]))
        time.sleep(0.5)
        body = json.dumps({"message_id": self.headers["Idempotency-Key"]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128


def test_slow_sends_do_not_queue_behind_each_other():
    server = Server(("127.0.0.1", 0), Slow)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    async def send_all() -> float:
        adapter = EmailAdapter(f"http://127.0.0.1:{server.server_address[1]}", "leads-mailbox")
        start = time.monotonic()
        answers = await asyncio.gather(*(adapter.send("{}", str(i), lambda: True) for i in range(40)))
        assert [answer.result for answer in answers] == [{"message_id": str(i)} for i in range(40)]
        return time.monotonic() - start

    try:
        assert asyncio.run(send_all()) < 1.4  # one after another would take 20 seconds
    finally:
        server.shutdown()
        server.server_close()
