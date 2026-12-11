import { Input } from 'antd';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

const EMPTY_CTX: DisplayCtx = { users: [], depts: [], currentVersion: 0 };

/** 单据编号：新增显示「保存后自动生成」，编辑显示已存编号或「—」（PRD 3.3）。 */
export default function SerialNoField({
  field,
  mode,
  record,
  ctx,
  controlId,
  describedBy,
}: FieldEditProps) {
  if (field.type !== 'serialNo') {
    return null;
  }
  if (mode === 'create' || !record) {
    return (
      <Input
        id={controlId}
        aria-describedby={describedBy}
        disabled
        placeholder="保存后自动生成"
      />
    );
  }
  return (
    <Input
      id={controlId}
      aria-describedby={describedBy}
      disabled
      value={formatSystemValue('businessNo', record, ctx ?? EMPTY_CTX)}
    />
  );
}

export function SerialNoFieldView({ field, record, ctx }: FieldViewProps) {
  if (field.type !== 'serialNo') {
    return null;
  }
  return <span>{formatSystemValue('businessNo', record, ctx)}</span>;
}
