/**
 * Static regression guard for correction DEC-8 and DEC-9 (contract revision 9, amendment 03).
 *
 * The acceptance evidence for both rules is at run time: the poisoned-prototype sweep
 * (`sweep/run-poison-sweep.ts`, `poison-catalog.test.ts`) and the fault-injection sweep
 * (`sweep/fault-child.ts`, `fault-sweep.test.ts`). This module is kept as a cheap guard that flags
 * plausible accidental forms in a reviewed change before any test runs:
 *
 * - **Syntax.** Executable node kinds, operators and assignment targets outside an allowlist taken
 *   from the zone's own syntax: destructuring, the iteration protocol, `in`, `instanceof`, coercing
 *   equality, `++`/`--`, `await`/`yield`, labels, `super.x`, `arguments`.
 * - **Accesses.** Nodes that read, write or delete a member, classified by the checker (declared
 *   optional, undeclared, a `lib` member after load, computed, spread, coerced, a caller envelope),
 *   each matched against the reasoned inventory in `zone-inventory.ts` (DEC-8).
 * - **Effects.** Every call resolved to zone code or a classified primordial, and a fixpoint saying
 *   which pre-existing objects each function's own code may mutate, so a recovery control can be
 *   checked for mutation before its apply suffix (DEC-9).
 *
 * It trusts declared types except where the source makes an unchecked claim it recognises, and it
 * does not prove either rule for all code. Known gaps, stated in the contract: an assertion or
 * predicate that introduces a member absent from a partially declared type, or strengthens one inside
 * a nested type (review 11's `Pick` cast); a parameter default that supplies a Kernel object when no
 * argument is passed, and an identifier spelled `undefined` bound to a Kernel object (review 11's two
 * mutation forms); casts of `unknown`/`any` to primitives or lists; frozenness of what foreign code is
 * handed. Deliberately evasive programs are outside its acceptance (amendment 03 item 3).
 */

import { existsSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { OPERATIONAL_MUTATIONS } from "./zone-inventory.ts";

export const SOURCE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../src");
const REPOSITORY_ROOT = resolve(SOURCE_ROOT, "../../..");

export const zoneFiles = (): string[] =>
  readdirSync(SOURCE_ROOT)
    .filter((name) => name.endsWith(".ts"))
    .sort()
    .map((name) => resolve(SOURCE_ROOT, name));

/**
 * The repository's compiler options, so the checker sees exactly what `npm run typecheck` sees.
 *
 * Ablation runners copy `packages/kernel` into a temporary directory and link `node_modules` back to
 * the repository, without `tsconfig.json`; there the configuration is the one next to the linked
 * `node_modules`. A missing configuration is an error, never a silent default.
 */
export const repositoryConfigPath = (): string => {
  const local = resolve(REPOSITORY_ROOT, "tsconfig.json");
  if (existsSync(local)) return local;
  const linked = resolve(dirname(realpathSync(resolve(REPOSITORY_ROOT, "node_modules"))), "tsconfig.json");
  if (existsSync(linked)) return linked;
  throw new Error(`no tsconfig.json at ${local} or beside the installed node_modules`);
};

const repositoryOptions = (): ts.CompilerOptions => {
  const path = repositoryConfigPath();
  const read = ts.readConfigFile(path, ts.sys.readFile);
  if (read.error !== undefined) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(path));
  return { ...parsed.options, noEmit: true };
};

export interface Zone {
  readonly program: ts.Program;
  readonly checker: ts.TypeChecker;
  /** The analysed sources, as absolute paths. */
  readonly files: readonly string[];
}

let baseHost: ts.CompilerHost | undefined;
let baseOptions: ts.CompilerOptions | undefined;

/**
 * A checker program over `files`. `overrides` replaces or adds file text in memory, so tests analyse
 * mutated copies of a real source, or synthetic probes, without writing anything to disk.
 */
export function buildZone(files: readonly string[] = zoneFiles(), overrides: ReadonlyMap<string, string> = new Map(), old?: Zone): Zone {
  baseOptions ??= repositoryOptions();
  baseHost ??= ts.createCompilerHost(baseOptions, true);
  const host: ts.CompilerHost = baseHost;
  const withOverrides: ts.CompilerHost = {
    ...host,
    fileExists: (name) => overrides.has(name) || host.fileExists(name),
    readFile: (name) => overrides.get(name) ?? host.readFile(name),
    getSourceFile: (name, language, onError, create) => {
      const text = overrides.get(name);
      return text === undefined ? host.getSourceFile(name, language, onError, create) : ts.createSourceFile(name, text, language, true);
    },
  };
  const program = ts.createProgram([...files], baseOptions, withOverrides, old?.program);
  return { program, checker: program.getTypeChecker(), files };
}

/** The program's diagnostics for the analysed files: the analysis is only meaningful on code that typechecks. */
export function typeErrors(zone: Zone): string[] {
  const out: string[] = [];
  for (const source of zone.program.getSourceFiles()) {
    if (!zone.files.includes(source.fileName)) continue;
    for (const diagnostic of [...zone.program.getSyntacticDiagnostics(source), ...zone.program.getSemanticDiagnostics(source)]) {
      out.push(`${basename(source.fileName)}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`);
    }
  }
  return out;
}

const sourcesOf = (zone: Zone): ts.SourceFile[] => zone.program.getSourceFiles().filter((source) => zone.files.includes(source.fileName));

const lineOf = (node: ts.Node): number => node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
const spelling = (node: ts.Node): string => node.getText().replace(/\s+/g, " ");

// -- Shared syntax helpers ----------------------------------------------------

/** Wrappers that change only the static type, never the value. */
const isTypeOnlyWrapper = (node: ts.Node): node is ts.ParenthesizedExpression | ts.AsExpression | ts.NonNullExpression | ts.TypeAssertion | ts.SatisfiesExpression =>
  ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node);

export const strip = (expression: ts.Expression): ts.Expression => {
  let current = expression;
  while (isTypeOnlyWrapper(current)) current = current.expression;
  return current;
};

/** The outermost type-only wrapper around `node`, which is where its value is used. */
const outermost = (node: ts.Node): ts.Node => {
  let current = node;
  while (current.parent !== undefined && isTypeOnlyWrapper(current.parent)) current = current.parent;
  return current;
};

/**
 * A function body the analysis summarizes. Getters are functions too (COORD-REFACTOR-01, D01-CHK-2): a
 * read of a getter-backed member runs the getter's body, so its effects and what it returns are the
 * read's, and a getter that writes is a writer like any method.
 */
export type Fn = ts.FunctionDeclaration | ts.MethodDeclaration | ts.ConstructorDeclaration | ts.ArrowFunction | ts.FunctionExpression | ts.GetAccessorDeclaration;

export const isFn = (node: ts.Node): node is Fn =>
  ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isGetAccessorDeclaration(node);

const enclosingFn = (node: ts.Node): Fn | undefined => {
  for (let current = node.parent; current !== undefined; current = current.parent) if (isFn(current)) return current;
  return undefined;
};

/** Whether `node` runs after module load: inside a function, or in a class field initializer. */
const runsAfterLoad = (node: ts.Node): boolean => {
  for (let current = node.parent; current !== undefined; current = current.parent) {
    if (isFn(current) || ts.isPropertyDeclaration(current)) return true;
  }
  return false;
};

const isAssignmentOperator = (kind: ts.SyntaxKind): boolean => kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

/** Type-level nodes: they never evaluate, so no rule applies inside them. */
const isTypeLevel = (node: ts.Node): boolean =>
  ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isTypeParameterDeclaration(node);

/** The name of the function or method that owns `node`, for owner checks and messages. */
export const ownerName = (node: ts.Node): string => {
  for (let current: ts.Node | undefined = node; current !== undefined; current = current.parent) {
    if ((ts.isMethodDeclaration(current) || ts.isFunctionDeclaration(current)) && current.name !== undefined) return current.name.getText();
    if (ts.isGetAccessorDeclaration(current)) return `get ${current.name.getText()}`;
    if (ts.isConstructorDeclaration(current)) return "constructor";
    if (ts.isVariableDeclaration(current) && current.initializer !== undefined && isFn(current.initializer) && ts.isIdentifier(current.name)) return current.name.text;
  }
  return "<module>";
};

// -- DEC-8: permitted syntax ---------------------------------------------------

const K = ts.SyntaxKind;

/**
 * Every executable node kind the zone may contain. Anything else is a report. The list is the zone's
 * current syntax; adding a kind is a reviewed decision, because each one it leaves out is a way of
 * reaching a member that the access rules below do not model (destructuring, iteration, `in`, …).
 */
const PERMITTED_KINDS: ReadonlySet<ts.SyntaxKind> = new Set([
  K.SourceFile, K.EndOfFileToken,
  K.ImportDeclaration, K.ImportClause, K.NamedImports, K.ImportSpecifier, K.ExportDeclaration, K.NamedExports, K.ExportSpecifier,
  K.VariableStatement, K.VariableDeclarationList, K.VariableDeclaration, K.FunctionDeclaration, K.ClassDeclaration, K.HeritageClause,
  K.Constructor, K.MethodDeclaration, K.PropertyDeclaration, K.Parameter,
  // K2.1: the coordinator's one static initialization block, which hands the internal test factory an
  // accessor to its private Effect machinery without adding a prototype or static property (owner
  // choice 01, decision 4). Its body is analysed like any other zone code.
  K.ClassStaticBlockDeclaration,
  // Read-only getters (COORD-REFACTOR-01): the effect analysis follows a getter-backed read into the
  // getter's body. Setters stay outside the zone.
  K.GetAccessor,
  K.Block, K.ExpressionStatement, K.IfStatement, K.ForStatement, K.WhileStatement, K.ReturnStatement, K.ThrowStatement,
  K.TryStatement, K.CatchClause, K.BreakStatement, K.ContinueStatement,
  K.Identifier, K.PrivateIdentifier, K.StringLiteral, K.NumericLiteral, K.NoSubstitutionTemplateLiteral,
  K.TemplateExpression, K.TemplateHead, K.TemplateMiddle, K.TemplateTail, K.TemplateSpan,
  K.TrueKeyword, K.FalseKeyword, K.NullKeyword, K.ThisKeyword, K.SuperKeyword,
  K.PropertyAccessExpression, K.ElementAccessExpression, K.CallExpression, K.NewExpression, K.BinaryExpression,
  K.PrefixUnaryExpression, K.ConditionalExpression, K.ParenthesizedExpression, K.AsExpression, K.NonNullExpression,
  K.TypeOfExpression, K.DeleteExpression,
  K.ObjectLiteralExpression, K.PropertyAssignment, K.ShorthandPropertyAssignment, K.SpreadAssignment, K.ArrayLiteralExpression,
  K.ArrowFunction, K.FunctionExpression,
  // Modifiers and punctuation that evaluate nothing themselves.
  K.ExportKeyword, K.ReadonlyKeyword, K.OverrideKeyword, K.QuestionToken, K.ColonToken, K.EqualsGreaterThanToken, K.QuestionDotToken,
]);

/** Binary operators the zone may use. `in`, `instanceof`, `==`, `!=` and the rest are reports. */
const PERMITTED_BINARY: ReadonlySet<ts.SyntaxKind> = new Set([
  K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken, K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken,
  K.LessThanToken, K.LessThanEqualsToken, K.GreaterThanToken, K.GreaterThanEqualsToken,
  K.AmpersandToken, K.BarToken, K.LessThanLessThanToken, K.GreaterThanGreaterThanToken,
  K.PlusToken, K.MinusToken, K.AsteriskToken, K.EqualsToken, K.PlusEqualsToken, K.MinusEqualsToken,
]);

const PERMITTED_PREFIX: ReadonlySet<ts.SyntaxKind> = new Set([K.ExclamationToken, K.MinusToken]);

/** Operators that convert an operand to a primitive, which reads `Symbol.toPrimitive`/`valueOf`/`toString`. */
const COERCING_BINARY: ReadonlySet<ts.SyntaxKind> = new Set([
  K.AmpersandToken, K.BarToken, K.LessThanLessThanToken, K.GreaterThanGreaterThanToken,
  K.PlusToken, K.MinusToken, K.AsteriskToken, K.PlusEqualsToken, K.MinusEqualsToken,
  K.LessThanToken, K.LessThanEqualsToken, K.GreaterThanToken, K.GreaterThanEqualsToken,
]);

// -- DEC-8: access classification ----------------------------------------------

export type AccessKind =
  | "syntax" // a node kind, operator or target shape outside the permitted syntax
  | "optional" // a named member declared optional: its object may not own it
  | "unresolved" // a named member with no declaration: index signature or `any`
  | "builtin" // a member TypeScript's lib declares, reached after load: a built-in prototype supplies it
  | "global" // a lib-declared global binding read after load: ambient, replaceable state
  | "dynamic" // a computed key on something that is not a list
  | "index" // an index into an array or string: owned only when in bounds of a dense list
  | "spread" // object spread: reads the source's own enumerable members
  | "assertion" // a type assertion that introduces members or makes an optional member required
  | "predicate" // a type predicate that introduces members
  | "coercion" // an operand converted to a primitive although it may be an object
  | "envelope"; // a caller-owned envelope used other than through observation

export type AccessMode = "read" | "write" | "delete" | "call" | "strengthen" | "introduce" | "escape" | "form";

export interface Site {
  readonly file: string;
  readonly kind: AccessKind;
  readonly mode: AccessMode;
  readonly text: string;
  readonly line: number;
  readonly node: ts.Node;
}

export interface AccessOptions {
  /** The class whose public methods receive caller-owned envelopes. */
  readonly publicClass?: string;
  /** A parameter type that is trusted host authentication context rather than an envelope. */
  readonly hostCallerType?: string;
  /** Further parameters that receive caller-owned envelopes, as `functionName#index`. */
  readonly extraEnvelopeParameters?: readonly string[];
}

const PRIMITIVE_FLAGS =
  ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.EnumLike |
  ts.TypeFlags.ESSymbolLike | ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Never;

const constituents = (type: ts.Type): readonly ts.Type[] => (type.isUnion() ? type.types : [type]);
const nonNullish = (type: ts.Type): readonly ts.Type[] =>
  constituents(type).filter((part) => (part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void)) === 0);

