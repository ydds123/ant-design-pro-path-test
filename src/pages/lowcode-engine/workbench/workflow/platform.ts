import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type { Post } from '../../engine/types';

/** 流程节点面板用到的平台数据（人员、部门、岗位、角色、字典等）。 */
export interface WorkflowPlatformData extends SelectSourceCtx {
  posts: Post[];
}
