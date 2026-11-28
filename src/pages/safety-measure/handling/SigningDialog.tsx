import {
  Alert,
  Button,
  Collapse,
  Empty,
  Flex,
  Input,
  Modal,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { candidates, signText, submissionRefused } from '../single-sign/data';
import { availableColumns, chooseColumn, type Signing } from './signing';

function CandidateInfo({
  roles,
  notice,
}: {
  roles: string[];
  notice?: string;
}) {
  const [search, setSearch] = useState(
    notice === signText.noMatch ? '演示落实员乙' : '',
  );
  const unavailable = [
    signText.none,
    signText.noRoles,
    signText.noGuardian,
  ].some((text) => text === notice);
  const roster = unavailable ? [] : candidates(roles);
  const filtered = roster.filter((p) =>
    `${p.name} ${p.unit}`.includes(search.trim()),
  );
  return (
    <Collapse
      size="small"
      defaultActiveKey={
        unavailable || notice === signText.noMatch ? ['people'] : []
      }
      items={[
        {
          key: 'people',
          label: '查看可签人员',
          children: (
            <Flex vertical gap="small">
              <Input.Search
                aria-label="搜索可签人员"
                placeholder="搜索候选人"
                allowClear
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {filtered.length ? (
                filtered.map((p) => (
                  <Space key={p.id}>
                    <Typography.Text>{p.name}</Typography.Text>
                    <Typography.Text type="secondary">{p.unit}</Typography.Text>
                  </Space>
                ))
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={roster.length ? signText.noMatch : signText.none}
                />
              )}
            </Flex>
          ),
        },
      ]}
    />
  );
}
export function SigningDialog({
  flow,
  setFlow,
  close,
  confirm,
  notice,
  retry,
}: {
  flow: Signing;
  setFlow: (flow: Signing) => void;
  close: () => void;
  confirm: () => void;
  notice?: string;
  retry: () => void;
}) {
  const blocking = notice === signText.noMatch ? undefined : notice;
  const chosenItem = flow.items[0];
  const choose = flow.step === 'choose';
  const labels = choose ? availableColumns(flow) : [];
  const selected = flow.items.filter((it) => flow.keys.includes(it.key));
  return (
    <Modal
      open
      title={choose ? '选择签字栏' : '签字确认'}
      getContainer={false}
      rootClassName="measure-modal"
      width={520}
      mask={{ closable: false }}
      onCancel={close}
      footer={
        <Space>
          <Button onClick={close}>取消</Button>
          {blocking && <Button onClick={retry}>重新读取</Button>}
          {!choose && (
            <Button
              type="primary"
              disabled={!selected.length || !!blocking}
              onClick={confirm}
            >
              签字确认
            </Button>
          )}
        </Space>
      }
    >
      <Flex vertical gap="middle">
        {!!blocking && <Alert type="warning" showIcon title={notice} />}
        {flow.problems.length > 0 && (
          <Alert
            type="error"
            showIcon
            title={submissionRefused(flow.problems)}
          />
        )}
        {choose ? (
          <>
            <Typography.Text type="secondary">{flow.group}</Typography.Text>
            {labels.length ? (
              <Space wrap>
                {labels.map((label) => (
                  <Button
                    key={label}
                    disabled={!!blocking}
                    onClick={() => setFlow(chooseColumn(flow, label))}
                  >
                    {label}
                  </Button>
                ))}
              </Space>
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="当前没有可签项。"
              />
            )}
          </>
        ) : (
          <>
            <Typography.Text strong>
              {flow.group} · {flow.label || '签字栏'}
            </Typography.Text>
            {selected.map((it) => (
              <Typography.Text key={it.key}>{it.text}</Typography.Text>
            ))}
            {!selected.length && !notice && (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={signText.none}
              />
            )}
            {flow.mode === 'single' && (
              <CandidateInfo
                roles={chosenItem?.row.signers[chosenItem.item] ?? []}
                notice={notice}
              />
            )}
            <Typography.Text>签署人　{flow.person}</Typography.Text>
            <Typography.Text type="secondary">平台身份识别</Typography.Text>
          </>
        )}
      </Flex>
    </Modal>
  );
}
