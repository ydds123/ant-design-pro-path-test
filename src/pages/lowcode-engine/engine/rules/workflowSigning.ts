/**
 * 签字校验纯函数（契约 v2.3）：运行端 Web/APP 与服务端 approveTask 共用。
 * - 不限签字：不校验签字人范围，多签可追加多笔；
 * - 指定签字：签字人须在 signers 范围内；多签时范围内的人都要签完，
 *   范围超过 10 人时只要求至少一人签字。
 */
import type { ApprovalNode, ID } from '../types';

export const SIGN_REQUIRED_MESSAGE = '请完成签字';
export const SIGN_OVER_LIMIT = 10;
export const SIGN_OVER_LIMIT_HINT = '签字范围超过 10 人，至少一人签字即可';

export interface SignatureEntry {
  userId: ID;
  image: string;
}

export interface SignValidationResult {
  ok: boolean;
  message: string | null;
  /** 已签字的范围内人员（去重） */
  signedUserIds: ID[];
}

/** 指定签字 + 多签 + 范围超过 10 人：只要求至少一人签字并提示。 */
export function signOverLimit(
  sign: ApprovalNode['sign'],
  signers: Array<{ userId: ID }>,
): boolean {
  return (
    sign.required &&
    sign.scope === 'designated' &&
    sign.multiple &&
    signers.length > SIGN_OVER_LIMIT
  );
}

/** 统计已签字的指定签字人（去重，仅范围内）。 */
export function signedSignerIds(
  signers: Array<{ userId: ID }>,
  signatures: SignatureEntry[],
): ID[] {
  const allowed = new Set(signers.map((signer) => signer.userId));
  const signed = new Set<ID>();
  for (const signature of signatures) {
    if (
      signature.userId.length > 0 &&
      signature.image.trim().length > 0 &&
      allowed.has(signature.userId)
    ) {
      signed.add(signature.userId);
    }
  }
  return [...signed];
}

/**
 * 校验签字数量与签字人范围；不需要签字时恒通过。
 * 失败统一返回「请完成签字」。
 */
export function validateSignatures(input: {
  sign: ApprovalNode['sign'];
  signers: Array<{ userId: ID }>;
  signatures: SignatureEntry[];
}): SignValidationResult {
  const { sign, signers, signatures } = input;
  const clean = signatures.filter(
    (signature) =>
      signature.userId.length > 0 && signature.image.trim().length > 0,
  );
  const signedUserIds = signedSignerIds(signers, clean);
  if (!sign.required) {
    return { ok: true, message: null, signedUserIds };
  }
  const fail: SignValidationResult = {
    ok: false,
    message: SIGN_REQUIRED_MESSAGE,
    signedUserIds,
  };
  if (clean.length === 0) {
    return fail;
  }
  if (sign.scope === 'any') {
    // 不限签字不做人员范围校验。
    return { ok: true, message: null, signedUserIds };
  }
  const signerIds = new Set(signers.map((signer) => signer.userId));
  if (signerIds.size === 0) {
    return fail;
  }
  for (const signature of clean) {
    if (!signerIds.has(signature.userId)) {
      return fail;
    }
  }
  if (!sign.multiple) {
    return { ok: true, message: null, signedUserIds };
  }
  if (signerIds.size > SIGN_OVER_LIMIT) {
    return { ok: true, message: null, signedUserIds };
  }
  const allSigned = [...signerIds].every((userId) =>
    signedUserIds.includes(userId),
  );
  return allSigned ? { ok: true, message: null, signedUserIds } : fail;
}
