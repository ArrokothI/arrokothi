"""Exercise the visitor credentials independently of the target and its request keys."""

import asyncio
import itertools
import uuid

import pytest

from .harness import CORRECTION, LEAD
from .oracle import history
from .test_http_requests import snapshot
from .test_visitors_server import (
    CREATE,
    DECIDE,
    LOOK,
    SAY,
    Website,
    add,
    chat,
    create,
    decision,
    look,
    say,
    until,
    waiting,
    website,
)


def refused(reply, *private):
    status, problem, _ = reply
    assert status in (401, 403, 404, 409), reply
    assert set(problem) == {"code", "why"}
    for value in private:
        assert value not in str(problem)
    return status, problem


def unchanged(dsn, before, mail):
    assert asyncio.run(snapshot(dsn)) == before
    assert not mail.requests


def test_visitors_apart(dsn):
    with chat(dsn) as (server, mail):
        sites = [add(server.env), add(server.env, "https://second.example")]
        pairs = [Website(a.key, b.site) for a, b in itertools.product(sites, repeat=2)]
        starts = [create(LEAD), create(LEAD.replace("Zoe", "Amy"))]
        with server.running():
            # Create has neither a token nor a target. Even identical request keys
            # on the two sites belong to different callers.
            people = [(s, body, server.visit(s, CREATE, body)) for s, body in itertools.product(sites, starts)]
            assert len({v["execution_id"] for _, _, v in people}) == 4
            assert len({v["visitor_token"] for _, _, v in people}) == 4
            for site, _, person in people:
                waiting(server, site, person)
            before = asyncio.run(snapshot(dsn))
            for site, body in itertools.product(pairs, starts):
                if site in sites:
                    (expected,) = [v for s, b, v in people if (site, body) == (s, b)]
                    assert server.visit(site, CREATE, body) == expected
                else:
                    refused(server.post(site, CREATE, body))
                    refused(server.post(site, CREATE, create()))
            unchanged(dsn, before, mail)

            def wrong(name, bodies):
                before = asyncio.run(snapshot(dsn))
                for pair, (_, _, token) in itertools.product(pairs, people):
                    missing = bodies[0] | {"execution_id": str(uuid.uuid4())}
                    absent = refused(server.post(pair, name, missing, token))
                    for (site, _, person), body in zip(people, bodies, strict=True):
                        if pair == site and token == person:
                            continue
                        reply = server.post(pair, name, body, token)
                        assert refused(reply) == absent, (name, pair, person, reply, absent)
                unchanged(dsn, before, mail)

            wrong(LOOK, [look(v) for _, _, v in people])
            inputs = [say(v) for _, _, v in people]
            wrong(SAY, inputs)
            for (site, _, person), body in zip(people, inputs, strict=True):
                answer = server.visit(site, SAY, body, person)
                assert server.visit(site, SAY, body, person) == answer
            votes = []
            for site, _, person in people:
                view = waiting(server, site, person, 2)
                item = view["actions"][-1]["asked"]
                assert item["request"]["execution_id"] == person["execution_id"]
                votes.append(decision(person, item, False))
            wrong(SAY, inputs)
            wrong(DECIDE, votes)
            # Correct credentials and Execution, but an action from a different chat.
            before = asyncio.run(snapshot(dsn))
            for (site, _, person), vote in itertools.product(people, votes):
                if vote["execution_id"] != person["execution_id"]:
                    refused(server.post(site, DECIDE, vote | look(person), person), vote["request_hash"])
            unchanged(dsn, before, mail)
            for (site, _, person), vote in zip(people, votes, strict=True):
                assert server.visit(site, DECIDE, vote, person) == {"approved": False}
                until(
                    lambda site=site, person=person: server.visit(site, LOOK, look(person), person),
                    lambda v: v["state"] == "COMPLETED",
                )
            wrong(DECIDE, votes)


def test_visitors_key(dsn):
    with chat(dsn) as (server, mail):
        site = add(server.env)
        with server.running():
            origin = {"Origin": f"http://127.0.0.1:{server.visitors}"}
            body = create()
            visitor = server.visit(site, CREATE, body, browser=origin)
            view = waiting(server, site, visitor)
            vote = decision(visitor, view["actions"][0]["asked"])
            calls = [
                (CREATE, create(), None),
                (CREATE, body, None),
                (SAY, say(visitor), visitor),
                (LOOK, look(visitor), visitor),
                (DECIDE, vote, visitor),
            ]
            before = asyncio.run(snapshot(dsn))
            for name, data, who in calls:
                for browser in ({}, {"Sec-Fetch-Site": "cross-site"}, {"Origin": site.site}):
                    refused(server.post(site, name, data, who, browser=browser))
                if who:
                    for token in (None, {"visitor_token": server.key}):
                        refused(server.post(site, name, data, token))
            unchanged(dsn, before, mail)
            website(server.env, "end", site.key)
            before = asyncio.run(snapshot(dsn))
            for name, data, who in calls:
                refused(server.post(site, name, data, who))
            unchanged(dsn, before, mail)
            assert server.call(LOOK, look(visitor))["state"] == "WAITING"


