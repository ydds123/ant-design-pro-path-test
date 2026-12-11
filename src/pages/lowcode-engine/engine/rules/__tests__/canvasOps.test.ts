import type {
  CanvasNode,
  FieldConfig,
  FieldType,
  FormConfig,
} from '../../types';
import {
  addFieldByClick,
  addSystemField,
  deleteCustomField,
  insertField,
  insertGroup,
  moveField,
  moveGroup,
  normalizeCanvas,
  removeGroup,
  removeSystemField,
  resolveClickTarget,
  undoDeleteCustomField,
} from '../canvasOps';
import { createField, createSystemField } from '../fieldFactory';

const NOW = '2026-12-10 10:00:00';

function emptyForm(): FormConfig {
  return { canvas: [], fields: {} };
}

function group(id: string, fieldIds: string[] = []): CanvasNode {
  return { kind: 'group', id, name: `分组${id}`, fieldIds };
}

function field(
  type: Exclude<FieldType, 'system'>,
  id: string,
  name: string,
): FieldConfig {
  return createField(type, { id, name, now: NOW });
}

function withFields(canvas: CanvasNode[], fields: FieldConfig[]): FormConfig {
  const map: Record<string, FieldConfig> = {};
  for (const item of fields) {
    map[item.id] = item;
  }
  return { canvas, fields: map };
}

