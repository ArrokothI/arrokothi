"""The lead-collection agent without a model: fixed rules instead, so every run is the same.

It asks for a phone number, proposes one email to the business, and answers messages while the
email waits. A message with another number is a correction: it takes the email back and proposes
a new one, which needs its own yes.
"""

from __future__ import annotations

import re
from typing import Any

from ..kernel.exchange import Activation

_PHONE = re.compile(r"\+?\d[\d \-]{5,}\d")
_MAX_TRIES = 3


class ScriptedLeadAgent:
    contract = "scripted-lead-agent/1"
    repeatable = True

    async def run(self, activation: Activation) -> dict[str, Any]:
        turn = _Turn(activation)
        for event in activation.events:
            if event["source"] == "input":
                turn.hear(str(event["payload"].get("text", "")) if isinstance(event["payload"], dict) else "")
            else:
                turn.learn(event)
        return turn.outcome()


class _Turn:
    def __init__(self, activation: Activation) -> None:
        self.activation = activation
        progress = activation.progress if isinstance(activation.progress, dict) else {}
        self.emails: list[dict[str, Any]] = list(progress.get("emails", []))  # type: ignore[arg-type]
        self.heard: list[str] = list(progress.get("heard", []))  # type: ignore[arg-type]
        self.said: list[str] = []
        self.effects: list[dict[str, Any]] = []
        self.withdrawals: list[dict[str, Any]] = []

    def hear(self, text: str) -> None:
        self.heard.append(text)
        phone = _PHONE.search(text)
        waiting = [email for email in self.emails if email["status"] == "proposed"]
        if phone and not any(email["phone"] == phone.group() for email in waiting):
            for email in waiting:
                if email["activation_id"] == self.activation.activation_id:  # from this same batch: never leaves
                    self.effects = [e for e in self.effects if e["key"] != email["key"]]
                    self.emails.remove(email)
                else:
                    self.withdrawals.append({"activation_id": email["activation_id"], "key": email["key"]})
                    email["status"] = "taken back"
            self.propose(phone.group())
            self.say(
                "I took the first email back and wrote a new one. It waits for a yes."
                if waiting
                else "Thank you. I wrote an email to the business. It waits for a yes."
            )
        elif not self.emails:
            self.say("Which phone number can we reach you on?")
        else:
            self.say("Thank you. The email has not changed.")

    def learn(self, event: dict[str, Any]) -> None:
        email = next(
            e for e in self.emails if {"activation_id": e["activation_id"], "key": e["key"]} == event["effect"]
        )
        payload = event["payload"]
        denied = payload.get("disposition") == "denied"
        if event["kind"] == "action.closed":
            if email["status"] != "taken back":  # the reason is internal, and a visitor may read this
                self.say("The email was not sent" + (", because the answer was no." if denied else "."))
            email["status"] = payload["disposition"]
        elif event["kind"] == "action.abandoned":
            email["status"] = "nobody can tell"
            self.say("Nobody can tell whether the email was sent. Please contact the business yourself.")
        elif payload["certainty"] == "success":
            email["status"] = "sent"
            email["message_id"] = payload["result"]["message_id"] if payload["result_valid"] else None
            self.say(f"The email with {email['phone']} was sent.")
        elif payload["certainty"] == "unknown":
            email["status"] = "unknown"
            self.say("I cannot tell yet whether the email was sent.")
        else:
            email["status"] = "failed"
            again = len(self.emails) < _MAX_TRIES
            self.say("The email was not sent." + (" I wrote it again, for a new yes." if again else ""))
            if again:
                self.propose(email["phone"])

    def propose(self, phone: str) -> None:
        use = next(u for u in self.activation.program["operations"] if u["name"] == "send_email")
        key = f"email-{len(self.emails) + 1}"
        while any(email["key"] == key for email in self.emails):
            key += "+"
        body = f"Phone: {phone}\n\nThe visitor wrote:\n" + "\n".join(f"- {line}" for line in self.heard)
        arguments = {"subject": f"New lead: {phone}", "body": body, **use.get("fixed", {})}
        self.effects.append({"key": key, "operation": use["name"], "version": use["version"], "arguments": arguments})
        self.emails.append(
            {
                "activation_id": self.activation.activation_id,
                "key": key,
                "phone": phone,
                "status": "proposed",
            }
        )

    def say(self, text: str) -> None:
        self.said.append(text)

    def outcome(self) -> dict[str, Any]:
        open_emails = [e for e in self.emails if e["status"] in ("proposed", "taken back", "unknown")]
        if open_emails or not self.emails:
            names = [{"activation_id": e["activation_id"], "key": e["key"]} for e in open_emails]
            here = self.activation.activation_id
            names = [{"key": n["key"]} if n["activation_id"] == here else n for n in names]
            step: dict[str, Any] = {"step": "await", "wait": {"inputs": ["message"], "effects": names}}
        else:
            sent = [e["message_id"] for e in self.emails if e["status"] == "sent"]
            step = {"step": "complete", "result": {"sent": sent, "last_email": self.emails[-1]["status"]}}
        return {
            "progress": {"heard": self.heard, "emails": self.emails},
            "emissions": [
                {"key": f"reply-{i}", "kind": "message", "payload": {"text": text}}
                for i, text in enumerate(self.said, 1)
            ],
            "effects": self.effects,
            "withdrawals": self.withdrawals,
            "next": step,
        }
