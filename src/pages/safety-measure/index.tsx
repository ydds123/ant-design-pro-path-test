import { ArrowRightOutlined } from '@ant-design/icons';
import { Card, Collapse, Select, Tag, Typography } from 'antd';
import CommonTable from '@/components/CommonTable';
import { laterPages, pageStates } from './data';
import { basePath, pages } from './navigation';
import { go, IndexShell } from './shared';

export default function PrototypeIndex() {
  return (
    <IndexShell>
      <CommonTable<(typeof pages)[number]>
        headerTitle="配置端页面"
        rowKey="id"
        options={false}
        search={false}
        pagination={false}
        dataSource={[...pages]}
        toolbar={{ subTitle: '二级动火票 · 示例工坊甲（虚构）' }}
        columns={[
          { title: '页面编号', dataIndex: 'id', width: 108 },
          {
            title: '页面名称',
            render: (_, p) => <a href={`${basePath}/${p.path}`}>{p.name}</a>,
          },
          {
            title: '功能类型',
            render: (_, p) => (
              <Tag color={p.kind === '新增功能' ? 'blue' : 'default'}>
                {p.kind}
              </Tag>
            ),
          },
          { title: 'PRD 章节', render: (_, p) => `§${p.chapter}` },
          {
            title: '演示状态',
            render: (_, p) => (
              <Select<string>
                aria-label={`${p.short}演示状态`}
                style={{ width: 175 }}
                placeholder={`选择状态（${pageStates[p.id].length}）`}
                options={pageStates[p.id].map((value) => ({
                  value,
                  label: value,
                }))}
                onChange={(state) => go(p.path, { state })}
              />
            ),
          },
          {
            title: '操作',
            width: 94,
            render: (_, p) => (
              <a href={`${basePath}/${p.path}`}>
                打开 <ArrowRightOutlined />
              </a>
            ),
          },
        ]}
      />
      <Card size="small" variant="borderless" style={{ marginTop: 16 }}>
        <Collapse
          ghost
          items={[
            {
              key: 'later',
              label: '运行端页面 · 后续制作',
              children: (
                <Typography.Text type="secondary">
                  {laterPages.join('　 /　')}
                </Typography.Text>
              ),
            },
          ]}
        />
      </Card>
    </IndexShell>
  );
}