describe('画布操作纯函数（PRD 3.3）', () => {
  it('3. 空画布插入单行文本：自动新建「基本信息」组并放入', () => {
    const text = field('text', 'fld-text', '单行文本');
    const next = insertField(emptyForm(), text, { canvasIndex: 0 }).form;
    expect(next.canvas).toHaveLength(1);
    const node = next.canvas[0];
    expect(node.kind).toBe('group');
    if (node.kind === 'group') {
      expect(node.name).toBe('基本信息');
      expect(node.fieldIds).toEqual(['fld-text']);
    }
    expect(next.fields['fld-text']).toEqual(text);
  });

  it('4. 字段放到第二个分组之后的空白处：归入第二个分组末尾', () => {
    const text = field('text', 'fld-text', '单行文本');
    const form = withFields([group('g1'), group('g2')], []);
    const next = insertField(form, text, { canvasIndex: 2 }).form;
    expect(next.canvas).toHaveLength(2);
    const second = next.canvas[1];
    expect(second.kind).toBe('group');
    if (second.kind === 'group') {
      expect(second.fieldIds).toEqual(['fld-text']);
    }
    const first = next.canvas[0];
    if (first.kind === 'group') {
      expect(first.fieldIds).toEqual([]);
    }
  });

  it('5. 自定义表格放到 canvasIndex 1：成为 standalone 节点', () => {
    const table = field('customTable', 'fld-table', '自定义表格');
    const form = withFields([group('g1'), group('g2')], []);
    const next = insertField(form, table, { canvasIndex: 1 }).form;
    expect(next.canvas.map((node) => node.kind)).toEqual([
      'group',
      'standalone',
      'group',
    ]);
    expect(next.canvas[1]).toEqual({
      kind: 'standalone',
      fieldId: 'fld-table',
    });
  });

  it('插入分组到指定位置', () => {
    const next = insertGroup(emptyForm(), 0, { id: 'g1', name: '新分组' });
    expect(next.canvas).toEqual([
      { kind: 'group', id: 'g1', name: '新分组', fieldIds: [] },
    ]);
  });

  it('6. removeGroup：非空分组返回 ok=false 并列出名称，form 不变；空分组可移除', () => {
    const text = field('text', 'fld-text', '单行文本');
    const form = withFields([group('g1', ['fld-text']), group('g2')], [text]);
    const before = JSON.parse(JSON.stringify(form)) as FormConfig;

    const rejected = removeGroup(form, 'g1');
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.fieldNames).toEqual(['单行文本']);
    }
    expect(rejected.form).toEqual(before);
    expect(form).toEqual(before);

    const removed = removeGroup(form, 'g2');
    expect(removed.ok).toBe(true);
    expect(removed.form.canvas).toHaveLength(1);
  });

  it('7. addSystemField：新建 → 移出后记录保留 → 再添加复用同一 ID；已在画布不变化', () => {
    const ctx = { id: 'fld-sys-createBy', now: NOW };
    const first = addSystemField(
      emptyForm(),
      'createBy',
      { canvasIndex: 0 },
      ctx,
    );
    const fieldId = 'fld-sys-createBy';
    expect(first.fields[fieldId]?.type).toBe('system');
    expect(first.canvas[0]).toMatchObject({
      kind: 'group',
      fieldIds: [fieldId],
    });

    const removed = removeSystemField(first, fieldId);
    expect(removed.fields[fieldId]).toBeTruthy();
    expect(removed.fields[fieldId]?.removedFromCanvas).toBe(true);
    expect(removed.canvas[0]).toMatchObject({ fieldIds: [] });

    const again = addSystemField(
      removed,
      'createBy',
      { canvasIndex: 0 },
      {
        id: 'fld-other-id',
        now: NOW,
      },
    );
    expect(Object.keys(again.fields)).toEqual([fieldId]);
    expect(again.fields[fieldId]?.removedFromCanvas).toBe(false);
    expect(again.canvas[0]).toMatchObject({
      kind: 'group',
      fieldIds: [fieldId],
    });

    const unchanged = addSystemField(
      again,
      'createBy',
      { canvasIndex: 0 },
      {
        id: 'fld-other-id',
        now: NOW,
      },
    );
    expect(unchanged).toEqual(again);
  });

  it('8. deleteCustomField：未发布彻底删除；已发布置待删除；undo 恢复', () => {
    const text = field('text', 'fld-new', '单行文本');
    const published = field('text', 'fld-published', '已发布字段');
    const form = withFields(
      [group('g1', ['fld-new', 'fld-published'])],
      [text, published],
    );

    const deleted = deleteCustomField(form, 'fld-new', ['fld-published']);
    expect(deleted.fields['fld-new']).toBeUndefined();
    expect(deleted.canvas[0]).toMatchObject({ fieldIds: ['fld-published'] });

    const marked = deleteCustomField(form, 'fld-published', ['fld-published']);
    expect(marked.fields['fld-published']?.pendingDelete).toBe(true);
    expect(marked.canvas[0]).toMatchObject({
      fieldIds: ['fld-new', 'fld-published'],
    });

    const restored = undoDeleteCustomField(marked, 'fld-published');
    expect(restored.fields['fld-published']?.pendingDelete).toBe(false);
  });

  it('9. moveField 跨组移动后两组顺序正确；moveGroup 后 canvas 顺序正确', () => {
    const a = field('text', 'fld-a', 'A');
    const b = field('text', 'fld-b', 'B');
    const form = withFields(
      [group('g1', ['fld-a']), group('g2', ['fld-b'])],
      [a, b],
    );

    const moved = moveField(form, 'fld-a', { groupId: 'g2', index: 0 }).form;
    expect(moved.canvas[0]).toMatchObject({ fieldIds: [] });
    expect(moved.canvas[1]).toMatchObject({ fieldIds: ['fld-a', 'fld-b'] });

    const reordered = moveGroup(moved, 'g2', 0);
    const ids = reordered.canvas
      .filter((node) => node.kind === 'group')
      .map((node) => node.id);
    expect(ids).toEqual(['g2', 'g1']);
  });

  it('同组内向下移动按移除后的下标修正', () => {
    const fields = ['fld-a', 'fld-b', 'fld-c'].map((id) =>
      field('text', id, id),
    );
    const form = withFields([group('g1', ['fld-a', 'fld-b', 'fld-c'])], fields);
    const moved = moveField(form, 'fld-a', { groupId: 'g1', index: 2 }).form;
    expect(moved.canvas[0]).toMatchObject({
      fieldIds: ['fld-b', 'fld-a', 'fld-c'],
    });
  });

  it('10. normalizeCanvas：standalone 普通字段归入「基本信息」，自定义表格保持独立', () => {
    const text = field('text', 'fld-text', '单行文本');
    const table = field('customTable', 'fld-table', '自定义表格');
    const form = withFields(
      [
        { kind: 'standalone', fieldId: 'fld-text' },
        { kind: 'standalone', fieldId: 'fld-table' },
      ],
      [text, table],
    );

    const next = normalizeCanvas(form);
    expect(next.canvas.map((node) => node.kind)).toEqual([
      'group',
      'standalone',
    ]);
    const first = next.canvas[0];
    expect(first.kind).toBe('group');
    if (first.kind === 'group') {
      expect(first.name).toBe('基本信息');
      expect(first.fieldIds).toEqual(['fld-text']);
    }
    expect(next.canvas[1]).toEqual({
      kind: 'standalone',
      fieldId: 'fld-table',
    });
  });

  it('系统字段移出后再次拖入可复用 createSystemField 记录', () => {
    const system = createSystemField('createTime', {
      id: 'fld-sys-createTime',
      now: NOW,
    });
    const form = withFields([], [system]);
    const added = addSystemField(
      form,
      'createTime',
      { canvasIndex: 0 },
      {
        id: 'fld-sys-createTime',
        now: NOW,
      },
    );
    expect(added.fields['fld-sys-createTime']).toEqual(system);
    expect(added.canvas[0]).toMatchObject({
      kind: 'group',
      fieldIds: ['fld-sys-createTime'],
    });
  });

  it('11. 自定义表格拖到分组上：放进该分组之后的独立节点，并返回 componentStandalone', () => {
    const table = field('customTable', 'fld-table', '自定义表格');
    const text = field('text', 'fld-text', '单行文本');
    const form = withFields([group('g1', ['fld-text']), group('g2')], [text]);

    const result = insertField(form, table, { groupId: 'g1', index: 0 });
    expect(result.componentStandalone).toBe(true);
    expect(result.form.canvas.map((node) => node.kind)).toEqual([
      'group',
      'standalone',
      'group',
    ]);
    const first = result.form.canvas[0];
    if (first.kind === 'group') {
      expect(first.fieldIds).toEqual(['fld-text']);
    }
    expect(result.form.canvas[1]).toEqual({
      kind: 'standalone',
      fieldId: 'fld-table',
    });
    // 原 form 不被修改。
    expect(form.canvas.map((node) => node.kind)).toEqual(['group', 'group']);
  });

  it('12. 组件在分组之间移动：仍作为目标分组之后的独立节点，不属于任何分组', () => {
    const table = field('customTable', 'fld-table', '自定义表格');
    const text = field('text', 'fld-text', '单行文本');
    const form = withFields(
      [
        group('g1', ['fld-text']),
        { kind: 'standalone', fieldId: 'fld-table' },
        group('g2'),
      ],
      [table, text],
    );

    const result = moveField(form, 'fld-table', { groupId: 'g2', index: 0 });
    expect(result.componentStandalone).toBe(true);
    expect(result.form.canvas.map((node) => node.kind)).toEqual([
      'group',
      'group',
      'standalone',
    ]);
    const target = result.form.canvas[1];
    if (target.kind === 'group') {
      expect(target.id).toBe('g2');
      expect(target.fieldIds).toEqual([]);
    }
    expect(result.form.canvas[2]).toEqual({
      kind: 'standalone',
      fieldId: 'fld-table',
    });
  });

  it('13. normalizeCanvas：旧数据里组件在分组 fieldIds 中 → 移出为分组之后的独立节点', () => {
    const table = field('customTable', 'fld-table', '自定义表格');
    const text = field('text', 'fld-text', '单行文本');
    const form = withFields(
      [group('g1', ['fld-table', 'fld-text']), group('g2')],
      [table, text],
    );

    const next = normalizeCanvas(form);
    expect(next.canvas.map((node) => node.kind)).toEqual([
      'group',
      'standalone',
      'group',
    ]);
    const first = next.canvas[0];
    if (first.kind === 'group') {
      expect(first.fieldIds).toEqual(['fld-text']);
    }
    expect(next.canvas[1]).toEqual({
      kind: 'standalone',
      fieldId: 'fld-table',
    });
    // 幂等：再次归一无变化。
    expect(normalizeCanvas(next)).toEqual(next);
  });

  describe('点击添加（R2-A 重点第 2 条）', () => {
    it('空画布点击添加：自动新建「基本信息」并放入，返回 createdGroup', () => {
      const text = field('text', 'fld-click', '单行文本');
      const result = addFieldByClick(emptyForm(), text, null);
      expect(result.createdGroup).toBe(true);
      expect(result.componentStandalone).toBe(false);
      expect(result.form.canvas).toHaveLength(1);
      const node = result.form.canvas[0];
      expect(node.kind).toBe('group');
      if (node.kind === 'group') {
        expect(node.name).toBe('基本信息');
        expect(node.fieldIds).toEqual(['fld-click']);
      }
    });

    it('选中分组时追加到该分组末尾（不是最后一个分组）', () => {
      const text = field('text', 'fld-click', '单行文本');
      const form = withFields([group('g1', ['fld-a']), group('g2')], []);
      const target = resolveClickTarget(form, { kind: 'group', id: 'g1' });
      expect(target).toEqual({ groupId: 'g1', index: 1 });
      const result = addFieldByClick(form, text, {
        kind: 'group',
        id: 'g1',
      });
      expect(result.form.canvas[0]).toMatchObject({
        fieldIds: ['fld-a', 'fld-click'],
      });
      expect(result.form.canvas[1]).toMatchObject({ fieldIds: [] });
      expect(result.createdGroup).toBe(false);
    });

    it('选中组内字段时追加到该字段所在分组末尾', () => {
      const text = field('text', 'fld-click', '单行文本');
      const form = withFields(
        [group('g1', ['fld-a']), group('g2', ['fld-b'])],
        [],
      );
      const result = addFieldByClick(form, text, {
        kind: 'field',
        id: 'fld-a',
      });
      expect(result.form.canvas[0]).toMatchObject({
        fieldIds: ['fld-a', 'fld-click'],
      });
      expect(result.form.canvas[1]).toMatchObject({ fieldIds: ['fld-b'] });
    });

    it('没有选中对象时追加到最后一个分组', () => {
      const text = field('text', 'fld-click', '单行文本');
      const form = withFields([group('g1'), group('g2', ['fld-b'])], []);
      const result = addFieldByClick(form, text, null);
      expect(result.form.canvas[1]).toMatchObject({
        fieldIds: ['fld-b', 'fld-click'],
      });
    });

    it('选中字段是独立组件时按最后一个分组落点', () => {
      const text = field('text', 'fld-click', '单行文本');
      const table = field('customTable', 'fld-table', '自定义表格');
      const form = withFields(
        [group('g1'), { kind: 'standalone', fieldId: 'fld-table' }],
        [table],
      );
      const result = addFieldByClick(form, text, {
        kind: 'field',
        id: 'fld-table',
      });
      expect(result.form.canvas[0]).toMatchObject({
        fieldIds: ['fld-click'],
      });
    });

    it('自定义表格点击添加作为独立节点放到最后', () => {
      const table = field('customTable', 'fld-table', '自定义表格');
      const form = withFields([group('g1', ['fld-a'])], []);
      const result = addFieldByClick(form, table, {
        kind: 'group',
        id: 'g1',
      });
      expect(result.componentStandalone).toBe(false);
      expect(result.form.canvas.map((node) => node.kind)).toEqual([
        'group',
        'standalone',
      ]);
      expect(result.form.canvas[1]).toEqual({
        kind: 'standalone',
        fieldId: 'fld-table',
      });
      // 独立组件不进入分组。
      expect(result.form.canvas[0]).toMatchObject({ fieldIds: ['fld-a'] });
    });

    it('落点上方没有分组时在落点位置新建「基本信息」，不再 unshift 到顶部', () => {
      const text = field('text', 'fld-click', '单行文本');
      const form = withFields([group('g1'), group('g2')], []);
      const result = insertField(form, text, { canvasIndex: 0 });
      expect(result.createdGroup).toBe(true);
      const first = result.form.canvas[0];
      expect(first.kind).toBe('group');
      if (first.kind === 'group') {
        expect(first.name).toBe('基本信息');
        expect(first.fieldIds).toEqual(['fld-click']);
      }
      expect(result.form.canvas.map((node) => node.kind)).toEqual([
        'group',
        'group',
        'group',
      ]);
      expect(
        result.form.canvas
          .slice(1)
          .map((node) => (node.kind === 'group' ? node.id : '')),
      ).toEqual(['g1', 'g2']);
    });
  });
});
