import { sameRoles } from '../measure-edit/data';
import type { Measure } from '../shared';

export const states = [
  '选择资格',
  '部分跳过',
  '全部跳过',
  '处理中',
  '整批失败',
  '结果未知',
  '已保存回读失败',
] as const;

export function hasQualification(row: Measure, roles: string[]) {
  return (
    roles.length > 0 && row.signers.some((signer) => sameRoles(signer, roles))
  );
}

export function qualify(rows: Measure[], ids: string[], roles: string[]) {
  return rows.map((row) =>
    ids.includes(row.id) && !hasQualification(row, roles)
      ? { ...row, signers: [...row.signers, [...roles]] }
      : row,
  );
}
