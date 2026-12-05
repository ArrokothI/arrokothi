/**
 * K2.2a, the MCP scope of the case manifest (design A-03 §5 as amended by addendum 01): family M, and
 * every template row the MCP producer takes, on the real `@modelcontextprotocol/client` 2.0.0 `Client`
 * over `InMemoryTransport`. A scripted peer answers with plain JSON parsed from text (so a `__proto__`
 * member is an own data property, as on the wire) and counts the `tools/list` and `tools/call`
 * requests it receives. This process installs its own throwing `fetch` spy, asserted at zero by the last
 * test, which is the executed-set guard for this scope.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";

import { createOperationCatalog } from "@arrokothi/operation-contract";
import { objectSchemaFromJsonSchema, type McpToolBinding } from "@arrokothi/integration-mcp";
import { mcpToolRevision, mcpToolSchemas, type McpToolSchemasResult } from "@arrokothi/integration-mcp/contract";
import { caseId, expansions, guardViolations, M_ROWS, MCP_REVISION_VECTORS, mcpDelivers, mcpTakes, REF_TEMPLATES, TEMPLATES } from "../../../operation-contract/tests/cases.ts";
import {
  assertNoFetch,
  bytesOf,
  committed,
  declarationObservation,
  fetchSpy,
  instanceObservation,
  instanceText,
  recorder,
  sameBytes,
  textOf,
  utf8,
} from "../../../operation-contract/tests/support.ts";

// This runner's own spy (K22A-R01-03): the declaration runner's spy is in another process.
const fetches = fetchSpy();
const { executed, record } = recorder();
const ERA = "2026-07-28";
const fresh = () => ({ resultType: "complete", ttlMs: 0, cacheScope: "private" });

interface Peer {
  readonly client: Client;
  readonly counts: { list: number; call: number };
  close(): Promise<void>;
}

/**
 * A real pinned client connected to a scripted peer. `pages` answers the n-th `tools/list` request (an
 * `Error` is answered as a JSON-RPC error). Replies are re-parsed from text before they are sent.
 */
async function scripted(pages: readonly (string | Error)[]): Promise<Peer> {
  const [clientSide, peerSide] = InMemoryTransport.createLinkedPair();
  const counts = { list: 0, call: 0 };
  peerSide.onmessage = async (message: { id?: string | number; method?: string }) => {
    if (message.id === undefined) return;
    let reply: string;
    if (message.method === "server/discover") reply = JSON.stringify({ result: { ...fresh(), supportedVersions: [ERA], capabilities: { tools: {} } } });
    else if (message.method === "tools/list") {
      const page = pages[Math.min(counts.list, pages.length - 1)];
      counts.list += 1;
      reply = page instanceof Error ? JSON.stringify({ error: { code: -32603, message: page.message } }) : `{"result":${page}}`;
    } else if (message.method === "tools/call") {
      counts.call += 1;
      reply = JSON.stringify({ error: { code: -32603, message: "no call expected" } });
    } else reply = JSON.stringify({ error: { code: -32601, message: `unexpected ${message.method}` } });
    await peerSide.send({ jsonrpc: "2.0", id: message.id, ...JSON.parse(reply) } as never);
  };
  await peerSide.start();
  const client = new Client({ name: "k22a-mcp-runner", version: "1" }, { versionNegotiation: { mode: { pin: ERA } } });
  await client.connect(clientSide);
  assert.equal(client.getNegotiatedProtocolVersion(), ERA);
  return {
    client,
    counts,
    async close() {
      await client.close();
      await peerSide.close();
    },
  };
}

/** A `tools/list` page text: the fresh-envelope fields and the given Tools (JSON text each). */
const page = (tools: readonly string[], extra = ""): string => `{"resultType":"complete","ttlMs":0,"cacheScope":"private","tools":[${tools.join(",")}]${extra}}`;
const tool = (name: string, inputSchema: string, extra = ""): string => `{"name":${JSON.stringify(name)},"inputSchema":${inputSchema}${extra}}`;

const outcomeOf = (result: McpToolSchemasResult, counts: { list: number; call: number }, accepted: string): string =>
  `${result.ok ? accepted : `Pr ${result.issue}`} listing=${counts.list} calls=${counts.call}`;

