import { App, Button, Radio, Select } from 'antd';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  AssigneeDimension,
  AssigneeSpec,
  FormConfig,
  ID,
  Post,
} from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import { assigneeFieldCandidates } from './ops';
import UserSelectTransferModal, {
  type TransferRow,
  type TransferScope,
} from './UserSelectTransferModal';

export interface AssigneeRulesEditorProps {
  spec: AssigneeSpec;
  onChange: (next: AssigneeSpec) => void;
  form: FormConfig;
  platform: SelectSourceCtx & { posts: Post[] };
  /** 弹窗标题前缀：审批 / 签字 / 抄送 */
  targetPrefix: string;
}

type DimensionKey = 'users' | 'depts' | 'posts' | 'roles';

interface DimensionRowConfig {
  key: DimensionKey;
  label: string;
  allowFormField: boolean;
}

const ROWS: DimensionRowConfig[] = [
  { key: 'users', label: '人员', allowFormField: true },
  { key: 'depts', label: '部门', allowFormField: true },
  { key: 'posts', label: '岗位', allowFormField: false },
  { key: 'roles', label: '角色', allowFormField: false },
];

function dimensionIds(dimension: AssigneeDimension): ID[] {
  return dimension.source === 'fixed' ? dimension.ids : [];
}

function userRows(
  platform: SelectSourceCtx & { posts: Post[] },
): TransferRow[] {
  const deptName = new Map(platform.depts.map((dept) => [dept.id, dept.name]));
  const postName = new Map(platform.posts.map((post) => [post.id, post.name]));
  const roleName = new Map(platform.roles.map((role) => [role.id, role.name]));
  return platform.users.map((user) => ({
    id: user.id,
    name: user.name,
    deptId: user.deptId,
    deptName: deptName.get(user.deptId) ?? user.deptId,
    postNames: user.postIds.map((id) => postName.get(id) ?? id).join('、'),
    roleNames: user.roleIds.map((id) => roleName.get(id) ?? id).join('、'),
  }));
}

function transferRows(
  scope: TransferScope,
  platform: SelectSourceCtx & { posts: Post[] },
): TransferRow[] {
  switch (scope) {
    case 'users':
      return userRows(platform);
    case 'depts':
      return platform.depts.map((dept) => ({ id: dept.id, name: dept.name }));
    case 'posts':
      return platform.posts.map((post) => ({ id: post.id, name: post.name }));
    case 'roles':
      return platform.roles.map((role) => ({ id: role.id, name: role.name }));
  }
}

const SCOPE_BY_DIMENSION: Record<DimensionKey, TransferScope> = {
  users: 'users',
  depts: 'depts',
  posts: 'posts',
  roles: 'roles',
};

/**
 * 审批人员 / 签字人员 / 抄送人员四维度编辑器（沿用现有 TaskPanel 四行配置）：
 * 人员、部门可「指定」或「引用表单字段」，岗位、角色只能指定；
 * 切换模式且已有数据时先确认再清空（文案与现有系统一致）；
 * 指定模式打开人员选择穿梭框，右侧显示「已选 N」。
 */
