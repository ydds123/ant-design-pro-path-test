import type { CanvasNode, ConfigSnapshot, FieldConfig } from '../../types';
import { createEmptySnapshot } from '../draftDefaults';
import { validateFormForSave } from '../draftValidation.form';
import { createField, createSystemField } from '../fieldFactory';

const NOW = '2026-12-10 10:00:00';

function input(snapshot: ConfigSnapshot) {
  return {
    snapshot,
    ledgerId: null,
    menus: [],
    ledgers: [],
  };
}

function field(
  type: Parameters<typeof createField>[0],
  id: string,
  name: string,
): FieldConfig {
  return createField(type, { id, name, now: NOW });
}

function putInGroup(
  snapshot: ConfigSnapshot,
  groupName: string,
  fields: FieldConfig[],
): void {
  const fieldIds = fields.map((item) => item.id);
  for (const item of fields) {
    snapshot.form.fields[item.id] = item;
  }
  const node: CanvasNode = {
    kind: 'group',
    id: 'grp-1',
    name: groupName,
    fieldIds,
  };
  snapshot.form.canvas.push(node);
}

describe('表单部分保存校验（PRD 3.3、5.1）', () => {
  it('12. 空分组名、33 字符分组名、两个分类树、单据编号与业务编号并存各报 issue', () => {
    const emptyName = createEmptySnapshot('w-equip-mgr');
    emptyName.form.canvas.push({
      kind: 'group',
      id: 'grp-empty',
      name: '   ',
      fieldIds: [],
    });
    const emptyIssues = validateFormForSave(input(emptyName));
    expect(emptyIssues).toEqual([
      { tab: 'form', target: 'grp-empty', message: '请输入分组名称' },
    ]);

    const longName = createEmptySnapshot('w-equip-mgr');
    longName.form.canvas.push({
      kind: 'group',
      id: 'grp-long',
      name: '名'.repeat(33),
      fieldIds: [],
    });
    expect(validateFormForSave(input(longName))).toEqual([
      { tab: 'form', target: 'grp-long', message: '分组名称最多 32 个字符' },
    ]);

    const twoTrees = createEmptySnapshot('w-equip-mgr');
    putInGroup(twoTrees, '基本信息', [
      field('categoryTree', 'fld-tree-1', '分类树'),
      field('categoryTree', 'fld-tree-2', '分类树2'),
    ]);
    expect(validateFormForSave(input(twoTrees))).toEqual([
      {
        tab: 'form',
        target: 'fld-tree-2',
        message: '每张表最多添加一个分类树',
      },
    ]);

    const businessNo = createEmptySnapshot('w-equip-mgr');
    const serialNo = field('serialNo', 'fld-serial', '单据编号');
    const systemField = createSystemField('businessNo', {
      id: 'fld-sys-businessNo',
      now: NOW,
    });
    putInGroup(businessNo, '基本信息', [serialNo, systemField]);
    expect(validateFormForSave(input(businessNo))).toEqual([
      {
        tab: 'form',
        target: 'fld-serial',
        message: '画布只保留一个业务编号绑定',
      },
    ]);
  });

  it('同一系统字段出现两次时上报一次', () => {
    const snapshot = createEmptySnapshot('w-equip-mgr');
    const first = createSystemField('createBy', {
      id: 'fld-sys-1',
      now: NOW,
    });
    const second = createSystemField('createBy', {
      id: 'fld-sys-2',
      now: NOW,
    });
    putInGroup(snapshot, '基本信息', [first, second]);
    expect(validateFormForSave(input(snapshot))).toEqual([
      {
        tab: 'form',
        target: 'fld-sys-2',
        message: '同一系统字段只能添加一次',
      },
    ]);
  });

  it('普通字段不在任何分组内时报「字段须放入分组」', () => {
    const snapshot = createEmptySnapshot('w-equip-mgr');
    const text = field('text', 'fld-text', '单行文本');
    snapshot.form.fields['fld-text'] = text;
    snapshot.form.canvas.push({ kind: 'standalone', fieldId: 'fld-text' });
    expect(validateFormForSave(input(snapshot))).toEqual([
      { tab: 'form', target: 'fld-text', message: '字段须放入分组' },
    ]);
  });

  it('独立的自定义表格不算未分组；待删除的分类树不计入数量', () => {
    const snapshot = createEmptySnapshot('w-equip-mgr');
    const table = field('customTable', 'fld-table', '自定义表格');
    snapshot.form.fields['fld-table'] = table;
    snapshot.form.canvas.push({ kind: 'standalone', fieldId: 'fld-table' });

    const tree = field('categoryTree', 'fld-tree', '分类树');
    tree.pendingDelete = true;
    putInGroup(snapshot, '基本信息', [tree]);

    expect(validateFormForSave(input(snapshot))).toEqual([]);
  });

  it('正常草稿返回空数组', () => {
    const snapshot = createEmptySnapshot('w-equip-mgr');
    putInGroup(snapshot, '基本信息', [
      field('text', 'fld-text', '单行文本'),
      createSystemField('createTime', { id: 'fld-sys', now: NOW }),
    ]);
    expect(validateFormForSave(input(snapshot))).toEqual([]);
  });
});
