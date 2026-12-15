import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, Select, Tooltip } from 'antd';
import type { ReactNode } from 'react';
import type {
  AssigneeRule,
  FormConfig,
  ID,
  Role,
  User,
} from '../../engine/types';
import {
  APPROVAL_RULE_KINDS,
  ASSIGNEE_RULE_LABELS,
  CC_RULE_KINDS,
  createAssigneeRule,
  selectFieldsWithSource,
} from './ops';
import './workflow.css';

export interface AssigneeRulesEditorProps {
  rules: AssigneeRule[];
  /** 抄送节点不提供「发起人自选」。 */
  allowInitiatorSelect: boolean;
  form: FormConfig;
  users: User[];
  roles: Role[];
  onChange: (rules: AssigneeRule[]) => void;
}

/** 办理人 / 抄送对象规则列表：多条规则取并集。 */
export default function AssigneeRulesEditor({
  rules,
  allowInitiatorSelect,
  form,
  users,
  roles,
  onChange,
}: AssigneeRulesEditorProps) {
  const kinds = allowInitiatorSelect ? APPROVAL_RULE_KINDS : CC_RULE_KINDS;
  const kindOptions = kinds.map((kind) => ({
    value: kind,
    label: ASSIGNEE_RULE_LABELS[kind],
  }));
  const employeeFields = selectFieldsWithSource(form, 'employee');
  const deptFields = selectFieldsWithSource(form, 'dept');
  const seenKeys = new Map<string, number>();
  const keyedRules = rules.map((rule, index) => {
    const base = JSON.stringify(rule);
    const count = (seenKeys.get(base) ?? 0) + 1;
    seenKeys.set(base, count);
    return { rule, index, key: `${rule.kind}:${count}:${base}` };
  });

  const replaceRule = (index: number, next: AssigneeRule) => {
    onChange(
      rules.map((rule, ruleIndex) => (ruleIndex === index ? next : rule)),
    );
  };

  const removeRule = (index: number) => {
    onChange(rules.filter((_rule, ruleIndex) => ruleIndex !== index));
  };

  return (
    <div>
      {rules.length === 0 ? (
        <div className="lc-wf-hint" style={{ marginBottom: 8 }}>
          未配置办理人，点击下方按钮新增规则。
        </div>
      ) : null}
      {keyedRules.map(({ rule, index, key }) => {
        let control: ReactNode = null;
        switch (rule.kind) {
          case 'users':
            control = (
              <Select
                mode="multiple"
                allowClear
                showSearch={{ optionFilterProp: 'label' }}
                placeholder="请选择人员"
                options={users.map((user) => ({
                  value: user.id,
                  label: user.enabled ? user.name : `${user.name}（已停用）`,
                }))}
                value={rule.userIds}
                onChange={(userIds: ID[]) =>
                  replaceRule(index, { ...rule, userIds })
                }
                aria-label={`第 ${index + 1} 条规则指定人员`}
              />
            );
            break;
          case 'roles':
            control = (
              <Select
                mode="multiple"
                allowClear
                showSearch={{ optionFilterProp: 'label' }}
                placeholder="请选择角色"
                options={roles.map((role) => ({
                  value: role.id,
                  label: role.name,
                }))}
                value={rule.roleIds}
                onChange={(roleIds: ID[]) =>
                  replaceRule(index, { ...rule, roleIds })
                }
                aria-label={`第 ${index + 1} 条规则角色`}
              />
            );
            break;
          case 'deptLeader':
            control = (
              <>
                <Select
                  options={[
                    { value: 'initiatorDept', label: '发起人所在部门' },
                    { value: 'formField', label: '表单字段' },
                  ]}
                  value={rule.from}
                  onChange={(from: 'initiatorDept' | 'formField') =>
                    replaceRule(index, {
                      ...rule,
                      from,
                      fieldId:
                        from === 'formField' ? (rule.fieldId ?? null) : null,
                    })
                  }
                  aria-label={`第 ${index + 1} 条规则部门来源`}
                />
                {rule.from === 'formField' ? (
                  deptFields.length > 0 ? (
                    <Select
                      allowClear
                      showSearch={{ optionFilterProp: 'label' }}
                      placeholder="请选择企业部门来源字段"
                      options={deptFields.map((field) => ({
                        value: field.id,
                        label: field.name,
                      }))}
                      value={rule.fieldId ?? undefined}
                      onChange={(fieldId: string | undefined) =>
                        replaceRule(index, {
                          ...rule,
                          fieldId: fieldId ?? null,
                        })
                      }
                      aria-label={`第 ${index + 1} 条规则部门字段`}
                    />
                  ) : (
                    <div className="lc-wf-hint">
                      表单中没有来源为「企业部门」的选择器字段
                    </div>
                  )
                ) : null}
              </>
            );
            break;
          case 'formField':
            control =
              employeeFields.length > 0 ? (
                <Select
                  allowClear
                  showSearch={{ optionFilterProp: 'label' }}
                  placeholder="请选择企业员工来源字段"
                  options={employeeFields.map((field) => ({
                    value: field.id,
                    label: field.name,
                  }))}
                  value={rule.fieldId || undefined}
                  onChange={(fieldId: string | undefined) =>
                    replaceRule(index, { ...rule, fieldId: fieldId ?? '' })
                  }
                  aria-label={`第 ${index + 1} 条规则人员字段`}
                />
              ) : (
                <div className="lc-wf-hint">
                  表单中没有来源为「企业员工」的选择器字段
                </div>
              );
            break;
          case 'initiatorSelect':
            control = (
              <Checkbox
                checked={rule.multiple}
                onChange={(event) =>
                  replaceRule(index, {
                    ...rule,
                    multiple: event.target.checked,
                  })
                }
              >
                允许多人
              </Checkbox>
            );
            break;
        }
        return (
          <div className="lc-wf-rule-row" key={key}>
            <div className="lc-wf-rule-head">
              <Select
                style={{ flex: 1, minWidth: 0 }}
                options={kindOptions}
                value={rule.kind}
                onChange={(kind: AssigneeRule['kind']) =>
                  replaceRule(index, createAssigneeRule(kind))
                }
                aria-label={`第 ${index + 1} 条办理人规则类型`}
              />
              <Tooltip title="删除规则">
                <Button
                  type="text"
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  aria-label={`删除第 ${index + 1} 条办理人规则`}
                  onClick={() => removeRule(index)}
                />
              </Tooltip>
            </div>
            <div className="lc-wf-rule-body">{control}</div>
          </div>
        );
      })}
      <Button
        type="dashed"
        block
        icon={<PlusOutlined />}
        onClick={() => onChange([...rules, createAssigneeRule(kinds[0])])}
      >
        新增办理人规则
      </Button>
    </div>
  );
}
