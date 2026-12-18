import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import React from 'react';
import WorkflowDocCard from '../../../shared/workflowList/WorkflowDocCard';

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
});

const LONG_FIELD_LABEL =
  '这是一个用来验证卡片字段名称过长时不会撑破卡片布局的三十二字字段';
const LONG_FIELD_VALUE = '超长字段值'.repeat(40);
const LONG_STATUS_LABEL = '这是一个非常非常长的流程状态名称用于验证省略号截断';

function appCss(): string {
  return readFileSync(
    path.join(process.cwd(), 'src/pages/lowcode-engine/runtime/app/app.css'),
    'utf-8',
  );
}

describe('UX9 APP 审批卡片边界与交互', () => {
  it('32 字字段名不溢出：限宽 40%、单行省略、title 保留全名；字段值最多 3 行', () => {
    expect(Array.from(LONG_FIELD_LABEL)).toHaveLength(32);
    render(
      <WorkflowDocCard
        model={{
          title: '长字段名卡片',
          fields: [
            { key: 'long-label', label: LONG_FIELD_LABEL, value: '正常值' },
            { key: 'long-value', label: '长文本', value: LONG_FIELD_VALUE },
          ],
        }}
        currentNodeName="部门负责人审批"
        status={{
          optionId: 'oi-wf-pending',
          label: '待审批',
          color: 'warning',
        }}
        onOpen={jest.fn()}
      />,
    );

    const label = screen.getByTitle(LONG_FIELD_LABEL);
    expect(label.style.maxWidth).toBe('40%');
    expect(label.style.overflow).toBe('hidden');
    expect(label.style.textOverflow).toBe('ellipsis');
    expect(label.style.whiteSpace).toBe('nowrap');
    expect(['0', '0px']).toContain(label.style.minWidth);
    expect(label.textContent).toBe(`${LONG_FIELD_LABEL}：`);

    const value = screen.getByTitle(LONG_FIELD_VALUE);
    expect(value.style.display).toBe('-webkit-box');
    expect(value.style.overflow).toBe('hidden');
    expect(value.style.overflowWrap).toBe('anywhere');
    expect(value.style.getPropertyValue('-webkit-line-clamp')).toBe('3');
  });

  it('长状态标签被截断：包裹层保留全名 title，标签区不超过卡片宽度', () => {
    render(
      <WorkflowDocCard
        model={{ title: '长状态卡片', fields: [] }}
        currentNodeName="非常长的当前节点名称用于验证节点标签截断"
        status={{
          optionId: 'oi-long',
          label: LONG_STATUS_LABEL,
          color: 'error',
        }}
        onOpen={jest.fn()}
      />,
    );

    const wrap = screen.getByTitle(LONG_STATUS_LABEL);
    expect(wrap.className).toContain('lc-app-status-wrap');
    expect(wrap.style.maxWidth).toBe('100%');
    expect(wrap.textContent).toContain(LONG_STATUS_LABEL);

    const tags = screen.getByTestId('workflow-card-tags');
    expect(tags.style.maxWidth).toBe('55%');
    expect(['0', '0px']).toContain(tags.style.minWidth);
    expect(tags.style.flexWrap).toBe('wrap');

    const css = appCss();
    expect(css).toMatch(
      /\.lc-app-status-wrap\s*>\s*span\s*\{[^}]*text-overflow:\s*ellipsis;/s,
    );
    expect(css).toMatch(
      /\.lc-app-status-wrap\s*>\s*span\s*\{[^}]*overflow:\s*hidden;/s,
    );
  });

  it('卡片按下反馈：120ms 背景过渡，按下浅灰底（token），不改字重', () => {
    render(
      <WorkflowDocCard
        model={{ title: '按压反馈卡片', fields: [] }}
        currentNodeName={null}
        status={null}
        onOpen={jest.fn()}
      />,
    );
    const cardButton = screen.getByRole('button', {
      name: '查看 按压反馈卡片',
    });
    expect(cardButton.className).toContain('lc-app-card-button');
    expect(cardButton.style.transition).toContain('background-color 120ms');
    const css = appCss();
    expect(css).toMatch(
      /\.lc-app-card-button:active\s*\{[^}]*background:\s*var\(--lc-fill-tertiary\)\s*!important;/s,
    );
  });
});
