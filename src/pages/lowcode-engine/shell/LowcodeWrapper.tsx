import { Outlet, useModel } from '@umijs/max';
import { Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useDemoState } from '../engine/store';
import { autoSyncHazard } from '../shared/autoSyncHazard';
import DemoPanel from './DemoPanel';
import { getLedgerMenuSignature } from './layoutMenu';

/**
 * 所有 /lowcode-engine/* 路由的 wrapper：渲染页面与演示面板。
 * 只有在「可见台账或演示身份」变化时才让 ProLayout 重算左侧菜单，
 * 无关写操作（如添加失败注入规则）不得触发菜单刷新。
 *
 * 说明：刷新用的是 @@initialState 的 refresh()，不是 setInitialState((s) => ({ ...s }))。
 * umi 的 model 插件对模型状态做深比较（src/.umi/plugin-model/index.tsx 的 isEqual），
 * 内容不变的 setInitialState 会被跳过，ProLayout 根本不会重渲染；refresh() 会先把
 * loading 置 true，状态确实不同，ProLayout 才会重新计算菜单。首次挂载不刷新（菜单本来就是新的）。
 */
export default function LowcodeWrapper() {
  const signature = useDemoState(() => getLedgerMenuSignature());
  const { refresh } = useModel('@@initialState');
  const mounted = useRef(false);
  const [syncing, setSyncing] = useState(true);

  useEffect(() => {
    let active = true;
    autoSyncHazard()
      .catch((error) => {
        console.warn('演示数据自动同步失败', error);
      })
      .finally(() => {
        if (active) {
          setSyncing(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    refresh();
  }, [signature, refresh]);

  if (syncing) {
    return (
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Spin tip="正在同步演示数据…" />
      </div>
    );
  }

  return (
    <>
      <Outlet />
      <DemoPanel />
    </>
  );
}
