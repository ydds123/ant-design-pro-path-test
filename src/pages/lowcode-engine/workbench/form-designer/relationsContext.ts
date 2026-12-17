import { createContext, useContext } from 'react';

/** 画布上的“控制关系”悬浮态：用于把控制方标签与被控字段连起来。 */
export interface RelationHover {
  ids: Set<string>;
  sourceId: string;
  sourceColor: string;
  targetColor: string;
  tag: { left: number; top: number; right: number; bottom: number };
  fromX: number;
  fromY: number;
}

export interface ShowRelationsOptions {
  ids: string[];
  sourceId: string;
  sourceColor: string;
  targetColor: string;
  anchor: HTMLElement;
}

interface CanvasRelationsValue {
  hover: RelationHover | null;
  show: (options: ShowRelationsOptions) => void;
  hide: () => void;
}

const NOOP: CanvasRelationsValue = {
  hover: null,
  show: () => {},
  hide: () => {},
};

export const CanvasRelationsContext = createContext<CanvasRelationsValue>(NOOP);

export function useCanvasRelations(): CanvasRelationsValue {
  return useContext(CanvasRelationsContext);
}
