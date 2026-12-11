import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BuildOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  EnvironmentOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  FireOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import type { ReactElement } from 'react';

/** 图标库的 key → 组件（覆盖 T01 种子两端图标库的全部 key）。 */
const ICON_NODES: Record<string, ReactElement> = {
  AppstoreOutlined: <AppstoreOutlined />,
  ToolOutlined: <ToolOutlined />,
  SafetyCertificateOutlined: <SafetyCertificateOutlined />,
  AlertOutlined: <AlertOutlined />,
  FileTextOutlined: <FileTextOutlined />,
  DatabaseOutlined: <DatabaseOutlined />,
  SettingOutlined: <SettingOutlined />,
  TeamOutlined: <TeamOutlined />,
  ScheduleOutlined: <ScheduleOutlined />,
  EnvironmentOutlined: <EnvironmentOutlined />,
  FireOutlined: <FireOutlined />,
  ExperimentOutlined: <ExperimentOutlined />,
  DashboardOutlined: <DashboardOutlined />,
  ProfileOutlined: <ProfileOutlined />,
  BuildOutlined: <BuildOutlined />,
  AuditOutlined: <AuditOutlined />,
};

/** 按图标库的 key 渲染 @ant-design/icons 组件；未知 key 返回 null。 */
export function MenuIcon({
  iconKey,
}: {
  iconKey: string | null | undefined;
}): ReactElement | null {
  if (!iconKey) {
    return null;
  }
  return ICON_NODES[iconKey] ?? null;
}
