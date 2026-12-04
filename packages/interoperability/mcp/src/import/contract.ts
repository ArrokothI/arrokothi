/**
 * The MCP producer of K2.2a's operation contract (design A-03 §1.6 as amended by addendum 01).
 *
 * `mcpToolSchemas(client, bindings)` turns the Tools a server publishes into schema documents for the
 * operation catalog's `declare`. It never translates a schema: each binding's original `inputSchema`
 * is captured once by the SDK's `toCanonicalBytes`, so the catalog's gate is the only judge of it.
 *
 * The producer is all-or-nothing: schemas for every binding, or one refusal and no schemas. In order:
 * 1. **Era.** `getNegotiatedProtocolVersion()` must be exactly `"2026-07-28"`; anything else,
 *    `undefined` included, is `protocol_era_unsupported exact @connection`, and nothing is requested.
 *    On that era the client's codec keeps the original schema object, an own `__proto__` included.
 * 2. **Listing.** One call to `client.request({ method: "tools/list" })`: no cursor, no `params` and no
 *    result-schema argument, so the client's own codec validates the reply. That is one wire request
 *    for the server's first page; `listTools()`, which follows every cursor, is not used.
 *    - A rejection, or a result whose `tools` is not an array of objects with string names, is
 *      `listing_rejected exact @listing`.
 *    - An own `nextCursor`, whatever its value, is `listing_paginated exact @listing`, before any
 *      binding is read.
 *    - Two Tools with one name are `duplicate_tool_name exact @listing`.
 * 3. **Each binding, in order**, refused at `@binding/<i>`: `tool_not_published`;
 *    `input_schema_missing`; `output_schema_unsupported` (owner choice A-03, decision 2: only a bound
 *    Tool's output schema is refused; an unbound Tool is not checked); the identity reasons of
 *    `resolveImportedOperationId`; the SDK's code when the capture of `inputSchema` is refused.
 *
 * A revision is `sha256-` and the hex SHA-256 of the tag `arrokothi.mcp-tool-revision/1`, a NUL byte,
 * the 4-byte big-endian length and UTF-8 of the published name, and the captured schema bytes. A server
 * that changes the name or the schema makes a new revision, never an update.
 *
 * The client interface exposes the negotiated version and the one listing request only, so nothing
 * here can invoke a Tool. The digest uses the platform's Web Crypto, so this package's direct imports
 * stay core, the MCP SDK and `@arrokothi/sdk`.
 *
 * This module is the package's `./contract` entry (`@arrokothi/integration-mcp/contract`), apart from the
 * `.` entry: the legacy import and export paths behind `.` keep their dependency closure unchanged.
 */

import { toCanonicalBytes } from "@arrokothi/sdk";
import { resolveImportedOperationId, type McpToolBinding } from "./identity.ts";

/** The protocol era K2.2a's producer accepts. */
export const MCP_CONTRACT_ERA = "2026-07-28";
const REVISION_TAG = "arrokothi.mcp-tool-revision/1";

/** What the producer needs from a client: a real 2.0.0 `Client` satisfies it. */
export interface McpToolListingClient {
  getNegotiatedProtocolVersion(): string | undefined;
  request(request: { readonly method: "tools/list" }): Promise<unknown>;
}

export interface McpToolSchema {
  /** The remote Tool name, exactly as published. */
  readonly tool: string;
  readonly operation: string;
  readonly revision: string;
  /** The canonical bytes of the Tool's original `inputSchema`. */
  readonly schema: Uint8Array;
}

export type McpToolSchemasResult = { readonly ok: true; readonly schemas: readonly McpToolSchema[] } | { readonly ok: false; readonly issue: string };

const PrimordialHasOwn = Object.prototype.hasOwnProperty;
const PrimordialIsArray = Array.isArray;
const PrimordialReflectApply = Reflect.apply;
const PrimordialObjectFreeze = Object.freeze;
const PrimordialUint8Array = Uint8Array;
const PrimordialTextEncoder = TextEncoder;
const PrimordialSubtle = globalThis.crypto.subtle;
const PrimordialDigest = PrimordialSubtle.digest;

