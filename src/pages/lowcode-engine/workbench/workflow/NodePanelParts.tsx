import {
  ControlOutlined,
  RightOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Button, Input, Select, Tooltip } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import type {
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import type { StatusOption } from './ops';

export type PatchWorkflow = (mutator: (draft: WorkflowConfig) => void) => void;

export function updateWorkflowNode(
  patchWorkflow: PatchWorkflow,
  nodeId: ID,
  mutate: (node: WorkflowNode) => void,
): void {
  patchWorkflow((draft) => {
    const node = draft.nodes.find((item) => item.id === nodeId);
    if (node) {
      mutate(node);
    }
  });
}

export function updateWorkflowEdge(
  patchWorkflow: PatchWorkflow,
  edgeId: ID,
  mutate: (edge: WorkflowEdge) => void,
): void {
  patchWorkflow((draft) => {
    const edge = draft.edges.find((item) => item.id === edgeId);
    if (edge) {
      mutate(edge);
    }
  });
}

export function PanelSection({
  title,
  info,
  extra,
  children,
}: {
  title: string;
  info?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="lc-wf-panel-section">
      <div className="lc-wf-panel-section-head">
        <span className="lc-wf-panel-section-title">
          {title}
          {info ? <InfoTip title={info} label={title} /> : null}
        </span>
        {extra ? (
          <span className="lc-wf-panel-section-extra">{extra}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function FormField({
  label,
  required,
  info,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  info?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="lc-wf-field">
      <div className="lc-wf-field-label">
        {required ? <span className="lc-wf-required">*</span> : null}
        {label}
        {info ? <InfoTip title={info} label={label} /> : null}
      </div>
      {children}
      {hint ? <div className="lc-wf-hint">{hint}</div> : null}
    </div>
  );
}

/** 失焦 / 回车提交的文本输入（对应现有面板 @change 提交时机）。 */
export function CommittedInput({
  value,
  onCommit,
  placeholder,
  maxLength,
  multiline,
  rows,
  id,
  ariaLabel,
}: {
  value: string;
  onCommit: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  id?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (draft !== value) {
      onCommit(draft);
    }
  };

  if (multiline) {
    return (
      <Input.TextArea
        id={id}
        aria-label={ariaLabel ?? placeholder}
        value={draft}
        rows={rows ?? 3}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
      />
    );
  }
  return (
    <Input
      id={id}
      aria-label={ariaLabel ?? placeholder}
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onPressEnter={commit}
    />
  );
}

export function StatusSelect({
  value,
  options,
  onChange,
  invalid,
  ariaLabel,
}: {
  value: ID | null;
  options: StatusOption[];
  onChange: (value: ID | null) => void;
  invalid?: boolean;
  ariaLabel?: string;
}) {
  return (
    <Select<ID>
      allowClear
      showSearch={{ optionFilterProp: 'label' }}
      style={{ width: '100%' }}
      placeholder="请选择"
      aria-label={ariaLabel ?? '节点状态'}
      status={invalid ? 'error' : undefined}
      value={value ?? undefined}
      options={options.map((option) => ({
        value: option.id,
        label: option.label,
      }))}
      onChange={(next) => onChange(next ?? null)}
    />
  );
}

/** 浅蓝一行「配置」入口（表单内容 / 节点操作配置），右侧显示配置状态。 */
export function ConfigRow({
  label,
  status,
  onClick,
  icon,
  ariaLabel,
}: {
  label: string;
  status: string;
  onClick: () => void;
  icon?: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Button
      block
      color="primary"
      variant="filled"
      className="lc-wf-config-row lc-wf-focusable"
      aria-label={ariaLabel ?? `${label}：${status}`}
      onClick={onClick}
    >
      <span className="lc-wf-config-row-left">
        <span className="lc-wf-config-row-icon">
          {icon ?? <SettingOutlined />}
        </span>
        <span className="lc-wf-config-row-label">{label}</span>
      </span>
      <span className="lc-wf-config-row-right">
        <span>{status}</span>
        <RightOutlined />
      </span>
    </Button>
  );
}

/** 节点面板顶部「校验未通过：…」提示。 */
export function IssueBanner({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <div className="lc-wf-issue-banner" role="alert">
      校验未通过：{message}
    </div>
  );
}

export function OperationConfigIcon() {
  return <ControlOutlined />;
}

export function SettingsIcon() {
  return <SettingOutlined />;
}

export function SmallActionButton({
  children,
  onClick,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  title?: string;
}) {
  return (
    <Tooltip title={title}>
      <Button type="link" size="small" onClick={onClick}>
        {children}
      </Button>
    </Tooltip>
  );
}
