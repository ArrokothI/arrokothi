/**
 * K2.1, owner choice 01 decision 4 (design 02 § 4, check 3): the exported declaration surface of
 * `@arrokothi/kernel`, as text, so it can be compared with the same surface at base B.
 *
 * Starting from every export of `src/index.ts`, it records each declaration's text, and follows every
 * type it references that is declared under `src/`, transitively. For a class it records the public
 * member signatures (constructor, methods, properties and accessors without a private name), never a
 * body. Whitespace is normalized and comments are excluded, so the result changes exactly when a
 * reachable public declaration changes.
 *
 * Run as a script to print the surface of another checkout, e.g. base B for the snapshot:
 *   node --experimental-strip-types packages/kernel/tests/surface-declarations.ts <checkout>/packages/kernel/src
 */

import { resolve } from "node:path";
import ts from "typescript";

const normalize = (text: string): string => text.replace(/\s+/g, " ").trim();
const printer = ts.createPrinter({ removeComments: true });
/** A node's text without comments, whitespace-normalized. */
const textOf = (node: ts.Node): string => normalize(printer.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile()));

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  allowImportingTsExtensions: true,
  noEmit: true,
  strict: true,
  skipLibCheck: true,
  types: [],
};

export function declarationSurface(sourceRoot: string): Record<string, string> {
  const root = resolve(sourceRoot);
  const index = resolve(root, "index.ts");
  const program = ts.createProgram([index], OPTIONS);
  const checker = program.getTypeChecker();
  const indexFile = program.getSourceFile(index);
  if (indexFile === undefined) throw new Error(`no ${index}`);
  const moduleSymbol = checker.getSymbolAtLocation(indexFile);
  if (moduleSymbol === undefined) throw new Error("index.ts has no module symbol");

  const out: Record<string, string> = {};
  const seen = new Set<ts.Symbol>();
  const queue: ts.Symbol[] = [];
  const inRoot = (node: ts.Node): boolean => resolve(node.getSourceFile().fileName).startsWith(root);
  const enqueue = (symbol: ts.Symbol | undefined): void => {
    if (symbol === undefined) return;
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    if (seen.has(target)) return;
    if (!(target.declarations ?? []).some(inRoot)) return;
    seen.add(target);
    queue.push(target);
  };
  const follow = (node: ts.Node): void => {
    if (ts.isTypeReferenceNode(node)) enqueue(checker.getSymbolAtLocation(node.typeName));
    else if (ts.isExpressionWithTypeArguments(node)) enqueue(checker.getSymbolAtLocation(node.expression));
    else if (ts.isTypeQueryNode(node)) enqueue(checker.getSymbolAtLocation(node.exprName));
    else if (ts.isIndexedAccessTypeNode(node) || ts.isImportTypeNode(node)) {
      // followed through their children
    }
    ts.forEachChild(node, follow);
  };
  const isPublicMember = (member: ts.ClassElement): boolean =>
    !(member.name !== undefined && ts.isPrivateIdentifier(member.name)) &&
    !(ts.getCombinedModifierFlags(member as ts.Declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) &&
    !ts.isClassStaticBlockDeclaration(member) &&
    !ts.isSemicolonClassElement(member);
  const signature = (member: ts.ClassElement): string => {
    if (ts.isConstructorDeclaration(member)) {
      member.parameters.forEach(follow);
      return `constructor(${member.parameters.map((parameter) => textOf(parameter)).join(", ")})`;
    }
    if (ts.isMethodDeclaration(member) || ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
      member.parameters.forEach(follow);
      if (member.type !== undefined) follow(member.type);
      const returned =
        member.type !== undefined
          ? textOf(member.type)
          : checker.typeToString(checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(member)!), undefined, ts.TypeFormatFlags.NoTruncation);
      const kind = ts.isGetAccessorDeclaration(member) ? "get " : ts.isSetAccessorDeclaration(member) ? "set " : "";
      const isStatic = ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static ? "static " : "";
      return `${isStatic}${kind}${member.name.getText()}(${member.parameters.map((parameter) => textOf(parameter)).join(", ")}): ${returned}`;
    }
    if (ts.isPropertyDeclaration(member)) {
      if (member.type !== undefined) follow(member.type);
      const declared = member.type !== undefined ? textOf(member.type) : checker.typeToString(checker.getTypeAtLocation(member), undefined, ts.TypeFormatFlags.NoTruncation);
      return `${normalize(ts.getModifiers(member)?.map((modifier) => modifier.getText()).join(" ") ?? "")} ${member.name.getText()}: ${declared}`.trim();
    }
    return textOf(member);
  };
  const describe = (declaration: ts.Declaration): string => {
    if (ts.isClassDeclaration(declaration)) {
      declaration.heritageClauses?.forEach(follow);
      return `class ${declaration.name?.getText() ?? ""} { ${declaration.members.filter(isPublicMember).map(signature).sort().join("; ")} }`;
    }
    if (ts.isFunctionDeclaration(declaration)) {
      declaration.parameters.forEach(follow);
      if (declaration.type !== undefined) follow(declaration.type);
      return `function ${declaration.name?.getText() ?? ""}(${declaration.parameters.map((parameter) => textOf(parameter)).join(", ")}): ${declaration.type === undefined ? "?" : textOf(declaration.type)}`;
    }
    if (ts.isVariableDeclaration(declaration)) {
      if (declaration.type !== undefined) follow(declaration.type);
      const initializer = declaration.initializer;
      if (initializer !== undefined && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))) {
        initializer.parameters.forEach(follow);
        if (initializer.type !== undefined) follow(initializer.type);
        return `const ${declaration.name.getText()} = (${initializer.parameters.map((parameter) => textOf(parameter)).join(", ")}): ${initializer.type === undefined ? "?" : textOf(initializer.type)}`;
      }
      return `const ${declaration.name.getText()}: ${checker.typeToString(checker.getTypeAtLocation(declaration), undefined, ts.TypeFormatFlags.NoTruncation)}`;
    }
    follow(declaration);
    return textOf(declaration);
  };

  for (const exported of checker.getExportsOfModule(moduleSymbol)) enqueue(exported);
  while (queue.length > 0) {
    const symbol = queue.shift()!;
    const parts = (symbol.declarations ?? []).filter(inRoot).map(describe);
    const file = symbol.declarations?.find(inRoot)?.getSourceFile().fileName ?? "";
    out[`${resolve(file).slice(root.length + 1)}#${symbol.getName()}`] = parts.join(" | ");
  }
  return Object.fromEntries(Object.entries(out).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
}

/** The runtime export names of the package entry, sorted. */
export const runtimeExportNames = (entry: Record<string, unknown>): string[] => Object.keys(entry).sort();

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const target = process.argv[2];
  if (target === undefined) throw new Error("usage: surface-declarations.ts <packages/kernel/src of a checkout>");
  process.stdout.write(`${JSON.stringify(declarationSurface(target), null, 2)}\n`);
}
