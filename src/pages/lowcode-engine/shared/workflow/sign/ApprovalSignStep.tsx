import {
  CloseCircleOutlined,
  IdcardOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { ModalProps } from 'antd';
import { Alert, App, Button, Input, Modal, Segmented, Spin, theme } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SIGN_METHOD_SEGMENTS,
  type SignRecognitionMethod,
} from '../../../engine/rules/workflowSign';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import type { ID, User } from '../../../engine/types';
import { useServiceRequest } from '../../useServiceRequest';
import SignaturePad from '../SignaturePad';

export interface SignResultEntry {
  userId: ID;
  signerName: string;
  method: SignRecognitionMethod;
}

export interface ApprovalSignStepProps {
  approval: ApprovalForm;
  method: SignRecognitionMethod;
  mixed: boolean;
  onMethodChange: (method: SignRecognitionMethod) => void;
  submitting: boolean;
  onSubmit: (signatures: SignResultEntry[]) => void;
  /** 返回审批确认（多签且已有人签字时由外层先弹确认） */
  onBack: () => void;
  onSignedCountChange: (count: number) => void;
  getContainer?: ModalProps['getContainer'];
}

type RecognizedState =
  | { kind: 'loading'; user: User }
  | { kind: 'result'; user: User; signature: string | null }
  | { kind: 'error'; message: string };

const BOX_STYLE_MARGIN = 12;
const META_FONT_SIZE = 12;
const BODY_FONT_SIZE = 13;

/**
 * 审批签字步骤（照现有 APP 的单签 / 多签交互，Web 与 APP 共用）：
 * 按全局识别方式模拟识别（人脸 / 定位卡 / 账号密码，混合用 Segmented 切换）→
 * 结果卡「确认签字」或「还没有签名,去添加?」手写补录 → 单签自动提交 / 多签「签字完毕」提交。
 */
