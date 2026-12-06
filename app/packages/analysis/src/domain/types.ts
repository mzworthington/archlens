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
}
