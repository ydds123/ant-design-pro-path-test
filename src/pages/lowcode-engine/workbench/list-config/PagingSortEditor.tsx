import { Checkbox, Col, Radio, Row, Select } from 'antd';
import {
  fieldName,
  refKey,
  sortCandidates,
} from '../../engine/rules/listColumns';
import type { FormConfig, ListConfig } from '../../engine/types';
import InfoTip from '../../shared/InfoTip';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100].map((value) => ({
  value,
  label: `${value} 条/页`,
}));

const LABEL_STYLE = {
  color: '#595959',
  fontSize: 12,
  marginBottom: 4,
};

interface PagingSortEditorProps {
  list: ListConfig;
  form: FormConfig;
  onChange(next: ListConfig): void;
}

/** 「数据与列表」页签下半部分：分页与排序（PRD 3.4）。 */
export default function PagingSortEditor({
  list,
  form,
  onChange,
}: PagingSortEditorProps) {
  const candidates = sortCandidates(list, form);

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        分页与排序
      </div>
      <Row gutter={24}>
        <Col span={12} style={{ marginBottom: 16 }}>
          <div
            style={{ ...LABEL_STYLE, display: 'flex', alignItems: 'center' }}
          >
            每页条数
            <InfoTip label="每页条数" title="默认 50 条" fontSize={12} />
          </div>
          <Select
            aria-label="每页条数"
            style={{ width: '100%' }}
            value={list.pageSize}
            options={PAGE_SIZE_OPTIONS}
            onChange={(value: ListConfig['pageSize']) => {
              onChange({ ...list, pageSize: value });
            }}
          />
        </Col>
        <Col span={12} style={{ marginBottom: 16 }}>
          <div
            style={{ ...LABEL_STYLE, display: 'flex', alignItems: 'center' }}
          >
            固定表头
            <InfoTip
              label="固定表头"
              title="表格数据区纵向滚动时表头固定"
              fontSize={12}
            />
          </div>
        </Col>
        <Col span={12} style={{ marginBottom: 16 }}>
          <div style={LABEL_STYLE}>固定首列</div>
          <Checkbox
            aria-label="固定首列"
            checked={list.fixFirstColumn}
            onChange={(event) => {
              onChange({ ...list, fixFirstColumn: event.target.checked });
            }}
          >
            首列
          </Checkbox>
        </Col>
        <Col span={12} style={{ marginBottom: 16 }}>
          <div style={LABEL_STYLE}>默认排序字段</div>
          <Select
            aria-label="默认排序字段"
            style={{ width: '100%' }}
            value={refKey(list.defaultSort.ref)}
            options={candidates.map((ref) => ({
              value: refKey(ref),
              label: fieldName(ref, form),
            }))}
            onChange={(value: string) => {
              const ref = candidates.find(
                (candidate) => refKey(candidate) === value,
              );
              if (ref) {
                onChange({
                  ...list,
                  defaultSort: { ...list.defaultSort, ref },
                });
              }
            }}
          />
        </Col>
        <Col span={12} style={{ marginBottom: 16 }}>
          <div style={LABEL_STYLE}>排序方式</div>
          <Radio.Group
            aria-label="排序方式"
            optionType="button"
            value={list.defaultSort.order}
            options={[
              { label: '降序', value: 'desc' },
              { label: '升序', value: 'asc' },
            ]}
            onChange={(event) => {
              onChange({
                ...list,
                defaultSort: {
                  ...list.defaultSort,
                  order: event.target.value as 'desc' | 'asc',
                },
              });
            }}
          />
        </Col>
      </Row>
    </div>
  );
}
