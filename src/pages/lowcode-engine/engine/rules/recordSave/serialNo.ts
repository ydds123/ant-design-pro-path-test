/**
 * 单据编号取号规则（PRD 5.2）。由 T12 实现，T10 只留空实现与调用位置。
 */
import type { SaveRule } from './types';

export const serialNoRule: SaveRule = () => ({});