def test_visitors_deploy(dsn):
    with chat(dsn) as (server, mail):
        site = add(server.env)
        with server.running():
            body = create()
            old = server.visit(site, CREATE, body)
            waiting(server, site, old)
            version = server.call(LOOK, look(old))["blueprint"]
            website(server.env, "deploy", site.key, "--yes", "owner")
            assert server.visit(site, CREATE, body) == old
            new = server.visit(site, CREATE, create())
            assert waiting(server, site, new)["actions"][0]["asked"] is None
            assert server.call(LOOK, look(new))["blueprint"] != version
            server.visit(site, SAY, say(old), old)
            assert waiting(server, site, old, 2)["actions"][1]["asked"]
            assert server.call(LOOK, look(old))["blueprint"] == version
            assert not mail.requests


def public(view, record, *, asked=False):
    assert view["state"] == record["state"]
    expected = [(e["position"], "visitor", e["payload"]) for e in record["events"] if e["source"] == "input"]
    expected += [(e["position"], "agent", e["payload"]) for e in record["emissions"]]
    assert [(m["position"], m["who"], m["payload"]) for m in view["messages"]] == sorted(expected)
    outside = view | {"actions": [a | {"asked": None} for a in view["actions"]]}
    for shown, action in zip(view["actions"], record["actions"], strict=True):
        assert shown["label"] == "Your message to the company"
        assert shown["position"] == action["position"]
        assert shown["state"] == action["state"]
        assert bool(shown["asked"]) == (asked and action["disposition"] == "waiting for approval")
        if shown["asked"]:
            assert shown["asked"]["request"]["arguments"] == action["arguments"]
        else:
            for private in (action["id"], action["request_hash"], *action["arguments"].values(), action["reason"]):
                if private:
                    assert private not in str(outside)


@pytest.mark.parametrize("approver", ["visitor", "owner"])
def test_visitors_view(dsn, approver):
    with chat(dsn) as (server, mail):
        site = add(server.env, "https://view.example", "--yes", approver)
        with server.running():
            body = create()
            visitor = server.visit(site, CREATE, body)

            def read():
                return server.visit(site, LOOK, look(visitor), visitor)

            def record():
                return server.call(LOOK, look(visitor))

            can_decide = approver == "visitor"
            first = waiting(server, site, visitor)
            public(first, record(), asked=can_decide)
            correction = say(visitor, CORRECTION)
            accepted = server.visit(site, SAY, correction, visitor)
            view = waiting(server, site, visitor, 2)
            current = record()
            public(view, current, asked=can_decide)
            after = server.visit(site, LOOK, look(visitor) | {"after": accepted["position"]}, visitor)
            assert after == view | {"messages": [m for m in view["messages"] if m["position"] > accepted["position"]]}
            original, action = current["actions"]
            yes = look(visitor) | {
                "action_id": action["id"],
                "request_hash": action["request_hash"],
                "approve": True,
                "request_key": "vote",
            }
            private = (
                original["reason"],
                original["request_hash"],
                action["request_hash"],
                *action["arguments"].values(),
            )
            before = asyncio.run(snapshot(dsn))
            for name, data in [
                (CREATE, body | {"text": "changed"}),
                (SAY, correction | {"text": "changed"}),
                (DECIDE, yes | {"request_hash": original["request_hash"]}),
                (DECIDE, yes | {"action_id": original["id"], "request_hash": original["request_hash"]}),
            ]:
                status, _ = refused(server.post(site, name, data, None if name == CREATE else visitor), *private)
                if name != DECIDE:
                    assert status == 409
            unchanged(dsn, before, mail)
            if not can_decide:
                refused(server.post(site, DECIDE, yes, visitor), *private)
                unchanged(dsn, before, mail)
                server.call(DECIDE, {k: v for k, v in yes.items() if k != "execution_id"} | {"approve": False})
            else:
                no = yes | {"approve": False}
                assert server.visit(site, DECIDE, no, visitor) == {"approved": False}
                assert refused(server.post(site, DECIDE, yes, visitor), *private)[0] == 409
                assert server.visit(site, DECIDE, yes | {"request_key": "later"}, visitor) == {"approved": False}
            final = until(read, lambda v: v["state"] == "COMPLETED")
            settled = record()
            assert len(history(settled, "decided")) == 1
            assert not mail.requests
            public(final, settled)
