/**
 * K2.2a: runs row B-9 once and prints whether it holds. `contract-ablation.test.ts` runs this file inside
 * a copy of the Kernel with contract check 2 removed; it is a plain script, not a test file.
 */
import { B_RUNS } from "./contract-kit.ts";

const holds = await (B_RUNS["B-9"] as () => boolean | Promise<boolean>)();
process.stdout.write(`${JSON.stringify({ "B-9": holds })}\n`);