export function analyseAccesses(zone: Zone, options: AccessOptions = {}): Site[] {
  const { checker, program } = zone;
  const publicClass = options.publicClass ?? "ExecutionCoordinator";
  const hostCallerType = options.hostCallerType ?? "AuthenticatedCaller";
  const sites: Site[] = [];
  const report = (kind: AccessKind, mode: AccessMode, node: ts.Node, text = spelling(node)): void => {
    sites.push({ file: basename(node.getSourceFile().fileName), kind, mode, text, line: lineOf(node), node });
  };

  const isLibDeclaration = (declaration: ts.Declaration): boolean => {
    const source = declaration.getSourceFile();
    return program.isSourceFileDefaultLibrary(source) || program.isSourceFileFromExternalLibrary(source) || /[\\/]node_modules[\\/]/.test(source.fileName);
  };
  const isPrimitive = (type: ts.Type): boolean =>
    constituents(type).every((part) => {
      if ((part.flags & PRIMITIVE_FLAGS) !== 0) return true;
      if ((part.flags & ts.TypeFlags.TypeParameter) !== 0) {
        const constraint = checker.getBaseConstraintOfType(part);
        return constraint !== undefined && constraint !== part && isPrimitive(constraint);
      }
      return false;
    });
  const isListOrString = (type: ts.Type): boolean => {
    const parts = nonNullish(type);
    return parts.length > 0 && parts.every((part) => checker.isArrayLikeType(part) || (part.flags & ts.TypeFlags.StringLike) !== 0);
  };
  /** No member information: members read from it exist only because an assertion says so. */
  const hasNoMembers = (type: ts.Type): boolean =>
    nonNullish(type).every(
      (part) =>
        (part.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.NonPrimitive | ts.TypeFlags.TypeParameter)) !== 0 ||
        ((part.flags & ts.TypeFlags.Object) !== 0 && !checker.isArrayLikeType(part) && checker.getPropertiesOfType(part).length === 0),
    );
  const hasNamedMembers = (type: ts.Type): boolean =>
    nonNullish(type).some((part) => (part.flags & ts.TypeFlags.Object) !== 0 && !checker.isArrayLikeType(part) && checker.getPropertiesOfType(part).length > 0);
  /** Members required in `target` that `source` declares optional. */
  const strengthened = (source: ts.Type, target: ts.Type): string[] => {
    const out: string[] = [];
    for (const targetPart of nonNullish(target)) {
      for (const property of checker.getPropertiesOfType(targetPart)) {
        if ((property.flags & ts.SymbolFlags.Optional) !== 0) continue;
        for (const sourcePart of nonNullish(source)) {
          const sourceProperty = checker.getPropertyOfType(sourcePart, property.getName());
          if (sourceProperty !== undefined && (sourceProperty.flags & ts.SymbolFlags.Optional) !== 0) out.push(property.getName());
        }
      }
    }
    return out;
  };

  const modeOf = (access: ts.Node): AccessMode => {
    const used = outermost(access);
    const parent = used.parent;
    if (ts.isBinaryExpression(parent) && parent.left === used && isAssignmentOperator(parent.operatorToken.kind)) return "write";
    if (ts.isDeleteExpression(parent)) return "delete";
    if ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && (parent.operator === K.PlusPlusToken || parent.operator === K.MinusMinusToken)) return "write";
    if (ts.isCallExpression(parent) && parent.expression === used) return "call";
    return "read";
  };

  /** Classifies a resolved named member; `null` means its object owns it by the zone's rules. */
  const classifyMember = (symbol: ts.Symbol | undefined, access: ts.Node, receiver: ts.Type): AccessKind | null => {
    if (symbol === undefined) return "unresolved";
    if ((symbol.flags & ts.SymbolFlags.Optional) !== 0) return "optional";
    const declarations = symbol.declarations ?? [];
    if (declarations.length > 0 && declarations.every(isLibDeclaration) && runsAfterLoad(access)) {
      // `length` is an own property of every array and string.
      if (symbol.getName() === "length" && isListOrString(receiver)) return null;
      return "builtin";
    }
    return null;
  };

  // Caller envelopes: the declared types of the public class's parameters, and their member types.
  const envelopeTypes = new Set<ts.Symbol>();
  const publicSeeds: { fn: Fn; index: number }[] = [];
  const addEnvelopeType = (type: ts.Type, depth: number): void => {
    if (depth > 8) return;
    for (const part of nonNullish(type)) {
      if (checker.isArrayLikeType(part)) {
        for (const argument of checker.getTypeArguments(part as ts.TypeReference)) addEnvelopeType(argument, depth + 1);
        continue;
      }
      if ((part.flags & ts.TypeFlags.Object) === 0) continue;
      const symbol = part.aliasSymbol ?? part.getSymbol();
      if (symbol === undefined || (symbol.declarations ?? []).every(isLibDeclaration) || envelopeTypes.has(symbol)) continue;
      envelopeTypes.add(symbol);
      for (const property of checker.getPropertiesOfType(part)) addEnvelopeType(checker.getTypeOfSymbol(property), depth + 1);
    }
  };
  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (ts.isClassDeclaration(node) && node.name?.text === publicClass) {
        for (const member of node.members) {
          if (!ts.isMethodDeclaration(member) || member.body === undefined || ts.isPrivateIdentifier(member.name)) continue;
          if ((ts.getCombinedModifierFlags(member) & (ts.ModifierFlags.Private | ts.ModifierFlags.Static)) !== 0) continue;
          member.parameters.forEach((parameter, index) => {
            const type = checker.getTypeAtLocation(parameter);
            if ((type.aliasSymbol ?? type.getSymbol())?.getName() === hostCallerType) return;
            publicSeeds.push({ fn: member, index });
            addEnvelopeType(type, 0);
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  const extraSeeds = new Set(options.extraEnvelopeParameters ?? []);
  if (extraSeeds.size > 0) {
    for (const source of sourcesOf(zone)) {
      const visit = (node: ts.Node): void => {
        if (isFn(node)) {
          const name = fnName(node);
          node.parameters.forEach((_parameter, index) => {
            if (name !== undefined && extraSeeds.has(`${name}#${index}`)) publicSeeds.push({ fn: node, index });
          });
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  }
  const isEnvelopeTyped = (type: ts.Type): boolean =>
    nonNullish(type).some((part) => {
      const symbol = part.aliasSymbol ?? part.getSymbol();
      return symbol !== undefined && envelopeTypes.has(symbol);
    });

  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (isTypeLevel(node)) return;
      // Operator tokens are checked on their expression; other tokens are ordinary nodes here.
      if (node.parent !== undefined && ts.isBinaryExpression(node.parent) && node.parent.operatorToken === node) return;

      if (!PERMITTED_KINDS.has(node.kind)) report("syntax", "form", node, `${K[node.kind]}: ${spelling(node).slice(0, 80)}`);
      if (ts.isBinaryExpression(node)) {
        if (!PERMITTED_BINARY.has(node.operatorToken.kind)) report("syntax", "form", node, `operator ${K[node.operatorToken.kind]}: ${spelling(node).slice(0, 80)}`);
        if (isAssignmentOperator(node.operatorToken.kind)) {
          const target = strip(node.left);
          if (!ts.isIdentifier(target) && !ts.isPropertyAccessExpression(target) && !ts.isElementAccessExpression(target)) {
            report("syntax", "form", node, `assignment target ${K[target.kind]}: ${spelling(node).slice(0, 80)}`);
          }
        }
        if (COERCING_BINARY.has(node.operatorToken.kind)) {
          for (const operand of [node.left, node.right]) {
            if (!isPrimitive(checker.getTypeAtLocation(operand))) report("coercion", "read", operand);
          }
        }
      }
      if (ts.isPrefixUnaryExpression(node)) {
        if (!PERMITTED_PREFIX.has(node.operator)) report("syntax", "form", node, `operator ${K[node.operator]}: ${spelling(node)}`);
        if (node.operator === K.MinusToken && !isPrimitive(checker.getTypeAtLocation(node.operand))) report("coercion", "read", node.operand);
      }
      if (ts.isTemplateSpan(node) && !isPrimitive(checker.getTypeAtLocation(node.expression))) report("coercion", "read", node.expression);
      if (node.kind === K.SuperKeyword && !(ts.isCallExpression(node.parent) && node.parent.expression === node)) {
        report("syntax", "form", node.parent, `super member access: ${spelling(node.parent)}`);
      }
      if (ts.isDeleteExpression(node)) {
        const target = strip(node.expression);
        if (!ts.isPropertyAccessExpression(target) && !ts.isElementAccessExpression(target)) report("syntax", "form", node, `delete of ${K[target.kind]}`);
      }
      if (isFn(node) && node.asteriskToken !== undefined) report("syntax", "form", node, `generator: ${spelling(node).slice(0, 60)}`);
      if (ts.isIdentifier(node) && node.text === "arguments") report("syntax", "form", node, "arguments object");

      if (ts.isPropertyAccessExpression(node) && !ts.isPrivateIdentifier(node.name)) {
        const receiver = checker.getTypeAtLocation(node.expression);
        const kind = classifyMember(checker.getSymbolAtLocation(node.name), node, receiver);
        if (kind !== null) report(kind, modeOf(node), node);
        if (isEnvelopeTyped(receiver)) report("envelope", modeOf(node), node);
      }
      if (ts.isElementAccessExpression(node)) {
        const key = node.argumentExpression;
        const receiver = checker.getTypeAtLocation(node.expression);
        if (ts.isStringLiteralLike(key) || ts.isNumericLiteral(key)) {
          const tuple = nonNullish(receiver).every((part) => checker.isTupleType(part));
          if (tuple && ts.isNumericLiteral(key)) {
            const kind = classifyMember(checker.getPropertyOfType(receiver, key.text), node, receiver);
            if (kind !== null) report(kind, modeOf(node), node);
          } else if (isListOrString(receiver)) {
            report("index", modeOf(node), node);
          } else {
            const kind = classifyMember(checker.getSymbolAtLocation(key) ?? checker.getPropertyOfType(receiver, key.text), node, receiver);
            if (kind !== null) report(kind, modeOf(node), node);
          }
        } else {
          report(isListOrString(receiver) ? "index" : "dynamic", modeOf(node), node);
          if (!isPrimitive(checker.getTypeAtLocation(key))) report("coercion", "read", key);
        }
        if (isEnvelopeTyped(receiver)) report("envelope", modeOf(node), node);
      }
      if (ts.isSpreadAssignment(node)) {
        report("spread", "read", node);
        if (isEnvelopeTyped(checker.getTypeAtLocation(node.expression))) report("envelope", "read", node);
      }
      if ((ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) && !(ts.isTypeReferenceNode(node.type) && node.type.typeName.getText() === "const")) {
        const sourceType = checker.getTypeAtLocation(node.expression);
        const targetType = checker.getTypeFromTypeNode(node.type);
        if (strengthened(sourceType, targetType).length > 0) report("assertion", "strengthen", node);
        else if (hasNoMembers(sourceType) && hasNamedMembers(targetType)) report("assertion", "introduce", node);
      }
      if (isFn(node) && node.type !== undefined && ts.isTypePredicateNode(node.type) && node.type.type !== undefined) {
        const target = checker.getTypeFromTypeNode(node.type.type);
        const predicate = node.type;
        const parameter = node.parameters.find((candidate) => candidate.name.getText() === predicate.parameterName.getText());
        const sourceType = parameter === undefined ? undefined : checker.getTypeAtLocation(parameter);
        if (sourceType === undefined || (hasNoMembers(sourceType) && hasNamedMembers(target)) || strengthened(sourceType, target).length > 0) {
          report("predicate", "introduce", predicate);
        }
      }
      if (ts.isIdentifier(node) && runsAfterLoad(node) && isValueReference(node)) {
        // An import is an immutable module binding, not ambient state; what calling it does is the
        // effect analysis's question (the serializer dependency is an inventoried foreign call).
        const symbol = ts.isShorthandPropertyAssignment(node.parent) ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
        const declarations = symbol === undefined || (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? [] : (symbol.declarations ?? []);
        // `NaN` and `Infinity` are non-writable, non-configurable properties of the global object.
        if (declarations.length > 0 && declarations.every(isLibDeclaration) && node.text !== "NaN" && node.text !== "Infinity") report("global", "read", node);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  // Caller envelopes: a public parameter may be compared, tested, or handed to a call; nothing else.
  const seen = new Set<string>();
  const queue = [...publicSeeds];
  const functionOf = (fn: Fn, index: number): string => `${fn.getSourceFile().fileName}:${fn.getStart()}:${index}`;
  while (queue.length > 0) {
    const { fn, index } = queue.shift()!;
    const key = functionOf(fn, index);
    if (seen.has(key)) continue;
    seen.add(key);
    const parameter = fn.parameters[index];
    if (parameter === undefined || !ts.isIdentifier(parameter.name)) continue;
    const symbol = checker.getSymbolAtLocation(parameter.name);
    if (symbol === undefined || fn.body === undefined) continue;
    const references: ts.Identifier[] = [];
    const collect = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && node !== parameter.name && checker.getSymbolAtLocation(node) === symbol) references.push(node);
      ts.forEachChild(node, collect);
    };
    collect(fn.body);
    for (const reference of references) {
      const used = outermost(reference);
      const parent = used.parent;
      if (ts.isBinaryExpression(parent) && (parent.operatorToken.kind === K.EqualsEqualsEqualsToken || parent.operatorToken.kind === K.ExclamationEqualsEqualsToken)) continue;
      if (ts.isTypeOfExpression(parent)) continue;
      if (ts.isPrefixUnaryExpression(parent) && parent.operator === K.ExclamationToken) continue;
      const passed = passedTo(checker, used);
      if (passed !== undefined) {
        if (passed.kind === "zone") queue.push({ fn: passed.fn, index: passed.index });
        else if (passed.kind === "primordial" && ENVELOPE_SAFE_PRIMORDIALS.has(`${passed.name}#${passed.position}`)) continue;
        else report("envelope", "escape", used, `${spelling(used.parent).slice(0, 80)}`);
        continue;
      }
      if ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === used) {
        report("envelope", modeOf(parent), parent);
        continue;
      }
      report("envelope", "escape", used, spelling(parent).slice(0, 80));
    }
  }
  return sites;
}

/** Whether an identifier is read as a value here, rather than naming a member, a declaration or an import. */
const isValueReference = (node: ts.Identifier): boolean => {
  const parent = node.parent;
  if ((ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === node) return false;
  if ((ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isFunctionDeclaration(parent) || ts.isClassDeclaration(parent) || ts.isFunctionExpression(parent)) && parent.name === node) return false;
  if (ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent) || ts.isImportClause(parent)) return false;
  if (ts.isBreakOrContinueStatement(parent) || ts.isLabeledStatement(parent)) return false;
  return true;
};

/**
 * Primordials that may receive a caller-owned value at the given position without reading a member of
 * it or converting it: own-state reports, identity comparison and keyed lookups by SameValueZero.
 * `#this` is a `Reflect.apply` receiver.
 */
const ENVELOPE_SAFE_PRIMORDIALS: ReadonlySet<string> = new Set([
  "Object.getOwnPropertyDescriptor#0",
  "Object.getPrototypeOf#0",
  "Array.isArray#0",
  "Object.is#0",
  "Object.is#1",
  "Map.prototype.get#0",
  "Set.prototype.has#0",
  "Number.isInteger#0",
  "Number.isSafeInteger#0",
  "Number.isFinite#0",
  "Object.keys#0",
  "Object.getOwnPropertyNames#0",
  "Object.getOwnPropertySymbols#0",
  "Reflect.ownKeys#0",
  "Object.prototype.hasOwnProperty#this",
]);

// -- Callee resolution (shared by the envelope rule and the effect analysis) ------

export type Callee =
  | { readonly kind: "zone"; readonly fn: Fn; readonly receiver: ts.Expression | undefined; readonly args: readonly ts.Expression[] }
  | { readonly kind: "primordial"; readonly name: string; readonly receiver: ts.Expression | undefined; readonly args: readonly ts.Expression[] }
  | { readonly kind: "parameter"; readonly index: number; readonly args: readonly ts.Expression[] }
  | { readonly kind: "unknown"; readonly args: readonly ts.Expression[] };

/** The declaration a value expression names, following import aliases and `const` bindings to functions. */
const valueDeclaration = (checker: ts.TypeChecker, expression: ts.Expression): ts.Declaration | undefined => {
  const target = strip(expression);
  let symbol = ts.isPropertyAccessExpression(target) ? checker.getSymbolAtLocation(target.name) : checker.getSymbolAtLocation(target);
  if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0) symbol = checker.getAliasedSymbol(symbol);
  return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
};

/** The load-time global expression a module-level `const Primordial… = <expr>` captured, normalized. */
const primordialName = (checker: ts.TypeChecker, declaration: ts.Declaration | undefined, seen = new Set<ts.Declaration>()): string | undefined => {
  if (declaration !== undefined && seen.has(declaration)) return undefined;
  if (declaration !== undefined) seen.add(declaration);
  if (declaration === undefined || !ts.isVariableDeclaration(declaration) || declaration.initializer === undefined) return undefined;
  if (!ts.isSourceFile(declaration.parent.parent.parent)) return undefined;
  if ((declaration.parent.flags & ts.NodeFlags.Const) === 0) return undefined;
  const text = strip(declaration.initializer).getText().replace(/\s+/g, "");
  const initializer = strip(declaration.initializer);
  if (ts.isIdentifier(initializer)) {
    const alias = valueDeclaration(checker, initializer);
    if (alias !== declaration && alias !== undefined && ts.isVariableDeclaration(alias) && alias.initializer !== undefined && !alias.getSourceFile().isDeclarationFile) return primordialName(checker, alias, seen);
  }
  // Native typed-array slot getters captured at module initialization, never caller properties.
  const getter = /^Object\.getOwnPropertyDescriptor\(PrimordialTypedArrayPrototype,"(length|buffer)"\)!.get$/.exec(text);
  if (getter !== null && ts.isPropertyAccessExpression(initializer)) {
    const declarationText = declaration.getSourceFile().text;
    if (declarationText.includes("const PrimordialTypedArrayPrototype = Object.getPrototypeOf(Uint8Array.prototype);")) return `%TypedArray%.prototype.${getter[1]}.get`;
  }
  return /^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)*(\[Symbol\.[A-Za-z]+\])?$/.test(text) ? text : undefined;
};

export function resolveCallee(checker: ts.TypeChecker, call: ts.CallExpression | ts.NewExpression): Callee {
  const args = [...(call.arguments ?? [])];
  const callee = strip(call.expression);
  // An immediately invoked function expression is zone code in place.
  if (isFn(callee)) return { kind: "zone", fn: callee, receiver: undefined, args };
  const declaration = valueDeclaration(checker, callee);
  const primordial = primordialName(checker, declaration);
  if (primordial === "Reflect.apply" && ts.isCallExpression(call)) {
    const [fn, receiver, list] = args;
    const applied = list !== undefined && ts.isArrayLiteralExpression(strip(list)) ? [...(strip(list) as ts.ArrayLiteralExpression).elements] : undefined;
    if (fn === undefined || applied === undefined) return { kind: "unknown", args };
    const target = valueDeclaration(checker, fn);
    const name = primordialName(checker, target);
    if (name !== undefined) return { kind: "primordial", name, receiver, args: applied };
    if (target !== undefined && isFn(target)) return { kind: "zone", fn: target, receiver, args: applied };
    if (target !== undefined && ts.isVariableDeclaration(target) && target.initializer !== undefined && isFn(target.initializer)) {
      return { kind: "zone", fn: target.initializer, receiver, args: applied };
    }
    return { kind: "unknown", args: applied };
  }
  if (primordial !== undefined) return { kind: "primordial", name: primordial, receiver: undefined, args };
  // Calling a getter-backed member calls what the getter returned, not the getter.
  if (declaration !== undefined && ts.isGetAccessorDeclaration(declaration)) return { kind: "unknown", args };
  if (declaration !== undefined && isFn(declaration) && declaration.body !== undefined) {
    const receiver = ts.isPropertyAccessExpression(callee) ? callee.expression : undefined;
    return { kind: "zone", fn: declaration, receiver, args };
  }
  if (declaration !== undefined && ts.isVariableDeclaration(declaration) && declaration.initializer !== undefined && isFn(strip(declaration.initializer))) {
    return { kind: "zone", fn: strip(declaration.initializer) as Fn, receiver: undefined, args };
  }
  if (declaration !== undefined && ts.isClassDeclaration(declaration) && ts.isNewExpression(call)) {
    const constructor = declaration.members.find(ts.isConstructorDeclaration);
    if (constructor !== undefined) return { kind: "zone", fn: constructor, receiver: undefined, args };
  }
  if (declaration !== undefined && ts.isParameter(declaration) && isFn(declaration.parent) && ts.isIdentifier(callee)) {
    return { kind: "parameter", index: declaration.parent.parameters.indexOf(declaration), args };
  }
  return { kind: "unknown", args };
}

/** Where `used` is passed as an argument, if anywhere: the callee and its parameter position. */
const passedTo = (
  checker: ts.TypeChecker,
  used: ts.Node,
): { kind: "zone"; fn: Fn; index: number } | { kind: "primordial"; name: string; position: string } | { kind: "other" } | undefined => {
  let holder = used.parent;
  let viaList = false;
  if (ts.isArrayLiteralExpression(holder)) {
    viaList = true;
    holder = outermost(holder).parent;
  }
  if (!ts.isCallExpression(holder) && !ts.isNewExpression(holder)) return undefined;
  const argument = viaList ? outermost(used.parent) : used;
  const position = (holder.arguments ?? ts.factory.createNodeArray()).indexOf(argument as ts.Expression);
  if (position < 0) return undefined;
  const callee = resolveCallee(checker, holder);
  if (callee.kind === "primordial" || callee.kind === "zone") {
    const direct = callee.args.indexOf(used as ts.Expression);
    const isReceiver = callee.receiver !== undefined && outermost(callee.receiver) === used;
    if (callee.kind === "zone") return direct >= 0 ? { kind: "zone", fn: callee.fn, index: direct } : { kind: "other" };
    return { kind: "primordial", name: callee.name, position: isReceiver ? "this" : `${direct}` };
  }
  return { kind: "other" };
};

// -- DEC-9: effects ---------------------------------------------------------------

/**
 * Where an object may come from, relative to the function evaluating an expression. `exact` names a
 * parameter's own object; `parameters` anything reachable from one. Captured bindings are split the same
 * way: `capturedExact` names a binding's own object, `captured` anything reachable from one, so a closure
 * that appends to a list its enclosing function built is, at that function, a change to the fresh list
 * and not to what the list holds (review 01, CR1-R1-CREATION-01). A function's receiver and anything of
 * unknown origin are always taken with everything reachable from them. An empty provenance is a
 * primitive or no object at all.
 */
export interface Provenance {
  readonly fresh: boolean; // created during this call
  readonly exact: ReadonlySet<number>;
  readonly parameters: ReadonlySet<number>;
  readonly self: boolean; // the receiver of a method: for the coordinator, its accepted state
  readonly capturedExact: ReadonlySet<ts.Symbol>; // the own objects of bindings of an enclosing function
  readonly captured: ReadonlySet<ts.Symbol>; // anything reachable from bindings of an enclosing function
  readonly other: boolean; // module or global state, or a value of unknown origin
}

const NONE: Provenance = { fresh: false, exact: new Set(), parameters: new Set(), self: false, capturedExact: new Set(), captured: new Set(), other: false };
const FRESH: Provenance = { ...NONE, fresh: true };
const OTHER: Provenance = { ...NONE, other: true };
const SELF: Provenance = { ...NONE, self: true };

const join = (...parts: readonly Provenance[]): Provenance => ({
  fresh: parts.some((part) => part.fresh),
  exact: new Set(parts.flatMap((part) => [...part.exact])),
  parameters: new Set(parts.flatMap((part) => [...part.parameters])),
  self: parts.some((part) => part.self),
  capturedExact: new Set(parts.flatMap((part) => [...part.capturedExact])),
  captured: new Set(parts.flatMap((part) => [...part.captured])),
  other: parts.some((part) => part.other),
});
const withoutFresh = (value: Provenance): Provenance => ({ ...value, fresh: false });

/** Whether a provenance can reach an object that existed before the call. */
export const isPreExisting = (value: Provenance): boolean =>
  value.exact.size > 0 || value.parameters.size > 0 || value.self || value.capturedExact.size > 0 || value.captured.size > 0 || value.other;

/** Whether a provenance can reach the coordinator's accepted state, or an object of unknown origin. */
export const reachesAcceptedState = (value: Provenance): boolean => value.self || value.capturedExact.size > 0 || value.captured.size > 0 || value.other;

export interface Effects {
  /** Objects this function's own code (and its zone callees) may mutate. */
  mutated: Provenance;
  /** What its return value may reach. */
  returned: Provenance;
  /** Every value it returns is an object it created (or a primitive). */
  returnsFresh: boolean;
  /** May run code outside the zone: a host or Driver callback, a caller accessor or trap, the serializer dependency. */
  foreign: boolean;
  /** Invokes the function passed as these parameters. */
  readonly callsParameters: Set<number>;
}

/**
 * The classified primordials the zone calls. `mutates` names the argument (or `this`, a
 * `Reflect.apply` receiver) whose object the call changes; it changes that object only. `returns`
 * says what the result is: `none` a primitive, `fresh` a new object holding nothing older, `argument`
 * argument 0 itself, `descriptor` a new object holding argument 0's member values, `element` a value
 * stored in the receiver, `receiver` the receiver itself, `other` a shared object. A primordial
 * missing from this table is a report, not an assumption.
 */
type PrimordialReturn = "none" | "fresh" | "argument" | "descriptor" | "element" | "receiver" | "other";
export const PRIMORDIAL_EFFECTS: ReadonlyMap<string, { readonly mutates?: 0 | "this"; readonly returns: PrimordialReturn; readonly callsArgument?: number; readonly foreign?: boolean }> =
  new Map<string, { readonly mutates?: 0 | "this"; readonly returns: PrimordialReturn; readonly callsArgument?: number; readonly foreign?: boolean }>([
    ["Object.freeze", { mutates: 0, returns: "argument" }],
    ["Object.defineProperty", { mutates: 0, returns: "argument" }],
    ["Object.setPrototypeOf", { mutates: 0, returns: "argument" }],
    ["Object.create", { returns: "fresh" }],
    ["Object.getOwnPropertyDescriptor", { returns: "descriptor" }],
    ["Object.getPrototypeOf", { returns: "other" }],
    ["Object.keys", { returns: "fresh" }],
    ["Object.getOwnPropertyNames", { returns: "fresh" }],
    ["Object.getOwnPropertySymbols", { returns: "fresh" }],
    ["Reflect.ownKeys", { returns: "fresh" }],
    ["Object.prototype.hasOwnProperty", { returns: "none" }],
    ["Object.is", { returns: "none" }],
    ["Array.isArray", { returns: "none" }],
    // BINDING-01: native operations on typed views/owned parse data. Caller graphs never reach encode.
    ["Uint8Array", { returns: "fresh" }],
    ["Uint8Array.prototype.set", { mutates: "this", returns: "none" }],
    ["%TypedArray%.prototype.length.get", { returns: "none" }],
    ["%TypedArray%.prototype.buffer.get", { returns: "other" }],
    ["UtilTypes.isUint8Array", { returns: "none" }],
    ["UtilTypes.isSharedArrayBuffer", { returns: "none" }],
    ["Array.prototype.sort", { mutates: "this", returns: "receiver" }],
    ["String.prototype.charAt", { returns: "none" }],
    ["String.fromCharCode", { returns: "none" }],
    ["Number", { returns: "none" }],
    ["Number.prototype.toString", { returns: "none" }],
    ["TextEncoder", { returns: "fresh" }],
    ["TextEncoder.prototype.encode", { returns: "fresh" }],
    ["Number.isInteger", { returns: "none" }],
    ["Number.isSafeInteger", { returns: "none" }],
    ["Number.isFinite", { returns: "none" }],
    ["isNaN", { returns: "none" }],
    ["isFinite", { returns: "none" }],
    ["Buffer.byteLength", { returns: "none" }],
    ["String.prototype.charCodeAt", { returns: "none" }],
    ["String.prototype.slice", { returns: "none" }],
    ["Map.prototype.get", { returns: "element" }],
    ["Map.prototype.set", { mutates: "this", returns: "receiver" }],
    ["Map.prototype.forEach", { returns: "none", callsArgument: 0 }],
    ["Set.prototype.has", { returns: "none" }],
    ["Set.prototype.add", { mutates: "this", returns: "receiver" }],
    ["Set.prototype.delete", { mutates: "this", returns: "none" }],
    // K2.1: the test-admission brand (effect-dispatch.ts).
    ["WeakSet.prototype.has", { returns: "none" }],
    ["WeakSet.prototype.add", { mutates: "this", returns: "receiver" }],
    // `node:util` types predicates and `JSON.isRawJSON`: they read an object's engine kind and return a boolean (K1.1-correction-03).
    ["UtilTypes.isProxy", { returns: "none" }],
    ["UtilTypes.isMap", { returns: "none" }],
    ["UtilTypes.isSet", { returns: "none" }],
    ["UtilTypes.isWeakMap", { returns: "none" }],
    ["UtilTypes.isWeakSet", { returns: "none" }],
    ["UtilTypes.isDate", { returns: "none" }],
    ["UtilTypes.isRegExp", { returns: "none" }],
    ["UtilTypes.isAnyArrayBuffer", { returns: "none" }],
    ["UtilTypes.isArrayBufferView", { returns: "none" }],
    ["UtilTypes.isBoxedPrimitive", { returns: "none" }],
    ["UtilTypes.isNativeError", { returns: "none" }],
    ["UtilTypes.isPromise", { returns: "none" }],
    ["UtilTypes.isGeneratorObject", { returns: "none" }],
    ["UtilTypes.isMapIterator", { returns: "none" }],
    ["UtilTypes.isSetIterator", { returns: "none" }],
    ["UtilTypes.isArgumentsObject", { returns: "none" }],
    ["UtilTypes.isModuleNamespaceObject", { returns: "none" }],
    ["UtilTypes.isExternal", { returns: "none" }],
    ["PrimordialJSONWithRawJSON.isRawJSON", { returns: "none" }],
    ["Map", { returns: "fresh" }],
    ["WeakSet", { returns: "fresh" }],
    ["Set", { returns: "fresh" }],
    ["Array", { returns: "fresh" }],
    ["Error", { returns: "fresh" }],
    ["TypeError", { returns: "fresh" }],
    ["RangeError", { returns: "fresh" }],
  ]);

export interface EffectOptions {
  /** Calls to non-zone code, each classified as foreign by `foreignCallKey`. */
  readonly foreignCalls: ReadonlySet<string>;
  /** Functions whose summary is declared rather than derived, by declared name. */
  readonly overrides?: ReadonlyMap<string, { readonly foreign: boolean; readonly mutates: boolean; readonly callsParameters: readonly number[] }>;
  /** Dynamic reads that may run caller code (accessors, Proxy traps), by `file spelling`. */
  readonly getterReads?: ReadonlySet<string>;
  /** Analyse functions in reverse source order: the result must not depend on it. */
  readonly reverse?: boolean;
}

export interface EffectAnalysis {
  readonly effects: ReadonlyMap<Fn, Effects>;
  /** Calls the analysis could not classify: each one is a report. */
  readonly unclassified: readonly string[];
  /** What one node itself mutates, and whether it runs foreign code, evaluated in `fn`. */
  nodeEffects(node: ts.Node, fn: Fn): { readonly mutated: Provenance; readonly foreign: boolean };
  resolve(call: ts.CallExpression | ts.NewExpression): Callee;
}

/** The name a function is declared under, if any: a declaration, a method, or a `const` holding it. */
export const fnName = (fn: Fn): string | undefined => {
  if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name !== undefined) return fn.name.getText();
  if (ts.isGetAccessorDeclaration(fn)) return `get ${fn.name.getText()}`;
  if (ts.isConstructorDeclaration(fn)) return "constructor";
  const parent = outermost(fn).parent;
  return ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) ? parent.name.text : undefined;
};

/**
 * How a call outside the zone is named in the foreign-call inventory: its owner and its whole
 * spelling, so what is handed to foreign code cannot change without changing the inventory.
 */
export const foreignCallKey = (call: ts.CallExpression | ts.NewExpression): string => `${ownerName(call)} ${spelling(call)}`;

/** Visits the executable nodes of `fn`'s own body, not those of nested functions. */
export const ownNodes = (fn: Fn, visit: (node: ts.Node) => void): void => {
  const walk = (node: ts.Node): void => {
    if (isTypeLevel(node)) return;
    visit(node);
    if (isFn(node)) return;
    ts.forEachChild(node, walk);
  };
  for (const parameter of fn.parameters) if (parameter.initializer !== undefined) walk(parameter.initializer);
  if (fn.body !== undefined) {
    if (ts.isBlock(fn.body)) ts.forEachChild(fn.body, walk);
    else walk(fn.body);
  }
};

/**
 * Operators whose value is one of their operands: `&&`, `||`, `??` and their assignment forms (which
 * assign the right operand only sometimes, so the binding keeps either). Every other binary operator
 * yields a primitive.
 */
const CHOOSING: ReadonlySet<ts.SyntaxKind> = new Set([
  K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken,
  K.AmpersandAmpersandEqualsToken, K.BarBarEqualsToken, K.QuestionQuestionEqualsToken,
]);

const allNodes = (root: ts.Node, visit: (node: ts.Node) => void): void => {
  const walk = (node: ts.Node): void => {
    if (isTypeLevel(node)) return;
    visit(node);
    ts.forEachChild(node, walk);
  };
  ts.forEachChild(root, walk);
};

export function analyseEffects(zone: Zone, options: EffectOptions): EffectAnalysis {
  const { checker } = zone;
  const functions: Fn[] = [];
  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (isFn(node) && node.body !== undefined) functions.push(node);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  if (options.reverse === true) functions.reverse();
  const effects = new Map<Fn, Effects>(functions.map((fn) => [fn, { mutated: NONE, returned: NONE, returnsFresh: true, foreign: false, callsParameters: new Set<number>() }]));
  const unclassified = new Set<string>();
  const callees = new Map<ts.Node, Callee>();
  const resolve = (call: ts.CallExpression | ts.NewExpression): Callee => {
    let found = callees.get(call);
    if (found === undefined) {
      found = resolveCallee(checker, call);
      callees.set(call, found);
    }
    return found;
  };
  const declaringScope = (declaration: ts.Node): Fn | ts.SourceFile => {
    for (let current = declaration.parent; current !== undefined; current = current.parent) {
      if (isFn(current) || ts.isSourceFile(current)) return current;
    }
    return declaration.getSourceFile();
  };
  // Binding provenance is recomputed each fixpoint round. Bindings can depend on each other in a
  // cycle (a record, the exchange read from it, and a call that stores one into the other). A
  // re-entered binding contributes nothing to the inner computation, which is therefore incomplete:
  // only a result whose cycles all close at itself is cached, and the rest are recomputed when asked
  // for directly. (Caching the incomplete inner results made a mutation's target look fresh.)
  let cache = new Map<string, Provenance>();
  const stack: string[] = [];
  let lowestCut = Number.POSITIVE_INFINITY;
  const memo = (key: string, compute: () => Provenance): Provenance => {
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const open = stack.indexOf(key);
    if (open >= 0) {
      lowestCut = Math.min(lowestCut, open);
      return NONE;
    }
    const depth = stack.length;
    stack.push(key);
    const result = compute();
    stack.pop();
    if (lowestCut >= depth) {
      cache.set(key, result);
      if (lowestCut === depth) lowestCut = Number.POSITIVE_INFINITY;
    }
    return result;
  };

  const symbolCache = new Map<ts.Node, ts.Symbol | undefined>();
  const symbolAt = (node: ts.Node): ts.Symbol | undefined => {
    if (!symbolCache.has(node)) symbolCache.set(node, checker.getSymbolAtLocation(node));
    return symbolCache.get(node);
  };

  /** The zone getter a member read runs, if the member is getter-backed. */
  const getterOf = (access: ts.PropertyAccessExpression | ts.ElementAccessExpression): ts.GetAccessorDeclaration | undefined => {
    const name = ts.isPropertyAccessExpression(access) ? access.name : access.argumentExpression;
    const declarations = symbolAt(name)?.declarations ?? [];
    for (const declaration of declarations) {
      if (ts.isGetAccessorDeclaration(declaration) && declaration.body !== undefined && effects.has(declaration)) return declaration;
    }
    return undefined;
  };
  /** Whether a member access is read (not only written to, deleted or called as a method). */
  const isRead = (access: ts.Expression): boolean => {
    const used = outermost(access);
    const parent = used.parent;
    if (ts.isBinaryExpression(parent) && parent.left === used && isAssignmentOperator(parent.operatorToken.kind)) return parent.operatorToken.kind !== K.EqualsToken;
    if (ts.isDeleteExpression(parent)) return false;
    if (ts.isCallExpression(parent) && parent.expression === used) return false;
    return true;
  };
  /** A getter-backed read, as a call of the getter on its receiver. */
  const getterCallee = (access: ts.PropertyAccessExpression | ts.ElementAccessExpression, getter: ts.GetAccessorDeclaration): Extract<Callee, { kind: "zone" }> => ({
    kind: "zone",
    fn: getter,
    receiver: access.expression,
    args: [],
  });

  const rootIdentifierOf = (expression: ts.Expression): ts.Identifier | undefined => {
    let current = strip(expression);
    while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) current = strip(current.expression);
    return ts.isIdentifier(current) ? current : undefined;
  };

  /** The parameter, captured, module or local nature of a binding, with its declaration. */
  const bindingOf = (symbol: ts.Symbol, fn: Fn): { kind: "parameter"; index: number } | { kind: "captured" } | { kind: "other" } | { kind: "local"; declaration: ts.VariableDeclaration } => {
    const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
    if (declaration === undefined) return { kind: "other" };
    if (ts.isParameter(declaration)) {
      if (declaration.parent === fn) return { kind: "parameter", index: fn.parameters.indexOf(declaration) };
      return isFn(declaration.parent) ? { kind: "captured" } : { kind: "other" };
    }
    if (!ts.isVariableDeclaration(declaration)) return { kind: "other" };
    const scope = declaringScope(declaration);
    if (ts.isSourceFile(scope)) return { kind: "other" };
    return scope === fn ? { kind: "local", declaration } : { kind: "captured" };
  };

  /**
   * One scan of a function's body (closures included) per fixpoint round: the values assigned to
   * each binding, and for each binding whose object is written or handed to a mutating call, what
   * that write or call could store into it.
   */
  interface BodyIndex {
    readonly assigned: Map<ts.Symbol, ts.Expression[]>;
    readonly stores: Map<ts.Symbol, { readonly values: readonly ts.Expression[]; readonly other: boolean }[]>;
  }
  let bodyIndexes = new Map<Fn, BodyIndex>();
  const bodyIndex = (fn: Fn): BodyIndex => {
    const cached = bodyIndexes.get(fn);
    if (cached !== undefined) return cached;
    const index: BodyIndex = { assigned: new Map(), stores: new Map() };
    const store = (symbol: ts.Symbol, values: readonly ts.Expression[], other: boolean): void => {
      const list = index.stores.get(symbol) ?? [];
      list.push({ values, other });
      index.stores.set(symbol, list);
    };
    if (fn.body !== undefined) {
      allNodes(fn.body, (node) => {
        if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) {
          const target = strip(node.left);
          if (ts.isIdentifier(target)) {
            const symbol = symbolAt(target);
            if (symbol !== undefined) {
              const list = index.assigned.get(symbol) ?? [];
              list.push(node.operatorToken.kind === K.EqualsToken ? node.right : node);
              index.assigned.set(symbol, list);
            }
          } else {
            const base = rootIdentifierOf(node.left);
            const symbol = base === undefined ? undefined : symbolAt(base);
            if (symbol !== undefined) store(symbol, [node.right], false);
          }
        }
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
          const callee = resolve(node);
          const other = callee.kind === "unknown" || (callee.kind === "zone" && effects.get(callee.fn)?.mutated.other === true);
          // Foreign or unclassified code may store anything into every object it is handed. That is
          // not a Kernel mutation (the ordering rule does not count it), but what those objects reach.
          const handed = callee.kind === "unknown" ? [...callee.args, ...(ts.isCallExpression(node) && ts.isPropertyAccessExpression(strip(node.expression)) ? [(strip(node.expression) as ts.PropertyAccessExpression).expression] : [])] : mutatedArgumentsOf(node);
          for (const argument of handed) {
            const base = rootIdentifierOf(argument);
            const symbol = base === undefined ? undefined : symbolAt(base);
            if (symbol !== undefined) store(symbol, callee.args, other);
          }
        }
      });
    }
    bodyIndexes.set(fn, index);
    return index;
  };

  /** Values assigned to the binding itself, in `fn` or a closure inside it. */
  const assignedValues = (symbol: ts.Symbol, fn: Fn): readonly ts.Expression[] => bodyIndex(fn).assigned.get(symbol) ?? [];

  const bindingIdentity = (symbol: ts.Symbol, fn: Fn): Provenance => {
    const binding = bindingOf(symbol, fn);
    if (binding.kind === "parameter") return { ...NONE, exact: new Set([binding.index]) };
    if (binding.kind === "captured") return { ...NONE, capturedExact: new Set([symbol]) };
    if (binding.kind === "other") return OTHER;
    const { declaration } = binding;
    return memo(`identity:${declaration.getSourceFile().fileName}:${declaration.pos}`, () =>
      join(declaration.initializer === undefined ? NONE : identity(declaration.initializer, fn), ...assignedValues(symbol, fn).map((value) => identity(value, fn))),
    );
  };

  const bindingReach = (symbol: ts.Symbol, fn: Fn): Provenance => {
    const binding = bindingOf(symbol, fn);
    if (binding.kind === "parameter") return { ...NONE, parameters: new Set([binding.index]) };
    if (binding.kind === "captured") return { ...NONE, captured: new Set([symbol]) };
    if (binding.kind === "other") return OTHER;
    const { declaration } = binding;
    return memo(`reach:${declaration.getSourceFile().fileName}:${declaration.pos}`, () => {
      const parts: Provenance[] = [declaration.initializer === undefined ? NONE : reach(declaration.initializer, fn), ...assignedValues(symbol, fn).map((value) => reach(value, fn))];
      // Whatever this function (or a closure in it) stores into the object joins what it reaches.
      for (const stored of bodyIndex(fn).stores.get(symbol) ?? []) {
        for (const value of stored.values) parts.push(reach(value, fn));
        if (stored.other) parts.push(OTHER);
      }
      return join(...parts);
    });
  };

  const symbolOf = (identifier: ts.Identifier): ts.Symbol | undefined =>
    ts.isShorthandPropertyAssignment(identifier.parent) ? checker.getShorthandAssignmentValueSymbol(identifier.parent) : symbolAt(identifier);

  /** What the object an expression evaluates to may itself be. */
  const identity = (expression: ts.Expression, fn: Fn): Provenance => {
    // Provenance follows values, never static types: a Kernel object widened to `unknown` and cast to
    // `string` is still that object, so no type is trusted to say a value holds none.
    const target = strip(expression);
    if (ts.isIdentifier(target)) {
      if (target.text === "undefined") return NONE;
      const symbol = symbolOf(target);
      return symbol === undefined ? OTHER : bindingIdentity(symbol, fn);
    }
    if (target.kind === K.ThisKeyword) return SELF;
    if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
      const getter = getterOf(target);
      if (getter !== undefined) {
        const summary = effects.get(getter);
        if (summary === undefined) return OTHER;
        return summary.returnsFresh ? FRESH : mapInto(summary.returned, getterCallee(target, getter), target, fn);
      }
      return reach(target.expression, fn);
    }
    if (ts.isObjectLiteralExpression(target) || ts.isArrayLiteralExpression(target) || isFn(target)) return FRESH;
    if (ts.isConditionalExpression(target)) return join(identity(target.whenTrue, fn), identity(target.whenFalse, fn));
    if (ts.isBinaryExpression(target)) {
      const operator = target.operatorToken.kind;
      if (CHOOSING.has(operator)) return join(identity(target.left, fn), identity(target.right, fn));
      if (operator === K.EqualsToken) return identity(target.right, fn);
      return NONE;
    }
    if (ts.isCallExpression(target) || ts.isNewExpression(target)) return callResult(target, fn, "identity");
    return literalOrOther(target);
  };

  /** Every object reachable from the value an expression evaluates to. */
  const reach = (expression: ts.Expression, fn: Fn): Provenance => {
    const target = strip(expression);
    if (ts.isIdentifier(target)) {
      if (target.text === "undefined") return NONE;
      const symbol = symbolOf(target);
      return symbol === undefined ? OTHER : bindingReach(symbol, fn);
    }
    if (target.kind === K.ThisKeyword) return SELF;
    if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
      const getter = getterOf(target);
      if (getter !== undefined) {
        const summary = effects.get(getter);
        return summary === undefined ? OTHER : mapInto(summary.returned, getterCallee(target, getter), target, fn);
      }
      return reach(target.expression, fn);
    }
    if (ts.isObjectLiteralExpression(target)) {
      const parts: Provenance[] = [FRESH];
      for (const property of target.properties) {
        if (ts.isPropertyAssignment(property)) parts.push(reach(property.initializer, fn));
        else if (ts.isShorthandPropertyAssignment(property)) parts.push(reach(property.name, fn));
        else if (ts.isSpreadAssignment(property)) parts.push(reach(property.expression, fn));
      }
      return join(...parts);
    }
    if (ts.isArrayLiteralExpression(target)) return join(FRESH, ...target.elements.map((element) => reach(element, fn)));
    if (isFn(target)) return FRESH;
    if (ts.isConditionalExpression(target)) return join(reach(target.whenTrue, fn), reach(target.whenFalse, fn));
    if (ts.isBinaryExpression(target)) {
      const operator = target.operatorToken.kind;
      if (CHOOSING.has(operator)) return join(reach(target.left, fn), reach(target.right, fn));
      if (operator === K.EqualsToken) return reach(target.right, fn);
      return NONE;
    }
    if (ts.isCallExpression(target) || ts.isNewExpression(target)) return callResult(target, fn, "reach");
    return literalOrOther(target);
  };

  const literalOrOther = (target: ts.Expression): Provenance =>
    ts.isStringLiteralLike(target) || ts.isNumericLiteral(target) || ts.isTemplateExpression(target) || ts.isTypeOfExpression(target) || ts.isPrefixUnaryExpression(target) ||
    target.kind === K.NullKeyword || target.kind === K.TrueKeyword || target.kind === K.FalseKeyword
      ? NONE
      : OTHER;

  const callResult = (call: ts.CallExpression | ts.NewExpression, fn: Fn, mode: "identity" | "reach"): Provenance => {
    if (call.expression.kind === K.SuperKeyword) return NONE;
    const callee = resolve(call);
    if (callee.kind === "primordial") {
      const returns = PRIMORDIAL_EFFECTS.get(callee.name)?.returns ?? "other";
      const argument = callee.args[0];
      switch (returns) {
        case "none": return NONE;
        // A built-in constructor may keep what it is given (a Map's entries, an Error's cause).
        case "fresh": return mode === "identity" || !ts.isNewExpression(call) ? FRESH : join(FRESH, ...callee.args.map((value) => reach(value, fn)));
        case "other": return OTHER;
        case "argument": return argument === undefined ? NONE : mode === "identity" ? identity(argument, fn) : reach(argument, fn);
        case "descriptor": return mode === "identity" ? FRESH : join(FRESH, argument === undefined ? NONE : reach(argument, fn));
        case "element": return callee.receiver === undefined ? OTHER : reach(callee.receiver, fn);
        case "receiver": return callee.receiver === undefined ? OTHER : mode === "identity" ? identity(callee.receiver, fn) : reach(callee.receiver, fn);
      }
    }
    if (callee.kind === "zone") {
      const summary = effects.get(callee.fn);
      if (summary === undefined) return OTHER;
      // A constructed object may hold whatever its constructor was given.
      if (ts.isNewExpression(call)) return mode === "identity" ? FRESH : join(FRESH, mapInto(summary.returned, callee, call, fn), ...callee.args.map((argument) => reach(argument, fn)));
      if (mode === "identity" && summary.returnsFresh) return FRESH;
      return mapInto(summary.returned, callee, call, fn);
    }
    return OTHER;
  };

  /** Re-expresses a callee's provenance (in terms of its parameters and receiver) at one call site. */
  const mapInto = (summary: Provenance, callee: Extract<Callee, { kind: "zone" }>, call: ts.Node, fn: Fn): Provenance => {
    const parts: Provenance[] = [];
    if (summary.fresh) parts.push(FRESH);
    for (const index of summary.exact) {
      const argument = callee.args[index];
      if (argument !== undefined) parts.push(identity(argument, fn));
    }
    for (const index of summary.parameters) {
      const argument = callee.args[index];
      if (argument !== undefined) parts.push(reach(argument, fn));
    }
    if (summary.self) parts.push(ts.isNewExpression(call) ? FRESH : callee.receiver === undefined ? OTHER : reach(callee.receiver, fn));
    for (const symbol of summary.capturedExact) parts.push(bindingIdentity(symbol, fn));
    for (const symbol of summary.captured) parts.push(bindingReach(symbol, fn));
    if (summary.other) parts.push(OTHER);
    return join(...parts);
  };

  /** The argument expressions a call's own effects mutate, as the call spells them. */
  const mutatedArgumentsOf = (call: ts.CallExpression | ts.NewExpression): ts.Expression[] => {
    const callee = resolve(call);
    if (callee.kind === "zone") {
      const summary = effects.get(callee.fn);
      if (summary === undefined) return [];
      const indices = new Set([...summary.mutated.exact, ...summary.mutated.parameters]);
      const out = [...indices].map((index) => callee.args[index]).filter((argument): argument is ts.Expression => argument !== undefined);
      if (summary.mutated.self && callee.receiver !== undefined && !ts.isNewExpression(call)) out.push(callee.receiver);
      return out;
    }
    if (callee.kind === "primordial") {
      const entry = PRIMORDIAL_EFFECTS.get(callee.name);
      if (entry?.mutates === "this") return callee.receiver === undefined ? [] : [callee.receiver];
      if (entry?.mutates === 0) return callee.args[0] === undefined ? [] : [callee.args[0]];
    }
    return [];
  };

  /** Folds a function value's summary into a call that invokes it with values the callee chose. */
  const callbackEffects = (value: ts.Expression | undefined, call: ts.CallExpression | ts.NewExpression, fn: Fn): { mutated: Provenance; foreign: boolean } => {
    const target = value === undefined ? undefined : strip(value);
    let called: Fn | undefined;
    if (target !== undefined && isFn(target)) called = target;
    else if (target !== undefined) {
      const declaration = valueDeclaration(checker, target);
      if (declaration !== undefined && isFn(declaration)) called = declaration;
      else if (declaration !== undefined && ts.isVariableDeclaration(declaration) && declaration.initializer !== undefined && isFn(strip(declaration.initializer))) called = strip(declaration.initializer) as Fn;
    }
    if (called === undefined) {
      unclassified.add(`${ownerName(call)}: callback ${value === undefined ? "<missing>" : spelling(value)} passed to ${spelling(call.expression)}`);
      return { mutated: OTHER, foreign: true };
    }
    const summary = effects.get(called);
    if (summary === undefined) return { mutated: NONE, foreign: false };
    const parts: Provenance[] = [];
    // The callback's parameters receive values the callee chose: anything the call's arguments reach.
    if (summary.mutated.exact.size > 0 || summary.mutated.parameters.size > 0) parts.push(...resolve(call).args.map((argument) => reach(argument, fn)));
    if (summary.mutated.self) parts.push(SELF);
    for (const symbol of summary.mutated.capturedExact) parts.push(bindingIdentity(symbol, fn));
    for (const symbol of summary.mutated.captured) parts.push(bindingReach(symbol, fn));
    if (summary.mutated.other) parts.push(OTHER);
    return { mutated: join(...parts), foreign: summary.foreign };
  };

  const callEffects = (call: ts.CallExpression | ts.NewExpression, fn: Fn): { mutated: Provenance; foreign: boolean } => {
    const callee = resolve(call);
    if (callee.kind === "zone") {
      const summary = effects.get(callee.fn);
      if (summary === undefined) return { mutated: OTHER, foreign: true };
      const parts: Provenance[] = [mapInto(withoutFresh(summary.mutated), callee, call, fn)];
      let foreign = summary.foreign;
      for (const index of summary.callsParameters) {
        const nested = callbackEffects(callee.args[index], call, fn);
        parts.push(nested.mutated);
        foreign ||= nested.foreign;
      }
      return { mutated: join(...parts), foreign };
    }
    if (callee.kind === "primordial") {
      const entry = PRIMORDIAL_EFFECTS.get(callee.name);
      if (entry === undefined) {
        unclassified.add(`${ownerName(call)}: primordial ${callee.name}`);
        return { mutated: OTHER, foreign: true };
      }
      const parts: Provenance[] = [];
      if (entry.mutates === "this") parts.push(callee.receiver === undefined ? OTHER : identity(callee.receiver, fn));
      else if (entry.mutates === 0 && callee.args[0] !== undefined) parts.push(identity(callee.args[0], fn));
      let foreign = entry.foreign === true;
      if (entry.callsArgument !== undefined) {
        const nested = callbackEffects(callee.args[entry.callsArgument], call, fn);
        parts.push(nested.mutated);
        foreign ||= nested.foreign;
      }
      return { mutated: join(...parts), foreign };
    }
    if (callee.kind === "parameter") {
      effects.get(fn)?.callsParameters.add(callee.index);
      return { mutated: NONE, foreign: false };
    }
    if (options.foreignCalls.has(foreignCallKey(call))) return { mutated: NONE, foreign: true };
    unclassified.add(foreignCallKey(call));
    return { mutated: OTHER, foreign: true };
  };

  const nodeEffects = (node: ts.Node, fn: Fn): { mutated: Provenance; foreign: boolean } => {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      if (node.expression.kind === K.SuperKeyword) return { mutated: NONE, foreign: false };
      const found = callEffects(node, fn);
      return { mutated: withoutFresh(found.mutated), foreign: found.foreign };
    }
    const write = (target: ts.Expression): Provenance => {
      const stripped = strip(target);
      if (ts.isIdentifier(stripped)) {
        // Writing a binding changes no object; writing a module-level binding changes module state.
        const declaration = checker.getSymbolAtLocation(stripped)?.valueDeclaration;
        return declaration !== undefined && ts.isVariableDeclaration(declaration) && ts.isSourceFile(declaringScope(declaration)) ? OTHER : NONE;
      }
      if (ts.isPropertyAccessExpression(stripped) || ts.isElementAccessExpression(stripped)) return withoutFresh(identity(stripped.expression, fn));
      return OTHER;
    };
    if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) return { mutated: write(node.left), foreign: false };
    if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === K.PlusPlusToken || node.operator === K.MinusMinusToken)) {
      return { mutated: write(node.operand), foreign: false };
    }
    if (ts.isDeleteExpression(node)) return { mutated: write(node.expression), foreign: false };
    if (ts.isElementAccessExpression(node) && options.getterReads?.has(`${basename(node.getSourceFile().fileName)} ${spelling(node)}`) === true) {
      return { mutated: NONE, foreign: true };
    }
    if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && isRead(node)) {
      const getter = getterOf(node);
      if (getter !== undefined) {
        const summary = effects.get(getter);
        if (summary === undefined) return { mutated: OTHER, foreign: true };
        return { mutated: withoutFresh(mapInto(withoutFresh(summary.mutated), getterCallee(node, getter), node, fn)), foreign: summary.foreign };
      }
    }
    return { mutated: NONE, foreign: false };
  };

  const text = (value: Provenance): string =>
    `${value.fresh}/${[...value.exact].sort().join(",")}/${[...value.parameters].sort().join(",")}/${value.self}/${value.capturedExact.size}/${value.captured.size}/${value.other}`;
  const signature = (summary: Effects): string =>
    `${text(summary.mutated)}|${text(summary.returned)}|${summary.returnsFresh}|${summary.foreign}|${[...summary.callsParameters].sort().join(",")}`;

  for (let round = 0; round < 64; round += 1) {
    let changed = false;
    cache = new Map();
    bodyIndexes = new Map();
    for (const fn of functions) {
      const summary = effects.get(fn)!;
      const before = signature(summary);
      const name = fnName(fn);
      const override = name === undefined ? undefined : options.overrides?.get(name);
      if (override !== undefined) {
        summary.foreign = override.foreign;
        summary.mutated = override.mutates ? OTHER : NONE;
        summary.returned = OTHER;
        summary.returnsFresh = false;
        for (const index of override.callsParameters) summary.callsParameters.add(index);
      } else {
        const mutated: Provenance[] = [summary.mutated];
        const returned: Provenance[] = [summary.returned];
        const returns: ts.Expression[] = [];
        ownNodes(fn, (node) => {
          const found = nodeEffects(node, fn);
          mutated.push(found.mutated);
          if (found.foreign) summary.foreign = true;
          if (ts.isReturnStatement(node) && node.expression !== undefined) returns.push(node.expression);
        });
        if (fn.body !== undefined && !ts.isBlock(fn.body)) returns.push(fn.body);
        for (const value of returns) returned.push(reach(value, fn));
        summary.mutated = join(...mutated);
        summary.returned = join(...returned);
        if (returns.some((value) => { const found = identity(value, fn); return isPreExisting(found); })) summary.returnsFresh = false;
      }
      if (signature(summary) !== before) changed = true;
    }
    if (!changed) break;
  }
  // Calls are classified during the fixpoint; a final pass reports each unclassified one once.
  unclassified.clear();
  cache = new Map();
  bodyIndexes = new Map();
  for (const fn of functions) {
    const name = fnName(fn);
    if (name !== undefined && options.overrides?.has(name) === true) continue;
    ownNodes(fn, (node) => void nodeEffects(node, fn));
  }
  return { effects, unclassified: [...unclassified].sort(), nodeEffects, resolve };
}