export default function ApprovalSignStep({
  approval,
  method,
  mixed,
  onMethodChange,
  submitting,
  onSubmit,
  onBack,
  onSignedCountChange,
  getContainer,
}: ApprovalSignStepProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const postsReq = useServiceRequest(() => ledgerService.listPosts(), []);
  const signatureRequestRef = useRef(0);

  const signConfig = approval.node.sign;
  const multiple = signConfig.multiple;
  const designated = signConfig.scope === 'designated';

  const [recognized, setRecognized] = useState<RecognizedState | null>(null);
  const [signed, setSigned] = useState<SignResultEntry[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [credentialError, setCredentialError] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [scopeExpanded, setScopeExpanded] = useState(false);
  const [handwriteUser, setHandwriteUser] = useState<User | null>(null);
  const [handwriteImage, setHandwriteImage] = useState<string | null>(null);
  const [handwriteError, setHandwriteError] = useState<string>();
  const [savingSignature, setSavingSignature] = useState(false);
  const [finishHint, setFinishHint] = useState<string>();

  // 切换识别方式时回到当前方式的识别输入（已签列表保留，多签可换方式继续签）。
  useEffect(() => {
    signatureRequestRef.current += 1;
    setRecognized(null);
    setCredentialError(undefined);
    setFinishHint(undefined);
  }, [method]);

  const users = usersReq.data ?? [];
  const depts = deptsReq.data ?? [];
  const posts = postsReq.data ?? [];
  const enabledUsers = useMemo(
    () => users.filter((user) => user.enabled),
    [users],
  );
  const deptNameOf = (user: User) =>
    depts.find((dept) => dept.id === user.deptId)?.name ?? '';
  const postNamesOf = (user: User) =>
    user.postIds
      .map((postId) => posts.find((post) => post.id === postId)?.name)
      .filter((name): name is string => Boolean(name))
      .join('、');

  const platformLoading =
    usersReq.loading || deptsReq.loading || postsReq.loading;
  const platformError = usersReq.error ?? deptsReq.error ?? postsReq.error;
  const reloadPlatform = () => {
    if (usersReq.error) {
      usersReq.reload();
    }
    if (deptsReq.error) {
      deptsReq.reload();
    }
    if (postsReq.error) {
      postsReq.reload();
    }
  };

  const maxReached = multiple && signed.length >= 10;
  const scopeTitle = designated
    ? multiple
      ? '该任务只能由以下多人签字'
      : '该任务只能由以下人员签字'
    : multiple
      ? '该任务可多人签字(最多10人)'
      : null;
  const scopeNames = approval.signers.map((item) => item.name);
  const visibleScopeNames = scopeExpanded
    ? scopeNames
    : scopeNames.slice(0, 10);

  const updateSigned = (next: SignResultEntry[]) => {
    setSigned(next);
    onSignedCountChange(next.length);
  };

  const resetRecognize = () => {
    signatureRequestRef.current += 1;
    setRecognized(null);
    setCredentialError(undefined);
    setFinishHint(undefined);
  };

  const loadSignature = async (user: User) => {
    const token = signatureRequestRef.current + 1;
    signatureRequestRef.current = token;
    setRecognized({ kind: 'loading', user });
    try {
      const image = await ledgerService.getUserSignature(user.id);
      if (signatureRequestRef.current !== token) {
        return;
      }
      const signature =
        typeof image === 'string' && image.trim().length > 0 ? image : null;
      setRecognized({ kind: 'result', user, signature });
    } catch (failure) {
      if (signatureRequestRef.current !== token) {
        return;
      }
      const text = (failure as Error).message || '识别失败,请重试';
      setRecognized({ kind: 'error', message: text });
    }
  };

  const recognizeUser = (user: User) => {
    setPickerOpen(false);
    setCredentialError(undefined);
    setFinishHint(undefined);
    if (
      designated &&
      !approval.signers.some((item) => item.userId === user.id)
    ) {
      signatureRequestRef.current += 1;
      setRecognized({
        kind: 'error',
        message: `${user.name}不在指定签字人员范围内`,
      });
      return;
    }
    if (multiple && signed.some((item) => item.userId === user.id)) {
      signatureRequestRef.current += 1;
      setRecognized({
        kind: 'error',
        message: `${user.name}已经签过了`,
      });
      return;
    }
    void loadSignature(user);
  };

  const handlePasswordRecognize = () => {
    const name = username.trim();
    if (name.length === 0) {
      setRecognized(null);
      setCredentialError('请输入用户名');
      return;
    }
    if (password.length === 0) {
      setRecognized(null);
      setCredentialError('请输入密码');
      return;
    }
    setCredentialError(undefined);
    setPickerOpen(false);
    const found =
      users.find((user) => user.enabled && user.id === name) ??
      users.find((user) => user.enabled && user.name === name) ??
      null;
    if (!found) {
      setRecognized({ kind: 'error', message: '识别失败,请重试' });
      return;
    }
    recognizeUser(found);
  };

  const handleConfirmSign = () => {
    if (submitting || !recognized || recognized.kind !== 'result') {
      return;
    }
    const user = recognized.user;
    if (recognized.signature === null) {
      return;
    }
    const entry: SignResultEntry = {
      userId: user.id,
      signerName: user.name,
      method,
    };
    if (!multiple) {
      updateSigned([entry]);
      onSubmit([entry]);
      return;
    }
    if (signed.some((item) => item.userId === user.id)) {
      setRecognized({
        kind: 'error',
        message: `${user.name}已经签过了`,
      });
      return;
    }
    const next = [...signed, entry];
    updateSigned(next);
    setRecognized(null);
    setUsername('');
    setPassword('');
    setFinishHint(undefined);
    if (next.length >= 10) {
      message.info('已添加10个签字人员');
    }
  };

  const handleFinish = () => {
    if (submitting) {
      return;
    }
    if (signed.length === 0) {
      setFinishHint('还未添加签字人员');
      return;
    }
    onSubmit(signed);
  };

  const openHandwrite = (user: User) => {
    setHandwriteUser(user);
    setHandwriteImage(null);
    setHandwriteError(undefined);
  };

  const handleHandwriteBack = () => {
    signatureRequestRef.current += 1;
    setHandwriteUser(null);
    setHandwriteImage(null);
    setHandwriteError(undefined);
    setRecognized(null);
  };

  const handleHandwriteSave = async () => {
    if (!handwriteUser || !handwriteImage || savingSignature) {
      return;
    }
    const savedUser = handwriteUser;
    const savedImage = handwriteImage;
    setSavingSignature(true);
    setHandwriteError(undefined);
    try {
      await ledgerService.saveUserSignature({
        userId: savedUser.id,
        image: savedImage,
      });
      message.success('添加签名成功');
      signatureRequestRef.current += 1;
      setRecognized({
        kind: 'result',
        user: savedUser,
        signature: savedImage,
      });
      setHandwriteUser(null);
      setHandwriteImage(null);
    } catch (failure) {
      const text = (failure as Error).message || '保存失败，请重试';
      setHandwriteError(text);
      message.error(text);
    } finally {
      setSavingSignature(false);
    }
  };

  const renderSectionHint = () => {
    if (!scopeTitle) {
      return null;
    }
    return (
      <div
        style={{
          marginBottom: BOX_STYLE_MARGIN,
          padding: '8px 12px',
          borderRadius: 8,
          background: token.colorFillQuaternary,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <div style={{ fontSize: BODY_FONT_SIZE, color: token.colorText }}>
          {scopeTitle}
        </div>
        {designated ? (
          scopeNames.length > 0 ? (
            <div
              style={{
                marginTop: 4,
                fontSize: BODY_FONT_SIZE,
                color: token.colorTextSecondary,
                overflowWrap: 'anywhere',
              }}
            >
              {visibleScopeNames.join(',')}
              {scopeNames.length > 10 ? (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, marginInlineStart: 8 }}
                  onClick={() => setScopeExpanded((value) => !value)}
                >
                  {scopeExpanded ? '收起人员列表' : '查看所有可签字人员'}
                </Button>
              ) : null}
            </div>
          ) : (
            <div
              style={{
                marginTop: 4,
                fontSize: BODY_FONT_SIZE,
                color: token.colorTextTertiary,
              }}
            >
              暂无可用签字人
            </div>
          )
        ) : null}
      </div>
    );
  };

  const renderSignedSummary = () => {
    if (!multiple || signed.length === 0) {
      return null;
    }
    return (
      <div
        style={{
          marginBottom: BOX_STYLE_MARGIN,
          fontSize: BODY_FONT_SIZE,
          color: token.colorText,
          overflowWrap: 'anywhere',
        }}
      >
        {`(已签人员 ${signed.length}): ${signed
          .map((item) => item.signerName)
          .join(',')}`}
      </div>
    );
  };

  const resultBoxStyle = {
    padding: 12,
    borderRadius: 8,
    border: `1px solid ${token.colorBorderSecondary}`,
    background: token.colorFillQuaternary,
  } as const;

  const renderHandwrite = (user: User) => (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <div
        style={{
          marginBottom: 8,
          fontSize: 14,
          fontWeight: 600,
          color: token.colorText,
        }}
      >
        {`${user.name} 手写签名`}
      </div>
      <SignaturePad
        value={handwriteImage}
        disabled={savingSignature}
        ariaLabel={`${user.name}手写签名`}
        hideClear
        onChange={(image) => {
          setHandwriteImage(image);
          if (image) {
            setHandwriteError(undefined);
          }
        }}
      />
      {handwriteError ? (
        <div
          role="alert"
          style={{
            marginTop: 8,
            fontSize: BODY_FONT_SIZE,
            color: token.colorError,
          }}
        >
          {handwriteError}
        </div>
      ) : null}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 8,
          marginTop: 'auto',
          paddingTop: 12,
          borderTop: `1px solid ${token.colorSplit}`,
        }}
      >
        <Button
          disabled={savingSignature}
          onClick={() => {
            setHandwriteImage(null);
            setHandwriteError(undefined);
          }}
        >
          清除
        </Button>
        <Button
          type="primary"
          loading={savingSignature}
          disabled={savingSignature || !handwriteImage}
          onClick={() => void handleHandwriteSave()}
        >
          {savingSignature ? '处理中…' : '保存'}
        </Button>
        <Button disabled={savingSignature} onClick={handleHandwriteBack}>
          返回
        </Button>
      </div>
    </div>
  );

  const renderRecognizeInput = () => {
    if (method === 'face') {
      return (
        <div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 168,
              borderRadius: 8,
              border: `1px dashed ${token.colorBorder}`,
              background: token.colorFillQuaternary,
            }}
          >
            <UserOutlined
              aria-hidden
              style={{ fontSize: 32, color: token.colorTextTertiary }}
            />
            <div
              style={{
                fontSize: BODY_FONT_SIZE,
                color: token.colorTextSecondary,
              }}
            >
              请将人像对准取景框
            </div>
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: BODY_FONT_SIZE,
              color: token.colorTextTertiary,
            }}
          >
            单人正脸出镜，并保持静止
          </div>
          <Button
            type="primary"
            style={{ marginTop: 12 }}
            disabled={submitting}
            onClick={() => setPickerOpen(true)}
          >
            拍照
          </Button>
        </div>
      );
    }
    if (method === 'nfc') {
      return (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 16px',
              borderRadius: 8,
              border: `1px dashed ${token.colorBorder}`,
              background: token.colorFillQuaternary,
              fontSize: BODY_FONT_SIZE,
              color: token.colorTextSecondary,
            }}
          >
            <IdcardOutlined
              aria-hidden
              style={{ fontSize: 20, color: token.colorTextTertiary }}
            />
            请将手机贴近NFC设备
          </div>
          <Button
            type="primary"
            style={{ marginTop: 12 }}
            disabled={submitting}
            onClick={() => setPickerOpen(true)}
          >
            模拟刷卡
          </Button>
        </div>
      );
    }
    return (
      <div style={{ maxWidth: 320 }}>
        <Input
          id="sign-recognize-username"
          aria-label="请输入用户名"
          placeholder="请输入用户名"
          value={username}
          disabled={submitting}
          onChange={(event) => {
            setUsername(event.target.value);
            if (credentialError) {
              setCredentialError(undefined);
            }
          }}
        />
        <Input.Password
          id="sign-recognize-password"
          aria-label="请输入密码"
          placeholder="请输入密码"
          style={{ marginTop: 8 }}
          value={password}
          disabled={submitting}
          onChange={(event) => {
            setPassword(event.target.value);
            if (credentialError) {
              setCredentialError(undefined);
            }
          }}
        />
        {credentialError ? (
          <div
            role="alert"
            style={{
              marginTop: 8,
              fontSize: BODY_FONT_SIZE,
              color: token.colorError,
            }}
          >
            {credentialError}
          </div>
        ) : null}
        <Button
          type="primary"
          style={{ marginTop: 12 }}
          disabled={submitting}
          onClick={handlePasswordRecognize}
        >
          识别人员
        </Button>
      </div>
    );
  };

  const renderRecognizedContent = () => {
    if (!recognized) {
      return null;
    }
    if (recognized.kind === 'loading') {
      return (
        <div style={resultBoxStyle}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: BODY_FONT_SIZE,
              color: token.colorTextSecondary,
            }}
          >
            <Spin size="small" />
            <span>正在读取电子签名…</span>
          </div>
        </div>
      );
    }
    if (recognized.kind === 'error') {
      return (
        <div style={resultBoxStyle}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: BODY_FONT_SIZE,
              color: token.colorError,
            }}
          >
            <CloseCircleOutlined aria-hidden />
            <span role="alert">{recognized.message}</span>
          </div>
          <Button
            style={{ marginTop: 12 }}
            disabled={submitting}
            onClick={resetRecognize}
          >
            重试
          </Button>
        </div>
      );
    }
    const user = recognized.user;
    const hasSignature = recognized.signature !== null;
    if (!hasSignature) {
      return (
        <div style={resultBoxStyle}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 14,
              fontWeight: 600,
              color: token.colorText,
            }}
          >
            <UserOutlined
              aria-hidden
              style={{ color: token.colorTextTertiary }}
            />
            {user.name}
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: BODY_FONT_SIZE,
              color: token.colorText,
              whiteSpace: 'pre-line',
              lineHeight: '22px',
            }}
          >
            {`${user.name}\n还没有签名,去添加?`}
          </div>
          <Button
            type="primary"
            style={{ marginTop: 12 }}
            disabled={submitting}
            onClick={() => openHandwrite(user)}
          >
            去签字
          </Button>
        </div>
      );
    }
    const deptName = deptNameOf(user);
    const postNames = postNamesOf(user);
    return (
      <div style={resultBoxStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
            color: token.colorText,
          }}
        >
          <UserOutlined
            aria-hidden
            style={{ color: token.colorTextTertiary }}
          />
          {user.name}
        </div>
        <div
          style={{
            marginTop: 8,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: BODY_FONT_SIZE,
            color: token.colorTextSecondary,
          }}
        >
          <span>{`部门：${deptName || '-'}`}</span>
          <span>{`岗位：${postNames || '-'}`}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <Button
            type="primary"
            loading={submitting}
            disabled={submitting}
            onClick={handleConfirmSign}
          >
            {submitting ? '处理中…' : '确认签字'}
          </Button>
          <Button disabled={submitting} onClick={resetRecognize}>
            重试
          </Button>
        </div>
      </div>
    );
  };

  const renderPicker = () => (
    <Modal
      open={pickerOpen}
      title="选择识别人员"
      width={560}
      footer={null}
      getContainer={getContainer}
      destroyOnHidden
      onCancel={() => setPickerOpen(false)}
    >
      {platformLoading ? (
        <div style={{ padding: 16, textAlign: 'center' }}>
          <Spin />
        </div>
      ) : enabledUsers.length === 0 ? (
        <div
          style={{
            padding: 16,
            textAlign: 'center',
            fontSize: BODY_FONT_SIZE,
            color: token.colorTextTertiary,
          }}
        >
          暂无可选人员
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxHeight: '50vh',
            overflowY: 'auto',
          }}
        >
          {enabledUsers.map((user) => (
            <Button
              key={user.id}
              block
              onClick={() => recognizeUser(user)}
              style={{
                height: 'auto',
                padding: '8px 12px',
                textAlign: 'left',
                whiteSpace: 'normal',
              }}
            >
              <span
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 4,
                }}
              >
                <span
                  style={{
                    fontSize: BODY_FONT_SIZE,
                    fontWeight: 500,
                    color: token.colorText,
                  }}
                >
                  {user.name}
                </span>
                <span
                  style={{
                    fontSize: META_FONT_SIZE,
                    color: token.colorTextTertiary,
                  }}
                >
                  {[deptNameOf(user), postNamesOf(user)]
                    .filter((text) => text.length > 0)
                    .join(' · ') || '-'}
                </span>
              </span>
            </Button>
          ))}
        </div>
      )}
    </Modal>
  );

  if (platformError) {
    return (
      <Alert
        type="error"
        showIcon
        title="人员或部门数据加载失败，请重新加载"
        description={platformError.message}
        action={
          <Button size="small" onClick={reloadPlatform}>
            重新加载
          </Button>
        }
      />
    );
  }

  if (platformLoading) {
    return (
      <div style={{ padding: 16, textAlign: 'center' }}>
        <Spin />
        <div
          style={{
            marginTop: 8,
            fontSize: BODY_FONT_SIZE,
            color: token.colorTextTertiary,
          }}
        >
          正在加载人员信息…
        </div>
      </div>
    );
  }

  if (handwriteUser) {
    return renderHandwrite(handwriteUser);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      {mixed ? (
        <div style={{ marginBottom: BOX_STYLE_MARGIN }}>
          <Segmented<SignRecognitionMethod>
            block
            value={method}
            disabled={submitting}
            options={SIGN_METHOD_SEGMENTS.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
            onChange={(value) => onMethodChange(value)}
          />
        </div>
      ) : null}

      {renderSectionHint()}
      {renderSignedSummary()}

      {recognized ? (
        <div>
          {renderRecognizedContent()}
          {maxReached ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginTop: 12 }}
              title="已添加10个签字人员"
            />
          ) : null}
        </div>
      ) : maxReached ? (
        <Alert type="warning" showIcon title="已添加10个签字人员" />
      ) : (
        <>
          {renderRecognizeInput()}
          {renderRecognizedContent()}
        </>
      )}

      {finishHint ? (
        <div
          role="alert"
          style={{
            marginTop: 8,
            fontSize: BODY_FONT_SIZE,
            color: token.colorError,
          }}
        >
          {finishHint}
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 'auto',
          paddingTop: 12,
          borderTop: `1px solid ${token.colorSplit}`,
        }}
      >
        <Button disabled={submitting || savingSignature} onClick={onBack}>
          返回
        </Button>
        {multiple && signed.length > 0 ? (
          <Button
            type="primary"
            loading={submitting}
            disabled={submitting}
            onClick={handleFinish}
          >
            {submitting ? '处理中…' : '签字完毕'}
          </Button>
        ) : (
          <span />
        )}
      </div>

      {renderPicker()}
    </div>
  );
}
