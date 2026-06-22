import { Drawer, Empty, Spin, Tabs } from 'antd';
import { FileTextOutlined, CloseOutlined } from '@ant-design/icons';
import { useLocation, useModel, request } from '@umijs/max';
import { useCallback, useEffect, useMemo, useState } from 'react';
import prdMap from '@/prd';
import type { PrdEntry, PrdSection, PrdTableData } from '@/prd/types';
import EditableTable from './EditableTable';
import styles from './index.module.css';

function HtmlBlock({ html }: { html: string }) {
  return (
    <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

interface TableChange {
  column: string;
  oldValue: string;
  newValue: string;
  _key: string;
}

function SectionRenderer({ sections, editable, tabLabel, onChange }: {
  sections: PrdSection[];
  editable: boolean;
  tabLabel: string;
  onChange: (tabLabel: string, sectionIdx: number, change: TableChange) => void;
}) {
  return (
    <>
      {sections.map((s, i) =>
        s.type === 'html'
          ? <HtmlBlock key={i} html={s.html} />
          : <EditableTable key={i} data={s.table} editable={editable} onChange={(c) => onChange(tabLabel, i, c)} />,
      )}
    </>
  );
}

interface PersistedTables {
  tables: Record<string, { columns: { title: string; dataIndex: string; width?: string }[]; rows: Record<string, string>[] }>;
}

function mergePersistedRows(skeleton: PrdEntry, persisted: PersistedTables | null): PrdEntry {
  if (!persisted) return skeleton;
  const tableEntries = Object.entries(persisted.tables);
  let tableIdx = 0;

  for (const tab of skeleton.tabs) {
    for (const section of tab.sections) {
      if (section.type !== 'table') continue;
      const [name, pTable] = tableEntries[tableIdx] ?? [];
      if (pTable) {
        const skCols = section.table.columns.map((c) => c.dataIndex).join(',');
        const pCols = pTable.columns.map((c) => c.dataIndex).join(',');
        if (skCols === pCols) {
          section.table.rows = pTable.rows;
        }
        section.table.name = name;
      }
      tableIdx++;
    }
  }
  return skeleton;
}

function extractTables(prd: PrdEntry): PersistedTables {
  const tables: PersistedTables['tables'] = {};
  for (const tab of prd.tabs) {
    for (const section of tab.sections) {
      if (section.type === 'table' && section.table.name) {
        tables[section.table.name] = { columns: section.table.columns, rows: section.table.rows };
      }
    }
  }
  return { tables };
}

const PrdDrawer = () => {
  const { pathname } = useLocation();
  const { initialState } = useModel('@@initialState');
  const [open, setOpen] = useState(false);
  const [prd, setPrd] = useState<PrdEntry | null>(null);
  const [loading, setLoading] = useState(false);

  const canEdit = useMemo(
    () => initialState?.currentUser?.access === 'admin',
    [initialState?.currentUser?.access],
  );

  const prdName = useMemo(() => pathname.replace(/^\//, ''), [pathname]);
  const apiBase = useMemo(() => `/api/prd/${prdName}`, [prdName]);

  const handleChange = useCallback(
    (tabLabel: string, sectionIdx: number, change: TableChange) => {
      setPrd((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const tab = next.tabs.find((t) => t.label === tabLabel);
        if (!tab) return prev;
        const section = tab.sections[sectionIdx];
        if (!section || section.type !== 'table') return prev;
        const row = section.table.rows.find((r) => r._key === change._key);
        if (row) row[change.column] = change.newValue;

        const tables = extractTables(next);
        request(apiBase, { method: 'PUT', data: { tables } }).catch(() => {});

        return next;
      });
    },
    [apiBase],
  );

  useEffect(() => {
    const loader = prdMap[pathname];
    if (!loader) {
      setPrd(null);
      return;
    }
    setLoading(true);
    setPrd(null);

    Promise.all([
      loader(),
      request<{ success: boolean; data: PersistedTables }>(apiBase).catch(() => ({ data: null as PersistedTables | null })),
    ]).then(([mod, persisted]) => {
      setPrd(mergePersistedRows(mod.default, persisted?.data ?? null));
      setLoading(false);
    });
  }, [pathname, apiBase]);

  return (
    <>
      <div className={styles.handle} onClick={() => setOpen(!open)}>
        {open ? (
          <CloseOutlined style={{ color: '#fff', fontSize: 20 }} />
        ) : (
          <FileTextOutlined style={{ color: '#fff', fontSize: 20 }} />
        )}
      </div>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement="right"
        size="large"
        styles={{ body: { padding: '16px 24px' } }}
        title={prd ? `PRD · ${prd.title}` : 'PRD'}
      >
        {loading ? (
          <Spin style={{ display: 'block', marginTop: 120 }} />
        ) : prd ? (
          <Tabs
            items={prd.tabs.map((tab) => ({
              key: tab.label,
              label: tab.label,
              children: <SectionRenderer sections={tab.sections} editable={canEdit} tabLabel={tab.label} onChange={handleChange} />,
            }))}
          />
        ) : (
          <Empty
            style={{ marginTop: 120 }}
            description="该页面暂无需求文档"
          />
        )}
      </Drawer>
    </>
  );
};

export default PrdDrawer;
