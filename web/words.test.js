// What the page says, tested on the built file that the browser gets: node --test
import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentsOf, brief, events, exact, fieldsOf, outcome, standing, timeline } from "../src/arrokothi/service/page/words.js";

const action = (state, disposition, certainty, more = {}) => ({ state, disposition, certainty, responsible: "execution", ...more });

test("messages and actions stand in the order in which they were accepted", () => {
  const at = "2026-12-25T12:00:00Z";
  const record = {
    events: [
      { source: "input", position: 7, accepted_at: at, payload: { text: "wrong number" } },
      { source: "input", position: 1, accepted_at: at, payload: { text: "hello" } },
      { source: "effect", position: 5, accepted_at: at, payload: { certainty: "success" } },
    ],
    emissions: [{ position: 3, accepted_at: at, payload: { text: "It waits for a yes." } }],
    actions: [{ position: 4, created_at: at, state: "waits" }],
  };
  assert.deepEqual(timeline(record).map((entry) => [entry.who, entry.text ?? entry.action.state]), [
    ["you", "hello"], ["agent", "It waits for a yes."], ["record", "waits"], ["you", "wrong number"],
  ]);
});

test("the page says that something was done only if the record does", () => {
  for (const [given, said] of [
    [action("done", "open", "success"), /^Done\.$/],
    [action("waits", "waiting for approval", "no attempt"), /^Waits for your yes\.$/],
    [action("waits", "waiting for approval", "no attempt", { approver: "visitor" }), /^Waits for the visitor's yes\.$/],
    [action("waits", "open", "no attempt"), /^About to go out\.$/],
    [action("waits", "open", "may have run"), /^On its way\. There is no answer yet\.$/],
    [action("not done", "open", "failure"), /^Not done\. The service rejected it\.$/],
    [action("not done", "denied", "no attempt"), /^Not done\. You said no\.$/],
    [action("not done", "denied", "no attempt", { approver: "visitor" }), /^Not done\. The visitor said no\.$/],
    [action("not done", "withdrawn", "no attempt"), /^Not done\. The agent took it back\.$/],
    [action("not done", "cancelled", "no attempt"), /^Not done\. The conversation ended first\.$/],
    [action("not done", "refused", "no attempt", { reason: "too long" }), /^Not done\. It is not allowed: too long\.$/],
    [action("unknown", "open", "unknown"), /^Nobody knows whether this happened\. You can settle it/],
    [action("unknown", "open", "unknown", { disputed: true }), /reports disagree/],
    [action("unknown", "open", "unknown", { responsible: "nobody" }), /^Nobody can tell/],
  ]) {
    assert.match(outcome(given), said);
  }
});

test("where a conversation stands", () => {
  const model = { no_answer: { reason: "The service is busy." } };
  assert.equal(standing({ state: "WAITING" }), "");
  assert.match(standing({ state: "READY" }), /Waits for the agent/); // with no worker that can run it, for long
  assert.match(standing({ state: "RUNNING" }), /writing/);
  assert.match(standing({ state: "RUNNING", model }), /no answer.*The service is busy/);
  assert.match(standing({ state: "WAITING", held: "It was already run 4 times" }), /^On hold: It was already run 4 times\./);
  assert.match(standing({ state: "FAILED", result: { reason: "the cap is reached" } }), /failed: the cap is reached$/);
  assert.match(standing({ state: "CANCELLED", end_reason: "its deadline passed" }), /its deadline passed/);

  const [principal, done] = ["business-owner", action("done", "open", "success")];
  assert.equal(brief({ principal, state: "WAITING", actions: [] }), "Your turn");
  assert.equal(brief({ principal: "site:a-key", state: "WAITING", actions: [done] }), "Waits for the visitor");
  assert.equal(brief({ state: "WAITING", actions: [action("unknown", "open", "unknown")] }), "Nobody knows whether this happened");
  assert.equal(brief({ principal, state: "WAITING", actions: [done] }), "Your turn");
  assert.equal(brief({ state: "COMPLETED", actions: [done] }), "Done");
  assert.equal(brief({ state: "RUNNING", actions: [], model }), "The model gives no answer");
});

test("what nobody could see is made visible", () => {
  for (const same of ["Two\n\nlines\tand a tab", "café, 日本語, العربية, نمی‌خواهم", "👩🏽‍💻 🏳️‍🌈 ❤️ ☎︎ ⚡️ 1️⃣", "क्‍ष ශ්‍රී"]) assert.equal(exact(same), same);
  assert.equal(exact("to \u202egro.elpmaxe\u202c"), "to ⟨U+202E⟩gro.elpmaxe⟨U+202C⟩");
  assert.equal(exact("a\u200b\ufeffb\r\n\u2028"), "a⟨U+200B⟩⟨U+FEFF⟩b⟨U+000D⟩\n⟨U+2028⟩");
  assert.equal(exact("a\u200d\u200db\u3164"), "a⟨U+200D⟩⟨U+200D⟩b⟨U+3164⟩");
  assert.equal(exact("a\u2800b\u{16fe4}\u{1d159}"), "a⟨U+2800⟩b⟨U+16FE4⟩⟨U+1D159⟩"); // blanks that Unicode counts as signs
  assert.equal(exact("ok\u{e0068}\u{e0069}"), "ok⟨U+E0068⟩⟨U+E0069⟩");
  assert.equal(exact("a\ufe0f\u{e0101}"), "a⟨U+FE0F⟩⟨U+E0101⟩");
  // What belongs into an emoji or between joined letters is hidden anywhere else (found by Gemini).
  assert.equal(exact("555\u200c-0100 owner\u200d@a.test"), "555⟨U+200C⟩-0100 owner⟨U+200D⟩@a.test");
  assert.equal(exact("a\ufe0f\u200db 5\ufe0f5 \u06f5\u200c\u06f5"), "a⟨U+FE0F⟩⟨U+200D⟩b 5⟨U+FE0F⟩5 \u06f5⟨U+200C⟩\u06f5");
});

test("a request is shown whole: fixed arguments first, long texts last", () => {
  const request = { body: "one\ntwo", count: 2, subject: "Hi", to: "owner@example.test", urgent: null };
  assert.deepEqual(argumentsOf(request, ["to"]), [
    { name: "to", value: "owner@example.test", fixed: true },
    { name: "count", value: "2", fixed: false },
    { name: "subject", value: "Hi", fixed: false },
    { name: "urgent", value: "null", fixed: false },
    { name: "body", value: "one\ntwo", fixed: false },
  ]);
  assert.deepEqual(argumentsOf("plain"), [{ name: "request", value: "plain", fixed: false }]);
});

test("events are read however the network cuts them", () => {
  const sent = ': keep-alive\n\nevent: output\ndata: {"text": "event: x"}\nid: 12\n\nevent: progress\ndata: {}\nid: 13\n\n';
  for (let cut = 0; cut <= sent.length; cut++) {
    const first = events(sent.slice(0, cut));
    const second = events(first.rest + sent.slice(cut));
    assert.deepEqual([...first.events, ...second.events], [{ name: "output", id: 12 }, { name: "progress", id: 13 }]);
    assert.equal(second.rest, "");
  }
});

test("fields are shown as a person reads them, and what is none of them breaks nothing", () => {
  const saved = [{ name: "Name", value: "Zoë" }, { name: "Guests", value: 0 }, { name: "Urgent", value: true }, { name: "Phone", value: null }];
  assert.deepEqual(fieldsOf(saved).map((field) => field.value), ["Zoë", "0", "yes", null]);
  for (const odd of [null, "text", 3, {}, { name: "Name" }]) assert.deepEqual(fieldsOf(odd), []);
  assert.deepEqual(fieldsOf([null, {}, { name: 3, value: { a: 1 } }]), [
    { name: "", value: null }, { name: "", value: null }, { name: "3", value: '{"a":1}' },
  ]);
});