async function produce(pages: readonly (string | Error)[], bindings: readonly McpToolBinding[]): Promise<{ result: McpToolSchemasResult; counts: { list: number; call: number } }> {
  const peer = await scripted(pages);
  try {
    const result = await mcpToolSchemas(peer.client, bindings);
    return { result, counts: { ...peer.counts } };
  } finally {
    await peer.close();
  }
}

const SIMPLE = '{"type":"object","properties":{"a":{"type":"string"}}}';
const BIND: McpToolBinding = { tool: "t", operation: "mcp.case" };

/** A delivered schema, declared to a fresh catalog: accepted, and its bytes equal to the published schema's. */
const deliveredFrom = (result: McpToolSchemasResult, published: string): string => {
  if (!result.ok) return "not delivered";
  const schema = result.schemas[0];
  if (schema === undefined) return "no schema";
  const declared = createOperationCatalog().declare(schema.operation, schema.revision, schema.schema);
  return declared.ok && sameBytes(schema.schema, bytesOf(JSON.parse(published))) ? "1c delivered" : `1c differs ${textOf(schema.schema)}`;
};

const M_RUNS: Readonly<Record<string, () => Promise<string>>> = {
  "era-pinned": async () => {
    const { result, counts } = await produce([page([tool("t", SIMPLE)])], [BIND]);
    return `${deliveredFrom(result, SIMPLE)} listing=${counts.list} calls=${counts.call}`;
  },
  "era-legacy": async () => {
    // A real server and the client's default (legacy) negotiation; requests counted on the client's side.
    const server = new McpServer({ name: "k22a-legacy", version: "1" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const counts = { list: 0, call: 0 };
    const send = clientSide.send.bind(clientSide);
    clientSide.send = (async (message: { method?: string }, options?: unknown) => {
      if (message.method === "tools/list") counts.list += 1;
      if (message.method === "tools/call") counts.call += 1;
      return send(message as never, options as never);
    }) as typeof clientSide.send;
    const client = new Client({ name: "k22a-legacy-client", version: "1" });
    await client.connect(clientSide);
    try {
      assert.notEqual(client.getNegotiatedProtocolVersion(), ERA);
      return outcomeOf(await mcpToolSchemas(client, [BIND]), counts, "1c delivered");
    } finally {
      await client.close();
      await server.close();
    }
  },
  "era-not-connected": async () => {
    const client = new Client({ name: "k22a-unconnected", version: "1" });
    return outcomeOf(await mcpToolSchemas(client, [BIND]), { list: 0, call: 0 }, "1c delivered");
  },
  "listing-error": async () => {
    const { result, counts } = await produce([new Error("listing failed")], [BIND]);
    return outcomeOf(result, counts, "1c delivered");
  },
  "listing-empty-object": async () => outcomeOf(...(await pair(['{"resultType":"complete","ttlMs":0,"cacheScope":"private"}'])), "1c delivered"),
  "listing-tools-object": async () => outcomeOf(...(await pair(['{"resultType":"complete","ttlMs":0,"cacheScope":"private","tools":{}}'])), "1c delivered"),
  "listing-tools-null-entry": async () => outcomeOf(...(await pair([page(["null"])])), "1c delivered"),
  "listing-numeric-name": async () => outcomeOf(...(await pair([page(['{"name":1,"inputSchema":{"type":"object"}}'])])), "1c delivered"),
  "listing-missing-input-schema": async () => outcomeOf(...(await pair([page(['{"name":"t"}'])])), "1c delivered"),
  "listing-duplicate-name": async () => outcomeOf(...(await pair([page([tool("t", SIMPLE), tool("t", SIMPLE)])])), "1c delivered"),
  "listing-two-pages": async () => outcomeOf(...(await pair([page([tool("t", SIMPLE)], ',"nextCursor":"c"'), page([tool("second", SIMPLE)])])), "1c delivered"),
  "binding-not-published": async () => outcomeOf(...(await pair([page([tool("t", SIMPLE)])], [{ tool: "missing", operation: "mcp.case" }])), "1c delivered"),
  "binding-output-schema": async () => outcomeOf(...(await pair([page([tool("t", SIMPLE, ',"outputSchema":{"type":"object"}')])])), "1c delivered"),
  "binding-not-operation-id": async () => outcomeOf(...(await pair([page([tool("not an id!", SIMPLE)])], [{ tool: "not an id!" }])), "1c delivered"),
  "binding-second-refused": async () => outcomeOf(...(await pair([page([tool("t", SIMPLE)])], [BIND, { tool: "missing", operation: "mcp.other" }])), "1c delivered"),
  "unbound-output-schema": async () => {
    const { result, counts } = await produce([page([tool("t", SIMPLE), tool("unbound", SIMPLE, ',"outputSchema":{"type":"object"}')])], [BIND]);
    return `${deliveredFrom(result, SIMPLE)} listing=${counts.list} calls=${counts.call}`;
  },
  "proto-request-path": async () => {
    const proto = '{"type":"object","properties":{"__proto__":{"type":"string"}},"required":["__proto__"]}';
    const { result, counts } = await produce([page([tool("t", proto)])], [BIND]);
    const kept = result.ok && textOf((result.schemas[0] as { schema: Uint8Array }).schema).includes('"properties":{"__proto__":{"type":"string"}}');
    return `${kept ? deliveredFrom(result, proto) : "1c __proto__ lost"} listing=${counts.list} calls=${counts.call}`;
  },
  "revision-changes-with-schema": async () => {
    // Only the schema differs. The expected revisions are fixed vectors, not recomputed (K22A-R01-02).
    const first = await produce([page([tool("t", SIMPLE)])], [BIND]);
    const second = await produce([page([tool("t", '{"type":"object"}')])], [BIND]);
    return newRevision(vectorMismatch(first.result, "t-simple", "mcp.case"), vectorMismatch(second.result, "t-object", "mcp.case"));
  },
  "revision-changes-with-name": async () => {
    // Two equal-length names, the same schema and the explicit operation: only the name's contents differ.
    const first = await produce([page([tool("alpha", '{"type":"object"}')])], [{ tool: "alpha", operation: "ext.lookup" }]);
    const second = await produce([page([tool("omega", '{"type":"object"}')])], [{ tool: "omega", operation: "ext.lookup" }]);
    return newRevision(vectorMismatch(first.result, "alpha", "ext.lookup"), vectorMismatch(second.result, "omega", "ext.lookup"));
  },
};

/**
 * Null when the one delivered schema has the vector's Tool, bytes and fixed revision and the binding's
 * operation; otherwise what differs.
 */
function vectorMismatch(result: McpToolSchemasResult, vector: string, operation: string): string | null {
  const expected = MCP_REVISION_VECTORS[vector] as { tool: string; document: string; revision: string };
  if (!result.ok) return `${vector}: Pr ${result.issue}`;
  const delivered = result.schemas[0] as { tool: string; operation: string; revision: string; schema: Uint8Array };
  const same = delivered.tool === expected.tool && delivered.operation === operation && delivered.revision === expected.revision && sameBytes(delivered.schema, utf8(expected.document));
  return same ? null : `${vector}: ${JSON.stringify({ tool: delivered.tool, operation: delivered.operation, revision: delivered.revision, schema: textOf(delivered.schema) })}`;
}

const newRevision = (...mismatches: (string | null)[]): string => {
  const found = mismatches.filter((mismatch) => mismatch !== null);
  return found.length === 0 ? "1c new-revision" : `differs ${found.join("; ")}`;
};

async function pair(pages: readonly (string | Error)[], bindings: readonly McpToolBinding[] = [BIND]): Promise<[McpToolSchemasResult, { list: number; call: number }]> {
  const { result, counts } = await produce(pages, bindings);
  return [result, counts];
}

test("M: the era, the one validated listing and the bindings, on the real client", async () => {
  assert.deepEqual(Object.keys(M_RUNS).sort(), Object.keys(M_ROWS).sort());
  for (const name of Object.keys(M_ROWS)) record(caseId("M", name, "none", "mcp", "fixed"), await (M_RUNS[name] as () => Promise<string>)());
});

test("templates: each MCP row delivers the original bytes, or is refused first by the client", async () => {
  for (const template of TEMPLATES) {
    for (const { location, dialect, document } of expansions(template)) {
      if (!mcpTakes(document)) continue;
      const text = textOf(bytesOf(document));
      const { result, counts } = await produce([page([tool("t", text)])], [BIND]);
      const id = caseId(template.family, template.name, location, "mcp", dialect);
      assert.deepEqual(counts, { list: 1, call: 0 }, id);
      if (!result.ok) {
        // Addendum 01 §5 item 3: the observation is the one the real client gives; the rule predicts it.
        assert.equal(mcpDelivers(document), false, `${id}: the rule predicted delivery, the client refused`);
        record(id, `Pr ${result.issue}`);
        continue;
      }
      const delivered = result.schemas[0] as { operation: string; revision: string; schema: Uint8Array };
      const catalog = createOperationCatalog();
      const observed = declarationObservation(catalog, delivered.operation, delivered.revision, delivered.schema);
      record(id, `${observed} ${sameBytes(delivered.schema, bytesOf(document)) ? "bytes=custom" : `bytes=${textOf(delivered.schema)}`}`);
      if (observed === "1c accepted") {
        for (const instance of template.instances ?? []) {
          record(caseId(template.family, template.name, location, "mcp", dialect, instance.name), instanceObservation(catalog, delivered.operation, delivered.revision, instanceText(location, instance.value)));
        }
      }
    }
  }
});

test("direction check (K22a-4): every expanded row the legacy MCP translator refuses, the gate refuses too", () => {
  let refusedByTranslator = 0;
  const accepted: string[] = [];
  for (const template of TEMPLATES) {
    for (const { location, dialect, document } of expansions(template)) {
      if (objectSchemaFromJsonSchema(document as never).ok) continue;
      refusedByTranslator += 1;
      const declared = createOperationCatalog().declare("direction.case", "1", bytesOf(document));
      if (declared.ok) accepted.push(`${template.family}.${template.name}.${location}.${dialect}`);
    }
  }
  assert.ok(refusedByTranslator > 100, `the check is non-vacuous (${refusedByTranslator} translator refusals)`);
  assert.deepEqual(accepted, []);
});

test("revision vectors (K22A-R01-02): the revision covers the tag, the name's length and contents, and the schema bytes", async () => {
  for (const [name, vector] of Object.entries(MCP_REVISION_VECTORS)) {
    assert.equal(await mcpToolRevision(vector.tool, utf8(vector.document)), vector.revision, name);
  }
  const distinct = new Set(Object.values(MCP_REVISION_VECTORS).map((vector) => vector.revision));
  assert.equal(distinct.size, Object.keys(MCP_REVISION_VECTORS).length, "no two vectors share a revision");
});

test("negative control (K22A-R01-03): a fetch attempt the producer swallows still fails the no-fetch assertion, with no network access", async () => {
  const control = fetchSpy();
  try {
    assert.equal(globalThis.fetch, control.installed, "the control's spy is installed before any attempt");
    // A listing client whose request attempts a fetch; the producer catches the spy's throw and refuses.
    const listing = {
      getNegotiatedProtocolVersion: () => ERA,
      request: async () => {
        await globalThis.fetch("http://fetch-spy.invalid/");
        return {};
      },
    };
    const result = await mcpToolSchemas(listing as never, [BIND]);
    assert.deepEqual({ ...result }, { ok: false, issue: "listing_rejected exact @listing" }, "the producer swallowed the attempt");
    assert.equal(control.calls(), 1);
    assert.throws(() => assertNoFetch(control, "control"), /control: no reference is resolved, so the fetch spy saw no call/);
  } finally {
    control.restore();
  }
  assert.equal(globalThis.fetch, fetches.installed, "the runner's spy is installed again");
});

test("the MCP scope executed exactly its committed rows, each once, with the committed observation", () => {
  // The three concrete reference rows ran in this process, under this process's spy (K22A-R01-03).
  const references = REF_TEMPLATES.map((template) => caseId(template.family, template.name, "L-root", "mcp", "fixed"));
  assert.deepEqual(references.filter((id) => executed.some((entry) => entry.id === id)), references);
  assertNoFetch(fetches, "mcp");
  assert.ok(executed.length > 1000, `the runner is non-vacuous (${executed.length} records)`);
  assert.deepEqual(guardViolations(committed().rows, "mcp", executed), []);
});
