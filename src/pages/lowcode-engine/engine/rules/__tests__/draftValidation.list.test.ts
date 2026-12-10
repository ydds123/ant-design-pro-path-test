import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type { ConfigSnapshot, ListColumn } from '../../types';
import type { DraftValidationInput } from '../draftValidation';
import {
  collectListWarnings,
  validateListForSave,
} from '../draftValidation.list';
import { refKey } from '../listColumns';

const L1_NAME = 'fld-l1-name';
const L1_AREA = 'fld-l1-area';
const L1_CYCLE = 'fld-l1-cycle';
const L1_START = 'fld-l1-start';

const WIDTH_MESSAGE = '请输入 80 至 600 之间的整数列宽';
const SOURCE_INVALID_MESSAGE = '该字段已不可用，请删除或更换展示列';
const APP_TITLE_MESSAGE = '请选择一个可展示的字段作为 APP 主标题';

function l1Snapshot(): ConfigSnapshot {
  const ledger = createSeedState().ledgers.find((item) => item.id === 'L1');
  const version = ledger?.versions.find((item) => item.version === 2);
  if (!version) {
    throw new Error('种子缺少 L1 的 V2 版本');
  }
  return deepClone(version.snapshot);
}

function inputOf(snapshot: ConfigSnapshot): DraftValidationInput {
  return { snapshot, ledgerId: 'L1', menus: [], ledgers: [] };
}

function columnOf(fieldId: string): ListColumn {
  return {
    ref: { kind: 'field', fieldId },
    width: 160,
    filterable: false,
    appStyle: 'hidden',
  };
}

describe('列表保存校验（PRD 3.4 页面异常）', () => {
  it('7. 列宽 79、601、空值各报一条 column:<refKey>，合法时为空', () => {
    const snapshot = l1Snapshot();
    snapshot.list.columns[0] = { ...snapshot.list.columns[0], width: 79 };
    snapshot.list.columns[1] = { ...snapshot.list.columns[1], width: 601 };
    snapshot.list.columns[2] = {
      ...snapshot.list.columns[2],
      width: Number.NaN,
    };
    const issues = validateListForSave(inputOf(snapshot));
    expect(issues).toHaveLength(3);
    expect(issues.map((issue) => issue.tab)).toEqual(['list', 'list', 'list']);
    expect(issues.map((issue) => issue.target)).toEqual([
      `column:f:${L1_NAME}`,
      `column:f:${L1_AREA}`,
      `column:f:${L1_CYCLE}`,
    ]);
    expect(issues.every((issue) => issue.message === WIDTH_MESSAGE)).toBe(true);

    expect(validateListForSave(inputOf(l1Snapshot()))).toEqual([]);
  });
});

describe('列表发布前提醒（PRD 3.4：草稿可保存，发布前须补齐）', () => {
  it('8. 来源失效列、超过 30 列、启用 APP 无主标题各报提醒；不支持 APP 时不报', () => {
    const invalidSnapshot = l1Snapshot();
    invalidSnapshot.list.columns.push(columnOf('f-missing'));
    const invalidWarnings = collectListWarnings(inputOf(invalidSnapshot));
    expect(
      invalidWarnings.find(
        (warning) => warning.target === 'column:f:f-missing',
      ),
    ).toEqual({
      tab: 'list',
      target: 'column:f:f-missing',
      message: SOURCE_INVALID_MESSAGE,
    });

    const tooManySnapshot = l1Snapshot();
    tooManySnapshot.list.columns = Array.from({ length: 31 }, () =>
      columnOf(L1_NAME),
    );
    const tooManyWarnings = collectListWarnings(inputOf(tooManySnapshot));
    expect(
      tooManyWarnings.find((warning) => warning.target === 'list.columns'),
    ).toEqual({
      tab: 'list',
      target: 'list.columns',
      message: '当前已有 31 列，超过 30 列上限，请删减后再发布',
    });

    const noTitleSnapshot = l1Snapshot();
    noTitleSnapshot.list.columns = noTitleSnapshot.list.columns.map(
      (column) => ({ ...column, appStyle: 'hidden' }),
    );
    const noTitleWarnings = collectListWarnings(inputOf(noTitleSnapshot));
    expect(
      noTitleWarnings.find((warning) => warning.target === 'list.appStyle'),
    ).toEqual({
      tab: 'list',
      target: 'list.appStyle',
      message: APP_TITLE_MESSAGE,
    });

    // L1 默认支持 APP 且「巡检点名称」为主标题：不报主标题提醒。
    expect(
      collectListWarnings(inputOf(l1Snapshot())).some(
        (warning) => warning.target === 'list.appStyle',
      ),
    ).toBe(false);

    // 不支持 APP 时即使没有主标题也不提醒。
    const noAppSnapshot = l1Snapshot();
    noAppSnapshot.menu.supportApp = false;
    noAppSnapshot.list.columns = noAppSnapshot.list.columns.map((column) => ({
      ...column,
      appStyle: 'hidden',
    }));
    expect(
      collectListWarnings(inputOf(noAppSnapshot)).some(
        (warning) => warning.target === 'list.appStyle',
      ),
    ).toBe(false);
  });

  it('8b. 合法配置没有任何提醒，默认排序字段为最近更新时间', () => {
    const snapshot = l1Snapshot();
    expect(collectListWarnings(inputOf(snapshot))).toEqual([]);
    expect(refKey(snapshot.list.defaultSort.ref)).toBe('sys:updateTime');
    expect(
      snapshot.list.columns.some((column) => column.appStyle === 'title'),
    ).toBe(true);
    expect(
      snapshot.list.columns.some(
        (column) =>
          column.ref.kind === 'field' && column.ref.fieldId === L1_START,
      ),
    ).toBe(true);
  });
});
