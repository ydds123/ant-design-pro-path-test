import { ArrowRightOutlined } from '@ant-design/icons';
import { Button, Select, Tag } from 'antd';
import CommonTable from '@/components/CommonTable';
import { pageStates } from './data';
import { basePath, pages, primaryScenes } from './navigation';
import { go, IndexShell } from './shared';

export default function PrototypeIndex() {
  return (
    <IndexShell>
      <Button href={`${basePath}/mobile`}>打开 APP 原型</Button>
      {[
        {
          label: '配置端页面',
          rows: pages.filter((page) => page.chapter.startsWith('2.')),
        },
        {
          label: '运行端页面',
          rows: pages.filter((page) => page.chapter.match(/^[345]\./)),
        },
      ].map(({ label, rows }) => (
        <CommonTable<(typeof pages)[number]>
          key={label}
          headerTitle={label}
          rowKey="id"
          options={false}
          search={false}
          pagination={false}
          dataSource={rows}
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
              title: '常用场景',
              render: (_, p) => (
                <Select<string>
                  aria-label={`${p.short}演示状态`}
                  style={{ width: 175 }}
                  placeholder="选择场景"
                  options={primaryScenes(p.id, pageStates[p.id]).map(
                    (value) => ({
                      value,
                      label: value,
                    }),
                  )}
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
      ))}
    </IndexShell>
  );
}
