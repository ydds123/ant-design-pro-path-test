import { type LedgerService, ServiceError } from '../serviceContract';

/**
 * 流程与审批（契约 v1.3）。
 * P01 只按契约放占位，具体实现在 P04。
 */
function notImplemented(): never {
  throw new ServiceError('NOT_IMPLEMENTED', '流程与审批功能尚未实现');
}

export const workflowService: Pick<
  LedgerService,
  | 'submitRecord'
  | 'approveTask'
  | 'backTask'
  | 'withdrawInstance'
  | 'terminateTask'
  | 'listTodo'
  | 'getWorkflowDetail'
  | 'getApprovalForm'
> = {
  async submitRecord() {
    notImplemented();
  },

  async approveTask() {
    notImplemented();
  },

  async backTask() {
    notImplemented();
  },

  async withdrawInstance() {
    notImplemented();
  },

  async terminateTask() {
    notImplemented();
  },

  async listTodo() {
    notImplemented();
  },

  async getWorkflowDetail() {
    notImplemented();
  },

  async getApprovalForm() {
    notImplemented();
  },
};
