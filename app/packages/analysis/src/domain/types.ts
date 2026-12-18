export interface ParsedImport {
  moduleSpecifier: string;
  /** Imported member/submodule names when available (e.g. Python `from pkg import submod`). */
  importedNames?: string[];
}

export interface ParsedNewExpression {
  className: string;
}

export interface ParsedSourceFile {
  filePath: string;
  relativePath: string;
  baseName: string;
  isTestFile: boolean;
  imports: ParsedImport[];
  /** `export … from '…'` module specifiers (barrel re-exports). */
  reExports?: ParsedImport[];
  newExpressions: ParsedNewExpression[];
  callExpressions: string[];
  namespaces?: string[];
  /** Type names declared in this file (e.g. C# classes, interfaces, structs, records, enums). */
  declaredTypes?: string[];
  /** Interface names declared in this file. */
  declaredInterfaces?: string[];
  /** Base type names from class/interface inheritance or implementation clauses. */
  baseTypes?: string[];
  /** Referenced type/symbol names (e.g. C# parameter types, fields, generics, base types, static access). */
  referencedTypes?: string[];
  /** Extension method names declared in this file (e.g. C# `this` parameter methods). */
  declaredExtensionMethods?: string[];
}
