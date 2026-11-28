import { resolveProjectPath } from '../shared/fs';
import type { AuditSpec, AuditTargetKind } from './types';

export interface CollectedTargetFile {
  kind: AuditTargetKind;
  relativePath: string;
  absolutePath: string;
}

export const collectFiles = (spec: AuditSpec): CollectedTargetFile[] => {
  const entries: CollectedTargetFile[] = [];
  for (const [kind, paths] of Object.entries(spec.targets) as Array<
    [AuditTargetKind, string[] | undefined]
  >) {
    for (const relativePath of paths ?? []) {
      entries.push({
        kind,
        relativePath,
        absolutePath: resolveProjectPath(relativePath),
      });
    }
  }
  return entries;
};
