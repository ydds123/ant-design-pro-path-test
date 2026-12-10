/**
 * 文本唯一性规则（PRD 5.3）。由 T13 实现，T10 只留空实现与调用位置。
 */
import type { SaveRule } from './types';

export const uniquenessRule: SaveRule = () => ({});
