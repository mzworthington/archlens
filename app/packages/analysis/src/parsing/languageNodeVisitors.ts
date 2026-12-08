import type Parser from 'web-tree-sitter';
import type { ParsedImport } from '../domain/types';

export interface AstExtractionCollectors {
  imports: ParsedImport[];
  reExports: ParsedImport[];
  newExpressions: { className: string }[];
  callExpressions: string[];
  namespaces: string[];
  declaredTypes: string[];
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
  }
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
    case 'record_declaration':
    case 'interface_declaration': {
      const nameNode = node.childForFieldName('name');
      if (nameNode?.text) {
        out.declaredTypes.push(nameNode.text);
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

function visitJavaKotlinNode(node: Parser.SyntaxNode, out: AstExtractionCollectors): void {
  switch (node.type) {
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
  }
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
  '.go': visitGoNode,
  '.rs': visitRustNode,
};

export function resolveLanguageVisitor(ext: string): LanguageAstVisitor | undefined {
  return VISITORS_BY_EXTENSION[ext];
}
