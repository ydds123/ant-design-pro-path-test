import { createFileDoc } from './_fileDb';

interface PrdTablesData {
  tables: Record<string, { columns: { title: string; dataIndex: string; width?: string }[]; rows: Record<string, string>[] }>;
}

export default createFileDoc<PrdTablesData>({
  filePath: 'mock/data/prd-emergency-plan.json',
  apiBase: '/api/prd/emergency-plan',
});
