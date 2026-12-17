import type { DateTimeStr, ID, SignMethod, WorkflowAction } from '../types';

/** 签字步骤可用的识别方式（handwrite 仅用于迁移来的旧签字）。 */
export type SignRecognitionMethod = 'face' | 'nfc' | 'password';

/** 现有 APP 识别页标题（按全局识别方式）。 */
export const SIGN_METHOD_TITLES: Record<SignRecognitionMethod, string> = {
  face: '人员识别',
  nfc: 'NFC识别人员',
  password: '账户密码识别',
};

/** 混合模式的 Segmented 选项（文案与识别页标题一致）。 */
export const SIGN_METHOD_SEGMENTS: Array<{
  value: SignRecognitionMethod;
  label: string;
}> = [
  { value: 'face', label: SIGN_METHOD_TITLES.face },
  { value: 'nfc', label: SIGN_METHOD_TITLES.nfc },
  { value: 'password', label: SIGN_METHOD_TITLES.password },
];

/** 演示面板可切换的全局识别方式（对应现有 WT_SIGNATURE_METHOD）。 */
export const SIGN_METHOD_OPTIONS: Array<{
  value: 'face' | 'nfc' | 'password' | 'mixed';
  label: string;
}> = [
  { value: 'face', label: '人脸' },
  { value: 'nfc', label: '定位卡' },
  { value: 'password', label: '账号密码' },
  { value: 'mixed', label: '混合' },
];

export function signMethodTitle(method: SignRecognitionMethod): string {
  return SIGN_METHOD_TITLES[method];
}

/** 全局识别方式进入签字步骤时的默认页签：混合默认人脸，其余用自身。 */
export function initialSignMethod(
  method: 'face' | 'nfc' | 'password' | 'mixed',
): SignRecognitionMethod {
  return method === 'mixed' ? 'face' : method;
}

export interface SignInput {
  userId: ID;
  method: SignMethod;
}

export interface SignScopeSigner {
  userId: ID;
  name: string;
}

export type SignatureValidationError =
  | 'single_count'
  | 'multiple_count'
  | 'duplicate'
  | 'out_of_scope'
  | 'missing_signature';

/**
 * 服务端签字校验（契约 v2.5，照现有 APP）：
 * - 单签恰好 1 笔；多签 1–10 笔且同一人不能重复；
 * - 指定签字时每个签字人都须在范围内；
 * - 每个签字人须有电子签名（platform.userSignatures）。
 */
export function validateApprovalSignatures(input: {
  multiple: boolean;
  scope: 'any' | 'designated';
  signers: SignScopeSigner[];
  userSignatures: Record<ID, string>;
  signatures: SignInput[];
}): SignatureValidationError | null {
  const { multiple, scope, signers, userSignatures, signatures } = input;
  if (!multiple && signatures.length !== 1) {
    return 'single_count';
  }
  if (multiple && (signatures.length < 1 || signatures.length > 10)) {
    return 'multiple_count';
  }
  const seen = new Set<ID>();
  for (const item of signatures) {
    if (seen.has(item.userId)) {
      return 'duplicate';
    }
    seen.add(item.userId);
  }
  if (scope === 'designated') {
    const allowed = new Set(signers.map((item) => item.userId));
    for (const item of signatures) {
      if (!allowed.has(item.userId)) {
        return 'out_of_scope';
      }
    }
  }
  for (const item of signatures) {
    if ((userSignatures[item.userId] ?? '').trim().length === 0) {
      return 'missing_signature';
    }
  }
  return null;
}

/** 写入 WorkflowAction.signatures 的逐笔字段（签字人姓名、签名图、提交时间、识别方式）。 */
export function resolveApprovalSignatures(input: {
  signatures: SignInput[];
  users: Array<{ id: ID; name: string }>;
  userSignatures: Record<ID, string>;
  signedAt: DateTimeStr;
}): WorkflowAction['signatures'] {
  return input.signatures.map((item) => {
    const signer = input.users.find((user) => user.id === item.userId);
    return {
      userId: item.userId,
      signerName: signer?.name ?? '现场签字',
      image: input.userSignatures[item.userId] ?? '',
      signedAt: input.signedAt,
      method: item.method,
    };
  });
}
