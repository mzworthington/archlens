import type Parser from 'web-tree-sitter';
import type { ParsedImport } from '../domain/types';

export interface AstExtractionCollectors {
  imports: ParsedImport[];
  reExports: ParsedImport[];
  newExpressions: { className: string }[];
  callExpressions: string[];
  namespaces: string[];
  declaredTypes: string[];
  declaredInterfaces: string[];
  baseTypes: string[];
  referencedTypes: string[];
  declaredExtensionMethods: string[];
}

export type LanguageAstVisitor = (
  node: Parser.SyntaxNode,
  collectors: AstExtractionCollectors
) => void;

function stripStringQuotes(raw: string): string {
  return raw.replace(/['"`]/g, '');
}

function isCapitalizedIdentifier(text: string): boolean {
  const firstChar = text.charAt(0);
  return firstChar >= 'A' && firstChar <= 'Z';
}

function visitTsJsNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'import_statement': {
      const literalNode = node.childForFieldName('source') || node.descendantsOfType('literal')[0];
      if (literalNode) {
        out.imports.push({ moduleSpecifier: stripStringQuotes(literalNode.text) });
      }
      return;
    }
    case 'export_statement': {
      const literalNode = node.childForFieldName('source') || node.descendantsOfType('string')[0];
      if (literalNode) {
        out.reExports.push({ moduleSpecifier: stripStringQuotes(literalNode.text) });
      }
      return;
    }
    case 'new_expression': {
      const constructorNode = node.childForFieldName('constructor');
      if (constructorNode) {
        out.newExpressions.push({ className: constructorNode.text });
      }
      return;
    }
    case 'call_expression': {
      const fnNode = node.childForFieldName('function');
      if (fnNode) {
        out.callExpressions.push(fnNode.text);
      }
      return;
    }
    case 'interface_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
        out.declaredInterfaces.push(nameNode.text);
      }
      return;
    }
    case 'implements_clause': {
      for (const child of node.namedChildren) {
        const withoutGenerics = child.text.split('<')[0]?.trim() ?? '';
        const simpleName = withoutGenerics.slice(withoutGenerics.lastIndexOf('.') + 1);
        if (simpleName) {
          out.baseTypes.push(simpleName);
        }
      }
      return;
    }
  }
}

const PYTHON_INTERFACE_BASES = new Set(['ABC', 'ABCMeta', 'Protocol']);

function pythonSimpleTypeName(raw: string): string {
  const withoutGenerics = raw.split('[')[0]?.trim() ?? '';
  return withoutGenerics.slice(withoutGenerics.lastIndexOf('.') + 1);
}

function pythonSuperclassSimpleName(child: Parser.SyntaxNode): string | undefined {
  const raw =
    child.type === 'keyword_argument' ? child.childForFieldName('value')?.text : child.text;
  if (!raw) return undefined;
  return pythonSimpleTypeName(raw) || undefined;
}

function visitPythonNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'import_statement': {
      for (const dotted of node.descendantsOfType('dotted_name')) {
        out.imports.push({ moduleSpecifier: dotted.text });
      }
      return;
    }
    case 'import_from_statement': {
      const sourceNode =
        node.childForFieldName('module_name') || node.descendantsOfType('dotted_name')[0];
      if (sourceNode) {
        const importedNames: string[] = [];
        for (const child of node.namedChildren) {
          if (child.id === sourceNode.id) continue;
          if (child.type === 'dotted_name') {
            importedNames.push(child.text);
          } else if (child.type === 'aliased_import') {
            const nameNode = child.childForFieldName('name');
            if (nameNode) importedNames.push(nameNode.text);
          }
        }
        out.imports.push(
          importedNames.length > 0
            ? { moduleSpecifier: sourceNode.text, importedNames }
            : { moduleSpecifier: sourceNode.text }
        );
      }
      return;
    }
    case 'call': {
      const fnNode = node.childForFieldName('function');
      if (!fnNode) return;
      out.callExpressions.push(fnNode.text);
      if (isCapitalizedIdentifier(fnNode.text)) {
        out.newExpressions.push({ className: fnNode.text });
      }
      return;
    }
    case 'class_definition': {
      const nameNode = node.childForFieldName('name');
      const className = nameNode?.text;
      if (className) {
        out.declaredTypes.push(className);
      }
      const superclasses = node.childForFieldName('superclasses');
      if (!superclasses) return;
      const bases: string[] = [];
      for (const child of superclasses.namedChildren) {
        const simpleName = pythonSuperclassSimpleName(child);
        if (simpleName) {
          bases.push(simpleName);
          out.baseTypes.push(simpleName);
        }
      }
      if (className && bases.some(base => PYTHON_INTERFACE_BASES.has(base))) {
        out.declaredInterfaces.push(className);
      }
      return;
    }
  }
}

