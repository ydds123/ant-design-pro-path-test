import {
  DownloadOutlined,
  ExperimentOutlined,
  MobileOutlined,
} from '@ant-design/icons';
import { useNavigate } from '@umijs/max';
import {
  App,
  Button,
  Divider,
  Drawer,
  FloatButton,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { SERVICE_OPS } from '../engine/constants';
import { ledgerService } from '../engine/service';
import { useDemoState } from '../engine/store';
import type { FaultRule } from '../engine/types';

const FAULT_MODES: Array<{ value: FaultRule['mode']; label: string }> = [
  { value: 'fail', label: '失败' },
  { value: 'timeout', label: '超时' },
  { value: 'conflict', label: '冲突' },
  { value: 'forbidden', label: '无权限' },
];

export default function DemoPanel() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [op, setOp] = useState<string>('listVisibleMenus');
  const [mode, setMode] = useState<FaultRule['mode']>('fail');
  const [text, setText] = useState('模拟失败');
  const [once, setOnce] = useState(true);

  const users = useDemoState((state) => state.platform.users);
  const depts = useDemoState((state) => state.platform.depts);
  const roles = useDemoState((state) => state.platform.roles);
  const ledgers = useDemoState((state) => state.ledgers);
  const faults = useDemoState((state) => state.demo.faults);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const state = useDemoState((current) => current);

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

  const bumpDraft = async (ledgerId: string) => {
    try {
      await ledgerService.demoBumpDraft(ledgerId);
      message.success('已模拟其他配置人员保存了该草稿');
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const resetDemo = async () => {
    try {
      await ledgerService.demoReset();
      window.location.reload();
    } catch (failure) {
      message.error((failure as Error).message);
    }
  };

  const exportState = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'lowcode-demo-state.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const modeLabel = (value: FaultRule['mode']): string =>
    FAULT_MODES.find((item) => item.value === value)?.label ?? value;

  const currentUser = users.find((user) => user.id === currentUserId);
  const currentDept = depts.find((dept) => dept.id === currentUser?.deptId);

  return (
    <>
      <div
        style={{
          position: 'fixed',
          insetInlineEnd: 24,
          insetBlockEnd: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          zIndex: 1000,
        }}
      >
        <Tag color="blue">
          演示身份：{currentUser?.name ?? ''} · {currentDept?.name ?? ''}
        </Tag>
        <FloatButton
          type="primary"
          icon={<ExperimentOutlined />}
          tooltip="演示控制"
          onClick={() => setOpen(true)}
          style={{ position: 'static', inset: 'auto' }}
        />
      </div>
      <Drawer
        title="演示控制"
        size={420}
        open={open}
        onClose={() => setOpen(false)}
      >
        <Typography.Title level={5}>演示身份</Typography.Title>
        <Select
          style={{ width: '100%' }}
          value={currentUserId}
          options={userOptions}
          onChange={switchUser}
        />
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

        <Typography.Title level={5}>失败注入</Typography.Title>
        <Space orientation="vertical" style={{ width: '100%' }} size="small">
          <Select
            style={{ width: '100%' }}
            value={op}
            options={opOptions}
            onChange={setOp}
            showSearch
          />
          <Select
            style={{ width: '100%' }}
            value={mode}
            options={FAULT_MODES}
            onChange={setMode}
          />
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="提示文字"
          />
          <Space>
            <span>仅一次</span>
            <Switch checked={once} onChange={setOnce} />
            <Button type="primary" onClick={addFault}>
              添加
            </Button>
          </Space>
          {faults.length === 0 ? (
            <Typography.Text type="secondary">
              当前没有生效的规则
            </Typography.Text>
          ) : (
            faults.map((rule) => (
              <Space
                key={rule.id}
                style={{ width: '100%', justifyContent: 'space-between' }}
              >
                <Typography.Text>
                  {SERVICE_OPS[rule.op as keyof typeof SERVICE_OPS] ?? rule.op}{' '}
                  / {modeLabel(rule.mode)}
                  {rule.once ? ' / 仅一次' : ''}
                </Typography.Text>
                <Button
                  size="small"
                  danger
                  onClick={() => removeFault(rule.id)}
                >
                  删除
                </Button>
              </Space>
            ))
          )}
        </Space>
        <Divider />

        <Typography.Title level={5}>模拟他人操作</Typography.Title>
        <Select
          style={{ width: '100%', marginBottom: 8 }}
          placeholder="选择有草稿的台账"
          options={draftLedgers.map((ledger) => ({
            value: ledger.id,
            label: ledger.draft?.menu.name ?? ledger.code,
          }))}
          onChange={bumpDraft}
        />
        <Typography.Text type="secondary">
          选择一个有草稿的台账，模拟另一位配置人员保存了一次。
        </Typography.Text>
        <Divider />

        <Typography.Title level={5}>数据</Typography.Title>
        <Space orientation="vertical" style={{ width: '100%' }}>
          <Popconfirm
            title="将清空所有配置与记录并恢复初始数据，确定？"
            onConfirm={resetDemo}
            okText="确定"
            cancelText="取消"
          >
            <Button danger block>
              重置演示数据
            </Button>
          </Popconfirm>
          <Button block icon={<DownloadOutlined />} onClick={exportState}>
            导出当前数据
          </Button>
        </Space>
      </Drawer>
    </>
  );
}