// -- DEC-9: planners and the state owner's arms ------------------------------------------------
//
// COORD-REFACTOR-01 moved every write of accepted state into `KernelState` (`state.ts`). DEC-9's
// guard follows the writes: a planner (a coordinator method that forms plans) may change nothing before
// it hands its plan to the owner, binds the plan's basis after its last callback, and returns what it
// built before; an owner arm prepares without changing anything and then commits exactly its declared
// statements; and each record field has a fixed set of arms that may write it.

const calleeText = (call: ts.CallExpression): string => call.expression.getText();

/** The checker's name for an expression's type, or of its non-nullable part. */
const typeNameOf = (checker: ts.TypeChecker, expression: ts.Expression): string | undefined => {
  const type = checker.getNonNullableType(checker.getTypeAtLocation(expression));
  return (type.aliasSymbol ?? type.getSymbol())?.getName();
};

/** The owner's class and its readers: a member access on one of these reads accepted state. */
export const STATE_TYPES: ReadonlySet<string> = new Set(["KernelState", "ExecutionReader", "ExchangeReader", "EntryReader"]);

/** Whether `node` is a call of the owner's `apply`. */
export const isApplyCall = (checker: ts.TypeChecker, node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "apply" && typeNameOf(checker, node.expression.expression) === "KernelState";

/** Calls that hand a decision on to another planner, which applies it. */
const DELEGATIONS: ReadonlySet<string> = new Set(["this.#accept", "this.#deliver", "this.#recordAttempt", "this.#recordRefusal"]);

/**
 * The post-commit Driver calls a planner may make after its hand-over, before it returns: delivery,
 * and K1.3's cancellation request (owner choice 01). Each runs after the decision is recorded.
 */
const POST_COMMIT_CALLS: ReadonlySet<string> = new Set(["this.#deliver", "this.#requestCancellation", "this.#invokeAdapter"]);

/**
 * The refusal recorders: `#refusal`, and K1.3's `#refuseLosing`, which records a CX-6 losing proposal's
 * refusal with its index entry. Each forms and applies its own plan and returns the refusal.
 */
const REFUSAL_RECORDERS: ReadonlySet<string> = new Set(["this.#refusal", "this.#refuseLosing"]);

/** Whether `call` is a refusal recorder in exactly `return <recorder>(...)` or `return err(<recorder>(...))`. */
const isRefusalExit = (call: ts.Node): boolean => {
  if (!ts.isCallExpression(call) || !REFUSAL_RECORDERS.has(calleeText(call))) return false;
  const parent = call.parent;
  if (ts.isReturnStatement(parent)) return true;
  return ts.isCallExpression(parent) && calleeText(parent) === "err" && parent.arguments.length === 1 && ts.isReturnStatement(parent.parent);
};

/** The refusal helpers a planner may call before handing its plan over, with the exit test each needs. */
const REFUSAL_HELPERS: ReadonlyMap<string, "null" | "result"> = new Map([
  ["this.#requireControl", "null"],
  ["this.#requireCancel", "null"],
  ["this.#openExchange", "result"],
]);

export function findMethod(zone: Zone, className: string, name: string): ts.MethodDeclaration | undefined {
  let found: ts.MethodDeclaration | undefined;
  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (ts.isClassDeclaration(node) && node.name?.text === className) {
        for (const member of node.members) if (ts.isMethodDeclaration(member) && member.name.getText() === name) found = member;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

export function findConstFunction(zone: Zone, name: string): Fn | undefined {
  let found: Fn | undefined;
  for (const source of sourcesOf(zone)) {
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text === name && declaration.initializer !== undefined && isFn(declaration.initializer)) found = declaration.initializer;
      }
    }
  }
  return found;
}

