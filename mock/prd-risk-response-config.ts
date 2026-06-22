import { createFileDoc } from './_fileDb';

interface PrdTablesData {
  tables: Record<string, { columns: { title: string; dataIndex: string; width?: string }[]; rows: Record<string, string>[] }>;
}

export default createFileDoc<PrdTablesData>({
  filePath: 'mock/data/prd-risk-response-config.json',
  apiBase: '/api/prd/risk-response-config',
});
