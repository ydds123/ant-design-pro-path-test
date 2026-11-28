import { createFileCrud } from './_fileDb';
import type { GasAnalysisItem } from '../src/pages/gas-analysis-library/data.d';
import { seedGases } from '../src/pages/gas-analysis-library/seed';

export default createFileCrud<GasAnalysisItem>({
  filePath: 'mock/data/gas-analysis-library.json',
  apiBase: '/api/gas-library',
  idAccessor: (item) => item.id,
  seedData: seedGases,
});