/**
 * A refusal helper mutates only inside its refusal exits, so a path that continues past its exit test
 * changed nothing. Returns the violations; its non-exit returns must be `null` or `ok(...)`.
 */
export function refusalHelperViolations(analysis: EffectAnalysis, helper: Fn, shape: "null" | "result"): string[] {
  const out: string[] = [];
  const name = fnName(helper) ?? "<helper>";
  ownNodes(helper, (node) => {
    const found = analysis.nodeEffects(node, helper);
    if (isPreExisting(found.mutated) && !isRefusalExit(node)) out.push(`${name} mutates outside a refusal exit: ${spelling(node).slice(0, 80)}`);
    if (ts.isReturnStatement(node)) {
      const expression = node.expression;
      const exit = expression !== undefined && (isRefusalExit(expression) || (ts.isCallExpression(expression) && calleeText(expression) === "err" && expression.arguments.length === 1 && isRefusalExit(expression.arguments[0]!)));
      const plain = shape === "null" ? expression?.kind === K.NullKeyword : expression !== undefined && ts.isCallExpression(expression) && calleeText(expression) === "ok";
      if (!exit && !plain) out.push(`${name} returns neither a refusal exit nor ${shape === "null" ? "null" : "ok(...)"}: ${spelling(node).slice(0, 80)}`);
      if (exit && shape === "null" && !ts.isCallExpression(expression!) ) out.push(`${name}: unexpected exit shape`);
      if (exit && shape === "null" && calleeText(expression as ts.CallExpression) !== "this.#refusal") out.push(`${name}: a null-shaped helper must return the refusal record itself`);
      if (exit && shape === "result" && calleeText(expression as ts.CallExpression) !== "err") out.push(`${name}: a result-shaped helper must return err(this.#refusal(...))`);
    }
  });
  return out;
}

