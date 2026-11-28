import path from 'node:path';
import { collectFiles } from './engine/collect-files';
import { compareAudit } from './engine/compare';
import { extractTargetData } from './engine/extractors';
import { writeReport } from './engine/report';
import type { AuditResult, AuditSpec } from './engine/types';

const specRegistry: Record<string, () => AuditSpec> = {
  'corp-equipment': () => require('./specs/corp-equipment.spec').default,
  'contractor-credit-evaluation': () =>
    require('./specs/contractor-credit-evaluation.spec').default,
  'emergency-plan': () => require('./specs/emergency-plan.spec').default,
};

const parseSpecName = () => {
  const specFlagIndex = process.argv.findIndex((arg) => arg === '--spec');
  if (specFlagIndex >= 0) {
    return process.argv[specFlagIndex + 1];
  }
  return undefined;
};

const main = () => {
  const specName = parseSpecName();
  if (!specName) {
    console.error('请通过 --spec <name> 指定审查模块');
    process.exit(1);
  }

  const loadSpec = specRegistry[specName];
  if (!loadSpec) {
    console.error(`未找到 spec: ${specName}`);
    console.error(`可用 spec: ${Object.keys(specRegistry).join(', ')}`);
    process.exit(1);
  }

  const spec = loadSpec();
  const targets = collectFiles(spec);
  const extracted = extractTargetData(targets);
  const issues = compareAudit(spec, extracted);
  const result: AuditResult = { spec, extracted, issues };
  const report = writeReport(result);

  console.log(report.consoleText);
  console.log(`\n报告目录：${path.relative(process.cwd(), report.reportsDir)}`);

  if (issues.length > 0) {
    process.exit(2);
  }
};

main();
