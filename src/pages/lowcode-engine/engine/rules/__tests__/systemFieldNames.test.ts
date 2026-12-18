import { createSystemField } from '../fieldFactory';
import { normalizeSystemFieldNames } from '../systemFieldNames';

const NOW = '2026-12-10 10:00:00';

function formWithSystemFields() {
  const version = createSystemField('version', { id: 'fld-v', now: NOW });
  const update = createSystemField('updateTime', { id: 'fld-u', now: NOW });
  return {
    canvas: [
      {
        kind: 'group' as const,
        id: 'grp-1',
        name: '基本信息',
        fieldIds: ['fld-v', 'fld-u'],
      },
    ],
    fields: {
      'fld-v': { ...version, name: '版本' },
      'fld-u': { ...update, name: '自定义时间名' },
    },
  };
}

describe('系统字段默认名称归一（纯函数）', () => {
  it('旧默认名归一为数据版本/最近编辑时间，自定义名和字段 ID 不变', () => {
    const form = formWithSystemFields();
    const next = normalizeSystemFieldNames(form);
    expect(next.fields['fld-v'].name).toBe('数据版本');
    expect(next.fields['fld-u'].name).toBe('自定义时间名');
    expect(next.fields['fld-u'].id).toBe('fld-u');
    expect(form.fields['fld-v'].name).toBe('版本');
  });

  it('已是新名称时返回原对象，重复归一幂等', () => {
    const form = formWithSystemFields();
    const once = normalizeSystemFieldNames(form);
    const twice = normalizeSystemFieldNames(once);
    expect(twice).toBe(once);
  });

  it('FX14：任务办理人旧默认名「当前任务节点办理人」归一为「当前办理人」', () => {
    const assignee = createSystemField('taskAssignee', {
      id: 'fld-a',
      now: NOW,
    });
    const form = {
      canvas: [],
      fields: {
        'fld-a': { ...assignee, name: '当前任务节点办理人' },
      },
    };
    const next = normalizeSystemFieldNames(form);
    expect(next.fields['fld-a'].name).toBe('当前办理人');
    expect(form.fields['fld-a'].name).toBe('当前任务节点办理人');
  });
});
