import { Button, Empty, InputNumber, Space } from 'antd';
import { createStyles } from 'antd-style';
import type { NoticeRule } from '../data.d';
import { cloneNoticeRules, createEmptyNoticeRule } from '../helpers';
import PushTargetEditor from './PushTargetEditor';

interface NoticeRulesEditorProps {
  value?: NoticeRule[];
  onChange?: (value: NoticeRule[]) => void;
  readonly?: boolean;
}

const useStyles = createStyles(({ token }) => ({
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: token.marginMD,
  },
  ruleCard: {
    padding: token.paddingMD,
    border: `1px solid ${token.colorBorderSecondary}`,
    borderRadius: token.borderRadiusLG,
    background: token.colorBgLayout,
  },
  ruleHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: token.marginMD,
    alignItems: 'center',
    marginBottom: token.marginMD,
    flexWrap: 'wrap',
  },
  addButton: {
    alignSelf: 'flex-start',
  },
  empty: {
    margin: `${token.marginXL}px 0`,
  },
}));

const NoticeRulesEditor = ({
  value,
  onChange,
  readonly = false,
}: NoticeRulesEditorProps) => {
  const { styles } = useStyles();
  const rules = cloneNoticeRules(value);

  const updateRules = (nextRules: NoticeRule[]) => {
    onChange?.(nextRules);
  };

  const updateRule = (index: number, nextRule: NoticeRule) => {
    updateRules(rules.map((item, itemIndex) => (itemIndex === index ? nextRule : item)));
  };

  const addRule = () => {
    updateRules([...rules, createEmptyNoticeRule()]);
  };

  const removeRule = (index: number) => {
    updateRules(rules.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <div className={styles.list}>
      {rules.length === 0 ? (
        <Empty
          className={styles.empty}
          description="暂无分级通知规则"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : (
        rules.map((rule, index) => (
          <div className={styles.ruleCard} key={`notice-rule-${index}`}>
            <div className={styles.ruleHeader}>
              <Space wrap>
                <span>超过</span>
                <InputNumber
                  min={1}
                  precision={0}
                  disabled={readonly}
                  placeholder="分钟"
                  style={{ width: 120 }}
                  value={rule.time ?? undefined}
                  onChange={(nextValue) =>
                    updateRule(index, {
                      ...rule,
                      time: typeof nextValue === 'number' ? nextValue : null,
                    })
                  }
                />
                <span>分钟未处理，则通知</span>
              </Space>
              {!readonly && (
                <Button danger type="link" onClick={() => removeRule(index)}>
                  删除
                </Button>
              )}
            </div>
            <PushTargetEditor
              readonly={readonly}
              value={rule}
              modalTitle={`选择第 ${index + 1} 条分级通知对象`}
              onChange={(nextValue) =>
                updateRule(index, {
                  ...rule,
                  ...nextValue,
                })
              }
            />
          </div>
        ))
      )}
      {!readonly && (
        <Button className={styles.addButton} type="primary" onClick={addRule}>
          新增分级通知
        </Button>
      )}
    </div>
  );
};

export default NoticeRulesEditor;