/** Whether the statement after `declaration` is the exit test its refusal helper requires. */
const exitsOnRefusal = (declaration: ts.VariableStatement, shape: "null" | "result"): boolean => {
  const block = declaration.parent;
  if (!ts.isBlock(block)) return false;
  const next = block.statements[block.statements.indexOf(declaration) + 1];
  const [variable] = declaration.declarationList.declarations;
  if (next === undefined || variable === undefined || !ts.isIdentifier(variable.name) || !ts.isIfStatement(next) || next.elseStatement !== undefined) return false;
  const name = variable.name.text;
  const then = next.thenStatement;
  if (!ts.isReturnStatement(then) || then.expression === undefined) return false;
  if (shape === "null") {
    const test = next.expression;
    return (
      ts.isBinaryExpression(test) && test.operatorToken.kind === K.ExclamationEqualsEqualsToken && ts.isIdentifier(test.left) && test.left.text === name && test.right.kind === K.NullKeyword &&
      ts.isCallExpression(then.expression) && calleeText(then.expression) === "err" && then.expression.arguments.length === 1 && then.expression.arguments[0]!.getText() === name
    );
  }
  const test = next.expression;
  return (
    ts.isPrefixUnaryExpression(test) && test.operator === K.ExclamationToken && ts.isPropertyAccessExpression(test.operand) && test.operand.expression.getText() === name && test.operand.name.getText() === "ok" &&
    ts.isIdentifier(then.expression) && then.expression.text === name
  );
};

