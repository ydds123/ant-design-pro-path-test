import { createFileCrud } from './_fileDb';
import type { PlanFullData } from '@/pages/emergency-plan/data.d';

export default createFileCrud<PlanFullData>({
  filePath: 'mock/data/emergency-plans.json',
  apiBase: '/api/emergency-plans',
  idAccessor: (item) => item.base.id,
});
