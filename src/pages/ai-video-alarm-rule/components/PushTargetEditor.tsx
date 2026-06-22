import { Button, Empty, Tag, Tabs } from 'antd';
import { createStyles } from 'antd-style';
import { useMemo, useState } from 'react';
import type { HandleStaff, NoticeRule, PushTarget } from '../data.d';
import { getPushTargetLabels } from '../helpers';
import PushTargetSelectorModal from './PushTargetSelectorModal';

type PushTargetEditorValue = PushTarget & Partial<HandleStaff> & Partial<NoticeRule>;

interface PushTargetEditorProps {
  value?: PushTargetEditorValue;
  onChange?: (value: PushTargetEditorValue) => void;
  readonly?: boolean;
  modalTitle: string;
}

const useStyles = createStyles(({ token }) => ({
  wrapper: {
    position: 'relative',
    padding: token.paddingMD,
    border: `1px solid ${token.colorBorderSecondary}`,
    borderRadius: token.borderRadiusLG,
    background: token.colorBgContainer,
  },
  action: {
    position: 'absolute',
    top: token.paddingMD,
    right: token.paddingMD,
    zIndex: 1,
  },
  tabs: {
    paddingRight: 88,
  },
  tagWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: token.marginXS,
    minHeight: 48,
    alignItems: 'flex-start',
  },
  empty: {
    margin: `${token.marginSM}px auto`,
  },
}));

const PushTargetEditor = ({
  value,
  onChange,
  readonly = false,
  modalTitle,
}: PushTargetEditorProps) => {
  const { styles } = useStyles();
  const [modalOpen, setModalOpen] = useState(false);

  const labels = useMemo(() => getPushTargetLabels(value), [value]);

  const openModal = () => {
    if (readonly) return;
    setModalOpen(true);
  };

  const renderTagPane = (items: string[], keyPrefix: string) => {
    if (items.length === 0) {
      return <Empty className={styles.empty} description="暂无已选对象" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
    }

    return (
      <div className={styles.tagWrap}>
        {items.map((item, index) => (
          <Tag color="blue" key={`${keyPrefix}-${item}-${index}`}>
            {item}
          </Tag>
        ))}
      </div>
    );
  };

  return (
    <>
      <div className={styles.wrapper}>
        {!readonly && (
          <div className={styles.action}>
            <Button type="primary" size="small" onClick={openModal}>
              新增
            </Button>
          </div>
        )}
        <Tabs
          type="card"
          size="small"
          className={styles.tabs}
          items={[
            {
              key: 'user',
              label: '人员',
              children: renderTagPane(labels.user, 'user'),
            },
            {
              key: 'post',
              label: '岗位',
              children: renderTagPane(labels.post, 'post'),
            },
            {
              key: 'dept',
              label: '部门',
              children: renderTagPane(labels.dept, 'dept'),
            },
            {
              key: 'role',
              label: '角色',
              children: renderTagPane(labels.role, 'role'),
            },
          ]}
        />
      </div>
      <PushTargetSelectorModal
        open={modalOpen}
        title={modalTitle}
        value={value}
        onCancel={() => setModalOpen(false)}
        onOk={(next) => {
          onChange?.({
            ...(value ?? {}),
            ...next,
          });
          setModalOpen(false);
        }}
      />
    </>
  );
};

export default PushTargetEditor;