/**
 * Every `this.#refusal(...)` call that is not a refusal exit, and every refusal-helper call that is not a
 * `const` followed by its exit test: a recorded refusal always ends the request.
 */
export function refusalsWithoutExit(zone: Zone): string[] {
  const out: string[] = [];
  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && REFUSAL_RECORDERS.has(calleeText(node)) && !isRefusalExit(node)) out.push(`${ownerName(node)}: a refusal recorded without exiting: ${spelling(node).slice(0, 80)}`);
      if (ts.isCallExpression(node) && REFUSAL_HELPERS.has(calleeText(node))) {
        const declaration = node.parent;
        const statement = ts.isVariableDeclaration(declaration) && declaration.initializer === node ? declaration.parent.parent : undefined;
        if (statement === undefined || !ts.isVariableStatement(statement) || !exitsOnRefusal(statement, REFUSAL_HELPERS.get(calleeText(node))!)) {
          out.push(`${ownerName(node)}: ${calleeText(node)} is not followed by its exit test`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return out;
}

/**
 * Whether a mutation can reach accepted state or anything of unknown origin: the planner's own state,
 * a module binding, or a binding captured from an enclosing function other than a list or record that
 * function built itself.
 */
const reachesState = (checker: ts.TypeChecker, value: Provenance): boolean => {
  if (value.self || value.other) return true;
  for (const symbol of [...value.capturedExact, ...value.captured]) {
    const declaration = symbol.valueDeclaration;
    const fresh =
      declaration !== undefined && ts.isVariableDeclaration(declaration) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0 && declaration.initializer !== undefined &&
      (ts.isArrayLiteralExpression(strip(declaration.initializer)) || ts.isObjectLiteralExpression(strip(declaration.initializer)));
    if (!fresh) return true;
  }
  void checker;
  return false;
};

/** Whether `node` lies inside a refusal exit (`return err(this.#refusal(…))`), which is its own plan. */
const insideRefusalExit = (node: ts.Node, fn: Fn): boolean => {
  for (let current: ts.Node | undefined = node; current !== undefined && current !== fn; current = current.parent) {
    if (isRefusalExit(current)) return true;
  }
  return false;
};

/**
 * How a planner ends. `suffix`: its plan handed over (`this.#state.apply(<prebuilt plan>)`), then
 * optionally the post-commit delivery (`this.#deliver(...)`), then `return` of a prebuilt local, or the
 * whole decision delegated to another planner (`return ok(this.#accept(...))`, `this.#deliver(...)`).
 * `delivery`: the delivery plan handed over, after which the Driver may run. `final`: the body ends by
 * handing its plan over.
 */
export type PlannerShape = "suffix" | "delivery" | "final";

export interface PlannerCheck {
  readonly violations: readonly string[];
  /** The statements recognised as the hand-over and what follows it, for reporting. */
  readonly suffix: readonly string[];
}

/**
 * Correction DEC-9 for one planner, after COORD-REFACTOR-01.
 *
 * - **Before the hand-over** (the first statement that applies or delegates), no node may change an
 *   object that existed before the call — accepted state, module bindings, anything a getter-backed
 *   read changes — except a refusal exit or a refusal helper in call-then-exit form.
 * - **The hand-over** has the planner's shape, and every value it hands over or returns is a local
 *   built before it.
 * - **The basis.** Every plan literal names its basis as the binding `basis` (or the literal `0` for a
 *   creation plan, which the owner checks against an absent record). That binding is `const basis =
 *   <reader>.version`, made as the first read of accepted state after the planner's last callback, with
 *   no callback after it before the hand-over; or a parameter, which every caller passes its own binding as.
 */
export function checkPlanner(zone: Zone, analysis: EffectAnalysis, fn: Fn, shape: PlannerShape): PlannerCheck {
  const { checker } = zone;
  const name = fnName(fn) ?? "<planner>";
  const violations: string[] = [];
  const body = fn.body;
  if (body === undefined || !ts.isBlock(body)) return { violations: [`${name} has no block body`], suffix: [] };
  const statements = body.statements;
  const appliesOrDelegates = (statement: ts.Statement): boolean => {
    let found = false;
    const visit = (node: ts.Node): void => {
      if (isFn(node) && node !== fn) return;
      if (isApplyCall(checker, node) || (ts.isCallExpression(node) && DELEGATIONS.has(calleeText(node)))) found = true;
      if (!found) ts.forEachChild(node, visit);
    };
    visit(statement);
    return found;
  };
  const handOver = statements.findIndex(appliesOrDelegates);
  if (handOver < 0) return { violations: [`${name}: never hands a plan to the state owner`], suffix: [] };
  const handOverStart = statements[handOver]!.getStart();
  const tail = statements.slice(handOver);

  // The hand-over and what follows it.
  const prebuilt = (identifier: ts.Expression, role: string): void => {
    const target = strip(identifier);
    if (!ts.isIdentifier(target)) {
      violations.push(`${name}: hand-over ${role} ${spelling(identifier).slice(0, 60)} is not a local`);
      return;
    }
    const declaration = zone.checker.getSymbolAtLocation(target)?.valueDeclaration;
    if (declaration === undefined || !ts.isVariableDeclaration(declaration) || enclosingFn(declaration) !== fn || declaration.getStart() >= handOverStart) {
      violations.push(`${name}: hand-over ${role} ${target.text} is not a local built before the hand-over`);
    }
  };
  const isFrozenLiteral = (expression: ts.Expression): boolean =>
    ts.isCallExpression(expression) && calleeText(expression) === "PrimordialObjectFreeze" && expression.arguments.length === 1 && ts.isObjectLiteralExpression(expression.arguments[0]!);
  if (shape === "suffix") {
    let rank = 0; // 0 apply, 1 deliver, 2 return
    for (const statement of tail) {
      if (ts.isExpressionStatement(statement) && isApplyCall(checker, statement.expression) && rank === 0 && statement.expression.arguments.length === 1) {
        prebuilt(statement.expression.arguments[0]!, "plan");
        rank = 1;
        continue;
      }
      if (ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression) && POST_COMMIT_CALLS.has(calleeText(statement.expression)) && rank <= 1) {
        rank = 2;
        continue;
      }
      if (ts.isReturnStatement(statement) && statement.expression !== undefined && statement === tail[tail.length - 1]) {
        const value = statement.expression;
        const delegated = ts.isCallExpression(value) && calleeText(value) === "ok" && value.arguments.length === 1 && ts.isCallExpression(value.arguments[0]!) && calleeText(value.arguments[0] as ts.CallExpression) === "this.#accept";
        if (!delegated) prebuilt(value, "answer");
        if (delegated && rank !== 0) violations.push(`${name}: delegates after handing a plan over`);
        rank = 3;
        continue;
      }
      violations.push(`${name}: statement outside the hand-over → delivery → return suffix: ${spelling(statement).slice(0, 100)}`);
    }
    if (rank !== 3) violations.push(`${name}: does not end by returning a prebuilt local`);
  } else {
    const first = tail[0]!;
    if (!(ts.isExpressionStatement(first) && isApplyCall(checker, first.expression) && first.expression.arguments.length === 1 && isFrozenLiteral(first.expression.arguments[0]!))) {
      violations.push(`${name}: the hand-over is not one applied frozen plan literal: ${spelling(first).slice(0, 100)}`);
    }
    if (shape === "final" && tail.length !== 1) violations.push(`${name}: statements after the final hand-over`);
  }

  // Before the hand-over: refusal helpers in call-then-exit form, and no mutation of anything that
  // existed before the call except inside refusal exits.
  const exits = new Set<ts.Node>();
  ownNodes(fn, (node) => {
    if (node.getStart() >= handOverStart || !ts.isVariableStatement(node)) return;
    const [declaration] = node.declarationList.declarations;
    const initializer = declaration?.initializer;
    if (initializer === undefined || !ts.isCallExpression(initializer)) return;
    const helperShape = REFUSAL_HELPERS.get(calleeText(initializer));
    if (helperShape === undefined) return;
    const callee = analysis.resolve(initializer);
    if (callee.kind !== "zone") {
      violations.push(`${name}: refusal helper ${calleeText(initializer)} does not resolve`);
      return;
    }
    for (const problem of refusalHelperViolations(analysis, callee.fn, helperShape)) violations.push(`${name}: ${problem}`);
    if (!exitsOnRefusal(node, helperShape)) violations.push(`${name}: ${calleeText(initializer)} is not followed by its exit test`);
    else exits.add(initializer);
  });
  const insideExit = (node: ts.Node): boolean => {
    for (let current: ts.Node | undefined = node; current !== undefined && current !== fn; current = current.parent) {
      if (isRefusalExit(current) || exits.has(current)) return true;
    }
    return false;
  };
  // A call that runs caller, host or Driver code (an observation of a caller envelope) is not counted
  // here: what that code does is the caller's; the Kernel's own writes inside it are to lists it built.
  let lastForeign = fn.getStart();
  ownNodes(fn, (node) => {
    if (node.getStart() >= handOverStart) return;
    const found = analysis.nodeEffects(node, fn);
    if (!found.foreign && reachesState(checker, found.mutated) && !insideExit(node)) violations.push(`${name}: mutates before its hand-over: ${spelling(node).slice(0, 100)}`);
    if (found.foreign) lastForeign = Math.max(lastForeign, node.getEnd());
  });

  // The basis.
  const plans: ts.ObjectLiteralExpression[] = [];
  ownNodes(fn, (node) => {
    if (!ts.isObjectLiteralExpression(node)) return;
    const kind = node.properties.find((property) => ts.isPropertyAssignment(property) && property.name.getText() === "kind");
    const basis = node.properties.find((property) => property.name?.getText() === "basis");
    if (kind !== undefined && basis !== undefined) plans.push(node);
  });
  let binding: ts.VariableDeclaration | ts.ParameterDeclaration | undefined;
  for (const plan of plans) {
    const property = plan.properties.find((candidate) => candidate.name?.getText() === "basis")!;
    const kind = (plan.properties.find((candidate) => candidate.name?.getText() === "kind") as ts.PropertyAssignment).initializer.getText();
    const value = ts.isShorthandPropertyAssignment(property) ? property.name : ts.isPropertyAssignment(property) ? property.initializer : undefined;
    if (value !== undefined && kind === '"creation"' && ts.isNumericLiteral(value) && value.text === "0") continue;
    const declaration = value !== undefined && ts.isIdentifier(value) ? (ts.isShorthandPropertyAssignment(property) ? checker.getShorthandAssignmentValueSymbol(property) : checker.getSymbolAtLocation(value))?.valueDeclaration : undefined;
    if (value === undefined || !ts.isIdentifier(value) || value.text !== "basis" || declaration === undefined || (!ts.isVariableDeclaration(declaration) && !ts.isParameter(declaration))) {
      violations.push(`${name}: a plan's basis is not the planner's bound basis: ${spelling(property).slice(0, 80)}`);
      continue;
    }
    binding = declaration;
  }
  if (binding !== undefined && ts.isVariableDeclaration(binding)) {
    const initializer = binding.initializer;
    const isVersionRead = initializer !== undefined && ts.isPropertyAccessExpression(initializer) && initializer.name.text === "version" && STATE_TYPES.has(typeNameOf(checker, initializer.expression) ?? "");
    if (!isVersionRead || (binding.parent.flags & ts.NodeFlags.Const) === 0 || enclosingFn(binding) !== fn) violations.push(`${name}: the basis is not a const binding of a reader's version`);
    const bound = binding.getStart();
    if (bound < lastForeign) violations.push(`${name}: binds its basis before its last callback`);
    ownNodes(fn, (node) => {
      if (node.getStart() > lastForeign && node.getEnd() <= bound && (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && STATE_TYPES.has(typeNameOf(checker, node.expression) ?? "")) {
        if (initializer === undefined || !(node.getStart() >= initializer.getStart() && node.getEnd() <= initializer.getEnd())) {
          violations.push(`${name}: reads accepted state after its last callback and before binding its basis: ${spelling(node).slice(0, 80)}`);
        }
      }
    });
    ownNodes(fn, (node) => {
      if (node.getStart() > bound && node.getStart() < handOverStart && analysis.nodeEffects(node, fn).foreign) {
        violations.push(`${name}: runs code outside the zone after binding its basis: ${spelling(node).slice(0, 100)}`);
      }
    });
  }
  if (binding !== undefined && ts.isParameter(binding)) {
    if (lastForeign > fn.getStart()) violations.push(`${name}: takes its basis as a parameter but runs code outside the zone before its hand-over`);
  }
  return { violations, suffix: tail.map((statement) => spelling(statement).slice(0, 100)) };
}

/** Every call site of `callee` passes, at `index`, a `basis` binding of its caller's own. */
export function basisArgumentViolations(zone: Zone, callee: Fn, index: number): string[] {
  const out: string[] = [];
  const name = fnName(callee) ?? "<callee>";
  let calls = 0;
  for (const source of sourcesOf(zone)) {
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const declaration = valueDeclaration(zone.checker, node.expression);
        if (declaration === callee) {
          calls += 1;
          const argument = node.arguments[index];
          const bound = argument !== undefined && ts.isIdentifier(argument) ? zone.checker.getSymbolAtLocation(argument)?.valueDeclaration : undefined;
          if (argument === undefined || !ts.isIdentifier(argument) || argument.text !== "basis" || bound === undefined || !ts.isVariableDeclaration(bound) || enclosingFn(bound) !== enclosingFn(node)) {
            out.push(`${ownerName(node)}: passes ${name} a basis that is not its own binding`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  if (calls === 0) out.push(`${name} is never called`);
  return out;
}

/** The plan field (or literal) a committed value comes from, following `const` bindings in `fn`. */
const commitSource = (checker: ts.TypeChecker, fn: Fn, plan: string, expression: ts.Expression, depth = 0): string => {
  const target = strip(expression);
  if (depth > 16) return "?";
  if (target.kind === K.NullKeyword) return "null";
  if (ts.isStringLiteral(target) || ts.isNumericLiteral(target)) return target.getText();
  if (ts.isBinaryExpression(target) && target.operatorToken.kind === K.PlusToken && ts.isNumericLiteral(target.right)) return commitSource(checker, fn, plan, target.left, depth + 1);
  if (ts.isPropertyAccessExpression(target)) {
    if (ts.isIdentifier(target.expression) && target.expression.text === plan) return target.name.text;
    // K1.3: a member of the admitted successor is named as itself (design 03 Q4).
    if (ts.isIdentifier(target.expression) && admittedBinding(checker, fn, target.expression) !== undefined) return `next.${target.name.text}`;
    return commitSource(checker, fn, plan, target.expression, depth + 1);
  }
  if (ts.isObjectLiteralExpression(target)) {
    const parts = new Set<string>();
    for (const property of target.properties) {
      const value = ts.isPropertyAssignment(property) ? property.initializer : ts.isShorthandPropertyAssignment(property) ? property.name : undefined;
      if (value !== undefined) parts.add(commitSource(checker, fn, plan, value, depth + 1));
    }
    return `{${[...parts].filter((part) => !part.startsWith('"') && part !== "null" && !/^[0-9]/.test(part) && part !== "[]").sort().join("+")}}`;
  }
  if (ts.isArrayLiteralExpression(target) || ts.isNewExpression(target)) return "[]";
  // K1.3: a value built only when its plan field is present (`field === null ? null : {...}`) comes
  // from that field; the `null` side contributes nothing.
  if (ts.isConditionalExpression(target)) {
    const sides = [...new Set([commitSource(checker, fn, plan, target.whenTrue, depth + 1), commitSource(checker, fn, plan, target.whenFalse, depth + 1)])].filter((side) => side !== "null").sort();
    return sides.length === 1 ? sides[0]! : `(${sides.join("|")})`;
  }
  // A freeze, and creation's admission of its fresh record, return their argument.
  if (ts.isCallExpression(target) && (calleeText(target) === "PrimordialObjectFreeze" || calleeText(target) === "admitCreated") && target.arguments.length === 1) return commitSource(checker, fn, plan, target.arguments[0]!, depth + 1);
  if (ts.isIdentifier(target)) {
    if (target.text === plan) return "plan";
    const declaration = (ts.isShorthandPropertyAssignment(target.parent) ? checker.getShorthandAssignmentValueSymbol(target.parent) : checker.getSymbolAtLocation(target))?.valueDeclaration;
    if (declaration !== undefined && ts.isVariableDeclaration(declaration) && declaration.initializer !== undefined && enclosingFn(declaration) === fn) {
      return commitSource(checker, fn, plan, declaration.initializer, depth + 1);
    }
    // A module-level constant (an import or a top-level `const`) is named as itself.
    const first = checker.getSymbolAtLocation(target)?.declarations?.[0];
    if (first !== undefined && (ts.isImportSpecifier(first) || (ts.isVariableDeclaration(first) && ts.isSourceFile(first.parent.parent.parent)))) return target.text;
    return "state";
  }
  return "state";
};

/**
 * Whether `statement` belongs to an owner arm's prepare phase: a `const` binding, an `if (…) throw`
 * guard, or a loop that only appends to a list the arm created.
 */
const isPrepareStatement = (checker: ts.TypeChecker, arm: Fn, statement: ts.Statement): boolean => {
  const isFreshLocal = (expression: ts.Expression): boolean => {
    const target = strip(expression);
    const declaration = ts.isIdentifier(target) ? checker.getSymbolAtLocation(target)?.valueDeclaration : undefined;
    return declaration !== undefined && ts.isVariableDeclaration(declaration) && enclosingFn(declaration) === arm && declaration.initializer !== undefined && ts.isArrayLiteralExpression(strip(declaration.initializer));
  };
  if (ts.isVariableStatement(statement)) return (statement.declarationList.flags & ts.NodeFlags.Const) !== 0;
  if (ts.isIfStatement(statement) && statement.elseStatement === undefined) {
    const then = ts.isBlock(statement.thenStatement) && statement.thenStatement.statements.length === 1 ? statement.thenStatement.statements[0]! : statement.thenStatement;
    return ts.isThrowStatement(then);
  }
  if (ts.isForStatement(statement)) {
    const inner = ts.isBlock(statement.statement) && statement.statement.statements.length === 1 ? statement.statement.statements[0]! : statement.statement;
    return ts.isExpressionStatement(inner) && ts.isCallExpression(inner.expression) && calleeText(inner.expression) === "appendOwn" && isFreshLocal(inner.expression.arguments[0]!);
  }
  return false;
};

/** The `const` binding in `fn` that `identifier` names, when its initializer is an `admit(…)` call. */
const admittedBinding = (checker: ts.TypeChecker, fn: Fn, identifier: ts.Identifier): ts.VariableDeclaration | undefined => {
  const declaration = checker.getSymbolAtLocation(identifier)?.valueDeclaration;
  if (declaration === undefined || !ts.isVariableDeclaration(declaration) || declaration.initializer === undefined || enclosingFn(declaration) !== fn) return undefined;
  if ((declaration.parent.flags & ts.NodeFlags.Const) === 0) return undefined;
  const initializer = strip(declaration.initializer);
  return ts.isCallExpression(initializer) && calleeText(initializer) === "admit" ? declaration : undefined;
};

/** The field a commit target names: `x.field`, or a private `this.#field`. */
const targetField = (expression: ts.Expression): string | undefined => {
  const target = strip(expression);
  return ts.isPropertyAccessExpression(target) ? target.name.getText() : undefined;
};

export interface ArmCheck {
  readonly violations: readonly string[];
  /** The arm's commit statements, in order, as `<form> <field> ← <source>`. */
  readonly commits: readonly string[];
}

/**
 * One owner arm (`#apply<Kind>`): a **prepare** phase of `const` bindings, `if (…) throw` guards and
 * loops that only fill fresh local lists, none of which changes anything that existed before; then a
 * **commit** phase of nothing but commit statements, which construct nothing:
 *
 * - `x.field = value;` (`write`), and its `if (value !== null)` form (`write?`);
 * - `appendOwn(x.field, value);`, `appendAllOwn(x.field, value);` (`append`), and `if (value !== null)`;
 * - `mapSet(x.field, key, value);` (`insert`);
 * - `for (…) (readAt(list, index) as T).field = value;` (`each`).
 *
 * Each commit is reported as `<form> <field> ← <source>`, where the source is the plan field the value
 * comes from (following `const` bindings and container literals), so the caller can pin each arm's exact
 * commits.
 */
export function checkArm(zone: Zone, analysis: EffectAnalysis, arm: ts.MethodDeclaration): ArmCheck {
  const { checker } = zone;
  const name = arm.name.getText();
  const violations: string[] = [];
  const commits: string[] = [];
  const body = arm.body;
  const plan = arm.parameters[0]?.name.getText();
  if (body === undefined || plan === undefined) return { violations: [`${name}: expected (plan) and a block body`], commits };
  const source = (expression: ts.Expression): string => commitSource(checker, arm, plan, expression);
  const isPrepare = (statement: ts.Statement): boolean => isPrepareStatement(checker, arm, statement);
  /** One commit statement's facts, or `undefined` when it is not one. */
  const commitOf = (statement: ts.Statement): string[] | undefined => {
    if (ts.isExpressionStatement(statement)) {
      const expression = statement.expression;
      if (ts.isBinaryExpression(expression) && expression.operatorToken.kind === K.EqualsToken) {
        const field = targetField(expression.left);
        return field === undefined ? undefined : [`write ${field} ← ${source(expression.right)}`];
      }
      if (ts.isCallExpression(expression)) {
        const callee = calleeText(expression);
        if ((callee === "appendOwn" || callee === "appendAllOwn") && expression.arguments.length === 2) {
          const field = targetField(expression.arguments[0]!);
          return field === undefined ? undefined : [`append ${field} ← ${source(expression.arguments[1]!)}`];
        }
        if (callee === "mapSet" && expression.arguments.length === 3) {
          const field = targetField(expression.arguments[0]!);
          return field === undefined ? undefined : [`insert ${field} ← ${source(expression.arguments[2]!)}`];
        }
      }
      return undefined;
    }
    if (ts.isIfStatement(statement)) {
      const condition = statement.expression;
      if (statement.elseStatement === undefined && ts.isBinaryExpression(condition) && condition.operatorToken.kind === K.ExclamationEqualsEqualsToken && condition.right.kind === K.NullKeyword) {
        const inner = commitOf(statement.thenStatement);
        return inner?.map((fact) => fact.replace(/^(\w+) /, "$1? "));
      }
      return undefined;
    }
    if (ts.isForStatement(statement) && ts.isExpressionStatement(statement.statement)) {
      const expression = statement.statement.expression;
      if (ts.isBinaryExpression(expression) && expression.operatorToken.kind === K.EqualsToken) {
        const target = strip(expression.left);
        const read = ts.isPropertyAccessExpression(target) ? strip(target.expression) : undefined;
        if (read !== undefined && ts.isCallExpression(read) && calleeText(read) === "readAt" && ts.isPropertyAccessExpression(target)) {
          return [`each ${target.name.getText()} ← ${source(expression.right)}`];
        }
      }
    }
    return undefined;
  };
  let committing = false;
  for (const statement of body.statements) {
    if (!committing && isPrepare(statement)) {
      const nodes: ts.Node[] = [];
      allNodes(statement, (node) => void nodes.push(node));
      for (const node of [statement, ...nodes]) {
        if (isPreExisting(analysis.nodeEffects(node, arm).mutated)) violations.push(`${name}: mutates before its commit: ${spelling(node).slice(0, 100)}`);
      }
      continue;
    }
    committing = true;
    const facts = commitOf(statement);
    if (facts === undefined) {
      violations.push(`${name}: statement outside the prepare → commit grammar: ${spelling(statement).slice(0, 100)}`);
      continue;
    }
    commits.push(...facts);
    allNodes(statement, (node) => {
      if (ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node) || ts.isTemplateExpression(node) || ts.isNewExpression(node) || isFn(node)) {
        violations.push(`${name}: the commit constructs ${spelling(node).slice(0, 60)}`);
      }
      if (ts.isCallExpression(node) && !["appendOwn", "appendAllOwn", "mapSet", "readAt", "inputIdKey", "creationRequestIdKey"].includes(calleeText(node))) {
        violations.push(`${name}: the commit calls ${calleeText(node)}`);
      }
    });
  }
  if (!committing) violations.push(`${name}: commits nothing`);
  return { violations, commits };
}

// -- K1.3: the successor rule (design 03 Q4, revised for D03-CHK-01) --------------------------------

/** The successor's scalar components, each committed to the `ExecutionRecord` field of the same name. */
export const SUCCESSOR_SCALARS: readonly string[] = ["state", "registrations", "wait", "readiness", "activation", "cancellation"];

/** The `ExecutionRecord` lists a successor appends to, and the component each takes its one element from. */
const SUCCESSOR_APPENDS: ReadonlyMap<string, string> = new Map([
  ["mailbox", "appended"],
  ["retiredWaits", "retired"],
]);

/** The successor's written-entry lists, and the disposition component each list's loop installs. */
const SUCCESSOR_LOOPS: ReadonlyMap<string, string> = new Map([
  ["acknowledged", "acknowledgment"],
  ["ended", "ending"],
]);

/** The change-literal member each component is built from, where it differs from the component's name. */
const CHANGE_MEMBER: ReadonlyMap<string, string> = new Map([
  ["acknowledged", "acknowledgeAt"],
  ["ended", "endAt"],
]);

export interface SuccessorCheck {
  readonly violations: readonly string[];
  /** The components the change literal changes, which the commit must apply: sorted. */
  readonly changed: readonly string[];
}

/** The declaring interface and name of the member a property access reaches, as `Interface.member`. */
const qualifiedMember = (checker: ts.TypeChecker, target: ts.PropertyAccessExpression): string | undefined => {
  const declaration = checker.getSymbolAtLocation(target.name)?.declarations?.[0];
  const parent = declaration?.parent;
  return parent !== undefined && ts.isInterfaceDeclaration(parent) ? `${parent.name.text}.${target.name.text}` : undefined;
};

/**
 * One successor arm (K1.3): it admits exactly one successor of its own record, and its commit applies
 * exactly that successor.
 *
 * - **Admission.** The prepare phase binds `const next = admit(record, "<kind>", successor(record, {…}))`
 *   once, `record` being the arm's resolved record; the change is an object literal. No other call
 *   builds or admits a successor. The prepare phase precedes every commit statement (`checkArm`), so the
 *   admission precedes the first write.
 * - **Changed components.** A member of the change literal leaves its component alone only in its
 *   no-change form: `record.<field>` for a scalar, `null` for `retired` and `appended`, `NO_POSITIONS`
 *   for a position list. Every other member changes its component, which the commit must then apply.
 * - **Exact commits.** Each governed commit statement takes its value from the matching successor
 *   member, through `const` aliases only: `record.<scalar> = next.<scalar>`, unconditionally;
 *   `if (v !== null) appendOwn(record.<list>, v)` with `v` that very member; and
 *   `for (let i = 0; i < l.length; i += 1) (readAt(l, i) as MailboxEntry).disposition = d`, with `l` and
 *   `d` a list and its disposition. Each changed component is applied exactly once; no unchanged one is.
 */
export function checkSuccessorArm(zone: Zone, arm: ts.MethodDeclaration, kind: string): SuccessorCheck {
  const { checker } = zone;
  const name = arm.name.getText();
  const violations: string[] = [];
  const body = arm.body;
  if (body === undefined) return { violations: [`${name}: expected a block body`], changed: [] };
  const symbolOf = (expression: ts.Expression): ts.Symbol | undefined => {
    const target = strip(expression);
    return ts.isIdentifier(target) ? checker.getSymbolAtLocation(target) : undefined;
  };

  // The admission.
  const admissions: ts.VariableDeclaration[] = [];
  let literal: ts.ObjectLiteralExpression | undefined;
  let record: ts.Symbol | undefined;
  let committing = false;
  const commit: ts.Statement[] = [];
  for (const statement of body.statements) {
    if (!committing && isPrepareStatement(checker, arm, statement)) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        const initializer = declaration.initializer === undefined ? undefined : strip(declaration.initializer);
        if (initializer === undefined || !ts.isCallExpression(initializer) || calleeText(initializer) !== "admit") continue;
        admissions.push(declaration);
        const [owner, label, built] = initializer.arguments;
        const inner = built === undefined ? undefined : strip(built);
        const resolved = owner === undefined ? undefined : checker.getSymbolAtLocation(strip(owner))?.valueDeclaration;
        const resolvedInit = resolved !== undefined && ts.isVariableDeclaration(resolved) && resolved.initializer !== undefined ? strip(resolved.initializer) : undefined;
        const ownRecord = resolvedInit !== undefined && ts.isCallExpression(resolvedInit) && calleeText(resolvedInit) === "this.#resolve";
        const sameRecord = inner !== undefined && ts.isCallExpression(inner) && calleeText(inner) === "successor" && inner.arguments[0] !== undefined && symbolOf(inner.arguments[0]) === symbolOf(owner!);
        const change = inner !== undefined && ts.isCallExpression(inner) && inner.arguments[1] !== undefined ? strip(inner.arguments[1]) : undefined;
        if (!ownRecord || label === undefined || !ts.isStringLiteral(label) || label.text !== kind || !sameRecord || change === undefined || !ts.isObjectLiteralExpression(change)) {
          violations.push(`${name}: does not admit a successor of its own record as "${kind}": ${spelling(initializer).slice(0, 100)}`);
          continue;
        }
        literal = change;
        record = symbolOf(owner!);
      }
      continue;
    }
    committing = true;
    commit.push(statement);
  }
  if (admissions.length !== 1) violations.push(`${name}: admits ${admissions.length === 0 ? "no" : admissions.length} successor${admissions.length === 1 ? "" : "s"}`);
  allNodes(body, (node) => {
    if (ts.isCallExpression(node) && (calleeText(node) === "admit" || calleeText(node) === "successor")) {
      const inAdmission = admissions.some((declaration) => node.pos >= declaration.pos && node.end <= declaration.end);
      if (!inAdmission) violations.push(`${name}: calls ${calleeText(node)} outside its admission`);
    }
  });
  if (literal === undefined || record === undefined) return { violations, changed: [] };
  const admitted = admissions[0]!;

  // The components the change literal changes.
  const changed = new Set<string>();
  for (const property of literal.properties) {
    if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
      violations.push(`${name}: the change literal holds ${spelling(property).slice(0, 60)}`);
      continue;
    }
    const member = property.name.getText();
    const value = strip(ts.isPropertyAssignment(property) ? property.initializer : property.name);
    const component = [...CHANGE_MEMBER].find(([, change]) => change === member)?.[0] ?? member;
    if (SUCCESSOR_SCALARS.includes(member)) {
      const same = ts.isPropertyAccessExpression(value) && value.name.text === member && symbolOf(value.expression) === record;
      if (!same) changed.add(member);
    } else if (member === "retired" || member === "appended") {
      if (value.kind !== K.NullKeyword) changed.add(member);
    } else if (CHANGE_MEMBER.has(component)) {
      if (!(ts.isIdentifier(value) && value.text === "NO_POSITIONS")) changed.add(component);
    }
  }

  // The commit's governed statements.
  const exact = (expression: ts.Expression): string | undefined => {
    let current = strip(expression);
    for (let depth = 0; depth < 16; depth += 1) {
      if (ts.isPropertyAccessExpression(current) && ts.isIdentifier(current.expression) && checker.getSymbolAtLocation(current.expression)?.valueDeclaration === admitted) return current.name.text;
      if (!ts.isIdentifier(current)) return undefined;
      const declaration = checker.getSymbolAtLocation(current)?.valueDeclaration;
      if (declaration === undefined || !ts.isVariableDeclaration(declaration) || declaration.initializer === undefined || enclosingFn(declaration) !== arm || (declaration.parent.flags & ts.NodeFlags.Const) === 0) return undefined;
      current = strip(declaration.initializer);
    }
    return undefined;
  };
  const isRecordField = (target: ts.Expression, fields: readonly string[]): string | undefined => {
    const stripped = strip(target);
    if (!ts.isPropertyAccessExpression(stripped)) return undefined;
    const qualified = qualifiedMember(checker, stripped);
    return qualified !== undefined && qualified.startsWith("ExecutionRecord.") && fields.includes(stripped.name.text) ? stripped.name.text : undefined;
  };
  const applied = new Map<string, number>();
  const apply = (component: string): void => void applied.set(component, (applied.get(component) ?? 0) + 1);
  const appendOf = (statement: ts.Statement): { field: string; value: ts.Expression } | undefined => {
    if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return undefined;
    const call = statement.expression;
    const callee = calleeText(call);
    if ((callee !== "appendOwn" && callee !== "appendAllOwn") || call.arguments.length !== 2) return undefined;
    const field = isRecordField(call.arguments[0]!, [...SUCCESSOR_APPENDS.keys()]);
    return field === undefined ? undefined : { field, value: call.arguments[1]! };
  };
  const scalarOf = (statement: ts.Statement): { field: string; value: ts.Expression } | undefined => {
    if (!ts.isExpressionStatement(statement) || !ts.isBinaryExpression(statement.expression) || statement.expression.operatorToken.kind !== K.EqualsToken) return undefined;
    const field = isRecordField(statement.expression.left, SUCCESSOR_SCALARS);
    return field === undefined ? undefined : { field, value: statement.expression.right };
  };
  for (const statement of commit) {
    const scalar = scalarOf(statement);
    if (scalar !== undefined) {
      if (exact(scalar.value) !== scalar.field) violations.push(`${name}: governed write ${scalar.field} does not commit the successor's ${scalar.field} exactly`);
      apply(scalar.field);
      continue;
    }
    if (ts.isIfStatement(statement)) {
      const guarded = scalarOf(statement.thenStatement);
      if (guarded !== undefined) {
        violations.push(`${name}: governed write ${guarded.field} is conditional`);
        apply(guarded.field);
        continue;
      }
      const append = appendOf(statement.thenStatement);
      if (append !== undefined) {
        const component = SUCCESSOR_APPENDS.get(append.field)!;
        const condition = statement.expression;
        const tests = ts.isBinaryExpression(condition) && condition.operatorToken.kind === K.ExclamationEqualsEqualsToken && condition.right.kind === K.NullKeyword && symbolOf(condition.left) !== undefined && symbolOf(condition.left) === symbolOf(append.value);
        if (!tests) violations.push(`${name}: governed append ${append.field} is conditional on something other than its own value`);
        if (calleeText((statement.thenStatement as ts.ExpressionStatement).expression as ts.CallExpression) !== "appendOwn" || exact(append.value) !== component) violations.push(`${name}: governed append ${append.field} does not commit the successor's ${component} exactly`);
        apply(component);
        continue;
      }
    }
    const bare = appendOf(statement);
    if (bare !== undefined) {
      violations.push(`${name}: governed append ${bare.field} is not guarded by its own value`);
      apply(SUCCESSOR_APPENDS.get(bare.field)!);
      continue;
    }
    if (ts.isForStatement(statement) && ts.isExpressionStatement(statement.statement)) {
      const write = statement.statement.expression;
      if (!ts.isBinaryExpression(write) || write.operatorToken.kind !== K.EqualsToken) continue;
      const target = strip(write.left);
      if (!ts.isPropertyAccessExpression(target) || qualifiedMember(checker, target) !== "MailboxEntry.disposition") continue;
      const read = strip(target.expression);
      const list = ts.isCallExpression(read) && calleeText(read) === "readAt" ? read.arguments[0] : undefined;
      const component = list === undefined ? undefined : exact(list);
      const disposition = component === undefined ? undefined : SUCCESSOR_LOOPS.get(component);
      const initializer = statement.initializer;
      const declared = initializer !== undefined && ts.isVariableDeclarationList(initializer) && initializer.declarations.length === 1 ? initializer.declarations[0]! : undefined;
      const index = declared === undefined ? undefined : checker.getSymbolAtLocation(declared.name);
      const startsAtZero = declared?.initializer !== undefined && ts.isNumericLiteral(declared.initializer) && declared.initializer.text === "0";
      const condition = statement.condition;
      const bounded = condition !== undefined && ts.isBinaryExpression(condition) && condition.operatorToken.kind === K.LessThanToken && symbolOf(condition.left) === index && ts.isPropertyAccessExpression(condition.right) && condition.right.name.text === "length" && list !== undefined && symbolOf(condition.right.expression) === symbolOf(list);
      const step = statement.incrementor;
      const stepsByOne = step !== undefined && ts.isBinaryExpression(step) && step.operatorToken.kind === K.PlusEqualsToken && symbolOf(step.left) === index && ts.isNumericLiteral(step.right) && step.right.text === "1";
      const readsIndex = ts.isCallExpression(read) && read.arguments[1] !== undefined && symbolOf(read.arguments[1]) === index;
      if (disposition === undefined || !startsAtZero || !bounded || !stepsByOne || !readsIndex || exact(write.right) !== disposition) {
        violations.push(`${name}: a disposition loop does not apply the successor's ${component ?? "written entries"} exactly`);
      }
      if (component !== undefined) apply(component);
    }
  }
  for (const component of changed) {
    const count = applied.get(component) ?? 0;
    if (count === 0) violations.push(`${name}: the successor's ${component} is not committed`);
    if (count > 1) violations.push(`${name}: the successor's ${component} is committed ${count} times`);
  }
  for (const component of applied.keys()) if (!changed.has(component)) violations.push(`${name}: commits the successor's ${component}, which its change leaves alone`);
  return { violations, changed: [...changed].sort() };
}

/**
 * Creation's exception to the successor rule (K1.3, D03-CHK-01): it has no old record, so it builds the
 * fresh record whole in its prepare phase, admits it with the post-state predicate alone, and every
 * publication inserts the record that admission returned.
 */
export function checkCreationAdmission(zone: Zone, arm: ts.MethodDeclaration): string[] {
  const { checker } = zone;
  const name = arm.name.getText();
  const out: string[] = [];
  let published = 0;
  allNodes(arm, (node) => {
    if (!ts.isCallExpression(node) || calleeText(node) !== "mapSet" || node.arguments.length !== 3) return;
    published += 1;
    const value = strip(node.arguments[2]!);
    const declaration = ts.isIdentifier(value) ? checker.getSymbolAtLocation(value)?.valueDeclaration : undefined;
    const initializer = declaration !== undefined && ts.isVariableDeclaration(declaration) && declaration.initializer !== undefined ? strip(declaration.initializer) : undefined;
    if (initializer === undefined || !ts.isCallExpression(initializer) || calleeText(initializer) !== "admitCreated") out.push(`${name}: publishes a record its admission did not return: ${spelling(node).slice(0, 80)}`);
  });
  if (published === 0) out.push(`${name}: publishes nothing`);
  return out;
}

/**
 * The functions declared in `file` that write or mutate one of `members`, each named `Interface.member`
 * by the interface that declares the member, in an object that existed before the call. Unlike
 * `stateWriters`, which goes by member name, this tells `ExecutionRecord.activation` (the open-exchange
 * pointer) from `ActivationRecord.activation` (the attempt a takeover replaces).
 */
export function qualifiedWriters(zone: Zone, analysis: EffectAnalysis, members: readonly string[], file: string): Map<string, Set<string>> {
  const { checker } = zone;
  const owners = new Map<string, Set<string>>(members.map((member) => [member, new Set<string>()]));
  const memberOf = (expression: ts.Expression): string | undefined => {
    const target = strip(expression);
    return ts.isPropertyAccessExpression(target) ? qualifiedMember(checker, target) : undefined;
  };
  for (const fn of analysis.effects.keys()) {
    if (basename(fn.getSourceFile().fileName) !== file) continue;
    ownNodes(fn, (node) => {
      if (!isPreExisting(analysis.nodeEffects(node, fn).mutated)) return;
      const found: (string | undefined)[] = [];
      if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) found.push(memberOf(node.left));
      if (ts.isDeleteExpression(node)) found.push(memberOf(node.expression));
      if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === K.PlusPlusToken || node.operator === K.MinusMinusToken)) found.push(memberOf(node.operand));
      if (ts.isCallExpression(node) || ts.isNewExpression(node)) for (const argument of mutatedArguments(analysis, node)) found.push(memberOf(throughAliases(checker, argument)));
      for (const member of found) if (member !== undefined) owners.get(member)?.add(ownerName(node));
    });
  }
  return owners;
}

