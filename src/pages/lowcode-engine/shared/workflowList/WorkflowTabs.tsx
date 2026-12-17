import { Tabs, theme } from 'antd';
import type {
  WorkflowDocPage,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import { formatCount, WORKFLOW_TABS } from './tabs';

export interface WorkflowTabsProps {
  activeKey: WorkflowDocTab;
  tabCounts: Partial<WorkflowDocPage['tabCounts']>;
  onChange: (tab: WorkflowDocTab) => void;
  /** default = Web 集中页/台账页文案带括号计数；app = APP 页签带圆角角标 */
  variant?: 'default' | 'app';
}

/**
 * 流程审批五页签（我的暂存 / 我发起的 / 我的待办 / 我的已办 / 全部），带数量。
 * 集中页、Web 台账审批列表与 APP 台账审批列表共用。
 */
export default function WorkflowTabs({
  activeKey,
  tabCounts,
  onChange,
  variant = 'default',
}: WorkflowTabsProps) {
  const { token } = theme.useToken();

  if (variant === 'app') {
    return (
      <Tabs
        className="lc-app-workflow-tabs"
        activeKey={activeKey}
        onChange={(key) => onChange(key as WorkflowDocTab)}
        tabBarGutter={0}
        tabBarStyle={{
          margin: 0,
          padding: '0 4px',
          position: 'sticky',
          top: 0,
          zIndex: 3,
          background: token.colorBgContainer,
        }}
        items={WORKFLOW_TABS.map((tab) => {
          const active = tab.key === activeKey;
          const count = tabCounts[tab.key] ?? 0;
          return {
            key: tab.key,
            label: (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                  fontSize: 13,
                  fontWeight: active ? 600 : 400,
                }}
              >
                {tab.label}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: 14,
                    height: 16,
                    lineHeight: '16px',
                    padding: '0 3px',
                    borderRadius: 8,
                    fontSize: 12,
                    textAlign: 'center',
                    fontVariantNumeric: 'tabular-nums',
                    color: active
                      ? token.colorTextLightSolid
                      : token.colorTextSecondary,
                    background: active
                      ? token.colorPrimary
                      : token.colorFillTertiary,
                  }}
                >
                  {formatCount(count)}
                </span>
              </span>
            ),
          };
        })}
      />
    );
  }

  return (
    <Tabs
      activeKey={activeKey}
      onChange={(key) => onChange(key as WorkflowDocTab)}
      items={WORKFLOW_TABS.map((tab) => ({
        key: tab.key,
        label: (
          <span>
            {tab.label}{' '}
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              ({formatCount(tabCounts[tab.key] ?? 0)})
            </span>
          </span>
        ),
      }))}
    />
  );
}
