import { Alert, App, Button, Empty, Modal } from 'antd';
import { useEffect, useState } from 'react';
import type { DisplayCtx } from '../../../engine/rules/fieldDisplay';
import {
  type FormValues,
  firstErrorFieldId,
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../../../engine/rules/formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../../engine/rules/selectSource';
import { ledgerService } from '../../../engine/service';
import type { ID, Role } from '../../../engine/types';
import FormRenderer from '../../../shared/FormRenderer';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { useWorkbench } from '../../WorkbenchContext';

export interface DesktopPreviewProps {
  onClose: () => void;
}

/**
 * 工作台「桌面预览」弹窗（PRD 3.3「桌面预览与扫码预览」）：
 * 预览当前工作台表单，试填与模拟提交只做前端校验，不写回工作台或正式记录。
 */
export default function DesktopPreview({ onClose }: DesktopPreviewProps) {
  const { snapshot, ledger } = useWorkbench();
  const { message } = App.useApp();
  const form = snapshot.form;
  const menuName = snapshot.menu.name.trim() || '未命名台账';

  const sourcesRequest = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersRequest = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsRequest = useServiceRequest(() => ledgerService.listDepts(), []);
  // 业务数据与角色：分析对象等来源的默认值与候选项都要（FX3 第 1 节）。
  const businessRequest = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );
  const rolesRequest = useServiceRequest<Role[]>(
    () => ledgerService.listRoles(),
    [],
  );

  const sources = sourcesRequest.data;
  const loading =
    sourcesRequest.loading ||
    usersRequest.loading ||
    deptsRequest.loading ||
    businessRequest.loading ||
    rolesRequest.loading;
  const failed = Boolean(
    sourcesRequest.error ||
      usersRequest.error ||
      deptsRequest.error ||
      businessRequest.error ||
      rolesRequest.error,
  );

  const selectCtx: SelectSourceCtx = {
    optionSources: sources ?? [],
    businessData: businessRequest.data ?? emptyBusinessData(),
    users: usersRequest.data ?? [],
    depts: deptsRequest.data ?? [],
    roles: rolesRequest.data ?? [],
  };

  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});

  useEffect(() => {
    if (!sources) {
      return;
    }
    setValues(initialValues(form, sources, selectCtx));
    setErrors({});
  }, [form, sources, businessRequest.data, rolesRequest.data]);

  const ctx: DisplayCtx = {
    users: usersRequest.data ?? [],
    depts: deptsRequest.data ?? [],
    currentVersion: ledger?.currentVersion ?? 0,
  };
  const empty = visibleFormLayout(form).length === 0;

  const reloadAll = () => {
    sourcesRequest.reload();
    usersRequest.reload();
    deptsRequest.reload();
    businessRequest.reload();
    rolesRequest.reload();
  };

  const handleReset = () => {
    setValues(initialValues(form, sources ?? [], selectCtx));
    setErrors({});
  };

  const handleSubmit = () => {
    const normalized = normalizeFormValues(form, values, 'create');
    const nextErrors = validateFormValues(form, normalized, {
      mode: 'create',
      optionSources: sources ?? [],
      selectCtx,
    });
    setValues(normalized);
    setErrors(nextErrors);
    const first = firstErrorFieldId(form, nextErrors);
    if (first) {
      document
        .getElementById(`field-${first}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    message.success('模拟提交通过校验，未保存任何数据');
  };

  return (
    <Modal
      open
      width="min(1000px, 92vw)"
      title={`桌面预览 · ${menuName}`}
      onCancel={onClose}
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Button key="close" onClick={onClose}>
            关闭
          </Button>
          <span style={{ display: 'inline-flex', gap: 8 }}>
            <Button
              key="reset"
              disabled={loading || failed || empty}
              onClick={handleReset}
            >
              重置
            </Button>
            <Button
              key="submit"
              type="primary"
              disabled={loading || failed || empty}
              onClick={handleSubmit}
            >
              模拟提交
            </Button>
          </span>
        </div>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title="预览用途：模拟提交只做前端校验，不保存数据、不占编号、不上传附件"
      />
      <div
        style={{
          maxHeight: 'calc(100vh - 320px)',
          overflow: 'auto',
          paddingInlineEnd: 8,
        }}
      >
        {loading ? (
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            正在加载…
          </div>
        ) : null}
        {!loading && failed ? (
          <Alert
            type="error"
            showIcon
            title="加载失败，请重新加载"
            action={
              <Button size="small" onClick={reloadAll}>
                重新加载
              </Button>
            }
          />
        ) : null}
        {!loading && !failed ? (
          empty ? (
            <Empty description="表单暂无字段" style={{ padding: '40px 0' }} />
          ) : (
            <FormRenderer
              form={form}
              mode="create"
              values={values}
              onChange={(fieldId, value) => {
                setValues((previous) => ({ ...previous, [fieldId]: value }));
              }}
              errors={errors}
              record={null}
              optionSources={sources ?? []}
              selectCtx={selectCtx}
              ctx={ctx}
            />
          )
        ) : null}
      </div>
    </Modal>
  );
}
