import ts from 'typescript';
import {
  createSourceFile,
  getJsxTagName,
  getStringAttribute,
  hasRequiredRule,
  isJsxFieldComponent,
  walk,
} from '../shared/ts-ast';
import type {
  AuditTargetKind,
  ExtractedField,
  ExtractedTargetData,
  ExtractedTypeField,
} from './types';

interface FileTarget {
  kind: AuditTargetKind;
  relativePath: string;
}

const inferGroup = (fieldName: string, label?: string) => {
  const text = `${fieldName} ${label ?? ''}`;
  if (
    text.includes('inspection') ||
    text.includes('检验') ||
    text.includes('inspectionReport') ||
    text.includes('inspectionCertificate')
  ) {
    return 'inspection';
  }
  if (
    text.includes('inspectMaintenance') ||
    text.includes('检维修') ||
    text.includes('检修')
  ) {
    return 'maintenance';
  }
  return undefined;
};

const extractFieldNamesFromExpression = (text: string) => {
  const matches = text.matchAll(/[A-Za-z_$][\w$]*\??\.([A-Za-z_$][\w$]*)/g);
  return Array.from(new Set(Array.from(matches, (match) => match[1])));
};

const pushField = (
  collection: ExtractedField[],
  field: Omit<ExtractedField, 'sourceFile' | 'sourceKind'>,
  sourceFile: string,
  sourceKind: AuditTargetKind,
) => {
  collection.push({ ...field, sourceFile, sourceKind });
};

const extractJsxFields = (target: FileTarget) => {
  const sourceFile = createSourceFile(target.relativePath);
  const fields: ExtractedField[] = [];
  const conditionStack: string[] = [];

  const getCurrentCondition = () => conditionStack[conditionStack.length - 1];

  const withCondition = (condition: string, fn: () => void) => {
    conditionStack.push(condition);
    fn();
    conditionStack.pop();
  };

  const visitConditional = (node: ts.Node) => {
    if (ts.isConditionalExpression(node)) {
      withCondition(node.condition.getText(sourceFile), () => {
        visitNode(node.whenTrue);
        visitNode(node.whenFalse);
      });
      return true;
    }

    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      ts.isJsxElement(node.right)
    ) {
      withCondition(node.left.getText(sourceFile), () => {
        visitNode(node.right);
      });
      return true;
    }

    return false;
  };

  const visitNode = (node: ts.Node) => {
    if (visitConditional(node)) {
      return;
    }

    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tagName = getJsxTagName(node);
      if (isJsxFieldComponent(tagName)) {
        const name = getStringAttribute(node, 'name');
        const label = getStringAttribute(node, 'label');
        if (name) {
          pushField(
            fields,
            {
              name,
              label,
              component: tagName,
              required: hasRequiredRule(node),
              conditional: Boolean(getCurrentCondition()),
              condition: getCurrentCondition(),
              group: inferGroup(name, label),
            },
            target.relativePath,
            target.kind,
          );
        }
      }

      if (tagName === 'Descriptions.Item') {
        const label = getStringAttribute(node, 'label');
        if (label) {
          const expressionText = node.parent.getText(sourceFile);
          const fieldNames = extractFieldNamesFromExpression(expressionText);
          for (const fieldName of fieldNames) {
            pushField(
              fields,
              {
                name: fieldName,
                label,
                component: tagName,
                conditional: Boolean(getCurrentCondition()),
                condition: getCurrentCondition(),
                group: inferGroup(fieldName, label),
              },
              target.relativePath,
              target.kind,
            );
          }
        }
      }

      if (tagName === 'ProFormDependency') {
        const nameAttr = node.attributes.properties.find(
          (property): property is ts.JsxAttribute =>
            ts.isJsxAttribute(property) &&
            property.name.getText(sourceFile) === 'name',
        );
        const nameText = nameAttr?.initializer?.getText(sourceFile);
        if (node.parent && ts.isJsxElement(node.parent)) {
          const children = node.parent.children.filter(ts.isJsxExpression);
          for (const child of children) {
            const expression = child.expression;
            if (
              expression &&
              (ts.isArrowFunction(expression) ||
                ts.isFunctionExpression(expression))
            ) {
              withCondition(`dependency:${nameText ?? 'unknown'}`, () => {
                if (ts.isBlock(expression.body)) {
                  expression.body.forEachChild(visitNode);
                } else {
                  visitNode(expression.body);
                }
              });
            }
          }
        }
      }
    }

    node.forEachChild(visitNode);
  };

  visitNode(sourceFile);
  return fields;
};

const extractTableFields = (target: FileTarget) => {
  const sourceFile = createSourceFile(target.relativePath);
  const fields: ExtractedField[] = [];

  walk(sourceFile, (node) => {
    if (!ts.isObjectLiteralExpression(node)) {
      return;
    }

    const titleProp = node.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) &&
        property.name.getText(sourceFile) === 'title',
    );
    const dataIndexProp = node.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) &&
        property.name.getText(sourceFile) === 'dataIndex',
    );

    if (!titleProp || !dataIndexProp) {
      return;
    }

    if (
      !ts.isStringLiteralLike(titleProp.initializer) ||
      !ts.isStringLiteralLike(dataIndexProp.initializer)
    ) {
      return;
    }

    pushField(
      fields,
      {
        name: dataIndexProp.initializer.text,
        label: titleProp.initializer.text,
        component: 'columns',
        group: inferGroup(
          dataIndexProp.initializer.text,
          titleProp.initializer.text,
        ),
      },
      target.relativePath,
      target.kind,
    );
  });

  return fields;
};

const extractTypeFields = (target: FileTarget) => {
  const sourceFile = createSourceFile(target.relativePath);
  const typeFields: ExtractedTypeField[] = [];

  walk(sourceFile, (node) => {
    if (!ts.isInterfaceDeclaration(node)) {
      return;
    }

    const interfaceName = node.name.text;
    for (const member of node.members) {
      if (
        ts.isPropertySignature(member) &&
        member.name &&
        ts.isIdentifier(member.name)
      ) {
        typeFields.push({
          name: member.name.text,
          sourceFile: target.relativePath,
          interfaceName,
        });
      }
    }
  });

  return typeFields;
};

export const extractTargetData = (
  targets: FileTarget[],
): ExtractedTargetData => {
  const fields: ExtractedField[] = [];
  const typeFields: ExtractedTypeField[] = [];

  for (const target of targets) {
    if (target.kind === 'types') {
      typeFields.push(...extractTypeFields(target));
      continue;
    }

    if (
      target.kind === 'table' ||
      target.kind === 'record' ||
      target.kind === 'form'
    ) {
      fields.push(...extractTableFields(target));
    }

    if (
      target.kind === 'form' ||
      target.kind === 'detail' ||
      target.kind === 'record'
    ) {
      fields.push(...extractJsxFields(target));
    }
  }

  return { fields, typeFields };
};
