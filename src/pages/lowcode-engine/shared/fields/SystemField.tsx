import { Input } from 'antd';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import type { FieldEditProps, FieldViewProps } from './registry';

const EMPTY_CTX: DisplayCtx = { users: [], depts: [], currentVersion: 0 };

/** 系统字段：新增、编辑及查看时都只读，值为系统写值（PRD 2.6）。 */
export default function SystemField({
  field,
  record,
  ctx,
  controlId,
  describedBy,
}: FieldEditProps) {
  if (field.type !== 'system') {
    return null;
  }
  return (
    <Input
      id={controlId}
      aria-describedby={describedBy}
      disabled
      value={formatSystemValue(
        field.systemKey,
        record ?? null,
        ctx ?? EMPTY_CTX,
      )}
    />
  );
}

export function SystemFieldView({ field, record, ctx }: FieldViewProps) {
  if (field.type !== 'system') {
    return null;
  }
  return <span>{formatSystemValue(field.systemKey, record, ctx)}</span>;
}
