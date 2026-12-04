/**
 * `@arrokothi/operation-contract` — K2.2a's operation contract: the catalog of declared operations and
 * pinned revisions, the subset gate, and the in-house interpreter behind the Kernel's internal
 * operation-contract port (designs A-01 to A-03 of `docs/development/work/K2.2/`).
 *
 * The package is private. Nothing imports it except tests: the Kernel reaches it only through the
 * port a test installs, as K2.1's tests install the adapter. This entry imports the Kernel's root and
 * `node:crypto`, and nothing else outside its directory; the stock producer is the separate `./stock`
 * entry, which may also import the SDK.
 */

export { contractDigest, createOperationCatalog } from "./catalog.ts";
export type {
  DeclareResult,
  DeclaredRevision,
  OperationCatalog,
  OperationCheckAnswer,
  OperationCheckRequest,
  RetireResult,
} from "./catalog.ts";
export type { JsonValue } from "./json.ts";
export { DIALECTS, DISPOSITIONS, PROFILE_TAG, VALUE_RULES, VOCABULARIES } from "./subset.ts";
export type { Disposition, NodeKind, ValueRule } from "./subset.ts";
