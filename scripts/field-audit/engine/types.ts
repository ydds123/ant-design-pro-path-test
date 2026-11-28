export type AuditTargetKind =
  | 'table'
  | 'form'
  | 'detail'
  | 'record'
  | 'types'
  | 'constants';

export interface AuditFieldSpec {
  name: string;
  label: string;
  required?: boolean;
}

export interface AuditIssue {
  rule:
    | 'missing-field'
    | 'label-mismatch'
    | 'cross-view-inconsistency'
    | 'type-defined-but-not-rendered';
  fieldName: string;
  message: string;
  expectedLabel?: string;
  actualLabel?: string;
  source?: string;
}

export interface ExtractedField {
  name: string;
  label?: string;
  sourceFile: string;
  sourceKind: AuditTargetKind;
  component?: string;
  required?: boolean;
  conditional?: boolean;
  condition?: string;
  group?: string;
}

export interface ExtractedTypeField {
  name: string;
  sourceFile: string;
  interfaceName: string;
}

export interface AuditSectionSpec {
  key: string;
  view: Exclude<AuditTargetKind, 'types' | 'constants'>;
  fields: AuditFieldSpec[];
  group?: string;
}

export interface AllowedCrossViewDifference {
  fieldName: string;
  labels: string[];
  group?: string;
}

export interface AuditSpec {
  module: string;
  description: string;
  targets: Partial<Record<AuditTargetKind, string[]>>;
  sections: AuditSectionSpec[];
  aliases?: Record<string, string[]>;
  ignore?: string[];
  virtualFields?: string[];
  derivedFields?: string[];
  typeInterfaces?: string[];
  allowedCrossViewDifferences?: AllowedCrossViewDifference[];
  rules: AuditIssue['rule'][];
}

export interface ExtractedTargetData {
  fields: ExtractedField[];
  typeFields: ExtractedTypeField[];
}

export interface AuditResult {
  spec: AuditSpec;
  extracted: ExtractedTargetData;
  issues: AuditIssue[];
}
