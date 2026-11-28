import path from 'node:path';
import { ensureDir, writeText } from '../shared/fs';
import type { AuditResult } from './types';

const toConsole = (result: AuditResult) => {
  const lines = [
    `模块：${result.spec.module}`,
    `说明：${result.spec.description}`,
    `问题数：${result.issues.length}`,
    '',
  ];

  if (result.issues.length === 0) {
    lines.push('未发现字段一致性问题。');
  } else {
    for (const issue of result.issues) {
      lines.push(`- [${issue.rule}] ${issue.message}`);
    }
  }

  return lines.join('\n');
};

const toMarkdown = (result: AuditResult) => {
  const rows = result.issues.length
    ? result.issues
        .map(
          (issue) =>
            `| ${issue.rule} | ${issue.fieldName} | ${issue.expectedLabel ?? '-'} | ${issue.actualLabel ?? '-'} | ${issue.source ?? '-'} | ${issue.message} |`,
        )
        .join('\n')
    : '| - | - | - | - | - | 未发现字段一致性问题 |';

  return `# ${result.spec.module} 字段审查报告\n\n- 说明：${result.spec.description}\n- 问题数：${result.issues.length}\n\n| Rule | Field | Expected | Actual | Source | Message |\n| --- | --- | --- | --- | --- | --- |\n${rows}\n`;
};

export const writeReport = (result: AuditResult) => {
  const reportsDir = path.resolve(process.cwd(), 'reports', 'field-audit');
  ensureDir(reportsDir);

  const baseName = result.spec.module;
  writeText(
    path.join(reportsDir, `${baseName}.json`),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  writeText(path.join(reportsDir, `${baseName}.md`), toMarkdown(result));

  return {
    consoleText: toConsole(result),
    reportsDir,
  };
};
