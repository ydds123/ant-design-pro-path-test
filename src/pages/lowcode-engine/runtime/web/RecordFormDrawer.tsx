/**
 * 兼容旧引用（UX7）：组件已改名为 RecordFormModal，实现与默认导出都在新文件。
 * LedgerPage / ApprovalLedgerView / workflow-center 仍引用本路径，但这些文件不在
 * UX7 独占范围内，故保留转发文件；行为已是居中的 RecordFormModal 浮窗。
 */

export type {
  RecordFormModalProps,
  RecordFormModalProps as RecordFormDrawerProps,
  RecordFormMode,
} from './RecordFormModal';
export { default } from './RecordFormModal';
