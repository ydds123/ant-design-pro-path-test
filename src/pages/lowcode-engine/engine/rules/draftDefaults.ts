import {
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../constants';
import type { ConfigSnapshot, ID } from '../types';

/**
 * 新建台账的空白快照（PRD 3.2「新建默认」、3.4「新建时」各表）。
 * webParentId 由新增入口带入：顶部新增为 null，行内新增为所点菜单。
 */
export function createEmptySnapshot(webParentId: ID | null): ConfigSnapshot {
  return {
    menu: {
      name: '',
      status: 'normal',
      supportApp: false,
      webParentId,
      appParentId: null,
      webIcon: null,
      appIcon: null,
      involveApproval: false,
    },
    form: {
      canvas: [],
      fields: {},
    },
    list: {
      columns: [],
      filters: [],
      pageSize: 50,
      fixFirstColumn: false,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: false },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: { web: [], app: [] },
      category: null,
    },
    workflow: {
      statusSourceId: WORKFLOW_STATUS_DICT_ID,
      actionStatus: {
        back: WORKFLOW_STATUS_OPTION_IDS.rejected,
        withdraw: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
        terminate: WORKFLOW_STATUS_OPTION_IDS.terminated,
      },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    },
  };
}
