"""Compare acceptance, consent and certainty with observations outside the worker."""

import hashlib
import json

from .harness import LEAD


def history(record, what):
    return [entry["detail"] for entry in record["history"] if entry["what"] == what]


def check_record(record, fake, *approved, inputs=(LEAD,)):
    events = record["events"]
    messages = [e for e in events if e["source"] == "input"]
    assert [e["payload"] for e in messages] == [{"text": text} for text in inputs]
    assert messages[0]["provenance"] == "creation"
    assert record["state"] in ("WAITING", "COMPLETED", "CANCELLED")
    assert not record["held"] and not record["activation"]
    assert bool(record["waits_for"]) == (record["state"] == "WAITING")

    # Only an accepted Outcome can acknowledge a batch, even after a takeover.
    batches = {d["activation"]: d["events"] for d in history(record, "dispatched")}
    accepted = history(record, "outcome accepted")
    assert len({d["activation"] for d in accepted}) == len(accepted) == record["progress_revision"]
    acknowledged = [pos for d in accepted for pos in batches[d["activation"]]]
    assert sorted(acknowledged) == [e["position"] for e in events if e["disposition"] == "acknowledged"]
    assert all(
        e["disposition"] == "acknowledged"
        or (record["state"] in ("CANCELLED", "COMPLETED") and e["disposition"] == "terminal")
        for e in events
    )

    actions = {a["id"]: a for a in record["actions"]}
    assert len(actions) == len(record["actions"]) == len(history(record, "action accepted"))
    allowed = {item["request"]["action_id"]: item for item in approved}
    assert set(allowed) <= actions.keys()
    for key, action in actions.items():
        consent = action["consent"]
        if key not in allowed:
            assert not action["attempts"] and action["certainty"] == "no attempt"
            assert not consent or not consent["approved"]
            continue
        item = allowed[key]
        assert item["request"] == {
            "execution_id": record["id"],
            "principal": record["principal"],
            "action_id": key,
            "account": "leads-mailbox",
            "operation": "send_email",
            "version": action["version"],
            "arguments": action["arguments"],
        }
        assert action["operation"] == "send_email" and action["arguments"]["to"] == "owner@example.test"
        # S1 requests contain only ASCII string keys and string values.
        exact = json.dumps(item["request"], sort_keys=True, separators=(",", ":"), ensure_ascii=False)
        assert hashlib.sha256(exact.encode()).hexdigest() == item["request_hash"]
        assert consent and consent["approved"] and consent["approver"] == "business-owner"
        assert consent["request_hash"] == item["request_hash"] == action["request_hash"]
        assert bool(action["attempts"]) == (action["certainty"] != "no attempt")
        assert not action["disputed"]
        if action["certainty"] == "unknown":
            assert record["state"] != "COMPLETED" or action["responsible"] == "abandoned"
            for emission in record["emissions"]:
                text = emission["payload"]["text"].lower()
                assert "not sent" not in text and "refused" not in text and not text.startswith("the email with"), text

    decided = set()
    admitted = []
    cancelled = False
    for entry in record["history"]:
        detail = entry["detail"]
        if entry["what"] == "decided" and detail["approved"]:
            assert detail["action"] not in decided
            decided.add(detail["action"])
        if entry["what"] == "cancelled":
            cancelled = True
        if entry["what"] == "attempt admitted":
            assert not cancelled and detail["action"] in decided
            admitted.append((detail["action"], detail["attempt"]))
    assert decided == allowed.keys()
    assert sorted(admitted) == sorted((key, t["id"]) for key, a in actions.items() for t in a["attempts"])

    ledger = fake.ledger()
    assert len(fake.requests) == len(fake.calls)
    for key, payload in fake.requests:
        assert key in allowed and payload == allowed[key]["request"]["arguments"]
        assert sum(k == key for k, _ in fake.requests) <= len(actions[key]["attempts"])
    assert len({row["idempotency_key"] for row in ledger}) == len(ledger), ledger
    for row in ledger:
        key = row["idempotency_key"]
        assert key in allowed and actions[key]["attempts"]
        assert {k: row[k] for k in ("to", "subject", "body")} == allowed[key]["request"]["arguments"]
        assert actions[key]["certainty"] in ("success", "unknown")
    for key, action in actions.items():
        sent = [row for row in ledger if row["idempotency_key"] == key]
        if action["certainty"] == "success":
            assert len(sent) == 1
            assert any(e["certainty"] == "success" for e in action["evidence"])
        for evidence in action["evidence"]:
            if evidence["certainty"] == "success" and evidence["result_valid"]:
                assert evidence["result"]["message_id"] == sent[0]["message_id"]
    return ledger
