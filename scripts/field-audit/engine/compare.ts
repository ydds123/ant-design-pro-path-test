import type {
  AuditIssue,
  AuditResult,
  AuditSectionSpec,
  AuditSpec,
  ExtractedField,
} from './types';

const matchesName = (
  fieldName: string,
  candidate: string,
  aliases: Record<string, string[]>,
) => {
  if (fieldName === candidate) {
    return true;
  }
  return (aliases[fieldName] ?? []).includes(candidate);
};

const findMatchingField = (
  expectedName: string,
  extractedFields: ExtractedField[],
  aliases: Record<string, string[]>,
) => {
  return extractedFields.find((field) =>
    matchesName(expectedName, field.name, aliases),
  );
};

const compareSection = (
  section: AuditSectionSpec,
  extractedFields: ExtractedField[],
  spec: AuditSpec,
): AuditIssue[] => {
  const issues: AuditIssue[] = [];
  const aliases = spec.aliases ?? {};

  for (const expected of section.fields) {
    if ((spec.ignore ?? []).includes(expected.name)) {
      continue;
    }
    const actual = findMatchingField(expected.name, extractedFields, aliases);
    if (!actual) {
      issues.push({
        rule: 'missing-field',
        fieldName: expected.name,
        message: `${section.key} 缺少字段 ${expected.name}`,
        expectedLabel: expected.label,
        source: section.view,
      });
      continue;
    }
    if (actual.label && actual.label !== expected.label) {
      issues.push({
        rule: 'label-mismatch',
        fieldName: expected.name,
        expectedLabel: expected.label,
        actualLabel: actual.label,
        message: `${expected.name} 文案不一致：期望“${expected.label}”，实际“${actual.label}”`,
        source: actual.sourceFile,
      });
    }
  }

  return issues;
};

const isAllowedCrossViewDifference = (
  spec: AuditSpec,
  fieldName: string,
  labels: string[],
  group?: string,
) => {
  const normalizedLabels = [...labels].sort().join('|');
  return (spec.allowedCrossViewDifferences ?? []).some((item) => {
    if (item.fieldName !== fieldName) {
      return false;
    }
    if (item.group && group && item.group !== group) {
      return false;
    }
    return [...item.labels].sort().join('|') === normalizedLabels;
  });
};

const compareCrossView = (
  spec: AuditSpec,
  fields: ExtractedField[],
): AuditIssue[] => {
  const issues: AuditIssue[] = [];
  const aliases = spec.aliases ?? {};
  const expectedEntries = spec.sections.flatMap((section) =>
    section.fields.map((field) => ({
      name: field.name,
      group: section.group,
    })),
  );
  const seen = new Set<string>();

  for (const entry of expectedEntries) {
    const key = `${entry.group ?? 'all'}:${entry.name}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const labels = Array.from(
      new Set(
        fields
          .filter((field) => {
            if (entry.group && field.group && field.group !== entry.group) {
              return false;
            }
            return matchesName(entry.name, field.name, aliases);
          })
          .map((field) => field.label)
          .filter((label): label is string => Boolean(label)),
      ),
    );

    if (labels.length > 1) {
      if (isAllowedCrossViewDifference(spec, entry.name, labels, entry.group)) {
        continue;
      }
      issues.push({
        rule: 'cross-view-inconsistency',
        fieldName: entry.name,
        message: `${entry.name} 在不同视图中的文案不一致：${labels.join(' / ')}`,
      });
    }
  }

  return issues;
};

const compareTypes = (
  spec: AuditSpec,
  fields: ExtractedField[],
  result: AuditResult['extracted'],
): AuditIssue[] => {
  const issues: AuditIssue[] = [];
  const ignoredNames = new Set([
    ...(spec.ignore ?? []),
    ...(spec.virtualFields ?? []),
    ...(spec.derivedFields ?? []),
  ]);
  const renderedNames = new Set(fields.map((field) => field.name));
  const expectedNames = new Set(
    spec.sections.flatMap((section) =>
      section.fields.map((field) => field.name),
    ),
  );
  const scopedInterfaces = new Set(spec.typeInterfaces ?? []);

  for (const typeField of result.typeFields) {
    if (
      scopedInterfaces.size > 0 &&
      !scopedInterfaces.has(typeField.interfaceName)
    ) {
      continue;
    }
    if (ignoredNames.has(typeField.name)) {
      continue;
    }
    if (
      renderedNames.has(typeField.name) ||
      expectedNames.has(typeField.name)
    ) {
      continue;
    }
    issues.push({
      rule: 'type-defined-but-not-rendered',
      fieldName: typeField.name,
      message: `${typeField.interfaceName}.${typeField.name} 已定义但未出现在审查范围内的 UI 中`,
      source: typeField.sourceFile,
    });
  }

  return issues;
};

export const compareAudit = (
  spec: AuditSpec,
  extracted: AuditResult['extracted'],
): AuditIssue[] => {
  const issues: AuditIssue[] = [];

  for (const section of spec.sections) {
    const sectionFields = extracted.fields.filter(
      (field) =>
        field.sourceKind === section.view &&
        (!section.group || !field.group || field.group === section.group),
    );
    issues.push(...compareSection(section, sectionFields, spec));
  }

  if (spec.rules.includes('cross-view-inconsistency')) {
    issues.push(...compareCrossView(spec, extracted.fields));
  }

  if (spec.rules.includes('type-defined-but-not-rendered')) {
    issues.push(...compareTypes(spec, extracted.fields, extracted));
  }

  return issues.filter((issue) => spec.rules.includes(issue.rule));
};
