import {
  DownloadOutlined,
  ExperimentOutlined,
  MobileOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useNavigate } from '@umijs/max';
import {
  App,
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { type ChangeEvent, useRef, useState } from 'react';
import { SERVICE_OPS } from '../engine/constants';
import { SIGN_METHOD_OPTIONS } from '../engine/rules/workflowSign';
import { ledgerService } from '../engine/service';
import {
  exportStateText,
  importStateText,
  readBackupText,
  updateState,
  useDemoState,
} from '../engine/store';
import { nowStr } from '../engine/time';
import type { FaultRule } from '../engine/types';
import InfoTip from '../shared/InfoTip';
import { clearAllApprovalDraftCaches } from '../shared/workflow/approvalDraftCache';

const FAULT_MODES: Array<{ value: FaultRule['mode']; label: string }> = [
  { value: 'fail', label: '失败' },
  { value: 'timeout', label: '超时' },
  { value: 'conflict', label: '冲突' },
  { value: 'forbidden', label: '无权限' },
];

/** 重置演示数据会丢什么（R2-C D-14：确认框要列出后果）。 */
const RESET_CONSEQUENCES = [
  '全部台账（含你自建的台账）、草稿与正式版本',
  '全部业务记录与明细',
  '失败注入规则与一次性规则的触发痕迹',
  '当前演示身份恢复为初始配置人员',
  '建议先「导出演示数据」留底',
];

/** 业务时区下的文件名时间片段：YYYYMMDD-HHmm。 */
function fileStamp(): string {
  const compact = nowStr().slice(0, 16).replace(/[-: ]/g, '');
  return `${compact.slice(0, 8)}-${compact.slice(8, 12)}`;
}

function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function DemoPanel() {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [op, setOp] = useState<string>('listVisibleMenus');
  const [mode, setMode] = useState<FaultRule['mode']>('fail');
  const [text, setText] = useState('模拟失败');
  const [once, setOnce] = useState(true);
  // 右上角身份标签可收起：默认显示（README D5），需要时可在演示控制里隐藏。
  const [showIdentity, setShowIdentity] = useState(true);
  const [backupAvailable, setBackupAvailable] = useState(
    () => readBackupText() !== null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const users = useDemoState((state) => state.platform.users);
  const depts = useDemoState((state) => state.platform.depts);
  const roles = useDemoState((state) => state.platform.roles);
  const ledgers = useDemoState((state) => state.ledgers);
  const faults = useDemoState((state) => state.demo.faults);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const signatureMethod = useDemoState(
    (state) => state.platform.signatureMethod,
  );
  const userSignatures = useDemoState(
    (state) => state.platform.userSignatures ?? {},
  );

  const userOptions = users.map((user) => {
    const dept = depts.find((item) => item.id === user.deptId);
    const roleNames = roles
      .filter((role) => user.roleIds.includes(role.id))
      .map((role) => role.name)
      .join('、');
    return {
      value: user.id,
      label: `${user.name} · ${dept?.name ?? ''} · ${roleNames}`,
    };
  });

  const draftLedgers = ledgers.filter((ledger) => ledger.draft);
  // R2：演示控制自己的四个操作不走失败注入，下拉里也不提供
  const opOptions = Object.entries(SERVICE_OPS)
    .filter(([key]) => !key.startsWith('demo'))
    .map(([value, label]) => ({ value, label }));

  const switchUser = async (userId: string) => {
    try {
      await ledgerService.demoSwitchUser(userId);
      const user = users.find((item) => item.id === userId);
      message.success(`已切换为 ${user?.name ?? ''}`);
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const addFault = async () => {
    try {
      const rule: FaultRule = {
        id: `fault-${Date.now()}`,
        op,
        mode,
        message: text.trim() || '模拟失败',
        once,
      };
      await ledgerService.demoSetFaults([...faults, rule]);
      message.success('已添加失败注入规则');
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const removeFault = async (id: string) => {
    try {
      await ledgerService.demoSetFaults(
        faults.filter((item) => item.id !== id),
      );
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const bumpDraft = (ledgerId: string) => {
    const ledger = draftLedgers.find((item) => item.id === ledgerId);
    // 选中即执行会误触，先确认（R2-C D-16）。
    modal.confirm({
      title: '模拟他人保存操作',
      content: `将模拟另一位配置人员在「${ledger?.draft?.menu.name ?? ledgerId}」保存了一次草稿。`,
      okText: '模拟保存',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.demoBumpDraft(ledgerId);
          message.success('已模拟其他配置人员保存了该草稿');
        } catch (failure) {
          message.error((failure as Error).message);
        }
      },
    });
  };

  const resetDemo = async () => {
    try {
      await ledgerService.demoReset();
      clearAllApprovalDraftCaches();
      window.location.reload();
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const changeSignatureMethod = (
    value: 'face' | 'nfc' | 'password' | 'mixed',
  ) => {
    updateState((draft) => {
      draft.platform.signatureMethod = value;
    });
    const label =
      SIGN_METHOD_OPTIONS.find((item) => item.value === value)?.label ?? value;
    message.success(`签字识别方式已切换为「${label}」`);
  };

  const clearUserSignatures = () => {
    updateState((draft) => {
      draft.platform.userSignatures = {};
    });
    message.success('已清空电子签名');
  };

  const confirmReset = () => {
    modal.confirm({
      title: '重置演示数据',
      content: (
        <div>
          <div style={{ marginBottom: 8 }}>
            将清空以下内容并恢复初始演示数据，操作不可恢复：
          </div>
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {RESET_CONSEQUENCES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ),
      okText: '清空并重置',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: resetDemo,
    });
  };

  const exportData = () => {
    downloadText(`lowcode-demo-${fileStamp()}.json`, exportStateText());
  };

  const exportBackup = () => {
    const backup = readBackupText();
    if (backup === null) {
      setBackupAvailable(false);
      return;
    }
    downloadText(`lowcode-demo-backup-${fileStamp()}.json`, backup);
  };

  const pickImportFile = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      modal.confirm({
        title: '导入演示数据',
        content:
          '将用文件中的数据替换当前演示数据，当前数据不会保留。建议先导出。',
        okText: '确认导入',
        cancelText: '取消',
        onOk: () => {
          try {
            importStateText(text);
            clearAllApprovalDraftCaches();
            window.location.reload();
          } catch (failure) {
            message.error((failure as Error).message);
          }
        },
      });
    };
    reader.onerror = () => {
      message.error('文件读取失败，请重试');
    };
    reader.readAsText(file);
  };

  const modeLabel = (value: FaultRule['mode']): string =>
    FAULT_MODES.find((item) => item.value === value)?.label ?? value;

  const currentUser = users.find((user) => user.id === currentUserId);
  const currentDept = depts.find((dept) => dept.id === currentUser?.deptId);
  const identityText = `演示身份：${currentUser?.name ?? ''} · ${currentDept?.name ?? ''}`;

  return (
    <>
      <div
        style={{
          position: 'fixed',
          // 贴近右上角头像区域左侧：头像区宽约 136px + 右侧留白 16px + 间距 8px。
          insetInlineEnd: 160,
          insetBlockStart: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          height: 32,
          zIndex: 1000,
          // 容器不吃点击：身份标签纯展示，演示控制按钮可交互。
          pointerEvents: 'none',
        }}
      >
        {showIdentity ? (
          <Tag
            color="blue"
            style={{ marginInlineEnd: 0, pointerEvents: 'none' }}
          >
            {identityText}
          </Tag>
        ) : null}
        <div style={{ pointerEvents: 'auto' }}>
          <Tooltip title={identityText}>
            <Button
              type="text"
              size="small"
              icon={<ExperimentOutlined />}
              aria-label="演示控制"
              onClick={() => {
                setBackupAvailable(readBackupText() !== null);
                setOpen(true);
              }}
              style={{ width: 32, height: 32, paddingInline: 8 }}
            />
          </Tooltip>
        </div>
      </div>
      <Drawer
        title="演示控制"
        size={420}
        open={open}
        onClose={() => setOpen(false)}
      >
        <Typography.Title level={5}>演示身份</Typography.Title>
        <Form layout="vertical" component={false}>
          <Form.Item label="当前演示身份" htmlFor="demo-current-user">
            <Select
              id="demo-current-user"
              style={{ width: '100%' }}
              value={currentUserId}
              options={userOptions}
              onChange={switchUser}
            />
          </Form.Item>
        </Form>
        <Form layout="vertical" component={false}>
          <Form.Item
            label="在右上角显示当前演示身份"
            htmlFor="demo-show-identity"
          >
            <Switch
              id="demo-show-identity"
              aria-label="在右上角显示当前演示身份"
              checked={showIdentity}
              onChange={setShowIdentity}
            />
          </Form.Item>
        </Form>
        <Button
          block
          style={{ marginTop: 12 }}
          onClick={() => {
            setOpen(false);
            navigate('/lowcode-engine/roles');
          }}
        >
          角色授权
        </Button>
        <Button
          block
          icon={<MobileOutlined />}
          style={{ marginTop: 8 }}
          onClick={() => {
            setOpen(false);
            navigate('/lowcode-engine/app');
          }}
        >
          打开 APP 模拟器
        </Button>
        <Divider />

        <Typography.Title level={5}>签字演示</Typography.Title>
        <Form layout="vertical" component={false}>
          <Form.Item label="签字识别方式" htmlFor="demo-signature-method">
            <Select
              id="demo-signature-method"
              style={{ width: '100%' }}
              value={signatureMethod}
              options={SIGN_METHOD_OPTIONS}
              onChange={changeSignatureMethod}
            />
          </Form.Item>
        </Form>
        <Button block onClick={clearUserSignatures}>
          清空电子签名
        </Button>
        <Typography.Text
          type="secondary"
          style={{ display: 'block', marginTop: 8, fontSize: 12 }}
        >
          {`当前电子签名库：${Object.keys(userSignatures).length} 人`}
        </Typography.Text>
        <Divider />

        <Typography.Title level={5}>失败注入</Typography.Title>
        {/* 四个控件各有标签，添加按钮独占一行（R2-C D-11）。 */}
        <Form layout="vertical" component={false}>
          <Form.Item label="操作" htmlFor="demo-fault-op">
            <Select
              id="demo-fault-op"
              style={{ width: '100%' }}
              value={op}
              options={opOptions}
              onChange={setOp}
              showSearch={{ optionFilterProp: 'label' }}
            />
          </Form.Item>
          <Form.Item label="失败方式" htmlFor="demo-fault-mode">
            <Select
              id="demo-fault-mode"
              style={{ width: '100%' }}
              value={mode}
              options={FAULT_MODES}
              onChange={setMode}
            />
          </Form.Item>
          <Form.Item label="提示文字" htmlFor="demo-fault-text">
            <Input
              id="demo-fault-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="提示文字"
            />
          </Form.Item>
          <Form.Item
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                仅生效一次
                <InfoTip
                  label="仅生效一次"
                  title="「仅一次」的规则触发后自动移除，不会留在列表里。"
                />
              </span>
            }
            htmlFor="demo-fault-once"
            style={{ marginBottom: 8 }}
          >
            <Switch
              id="demo-fault-once"
              aria-label="仅生效一次"
              checked={once}
              onChange={setOnce}
            />
          </Form.Item>
        </Form>
        <Button
          type="primary"
          block
          onClick={addFault}
          aria-label="添加失败注入"
        >
          添加
        </Button>
        <Space
          orientation="vertical"
          style={{ width: '100%', marginTop: 12 }}
          size="small"
        >
          {faults.length === 0 ? (
            <Typography.Text type="secondary">
              当前没有生效的规则
            </Typography.Text>
          ) : (
            faults.map((rule) => (
              <div
                key={rule.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <Typography.Text>
                    {SERVICE_OPS[rule.op as keyof typeof SERVICE_OPS] ??
                      rule.op}{' '}
                    / {modeLabel(rule.mode)}
                    {rule.once ? ' / 仅一次' : ''}
                  </Typography.Text>
                  <div
                    style={{
                      color: 'rgba(0,0,0,0.45)',
                      fontSize: 12,
                      wordBreak: 'break-all',
                    }}
                  >
                    {`提示文字：${rule.message}`}
                  </div>
                </div>
                <Button
                  size="small"
                  danger
                  aria-label={`删除失败注入规则 ${rule.id}`}
                  onClick={() => removeFault(rule.id)}
                >
                  删除
                </Button>
              </div>
            ))
          )}
        </Space>
        <Divider />

        <Typography.Title level={5}>模拟他人操作</Typography.Title>
        <Form layout="vertical" component={false}>
          <Form.Item
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                有草稿的台账
                <InfoTip
                  label="有草稿的台账"
                  title="选择一个有草稿的台账，模拟另一位配置人员保存了一次。"
                />
              </span>
            }
            htmlFor="demo-bump-draft"
          >
            <Select
              id="demo-bump-draft"
              style={{ width: '100%' }}
              placeholder="选择有草稿的台账"
              options={draftLedgers.map((ledger) => ({
                value: ledger.id,
                label: ledger.draft?.menu.name ?? ledger.code,
              }))}
              onChange={bumpDraft}
            />
          </Form.Item>
        </Form>
        <Divider />

        <Typography.Title level={5}>数据</Typography.Title>
        <Space orientation="vertical" style={{ width: '100%' }}>
          <Button danger block onClick={confirmReset}>
            重置演示数据
          </Button>
          <Button block icon={<DownloadOutlined />} onClick={exportData}>
            导出演示数据
          </Button>
          <Button block icon={<UploadOutlined />} onClick={pickImportFile}>
            导入演示数据
          </Button>
          {backupAvailable ? (
            <Button block icon={<DownloadOutlined />} onClick={exportBackup}>
              导出备份
            </Button>
          ) : null}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </Space>
      </Drawer>
    </>
  );
}
