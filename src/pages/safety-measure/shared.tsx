import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import {
  Button,
  Card,
  ConfigProvider,
  Input,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { type ReactNode, useState } from 'react';
import CommonTable from '@/components/CommonTable';
import type { ApplicabilityOption } from './applicability';
import { type ConfigField, signerSummary } from './measure-edit/fieldRows';
import { basePath, type PageId, pages, primaryScenes } from './navigation';
import styles from './style.module.css';
import './surfaces.css';

export interface Measure {
  id: string;
  ticket: string;
  levels: string[];
  group: string;
  text: string;
  signers: string[][];
  signerNames?: string[];
  signerApplicabilities?: ApplicabilityOption[][];
  configFields?: ConfigField[];
  editable: boolean;
  viewable?: boolean;
  deletable?: boolean;
  contentType?: string;
  fields?: {
    name: string;
    type: string;
    value: string;
    editable?: boolean;
    required?: boolean;
  }[];
}
export const baseRows: Measure[] = [
  {
    id: 'A',
    ticket: '动火作业',
    levels: ['特级', '一级', '二级'],
    group: '现场准备',
    text: '清理作业区可燃物',
    signers: [['制定人'], ['落实人']],
    signerNames: ['制定人', '落实人'],
    editable: true,
  },
  {
    id: 'B',
    ticket: '动火作业',
    levels: ['二级'],
    group: '应急准备',
    text: '准备灭火器（　）具',
    signers: [['制定人'], ['落实人']],
    signerNames: ['制定人', '落实人'],
    editable: true,
  },
];

const additionalRows: Measure[] = [
  '核对作业区隔离标识',
  '确认现场联络方式',
  '检查作业区照明',
  '核对疏散指示标识',
  '检查消防通道',
  '确认应急器材存放点',
  '检查警戒线标志',
  '复核应急联络卡',
  '核对作业区边界',
  '确认集合点标识',
].map((text, index) => ({
  ...baseRows[index % 2],
  id: String.fromCharCode(67 + index),
  levels: ['一级'],
  text,
  signerNames: ['制定人', '落实人'],
  fields:
    index === 0
      ? [
          {
            name: '现场提示',
            type: '单行文本',
            value: '核对作业区隔离标识',
            editable: false,
            required: false,
          },
        ]
      : [],
  signers: index === 0 ? [['不限角色'], ['巡检员']] : [['制定人'], ['落实人']],
}));

const prefix = 'safety-preview-v60:';
export function loadDemo<T>(key: string, fallback: T): T {
  try {
    const item = sessionStorage.getItem(prefix + key);
    return item ? JSON.parse(item) : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}
export function saveDemo<T>(key: string, value: T) {
  sessionStorage.setItem(prefix + key, JSON.stringify(value));
}
type Dataset = 'primary' | 'paging' | 'permission';
export function setDataset(mode: Dataset) {
  saveDemo('dataset', mode);
}
export function readRows(): Measure[] {
  const mode = loadDemo<Dataset>('dataset', 'primary');
  const saved = loadDemo<Measure[] | null>(`rows:${mode}`, null);
  if (saved) return saved;
  const rows: Measure[] = [
    ...baseRows,
    {
      id: 'CUSTOM-01',
      ticket: '设备点检票',
      levels: [],
      group: '设备准备',
      text: '核对设备点检标识',
      signers: [['不限角色']],
      signerNames: ['确认人'],
      editable: true,
    },
    ...additionalRows,
  ];
  if (mode === 'paging') {
    rows.push(
      ...Array.from({ length: 45 }, (_, index) => ({
        ...baseRows[index % 2],
        id: `PAGING-${index + 1}`,
        text: `检查临时标识 ${index + 1}`,
      })),
    );
  }
  const names = [...new Set(rows.map((row) => row.group))];
  return structuredClone(
    names.flatMap((name) => rows.filter((row) => row.group === name)),
  ).map((row, i) =>
    mode === 'permission' && i === 1 ? { ...row, editable: false } : row,
  );
}
export function writeRows(rows: Measure[]) {
  saveDemo(`rows:${loadDemo<Dataset>('dataset', 'primary')}`, rows);
}
export function readSelection(): string[] {
  return loadDemo('selection', []);
}
export function writeSelection(keys: string[]) {
  saveDemo('selection', keys);
}
export function go(path: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params);
  if (path === 'config-list' && !query.has('state'))
    query.set('state', loadDemo('listScene', '配置列表'));
  const qs = query.toString();
  history.push(basePath + (path ? `/${path}` : '') + (qs ? `?${qs}` : ''));
}
export function useScene<T extends string>(
  states: readonly T[],
): [T, (value: T) => void] {
  const { search, pathname } = useLocation();
  const qs = new URLSearchParams(search);
  const requested = qs.get('state') as T;
  const current = states.includes(requested) ? requested : states[0];
  return [
    current,
    (value: T) => {
      const next = new URLSearchParams(history.location.search);
      next.set('state', value);
      history.replace({ pathname, search: next.toString() });
    },
  ];
}

type ShellProps = { page?: PageId; children: ReactNode; controls?: ReactNode };
function Shell({ page, children, controls }: ShellProps) {
  const info = pages.find((item) => item.id === page);
  const title = info ? info.name : '安全措施组件原型索引';
  return (
    <ConfigProvider locale={zhCN}>
      <main className={`safety-preview ${styles.shell}`}>
        <PageContainer
          title={title}
          header={{
            breadcrumb: {
              items: info
                ? [
                    { title: <a href={basePath}>原型索引</a> },
                    { title: info.short },
                  ]
                : [{ title: '组件管理' }, { title: '原型索引' }],
            },
            subTitle: info?.id,
            extra: info ? (
              <Space>
                <Tag color={info.kind === '新增功能' ? 'blue' : 'default'}>
                  {info.kind}
                </Tag>
                <Tag>样式优化（{info.ui}）</Tag>
                <Typography.Text type="secondary">
                  PRD §{info.chapter}
                </Typography.Text>
              </Space>
            ) : (
              <Typography.Text type="secondary">
                Web 原型 · PRD v6.0
              </Typography.Text>
            ),
          }}
        >
          {controls}
          <section
            className={styles.stage}
            data-prototype-stage={page || 'index'}
          >
            {children}
          </section>
        </PageContainer>
      </main>
    </ConfigProvider>
  );
}
export function IndexShell({ children }: { children: ReactNode }) {
  return <Shell>{children}</Shell>;
}
export function Frame<T extends string>({
  page,
  states,
  scene,
  onScene,
  children,
}: {
  page: PageId;
  states: readonly T[];
  scene: T;
  onScene: (s: T) => void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const exporting =
    new URLSearchParams(useLocation().search).get('export') === '1';
  const main = primaryScenes(page, states);
  const visible = expanded
    ? states
    : states.filter((state) => main.includes(state) || state === scene);
  return (
    <Shell
      page={page}
      controls={
        exporting ? undefined : (
          <Card size="small" variant="borderless" className={styles.scenes}>
            <Space wrap size={[6, 6]}>
              <Typography.Text type="secondary">场景</Typography.Text>
              {visible.map((item) => (
                <Button
                  size="small"
                  key={item}
                  type={scene === item ? 'primary' : 'default'}
                  data-demo-state={item}
                  aria-pressed={scene === item}
                  onClick={() => onScene(item)}
                >
                  {item}
                </Button>
              ))}
              {states.length > main.length && (
                <Button
                  type="link"
                  size="small"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? '收起更多状态' : '更多状态'}
                </Button>
              )}
            </Space>
          </Card>
        )
      }
    >
      {children}
    </Shell>
  );
}
export function ListBackdrop({
  rows = readRows(),
  hidden = true,
}: {
  rows?: Measure[];
  hidden?: boolean;
} = {}) {
  return (
    <div aria-hidden={hidden} inert={hidden}>
      <Card variant="borderless" className={styles.backFilter}>
        <Space size="large" wrap>
          <Space>
            票种
            <Select
              aria-label="背景票种"
              style={{ width: 180 }}
              placeholder="请选择"
              open={false}
            />
          </Space>
          <Space>
            分组
            <Input readOnly placeholder="请输入分组" />
          </Space>
          <Space>
            <Button type="primary">查询</Button>
            <Button>重置</Button>
          </Space>
        </Space>
      </Card>
      <CommonTable<Measure>
        headerTitle="措施配置"
        rowKey="id"
        size="middle"
        search={false}
        options={false}
        pagination={false}
        tableLayout="fixed"
        rowSelection={{ columnWidth: 44, selectedRowKeys: [] }}
        toolBarRender={() => [
          <Button type="primary" key="new">
            新增
          </Button>,
          <Button key="batch" disabled>
            批量配置签字人
          </Button>,
          <Button key="order">调整顺序</Button>,
          <Button key="download">下载模板</Button>,
          <Button key="import">导入</Button>,
          <Button key="export">导出</Button>,
        ]}
        dataSource={rows.slice(0, 50)}
        columns={[
          { title: '票种', dataIndex: 'ticket' },
          { title: '适用等级', render: (_, r) => r.levels.join('、') || '-' },
          { title: '分组', dataIndex: 'group' },
          { title: '措施内容', dataIndex: 'text' },
          {
            title: '签字人',
            render: (_, r) => signerSummary(r),
          },
          {
            title: '操作',
            render: () => (
              <Space>
                <Button type="link" size="small">
                  修改
                </Button>
                <Button type="link" size="small" danger>
                  删除
                </Button>
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}
