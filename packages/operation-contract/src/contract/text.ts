/**
 * Identity text and bounded diagnostics (design A-02 §1.5, design A-03 §1.5).
 *
 * An issue is the text `<code> <mark> <location>`. The location is an RFC 6901 JSON Pointer (`~` as
 * `~0`, `/` as `~1`; the root is the empty pointer), or one of the fixed `@` locations a JSON Pointer
 * can never be. A pointer longer than 256 Unicode scalar values keeps its first 255 and is marked
 * `abbreviated`; counting scalar values never splits a surrogate pair.
 */

const PrimordialCharCodeAt = String.prototype.charCodeAt;
const PrimordialSlice = String.prototype.slice;
const PrimordialReflectApply = Reflect.apply;

const unitAt = (text: string, index: number): number => PrimordialReflectApply(PrimordialCharCodeAt, text, [index]) as number;
const slice = (text: string, start: number, end: number): string => PrimordialReflectApply(PrimordialSlice, text, [start, end]) as string;

/** The most Unicode scalar values identity text may hold: the core's string limit. */
export const IDENTITY_SCALAR_LIMIT = 65_536;
/** The longest pointer an issue carries exactly. */
export const POINTER_SCALAR_LIMIT = 256;

/**
 * The identity-text rule of K2.1's capture (`operation`, `operationRevision`): a string with no lone
 * surrogate and at most 65,536 scalar values. Returns the refusal code, or `null`. The order of the
 * checks is the Kernel's, so the same text gets the same code on both sides.
 */
export function identityTextCode(value: unknown): "unsupported_form" | "lone_surrogate" | "string_too_long" | null {
  if (typeof value !== "string") return "unsupported_form";
  if (value.length > 2 * IDENTITY_SCALAR_LIMIT) return "string_too_long";
  let scalars = 0;
  for (let index = 0; index < value.length; index += 1) {
    scalars += 1;
    if (scalars > IDENTITY_SCALAR_LIMIT) return "string_too_long";
    const unit = unitAt(value, index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = index + 1 < value.length ? unitAt(value, index + 1) : -1;
      if (next < 0xdc00 || next > 0xdfff) return "lone_surrogate";
      index += 1;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) return "lone_surrogate";
  }
  return null;
}

/** One reference token, escaped: `~` becomes `~0`, then `/` becomes `~1`. */
export function escapeToken(token: string): string {
  let out = "";
  for (let index = 0; index < token.length; index += 1) {
    const unit = unitAt(token, index);
    if (unit === 0x7e) out += "~0";
    else if (unit === 0x2f) out += "~1";
    else out += slice(token, index, index + 1);
  }
  return out;
}

/** `pointer` extended by one reference token. */
export const childPointer = (pointer: string, token: string | number): string =>
  `${pointer}/${typeof token === "number" ? `${token}` : escapeToken(token)}`;

/**
 * The issue text for `code` at `pointer`. A pointer of at most 256 scalar values is `exact`; a longer
 * one keeps its first 255 and is `abbreviated`. Core strings hold no lone surrogate, so a pair is
 * never cut.
 */
export function issueText(code: string, pointer: string): string {
  let scalars = 0;
  let kept = 0;
  for (let index = 0; index < pointer.length;) {
    const unit = unitAt(pointer, index);
    index += unit >= 0xd800 && unit <= 0xdbff && index + 1 < pointer.length ? 2 : 1;
    scalars += 1;
    if (scalars === POINTER_SCALAR_LIMIT - 1) kept = index;
    if (scalars > POINTER_SCALAR_LIMIT) return `${code} abbreviated ${slice(pointer, 0, kept)}`;
  }
  return `${code} exact ${pointer}`;
}

/** An issue at a fixed `@` location, which is never a pointer and never abbreviated. */
export const fixedIssue = (code: string, location: "@operation" | "@revision" | "@connection" | "@listing" | `@binding/${number}`): string =>
  `${code} exact ${location}`;