export default function AssigneeRulesEditor({
  spec,
  onChange,
  form,
  platform,
  targetPrefix,
}: AssigneeRulesEditorProps) {
  const { modal } = App.useApp();
  const [transferKey, setTransferKey] = useState<DimensionKey | null>(null);

  const personCandidates = useMemo(
    () => assigneeFieldCandidates(form, 'users'),
    [form],
  );
  const deptCandidates = useMemo(
    () => assigneeFieldCandidates(form, 'depts'),
    [form],
  );

  const updateDimension = (key: DimensionKey, next: AssigneeDimension) => {
    onChange({ ...spec, [key]: next });
  };

  const handleModeChange = (
    row: DimensionRowConfig,
    mode: 'specified' | 'formField',
  ) => {
    const dimension = spec[row.key];
    const currentMode =
      dimension.source === 'formField' ? 'formField' : 'specified';
    if (currentMode === mode) {
      return;
    }
    const label = row.label;
    if (mode === 'formField') {
      if (dimensionIds(dimension).length === 0) {
        updateDimension(row.key, { source: 'formField', fieldIds: [] });
        return;
      }
      modal.confirm({
        title: '提示',
        content: `切换为“引用表单字段”后将清空已指定的${label}，是否继续？`,
        okText: '确定',
        cancelText: '取消',
        onOk: () => {
          updateDimension(row.key, { source: 'formField', fieldIds: [] });
        },
      });
      return;
    }
    if (dimension.source === 'formField' && dimension.fieldIds.length > 0) {
      modal.confirm({
        title: '提示',
        content: `切换为“指定${label}”后将清空已引用的表单字段，是否继续？`,
        okText: '确定',
        cancelText: '取消',
        onOk: () => {
          updateDimension(row.key, { source: 'fixed', ids: [] });
        },
      });
      return;
    }
    updateDimension(row.key, { source: 'fixed', ids: [] });
  };

  const openTransfer = (key: DimensionKey) => {
    setTransferKey(key);
  };

  const activeRow = transferKey
    ? ROWS.find((row) => row.key === transferKey)
    : undefined;
  const activeDimension = transferKey ? spec[transferKey] : undefined;
  const activeSelectedIds =
    activeDimension && activeDimension.source === 'fixed'
      ? activeDimension.ids
      : [];

  const renderReferenceLabel = (row: DimensionRowConfig): ReactNode => (
    <span className="lc-wf-radio-label">
      引用表单字段
      <InfoTip
        title="提交时按记录里的字段值确定人员"
        label={`${row.label}引用表单字段`}
        fontSize={12}
      />
    </span>
  );

  return (
    <div className="lc-wf-assignee-editor">
      {ROWS.map((row) => {
        const dimension = spec[row.key];
        const mode =
          dimension.source === 'formField' ? 'formField' : 'specified';
        const selectedCount = dimensionIds(dimension).length;
        const candidates =
          row.key === 'users'
            ? personCandidates
            : row.key === 'depts'
              ? deptCandidates
              : [];
        const selectedFieldIds =
          dimension.source === 'formField' ? dimension.fieldIds : [];
        const options = candidates.map((candidate) => ({
          value: candidate.id,
          label: candidate.label,
        }));
        for (const fieldId of selectedFieldIds) {
          if (!options.some((option) => option.value === fieldId)) {
            const field = form.fields[fieldId];
            options.push({
              value: fieldId,
              label: field?.name ?? fieldId,
            });
          }
        }

        return (
          <div className="lc-wf-assignee-row" key={row.key}>
            <div className="lc-wf-assignee-label">按{row.label}</div>
            <div className="lc-wf-assignee-control">
              <Radio.Group
                value={mode}
                onChange={(event) =>
                  handleModeChange(
                    row,
                    event.target.value as 'specified' | 'formField',
                  )
                }
              >
                <Radio value="specified">指定{row.label}</Radio>
                {row.allowFormField ? (
                  <Radio value="formField">{renderReferenceLabel(row)}</Radio>
                ) : null}
              </Radio.Group>
              <div className="lc-wf-assignee-control-row">
                {mode === 'specified' ? (
                  <>
                    <Button
                      size="small"
                      className="lc-wf-config-btn"
                      onClick={() => openTransfer(row.key)}
                    >
                      配置
                    </Button>
                    <span className="lc-wf-selected-count">
                      已选 {selectedCount}
                    </span>
                  </>
                ) : (
                  <Select<ID[]>
                    mode="multiple"
                    allowClear
                    showSearch={{ optionFilterProp: 'label' }}
                    style={{ width: '100%' }}
                    placeholder={`请选择引用${row.label}`}
                    aria-label={`引用表单字段（${row.label}）`}
                    value={selectedFieldIds}
                    options={options}
                    onChange={(fieldIds) =>
                      updateDimension(row.key, {
                        source: 'formField',
                        fieldIds,
                      })
                    }
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}

      {transferKey && activeRow ? (
        <UserSelectTransferModal
          open
          title={`${targetPrefix}${activeRow.label}`}
          scope={SCOPE_BY_DIMENSION[transferKey]}
          rows={transferRows(SCOPE_BY_DIMENSION[transferKey], platform)}
          depts={platform.depts}
          selectedIds={activeSelectedIds}
          onCancel={() => setTransferKey(null)}
          onConfirm={(ids) => {
            onChange({
              ...spec,
              [transferKey]:
                ids.length > 0 ? { source: 'fixed', ids } : { source: 'none' },
            });
            setTransferKey(null);
          }}
        />
      ) : null}
    </div>
  );
}