/**
 * The functions declared in `file` that write or mutate one of `fields` in an object that existed before
 * the call: `writeOwners` for one module, without the writes a function makes to lists it created itself.
 */
export function stateWriters(zone: Zone, analysis: EffectAnalysis, fields: ReadonlyMap<string, string | undefined>, file: string): Map<string, Set<string>> {
  return writeOwners(zone, analysis, fields, (node, fn) => basename(fn.getSourceFile().fileName) === file && isPreExisting(analysis.nodeEffects(node, fn).mutated));
}

/**
 * Every node in `file` that changes accepted state (or anything of unknown origin) other than by handing
 * a plan to the owner: an `apply` call, a delegation to another planner, a refusal exit or refusal helper,
 * or a report's `settle`. The constructor initializes the planner's own fields; a call that runs caller,
 * host or Driver code is the caller's, as in `checkPlanner`.
 */
export function mutationsOutsideHandOver(zone: Zone, analysis: EffectAnalysis, file: string): string[] {
  const out: string[] = [];
  for (const fn of analysis.effects.keys()) {
    if (basename(fn.getSourceFile().fileName) !== file || ts.isConstructorDeclaration(fn)) continue;
    ownNodes(fn, (node) => {
      const found = analysis.nodeEffects(node, fn);
      if (found.foreign || !reachesState(zone.checker, found.mutated) || insideRefusalExit(node, fn)) return;
      if (isApplyCall(zone.checker, node)) return;
      if (OPERATIONAL_MUTATIONS.has(`${ownerName(node)}: ${spelling(node).slice(0, 100)}`)) return;
      if (ts.isCallExpression(node)) {
        const callee = calleeText(node);
        if (DELEGATIONS.has(callee) || REFUSAL_RECORDERS.has(callee) || REFUSAL_HELPERS.has(callee) || callee === "settle" || callee === "reportAttempt") return;
      }
      out.push(`${ownerName(node)}: changes accepted state outside a hand-over: ${spelling(node).slice(0, 100)}`);
    });
  }
  return out;
}

