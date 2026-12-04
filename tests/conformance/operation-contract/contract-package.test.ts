/**
 * K2.2a: runs `@arrokothi/operation-contract`'s own tests in the repository suite.
 *
 * The root `test` script's text is pinned by TOOLS-01's sealed verification catalog (the adoption
 * corpus's `checks.json`), so the package's test glob cannot be added to it. Its tests stay in
 * `packages/operation-contract/tests/`, where `npm run test:operation-contract` runs them directly;
 * importing them here registers the same tests under this file, which the script's
 * `tests/conformance/*\/*.test.ts` glob already selects.
 */

import "../../../packages/operation-contract/tests/declarations.test.ts";
import "../../../packages/operation-contract/tests/manifest.test.ts";
import "../../../packages/operation-contract/tests/subset.test.ts";