const hasOwn = (holder: object, key: string): boolean => PrimordialReflectApply(PrimordialHasOwn, holder, [key]) as boolean;
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !PrimordialIsArray(value);
const encoder = new PrimordialTextEncoder();

const refusal = (issue: string): McpToolSchemasResult => PrimordialObjectFreeze({ ok: false as const, issue });

const hex = (buffer: ArrayBuffer): string => {
  const bytes = new PrimordialUint8Array(buffer);
  let out = "";
  for (let index = 0; index < bytes.length; index += 1) out += ((bytes[index] as number) + 0x100).toString(16).slice(1);
  return out;
};

/** The content revision of one published Tool. */
export async function mcpToolRevision(tool: string, schema: Uint8Array): Promise<string> {
  const tag = encoder.encode(REVISION_TAG);
  const name = encoder.encode(tool);
  const framed = new PrimordialUint8Array(tag.length + 1 + 4 + name.length + schema.length);
  let offset = 0;
  framed.set(tag, offset);
  offset += tag.length;
  framed[offset] = 0;
  offset += 1;
  framed[offset] = (name.length >>> 24) & 0xff;
  framed[offset + 1] = (name.length >>> 16) & 0xff;
  framed[offset + 2] = (name.length >>> 8) & 0xff;
  framed[offset + 3] = name.length & 0xff;
  offset += 4;
  framed.set(name, offset);
  offset += name.length;
  framed.set(schema, offset);
  const digest = (await PrimordialReflectApply(PrimordialDigest, PrimordialSubtle, ["SHA-256", framed])) as ArrayBuffer;
  return `sha256-${hex(digest)}`;
}

/** Schemas for every binding, from one validated first-page listing, or one refusal and none. */
export async function mcpToolSchemas(client: McpToolListingClient, bindings: readonly McpToolBinding[]): Promise<McpToolSchemasResult> {
  let era: unknown;
  try {
    era = client.getNegotiatedProtocolVersion();
  } catch {
    era = undefined;
  }
  if (era !== MCP_CONTRACT_ERA) return refusal("protocol_era_unsupported exact @connection");

  let listing: unknown;
  try {
    listing = await client.request({ method: "tools/list" });
  } catch {
    return refusal("listing_rejected exact @listing");
  }
  if (!isObject(listing) || !hasOwn(listing, "tools") || !PrimordialIsArray(listing["tools"])) return refusal("listing_rejected exact @listing");
  const tools = listing["tools"] as readonly unknown[];
  for (let index = 0; index < tools.length; index += 1) {
    const tool = tools[index];
    if (!isObject(tool) || !hasOwn(tool, "name") || typeof tool["name"] !== "string") return refusal("listing_rejected exact @listing");
  }
  if (hasOwn(listing, "nextCursor")) return refusal("listing_paginated exact @listing");
  const byName = new Map<string, Record<string, unknown>>();
  for (let index = 0; index < tools.length; index += 1) {
    const tool = tools[index] as Record<string, unknown>;
    const name = tool["name"] as string;
    if (byName.has(name)) return refusal("duplicate_tool_name exact @listing");
    byName.set(name, tool);
  }

  const schemas: McpToolSchema[] = [];
  for (let index = 0; index < bindings.length; index += 1) {
    const binding = bindings[index] as McpToolBinding;
    const at = `@binding/${index}`;
    const tool = byName.get(binding.tool);
    if (tool === undefined) return refusal(`tool_not_published exact ${at}`);
    if (!hasOwn(tool, "inputSchema")) return refusal(`input_schema_missing exact ${at}`);
    if (hasOwn(tool, "outputSchema")) return refusal(`output_schema_unsupported exact ${at}`);
    const identity = resolveImportedOperationId(binding);
    if (!identity.ok) return refusal(`${identity.reason} exact ${at}`);
    const captured = toCanonicalBytes(tool["inputSchema"]);
    if (!captured.ok) return refusal(`${(captured.issues[0] as { readonly code: string }).code} exact ${at}`);
    const revision = await mcpToolRevision(binding.tool, captured.value);
    schemas.push(PrimordialObjectFreeze({ tool: binding.tool, operation: identity.operation, revision, schema: captured.value }));
  }
  return PrimordialObjectFreeze({ ok: true as const, schemas: PrimordialObjectFreeze(schemas) });
}
