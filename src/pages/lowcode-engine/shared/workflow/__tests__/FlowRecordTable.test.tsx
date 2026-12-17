import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { FlowRecordRow } from '../../../engine/serviceContract';
import {
  flowArrivedAtText,
  flowCompletedAtText,
  flowDurationText,
} from '../progress';

let FlowRecordTable: typeof import('../FlowRecordTable').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  FlowRecordTable = jest.requireActual<{
    default: typeof FlowRecordTable;
  }>('../FlowRecordTable').default;
});

const ACTIVE_ROW: FlowRecordRow = {
  seq: 2,
  nodeName: '作业中',
  handlerName: '孙八',
  actionLabel: '办理中',
  state: 'active',
  comment: null,
  arrivedAt: '2026-06-10 11:26:44',
  // 即使服务端带了完成时间，办理中的行也显示「-」
  completedAt: '2026-06-10 13:08:17',
  durationText: null,
  attachments: [],
  signatures: [],
};

const PENDING_ROW: FlowRecordRow = {
  seq: 3,
  nodeName: '完工验收',
  handlerName: '-',
  actionLabel: '待办理',
  state: 'pending',
  comment: null,
  // 即使服务端带了抵达时间，待办理的行也显示「-」
  arrivedAt: '2026-06-10 13:08:17',
  completedAt: null,
  durationText: null,
  attachments: [],
  signatures: [],
};

describe('流转记录的时间显示规则（Q04 验收 6.1.5）', () => {
  it('办理中行：抵达时间正常显示，办理完成时间显示「-」', () => {
    expect(flowArrivedAtText(ACTIVE_ROW)).toBe('2026-06-10 11:26:44');
    expect(flowCompletedAtText(ACTIVE_ROW)).toBe('-');
    expect(flowDurationText(ACTIVE_ROW)).toBe('-');
  });

  it('待办理行：节点抵达时间显示「-」，办理完成时间显示「-」', () => {
    expect(flowArrivedAtText(PENDING_ROW)).toBe('-');
    expect(flowCompletedAtText(PENDING_ROW)).toBe('-');
    expect(flowDurationText(PENDING_ROW)).toBe('-');
  });

  it('流转记录表格按列显示两行时间', () => {
    render(<FlowRecordTable rows={[ACTIVE_ROW, PENDING_ROW]} />);

    const activeRow = screen.getByText('办理中').closest('tr');
    const pendingRow = screen.getByText('待办理').closest('tr');
    expect(activeRow).toBeTruthy();
    expect(pendingRow).toBeTruthy();
    const activeCells = activeRow?.querySelectorAll('td') ?? [];
    const pendingCells = pendingRow?.querySelectorAll('td') ?? [];
    // 列：状态点、序号、节点名称、办理人、办理动作、办理意见、节点抵达时间、办理完成时间、耗时
    expect(activeCells[6].textContent).toBe('2026-06-10 11:26:44');
    expect(activeCells[7].textContent).toBe('-');
    expect(pendingCells[6].textContent).toBe('-');
    expect(pendingCells[7].textContent).toBe('-');
  });

  it('有签字的流转记录展开后逐人显示姓名、签名图与签字时间，点签名图放大', async () => {
    const signedRow: FlowRecordRow = {
      seq: 4,
      nodeName: '设备部审批',
      handlerName: '李四',
      actionLabel: '同意',
      state: 'done',
      comment: '同意实施',
      arrivedAt: '2026-12-17 09:50:00',
      completedAt: '2026-12-17 10:05:00',
      durationText: '15分',
      attachments: [],
      signatures: [
        {
          userId: 'u-sunqi',
          signerName: '孙七',
          image: 'data:image/png;base64,QQ',
          signedAt: '2026-12-17 10:00:00',
          method: 'face',
        },
        {
          userId: 'u-wangwu',
          signerName: '王五',
          image: 'data:image/png;base64,WW',
          signedAt: '2026-12-17 10:01:00',
          method: 'nfc',
        },
      ],
    };
    render(<FlowRecordTable rows={[signedRow]} />);

    const expandIcon = document.querySelector('.ant-table-row-expand-icon');
    expect(expandIcon).toBeTruthy();
    fireEvent.click(expandIcon as Element);

    expect(await screen.findByText('孙七')).toBeTruthy();
    expect(screen.getByText('王五')).toBeTruthy();
    expect(screen.getByText('2026-12-17 10:00:00')).toBeTruthy();
    expect(screen.getByText('2026-12-17 10:01:00')).toBeTruthy();
    expect(
      screen.getAllByRole('img', { name: '孙七签字' }).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '查看孙七签字' }));
    expect(await screen.findByText('孙七签字')).toBeTruthy();
  });
});
