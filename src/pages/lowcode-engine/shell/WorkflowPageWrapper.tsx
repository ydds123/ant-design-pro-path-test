import { useModel } from '@umijs/max';
import { Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useDemoState } from '../engine/store';
import { autoSyncHazard } from '../shared/autoSyncHazard';
import WorkflowCenterPage from '../workflow-center';
import DemoPanel from './DemoPanel';
import { getLedgerMenuSignature } from './layoutMenu';

/**
 * 「流程审批」菜单路由的外壳：与 LowcodeWrapper 相同的演示数据同步、
 * 菜单刷新与演示面板，但页面本身是顶层独立路由（与「台账配置引擎」菜单同级）。
 */
export default function WorkflowPageWrapper() {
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
        <Spin />
        <span style={{ marginInlineStart: 8 }}>正在同步演示数据…</span>
      </div>
    );
  }

  return (
    <>
      <WorkflowCenterPage />
      <DemoPanel />
    </>
  );
}
