import path from 'node:path';
import ts from 'typescript';
import { readText, resolveProjectPath } from './fs';

export const createSourceFile = (relativePath: string) => {
  const content = readText(relativePath);
  return ts.createSourceFile(
    relativePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
};

export const walk = (
  node: ts.Node,
  visit: (current: ts.Node, parents: ts.Node[]) => void,
) => {
  const traverse = (current: ts.Node, parents: ts.Node[]) => {
    visit(current, parents);
    current.forEachChild((child) => traverse(child, [...parents, current]));
  };
  traverse(node, []);
};

export const getText = (node: ts.Node, sourceFile: ts.SourceFile) =>
  node.getText(sourceFile);

export const isJsxFieldComponent = (name: string) =>
  [
    'ProFormText',
    'ProFormSelect',
    'ProFormDigit',
    'ProFormDatePicker',
    'ProFormTextArea',
    'ProFormCascader',
    'ProFormRadio.Group',
    'ProFormSwitch',
  ].includes(name);

export const getJsxTagName = (node: ts.JsxOpeningLikeElement) => {
  const tagName = node.tagName;
  if (ts.isPropertyAccessExpression(tagName)) {
    return `${tagName.expression.getText()}.${tagName.name.getText()}`;
  }
  return tagName.getText();
};

export const getAttribute = (node: ts.JsxOpeningLikeElement, name: string) => {
  return node.attributes.properties.find(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) && property.name.getText() === name,
  );
};

export const getStringAttribute = (
  node: ts.JsxOpeningLikeElement,
  name: string,
): string | undefined => {
  const attribute = getAttribute(node, name);
  if (!attribute?.initializer) {
    return undefined;
  }
  if (ts.isStringLiteral(attribute.initializer)) {
    return attribute.initializer.text;
  }
  if (
    ts.isJsxExpression(attribute.initializer) &&
    attribute.initializer.expression &&
    ts.isStringLiteralLike(attribute.initializer.expression)
  ) {
    return attribute.initializer.expression.text;
  }
  return undefined;
};

export const hasRequiredRule = (node: ts.JsxOpeningLikeElement) => {
  const attribute = getAttribute(node, 'rules');
  if (
    !attribute?.initializer ||
    !ts.isJsxExpression(attribute.initializer) ||
    !attribute.initializer.expression
  ) {
    return false;
  }
  return attribute.initializer.expression.getText().includes('required: true');
};

export const getLineNumber = (sourceFile: ts.SourceFile, position: number) => {
  return sourceFile.getLineAndCharacterOfPosition(position).line + 1;
};

export const getAbsolutePath = (relativePath: string) =>
  resolveProjectPath(relativePath);

export const normalizeSlashes = (filePath: string) =>
  filePath.split(path.sep).join('/');
