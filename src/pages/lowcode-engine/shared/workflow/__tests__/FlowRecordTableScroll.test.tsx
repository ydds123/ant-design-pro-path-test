import { render } from '@testing-library/react';
import React from 'react';
import type { FlowRecordRow } from '../../../engine/serviceContract';

let FlowRecordTable: typeof import('../FlowRecordTable').default;
let flowRecordTableScroll: typeof import('../FlowRecordTable').flowRecordTableScroll;
let FLOW_RECORD_SCROLL_Y: typeof import('../FlowRecordTable').FLOW_RECORD_SCROLL_Y;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  const mod =
    jest.requireActual<typeof import('../FlowRecordTable')>(
      '../FlowRecordTable',
    );
  FlowRecordTable = mod.default;
  flowRecordTableScroll = mod.flowRecordTableScroll;
  FLOW_RECORD_SCROLL_Y = mod.FLOW_RECORD_SCROLL_Y;
});

function recordRow(seq: number): FlowRecordRow {
  return {
    seq,
    nodeName: `节点${seq}`,
    handlerName: '张三',
    actionLabel: seq === 1 ? '提交' : '待办理',
    state: seq === 1 ? 'done' : 'pending',
    comment: null,
    arrivedAt: '2026-12-18 15:33:04',
    completedAt: seq === 1 ? '2026-12-18 15:33:04' : null,
    durationText: null,
    attachments: [],
    signatures: [],
  };
}

function rowsOf(count: number): FlowRecordRow[] {
  return Array.from({ length: count }, (_, index) => recordRow(index + 1));
}

describe('UX8 流转记录滚动条', () => {
  it('4 行不设置 scroll.y，超过阈值才设置 y，且不再固定 x', () => {
    expect(flowRecordTableScroll(4)).toBeUndefined();
    expect(flowRecordTableScroll(8)).toBeUndefined();
    expect(flowRecordTableScroll(9)).toEqual({ y: FLOW_RECORD_SCROLL_Y });
  });

  it('4 行时表格不出现滚动容器，超过阈值时出现固定高度的滚动区', () => {
    const four = render(<FlowRecordTable rows={rowsOf(4)} />);
    expect(four.container.querySelector('.ant-table-body')).toBeNull();
    four.unmount();

    const many = render(<FlowRecordTable rows={rowsOf(12)} />);
    const body = many.container.querySelector<HTMLElement>('.ant-table-body');
    expect(body).toBeTruthy();
    expect(body?.style.maxHeight).toBe(`${FLOW_RECORD_SCROLL_Y}px`);
  });
});
