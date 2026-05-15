// PRD 内容结构

/** 结构化表格数据 */
export interface PrdTableData {
  columns: { title: string; dataIndex: string; width?: string }[];
  rows: Record<string, string>[];
  /** 可编辑列（dataIndex 列表），默认全部列可编辑 */
  editableColumns?: string[];
  /** 表名，用于持久化时定位数据 */
  name?: string;
}

/** 混合内容块 */
export type PrdSection =
  | { type: 'html'; html: string; anchor?: string }
  | { type: 'table'; table: PrdTableData; anchor?: string };

/** 页面物理容器，作为锚点分组维度 */
export interface PrdContainer {
  /** 容器 id，对应页面 data-prd-container */
  anchorId: string;
  /** 容器中文标签 */
  label: string;
  /** 该容器下的 PRD sections */
  sections: PrdSection[];
}

/** 单个 Tab 的内容（向后兼容，新代码优先使用 PrdContainer） */
export interface PrdTab {
  label: string;
  sections: PrdSection[];
}

/** 一个功能模块的完整 PRD */
export interface PrdEntry {
  title: string;
  /** 容器作为一级分组 */
  containers?: PrdContainer[];
  /** @deprecated 向后兼容，新代码使用 containers */
  tabs?: PrdTab[];
}