function addCSharpTypeRef(raw: string | undefined, out: AstExtractionCollectors): void {
  if (!raw) return;
  const withoutGenerics = raw.split('<')[0]?.trim() ?? '';
  if (!withoutGenerics) return;
  out.referencedTypes.push(withoutGenerics);
  const lastDot = withoutGenerics.lastIndexOf('.');
  if (lastDot >= 0 && lastDot + 1 < withoutGenerics.length) {
    out.referencedTypes.push(withoutGenerics.slice(lastDot + 1));
  }
}

function collectCSharpBaseTypes(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  const baseList = node.children.find(child => child.type === 'base_list');
  if (!baseList) return;
  for (let i = 0; i < baseList.childCount; i++) {
    const baseNode = baseList.child(i)!;
    if (
      baseNode.type === 'identifier' ||
      baseNode.type === 'generic_name' ||
      baseNode.type === 'qualified_name' ||
      baseNode.type === 'simple_base_type'
    ) {
      out.newExpressions.push({ className: baseNode.text });
      addCSharpTypeRef(baseNode.text, out);
      const withoutGenerics = baseNode.text.split('<')[0]?.trim() ?? '';
      const simpleName = withoutGenerics.slice(withoutGenerics.lastIndexOf('.') + 1);
      if (simpleName) {
        out.baseTypes.push(simpleName);
      }
    }
  }
}

function visitCSharpNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'using_directive': {
      const nameNode =
        node.childForFieldName('name') ||
        node.descendantsOfType(['qualified_name', 'identifier'])[0];
      if (nameNode) {
        out.imports.push({ moduleSpecifier: nameNode.text });
      }
      return;
    }
    case 'object_creation_expression': {
      const typeNode = node.childForFieldName('type') || node.descendantsOfType('identifier')[0];
      if (typeNode) {
        out.newExpressions.push({ className: typeNode.text });
        addCSharpTypeRef(typeNode.text, out);
      }
      return;
    }
    case 'class_declaration':
    case 'struct_declaration':
    case 'record_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
      }
      collectCSharpBaseTypes(node, out);
      return;
    }
    case 'interface_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
        out.declaredInterfaces.push(nameNode.text);
      }
      collectCSharpBaseTypes(node, out);
      return;
    }
    case 'enum_declaration':
    case 'delegate_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
      }
      return;
    }
    case 'parameter':
    case 'property_declaration':
    case 'variable_declaration':
    case 'cast_expression':
    case 'typeof_expression': {
      const typeNode = node.childForFieldName('type');
      if (typeNode) {
        addCSharpTypeRef(typeNode.text, out);
      }
      return;
    }
    case 'tuple_element': {
      const typeNode =
        node.childForFieldName('type') ||
        node.children.find(
          c => c.type === 'generic_name' || c.type === 'qualified_name' || c.type === 'identifier'
        );
      if (typeNode) {
        addCSharpTypeRef(typeNode.text, out);
      }
      return;
    }
    case 'method_declaration': {
      const returnTypeNode = node.childForFieldName('returns') || node.childForFieldName('type');
      if (returnTypeNode) {
        addCSharpTypeRef(returnTypeNode.text, out);
      }
      const paramsNode = node.childForFieldName('parameters');
      if (paramsNode) {
        const firstParam = paramsNode.namedChildren.find(c => c.type === 'parameter');
        const hasThisModifier = firstParam?.children.some(
          c => c.type === 'parameter_modifier' && c.text === 'this'
        );
        if (hasThisModifier) {
          const methodName = node.childForFieldName('name')?.text;
          if (methodName) {
            out.declaredExtensionMethods.push(methodName);
          }
        }
      }
      return;
    }
    case 'type_argument_list': {
      for (let i = 0; i < node.namedChildCount; i++) {
        const arg = node.namedChild(i);
        if (arg) addCSharpTypeRef(arg.text, out);
      }
      return;
    }
    case 'type_constraint': {
      addCSharpTypeRef(node.text, out);
      return;
    }
    case 'attribute': {
      const nameNode = node.childForFieldName('name');
      if (nameNode) {
        addCSharpTypeRef(nameNode.text, out);
        addCSharpTypeRef(`${nameNode.text}Attribute`, out);
      }
      return;
    }
    case 'member_access_expression': {
      const exprNode = node.childForFieldName('expression');
      if (exprNode && (exprNode.type === 'identifier' || exprNode.type === 'generic_name')) {
        addCSharpTypeRef(exprNode.text, out);
      }
      return;
    }
    case 'invocation_expression': {
      const fnNode = node.child(0);
      if (fnNode) {
        out.callExpressions.push(fnNode.text);
      }
      return;
    }
    case 'namespace_declaration':
    case 'file_scoped_namespace_declaration': {
      const nameNode =
        node.childForFieldName('name') ||
        node.descendantsOfType(['qualified_name', 'identifier'])[0];
      if (nameNode) {
        out.namespaces.push(nameNode.text);
      }
      return;
    }
    case 'ERROR': {
      const matches = node.text.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g);
      if (matches) {
        for (const token of matches) {
          addCSharpTypeRef(token, out);
        }
      }
      return;
    }
  }
}

