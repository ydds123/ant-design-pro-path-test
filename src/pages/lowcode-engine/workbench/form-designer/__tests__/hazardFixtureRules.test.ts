import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterVisibleOptions } from '../../../engine/rules/optionRules';
import type { DemoState, SelectField } from '../../../engine/types';
import { nodeValueOptions } from '../properties/nodeValueConfig';

const FIXTURE = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

const OPINION = 'fld-1797484262735-8177';
const OPINION_VALID = 'co-1797484279739-0884';
const HANDLED = 'fld-1797484014551-8286';
const HANDLED_YES = 'co-1797484025071-9187';
const HANDLED_NO = 'co-1797484068277-5102';
const CONFIRM_USER = 'fld-1797484293741-3704';
const BEFORE_PHOTO = 'fld-1797483828366-7105';

function loadFixture(): DemoState {
  return JSON.parse(readFileSync(FIXTURE, 'utf-8')) as DemoState;
}

function opinionValue(fieldId: string, value?: string) {
  if (!value) {
    return null;
  }
  return [
    {
      sourceId: `custom:${fieldId}`,
      id: value,
      label: value,
    },
  ];
}

describe('重新导出的隐患治理（验证）fixture（FX16）', () => {
  it('属地意见「隐患属实，整改有效」只在现场是否处理 = 已处理时提供', () => {
    const state = loadFixture();
    const ledger = state.ledgers.find((item) => item.code === 'LDG0006');
    const snapshot = ledger?.versions.find(
      (version) => version.version === ledger.currentVersion,
    )?.snapshot;
    if (!snapshot) {
      throw new Error('缺少隐患治理（验证）当前正式版');
    }
    const opinion = snapshot.form.fields[OPINION] as SelectField;
    const handled = snapshot.form.fields[HANDLED] as SelectField;
    expect(opinion.optionRules).toEqual([
      {
        id: expect.any(String),
        optionId: OPINION_VALID,
        conditions: [{ fieldId: HANDLED, op: 'in', optionIds: [HANDLED_YES] }],
      },
    ]);
    const items = opinion.customOptions;
    const unhandled = filterVisibleOptions(opinion, items, {
      [HANDLED]: opinionValue(HANDLED, HANDLED_NO),
    });
    expect(unhandled.some((item) => item.id === OPINION_VALID)).toBe(false);
    const handledItems = filterVisibleOptions(opinion, items, {
      [HANDLED]: opinionValue(HANDLED, HANDLED_YES),
    });
    expect(handledItems.some((item) => item.id === OPINION_VALID)).toBe(true);
    // 已处理分支存在的选项，避免条件字段被误配。
    expect(handled.customOptions.some((item) => item.id === HANDLED_YES)).toBe(
      true,
    );
  });

  it('确认人员绑定未处理分支的「待属地确认」节点，整改前照片为图片字段', () => {
    const state = loadFixture();
    const ledger = state.ledgers.find((item) => item.code === 'LDG0006');
    const snapshot = ledger?.versions.find(
      (version) => version.version === ledger.currentVersion,
    )?.snapshot;
    if (!snapshot) {
      throw new Error('缺少隐患治理（验证）当前正式版');
    }
    const confirm = snapshot.form.fields[CONFIRM_USER] as SelectField;
    expect(confirm.valueDefault).toEqual({
      mode: 'node',
      nodeId: 'Activity_18ms0eq',
    });
    const options = nodeValueOptions(snapshot);
    expect(
      options.find((option) => option.value === 'Activity_18ms0eq')?.label,
    ).toBe('待属地确认-审批节点');

    const photo = snapshot.form.fields[BEFORE_PHOTO];
    if (!photo || photo.type !== 'attachment') {
      throw new Error('缺少整改前照片字段');
    }
    expect(photo.accept).toEqual(['JPG', 'PNG', 'JPEG']);
    expect(photo.displayImages).toBe(true);
  });
});