/** Which arguments a call's own effects mutate (a zone callee's summary, or a primordial's entry). */
export function mutatedArguments(analysis: EffectAnalysis, call: ts.CallExpression | ts.NewExpression): ts.Expression[] {
  const callee = analysis.resolve(call);
  if (callee.kind === "zone") {
    const summary = analysis.effects.get(callee.fn);
    if (summary === undefined) return [];
    const indices = new Set([...summary.mutated.exact, ...summary.mutated.parameters]);
    const out = [...indices].map((index) => callee.args[index]).filter((argument): argument is ts.Expression => argument !== undefined);
    if (summary.mutated.self && callee.receiver !== undefined && !ts.isNewExpression(call)) out.push(callee.receiver);
    return out;
  }
  if (callee.kind === "primordial") {
    const entry = PRIMORDIAL_EFFECTS.get(callee.name);
    if (entry?.mutates === "this") return callee.receiver === undefined ? [] : [callee.receiver];
    if (entry?.mutates === 0) return callee.args[0] === undefined ? [] : [callee.args[0]];
  }
  return [];
}

/** Follows `const` aliases back to the expression they were initialized with. */
const throughAliases = (checker: ts.TypeChecker, expression: ts.Expression): ts.Expression => {
  let current = strip(expression);
  for (let depth = 0; depth < 16 && ts.isIdentifier(current); depth += 1) {
    const declaration = checker.getSymbolAtLocation(current)?.valueDeclaration;
    if (declaration === undefined || !ts.isVariableDeclaration(declaration) || declaration.initializer === undefined || (declaration.parent.flags & ts.NodeFlags.Const) === 0) break;
    current = strip(declaration.initializer);
  }
  return current;
};

/**
 * Every function that writes one of `fields` (by name, in any access form, or through a define call
 * naming it) or mutates a list held in one of them (by name after alias resolution, or by the list's
 * element type), keyed by field.
 */
export function writeOwners(
  zone: Zone,
  analysis: EffectAnalysis,
  fields: ReadonlyMap<string, string | undefined>,
  keep: (node: ts.Node, fn: Fn) => boolean = () => true,
): Map<string, Set<string>> {
  const { checker } = zone;
  const owners = new Map<string, Set<string>>([...fields.keys()].map((field) => [field, new Set<string>()]));
  let current: Fn | undefined;
  const note = (field: string, node: ts.Node): void => {
    if (current === undefined || keep(node, current)) owners.get(field)?.add(ownerName(node));
  };
  const fieldOf = (target: ts.Expression): string | undefined => {
    const stripped = strip(target);
    if (ts.isPropertyAccessExpression(stripped) && fields.has(stripped.name.getText())) return stripped.name.getText();
    if (ts.isElementAccessExpression(stripped) && ts.isStringLiteralLike(stripped.argumentExpression) && fields.has(stripped.argumentExpression.text)) return stripped.argumentExpression.text;
    return undefined;
  };
  for (const fn of analysis.effects.keys()) {
    current = fn;
    ownNodes(fn, (node) => {
      if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) {
        const field = fieldOf(node.left);
        if (field !== undefined) note(field, node);
      }
      if (ts.isDeleteExpression(node) || ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === K.PlusPlusToken || node.operator === K.MinusMinusToken))) {
        const field = fieldOf(ts.isDeleteExpression(node) ? node.expression : node.operand);
        if (field !== undefined) note(field, node);
      }
      if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        for (const argument of node.arguments ?? []) if (ts.isStringLiteralLike(strip(argument)) && fields.has((strip(argument) as ts.StringLiteral).text)) note((strip(argument) as ts.StringLiteral).text, node);
        for (const argument of mutatedArguments(analysis, node)) {
          const field = fieldOf(throughAliases(checker, argument));
          if (field !== undefined) note(field, node);
          const type = checker.getTypeAtLocation(argument);
          if (checker.isArrayLikeType(type)) {
            const element = checker.getTypeArguments(type as ts.TypeReference)[0];
            const elementName = element === undefined ? undefined : (element.aliasSymbol ?? element.getSymbol())?.getName();
            for (const [candidate, listElement] of fields) if (listElement !== undefined && listElement === elementName) note(candidate, node);
          }
        }
      }
    });
  }
  return owners;
}

/** Every function's summary as text, keyed by file and position: for comparing two analyses. */
export function summaries(analysis: EffectAnalysis): Map<string, string> {
  const text = (value: Provenance): string =>
    `${value.fresh ? "F" : ""}${[...value.exact].sort().map((index) => `x${index}`).join("")}${[...value.parameters].sort().map((index) => `p${index}`).join("")}${value.self ? "S" : ""}${[...value.capturedExact].map((symbol) => `e:${symbol.getName()}`).sort().join("")}${[...value.captured].map((symbol) => `c:${symbol.getName()}`).sort().join("")}${value.other ? "O" : ""}`;
  const out = new Map<string, string>();
  for (const [fn, summary] of analysis.effects) {
    out.set(`${basename(fn.getSourceFile().fileName)}:${fn.getStart()} ${fnName(fn) ?? "<anonymous>"}`, `mutated=${text(summary.mutated)} returned=${text(summary.returned)} fresh=${summary.returnsFresh} foreign=${summary.foreign} calls=${[...summary.callsParameters].sort().join(",")}`);
  }
  return out;
}