function javaSimpleTypeName(raw: string): string {
  const withoutGenerics = raw.split('<')[0]?.trim() ?? '';
  if (!withoutGenerics) return '';
  return withoutGenerics.slice(withoutGenerics.lastIndexOf('.') + 1);
}

function recordJavaHeritageClause(clause: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  const chunks =
    clause.namedChildCount > 0
      ? clause.namedChildren.map(child => child.text)
      : [clause.text.replace(/^(extends|implements)\s+/u, '')];
  for (const chunk of chunks) {
    for (const part of chunk.split(',')) {
      const simpleName = javaSimpleTypeName(part);
      if (!simpleName) continue;
      out.baseTypes.push(simpleName);
      out.referencedTypes.push(simpleName);
    }
  }
}

function collectJavaHeritageTypes(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  const seen = new Set<number>();
  const clauses = [
    node.childForFieldName('superclass'),
    node.childForFieldName('interfaces'),
    node.childForFieldName('extends'),
    ...node.namedChildren.filter(
      child =>
        child.type === 'superclass' ||
        child.type === 'super_interfaces' ||
        child.type === 'extends_interfaces'
    ),
  ];
  for (const clause of clauses) {
    if (!clause || seen.has(clause.id)) continue;
    seen.add(clause.id);
    recordJavaHeritageClause(clause, out);
  }
}

function kotlinIdentifierText(node: Parser.SyntaxNode): string | undefined {
  return node.descendantsOfType('identifier')[0]?.text;
}

function recordKotlinClassDeclaration(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  const nameNode = node.children.find(child => child.type === 'type_identifier');
  const name = nameNode?.text;
  if (name) {
    out.declaredTypes.push(name);
    if (node.children.some(child => child.type === 'interface')) {
      out.declaredInterfaces.push(name);
    }
  }
  for (const child of node.children) {
    if (child.type !== 'delegation_specifier') continue;
    const baseName = child.descendantsOfType('type_identifier')[0]?.text;
    if (baseName) {
      out.baseTypes.push(baseName);
    }
  }
}

function visitJavaKotlinNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'package_header': {
      const name = kotlinIdentifierText(node);
      if (name) {
        out.namespaces.push(name);
      }
      return;
    }
    case 'import_header': {
      const name = kotlinIdentifierText(node);
      if (name) {
        out.imports.push({ moduleSpecifier: name });
      }
      return;
    }
    case 'import_declaration': {
      const nameNode = node.descendantsOfType(['scoped_identifier', 'identifier'])[0];
      if (nameNode) {
        out.imports.push({ moduleSpecifier: nameNode.text });
      }
      return;
    }
    case 'object_creation_expression': {
      const typeNode =
        node.childForFieldName('type') ?? node.descendantsOfType('type_identifier')[0];
      if (typeNode) {
        out.newExpressions.push({ className: typeNode.text });
      }
      return;
    }
    case 'method_invocation': {
      const nameNode = node.childForFieldName('name');
      const obj = node.childForFieldName('object');
      const fnText = obj ? `${obj.text}.${nameNode?.text ?? ''}` : (nameNode?.text ?? '');
      if (fnText) {
        out.callExpressions.push(fnText);
      }
      return;
    }
    case 'package_declaration': {
      const nameNode = node.descendantsOfType(['scoped_identifier', 'identifier'])[0];
      if (nameNode) {
        out.namespaces.push(nameNode.text);
      }
      return;
    }
    case 'class_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
        collectJavaHeritageTypes(node, out);
        return;
      }
      recordKotlinClassDeclaration(node, out);
      return;
    }
    case 'interface_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
        out.declaredInterfaces.push(nameNode.text);
      }
      collectJavaHeritageTypes(node, out);
      return;
    }
  }
}

function visitGoNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'import_spec': {
      const pathNode =
        node.childForFieldName('path') ?? node.descendantsOfType('interpreted_string_literal')[0];
      if (pathNode) {
        out.imports.push({ moduleSpecifier: pathNode.text.replace(/"/g, '') });
      }
      return;
    }
    case 'call_expression': {
      const fnNode = node.childForFieldName('function');
      if (!fnNode) return;
      out.callExpressions.push(fnNode.text);
      const leaf = fnNode.text.split('.').pop();
      if (leaf && isCapitalizedIdentifier(leaf)) {
        out.newExpressions.push({ className: fnNode.text });
      }
      return;
    }
    case 'package_clause': {
      const nameNode =
        node.childForFieldName('name') ?? node.descendantsOfType('package_identifier')[0];
      if (nameNode) {
        out.namespaces.push(nameNode.text);
      }
      return;
    }
    case 'type_spec': {
      const nameNode = node.childForFieldName('name');
      const typeNode = node.childForFieldName('type');
      if (!nameNode?.text) return;
      out.declaredTypes.push(nameNode.text);
      if (goTypeIsInterface(typeNode)) {
        out.declaredInterfaces.push(nameNode.text);
      }
      return;
    }
  }
}

function goTypeIsInterface(typeNode: Parser.SyntaxNode | null): boolean {
  if (!typeNode) return false;
  if (typeNode.type === 'interface_type') return true;
  if (typeNode.type === 'type_elem') {
    for (let i = 0; i < typeNode.namedChildCount; i++) {
      if (goTypeIsInterface(typeNode.namedChild(i))) return true;
    }
  }
  return false;
}

function visitRustNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
    case 'mod_item': {
      if (node.childForFieldName('body')) return;
      const nameNode = node.childForFieldName('name');
      if (nameNode) {
        out.imports.push({ moduleSpecifier: `./${nameNode.text}` });
      }
      return;
    }
    case 'use_declaration': {
      const argNode = node.childForFieldName('argument');
      if (!argNode) return;
      const isPublic = node.children.some(child => child.type === 'visibility_modifier');
      if (isPublic) {
        out.reExports.push({ moduleSpecifier: argNode.text });
      } else {
        out.imports.push({ moduleSpecifier: argNode.text });
      }
      return;
    }
    case 'struct_expression': {
      const nameNode = node.childForFieldName('name');
      if (nameNode) {
        out.newExpressions.push({ className: nameNode.text });
      }
      return;
    }
    case 'call_expression': {
      const fnNode = node.childForFieldName('function');
      if (fnNode) {
        out.callExpressions.push(fnNode.text);
      }
      return;
    }
    case 'trait_item': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
        out.declaredInterfaces.push(nameNode.text);
      }
      return;
    }
    case 'impl_item': {
      const traitNode = node.childForFieldName('trait');
      if (!traitNode) return;
      const withoutGenerics = traitNode.text.split('<')[0]?.trim() ?? '';
      const simpleName = withoutGenerics.slice(withoutGenerics.lastIndexOf('::') + 1);
      if (simpleName) {
        out.baseTypes.push(simpleName);
      }
      return;
    }
  }
}

const VISITORS_BY_EXTENSION: Readonly<Record<string, LanguageAstVisitor>> = {
  '.ts': visitTsJsNode,
  '.tsx': visitTsJsNode,
  '.js': visitTsJsNode,
  '.jsx': visitTsJsNode,
  '.py': visitPythonNode,
  '.cs': visitCSharpNode,
  '.java': visitJavaKotlinNode,
  '.kt': visitJavaKotlinNode,
  '.kts': visitJavaKotlinNode,
  '.go': visitGoNode,
  '.rs': visitRustNode,
};

export function resolveLanguageVisitor(ext: string): LanguageAstVisitor | undefined {
  return VISITORS_BY_EXTENSION[ext];
}
