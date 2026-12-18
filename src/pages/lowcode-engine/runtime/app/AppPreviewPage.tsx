import { InfoCircleOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { Alert, App, Button, Empty, Popconfirm, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormValues,
  firstErrorFieldId,
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../../engine/rules/formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import type { ID, Role } from '../../engine/types';
import FormRenderer from '../../shared/FormRenderer';
import { useServiceRequest } from '../../shared/useServiceRequest';
import PhoneFrame from './PhoneFrame';
import { BLOCK_BUTTON_STYLE } from './touchTargets';

const PREVIEW_HINT = '预览模式 · 不保存数据';
const LOAD_FAIL_TEXT = '加载失败，请重新加载';
const SUBMIT_OK_TEXT = '模拟提交通过校验，未保存任何数据';

function storageKey(ledgerId: string): string {
  return `lowcode-app-preview:${ledgerId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 试填值存 sessionStorage，刷新页面后仍在；读写都容错（PRD 3.3）。 */
function readPreview(ledgerId: string): FormValues | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey(ledgerId));
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? (parsed as FormValues) : null;
  } catch {
    return null;
  }
}

function writePreview(ledgerId: string, values: FormValues): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(storageKey(ledgerId), JSON.stringify(values));
  } catch {
    // 隐私模式或配额不足时忽略，试填仍可继续。
  }
}

function clearPreview(ledgerId: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(storageKey(ledgerId));
  } catch {
    // 忽略存储不可用。
  }
}

/**
 * 扫码预览试填页（PRD 3.3「桌面预览与扫码预览」）：手机外框内显著标明预览用途，
 * 试填与模拟提交只做前端校验，不调用任何写入类 service；试填值存 sessionStorage。
 */
export default function AppPreviewPage() {
  const { ledgerId = '' } = useParams<{ ledgerId: string }>();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const dataReq = useServiceRequest(
    () => ledgerService.openWorkbench({ mode: 'edit', ledgerId }),
    [ledgerId, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  // 业务数据与角色：分析对象等来源的默认值与候选项都要（FX3 第 1 节）。
  const businessReq = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );
  const rolesReq = useServiceRequest<Role[]>(
    () => ledgerService.listRoles(),
    [],
  );

  const snapshot = dataReq.data?.snapshot;
  const sources = sourcesReq.data;

  const selectCtx: SelectSourceCtx = {
    optionSources: sources ?? [],
    businessData: businessReq.data ?? emptyBusinessData(),
    users: usersReq.data ?? [],
    depts: deptsReq.data ?? [],
    roles: rolesReq.data ?? [],
  };

  const [values, setValues] = useState<FormValues | null>(null);
  const [errors, setErrors] = useState<Record<ID, string>>({});

  useEffect(() => {
    if (!snapshot || !sources) {
      return;
    }
    setValues(
      readPreview(ledgerId) ?? initialValues(snapshot.form, sources, selectCtx),
    );
  }, [snapshot, sources, ledgerId, businessReq.data, rolesReq.data]);

  useEffect(() => {
    if (!values) {
      return;
    }
    writePreview(ledgerId, values);
  }, [values, ledgerId]);

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: dataReq.data?.ledger?.currentVersion ?? 0,
    }),
    [usersReq.data, deptsReq.data, dataReq.data?.ledger?.currentVersion],
  );

  const loading =
    dataReq.loading ||
    sourcesReq.loading ||
    usersReq.loading ||
    deptsReq.loading ||
    businessReq.loading ||
    rolesReq.loading;
  const failed = Boolean(
    dataReq.error ||
      sourcesReq.error ||
      usersReq.error ||
      deptsReq.error ||
      businessReq.error ||
      rolesReq.error,
  );

  const reloadAll = () => {
    dataReq.reload();
    sourcesReq.reload();
    usersReq.reload();
    deptsReq.reload();
    businessReq.reload();
    rolesReq.reload();
  };

  const handleReset = () => {
    if (!snapshot || !sources) {
      return;
    }
    clearPreview(ledgerId);
    setValues(initialValues(snapshot.form, sources, selectCtx));
    setErrors({});
  };

  const handleSubmit = () => {
    if (!snapshot || !values) {
      return;
    }
    const normalized = normalizeFormValues(snapshot.form, values, 'create');
    const nextErrors = validateFormValues(snapshot.form, normalized, {
      mode: 'create',
      optionSources: sources ?? [],
      selectCtx,
    });
    setValues(normalized);
    setErrors(nextErrors);
    const first = firstErrorFieldId(snapshot.form, nextErrors);
    if (first) {
      document
        .getElementById(`field-${first}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    message.success(SUBMIT_OK_TEXT);
  };

  const empty = snapshot
    ? visibleFormLayout(snapshot.form).length === 0
    : false;

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title={snapshot?.menu.name ?? '移动端预览'}
        onBack={() => navigate('/lowcode-engine/app')}
        footer={
          <div
            className="lc-app-screen"
            style={{
              display: 'flex',
              gap: 8,
              padding: '8px 12px',
              background: token.colorBgContainer,
              borderTop: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Popconfirm
              title="重置试填内容？"
              description="将清空本次试填，恢复为表单默认值。"
              okText="重置"
              cancelText="取消"
              onConfirm={handleReset}
            >
              <Button
                block
                disabled={loading || failed || !snapshot}
                style={BLOCK_BUTTON_STYLE}
              >
                重置
              </Button>
            </Popconfirm>
            <Button
              block
              type="primary"
              disabled={loading || failed || empty || !snapshot}
              style={BLOCK_BUTTON_STYLE}
              onClick={handleSubmit}
            >
              模拟提交
            </Button>
          </div>
        }
      >
        <div style={{ padding: 8 }}>
          {/* A-09：预览身份常驻在视口顶部，滚到表单中段也不会丢失 */}
          <div
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 2,
              margin: '-8px -8px 8px',
              padding: '8px 8px 0',
              background: token.colorBgLayout,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 10px',
                borderRadius: 6,
                background: token.colorPrimaryBg,
                color: token.colorPrimary,
                fontSize: 12,
                lineHeight: '18px',
              }}
            >
              <InfoCircleOutlined />
              <span>{PREVIEW_HINT}</span>
            </div>
          </div>
          {loading ? (
            <div
              style={{
                padding: '48px 0',
                textAlign: 'center',
                color: token.colorTextTertiary,
              }}
            >
              正在加载…
            </div>
          ) : null}
          {!loading && failed ? (
            <Alert
              type="error"
              showIcon
              title={LOAD_FAIL_TEXT}
              action={
                <Button size="small" onClick={reloadAll}>
                  重新加载
                </Button>
              }
            />
          ) : null}
          {!loading && !failed && snapshot && sources ? (
            empty ? (
              <Empty description="表单暂无字段" style={{ padding: '40px 0' }} />
            ) : (
              <FormRenderer
                form={snapshot.form}
                mode="create"
                values={values ?? {}}
                onChange={(fieldId, value) => {
                  setValues((previous) => ({
                    ...(previous ?? {}),
                    [fieldId]: value,
                  }));
                }}
                errors={errors}
                record={null}
                optionSources={sources}
                selectCtx={selectCtx}
                ctx={displayCtx}
                layout="app"
                terminal="app"
              />
            )
          ) : null}
        </div>
      </PhoneFrame>
    </PageContainer>
  );
}
