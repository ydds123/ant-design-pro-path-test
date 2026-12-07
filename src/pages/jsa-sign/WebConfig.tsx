import {
  DeleteOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  message,
  Select,
  Space,
  Tag,
} from 'antd';
import { useMemo, useState } from 'react';
import {
  HAZARD_LIBRARY,
  INITIAL_STEPS,
  ITEM_LEVELS,
  type JsaStep,
  MEASURE_LIBRARY,
  type RefItem,
  WORK_LEVELS,
  WORK_TYPES,
} from './data';

type RefKind = 'hazard' | 'measure';

type LibraryState = {
  open: boolean;
  kind: RefKind;
  stepKey: string;
  selected: string[];
};

type CustomState = {
  open: boolean;
  kind: RefKind;
  stepKey: string;
  level: string;
  name: string;
};

const kindLabel = (kind: RefKind) =>
  kind === 'hazard' ? '危害因素' : '风险控制措施';

const libraryOf = (kind: RefKind) =>
  kind === 'hazard' ? HAZARD_LIBRARY : MEASURE_LIBRARY;

const refColor = (level: string) => {
  if (level === '重大' || level === '关键') return 'red';
  if (level === '较大') return 'orange';
  return 'blue';
};

export default function WebConfig() {
  const [title, setTitle] = useState('二级动火作业 JSA 模板');
  const [workType, setWorkType] = useState('动火作业');
  const [levels, setLevels] = useState<string[]>(['二级']);
  const [steps, setSteps] = useState<JsaStep[]>(() =>
    structuredClone(INITIAL_STEPS),
  );
  const [library, setLibrary] = useState<LibraryState>({
    open: false,
    kind: 'hazard',
    stepKey: '',
    selected: [],
  });
  const [custom, setCustom] = useState<CustomState>({
    open: false,
    kind: 'hazard',
    stepKey: '',
    level: '较大',
    name: '',
  });
  const [keyword, setKeyword] = useState('');

  const libraryItems = useMemo(
    () =>
      libraryOf(library.kind).filter((item) =>
        item.name.toLowerCase().includes(keyword.trim().toLowerCase()),
      ),
    [library.kind, keyword],
  );

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        key: `step-${Date.now()}`,
        name: '',
        hazards: [],
        measures: [],
      },
    ]);
  };

  const removeStep = (key: string) => {
    if (steps.length <= 1) {
      message.warning('至少保留一个作业步骤');
      return;
    }
    setSteps((prev) => prev.filter((step) => step.key !== key));
  };

  const renameStep = (key: string, name: string) => {
    setSteps((prev) =>
      prev.map((step) => (step.key === key ? { ...step, name } : step)),
    );
  };

  const openLibrary = (kind: RefKind, stepKey: string) => {
    setKeyword('');
    setLibrary({ open: true, kind, stepKey, selected: [] });
  };

  const confirmLibrary = () => {
    if (!library.selected.length) {
      message.warning(`请至少选择一项${kindLabel(library.kind)}`);
      return;
    }
    const picked = libraryOf(library.kind).filter((item) =>
      library.selected.includes(item.id),
    );
    setSteps((prev) =>
      prev.map((step) => {
        if (step.key !== library.stepKey) return step;
        const current =
          library.kind === 'hazard' ? step.hazards : step.measures;
        const merged = [...current];
        picked.forEach((item) => {
          if (!merged.some((row) => row.id === item.id)) merged.push(item);
        });
        return library.kind === 'hazard'
          ? { ...step, hazards: merged }
          : { ...step, measures: merged };
      }),
    );
    setLibrary((prev) => ({ ...prev, open: false }));
    message.success(`已添加 ${picked.length} 项${kindLabel(library.kind)}`);
  };

  const openCustom = (kind: RefKind, stepKey: string) => {
    setCustom({
      open: true,
      kind,
      stepKey,
      level: kind === 'hazard' ? '较大' : '关键',
      name: '',
    });
  };

  const confirmCustom = () => {
    if (!custom.name.trim()) {
      message.warning(`请输入${kindLabel(custom.kind)}内容`);
      return;
    }
    const item: RefItem = {
      id: `${custom.kind}-${Date.now()}`,
      level: custom.level,
      name: custom.name.trim(),
    };
    setSteps((prev) =>
      prev.map((step) => {
        if (step.key !== custom.stepKey) return step;
        return custom.kind === 'hazard'
          ? { ...step, hazards: [...step.hazards, item] }
          : { ...step, measures: [...step.measures, item] };
      }),
    );
    setCustom((prev) => ({ ...prev, open: false }));
    message.success(`已添加自定义${kindLabel(custom.kind)}`);
  };

  const removeRef = (stepKey: string, kind: RefKind, id: string) => {
    setSteps((prev) =>
      prev.map((step) => {
        if (step.key !== stepKey) return step;
        return kind === 'hazard'
          ? { ...step, hazards: step.hazards.filter((item) => item.id !== id) }
          : {
              ...step,
              measures: step.measures.filter((item) => item.id !== id),
            };
      }),
    );
  };

  const save = () => {
    if (!title.trim()) {
      message.error('请输入模板标题');
      return;
    }
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index];
      if (!step.name.trim()) {
        message.error(`第${index + 1}个作业步骤名称不能为空`);
        return;
      }
      if (!step.hazards.length) {
        message.error(`第${index + 1}个作业步骤请选择危险因素`);
        return;
      }
      if (!step.measures.length) {
        message.error(`第${index + 1}个作业步骤请选择风险控制措施`);
        return;
      }
    }
    message.success('JSA 配置已保存（原型数据，不会写入后端）');
  };

  const reset = () => {
    setTitle('二级动火作业 JSA 模板');
    setWorkType('动火作业');
    setLevels(['二级']);
    setSteps(structuredClone(INITIAL_STEPS));
    message.success('已恢复示例配置');
  };

  return (
    <div className="jsa-web">
      <div className="jsa-note">
        <span className="jsa-note-dot" />
        Web 端复刻 HSE「作业安全 → 预设内容配置 → JSA
        模板」：维护作业步骤、危害因素与风险控制措施，保存前逐项校验。
      </div>

      <section className="jsa-panel">
        <div className="jsa-panel-head">
          <h3>基本信息</h3>
          <span className="jsa-panel-sub">JSA 模板</span>
        </div>
        <div className="jsa-form-grid">
          <div className="jsa-field">
            <span>模板标题</span>
            <Input
              value={title}
              placeholder="请输入模板标题"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="jsa-field">
            <span>关联作业票类型</span>
            <Select
              value={workType}
              options={WORK_TYPES.map((item) => ({ label: item, value: item }))}
              onChange={setWorkType}
            />
          </div>
          <div className="jsa-field">
            <span>适用作业级别</span>
            <Select
              mode="multiple"
              value={levels}
              options={WORK_LEVELS.map((item) => ({
                label: item,
                value: item,
              }))}
              onChange={setLevels}
            />
          </div>
        </div>
      </section>

      <section className="jsa-panel">
        <div className="jsa-panel-head">
          <h3>JSA 作业步骤</h3>
          <span className="jsa-panel-sub">
            共 {steps.length} 个步骤 · 每步至少 1 条危害因素与 1 条控制措施
          </span>
        </div>

        {steps.map((step, index) => (
          <article className="jsa-step" key={step.key}>
            <div className="jsa-step-head">
              <span className="jsa-step-num">{index + 1}</span>
              <Input
                value={step.name}
                placeholder="请输入作业步骤名称"
                onChange={(event) => renameStep(step.key, event.target.value)}
              />
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={() => removeStep(step.key)}
              >
                删除步骤
              </Button>
            </div>

            <div className="jsa-step-grid">
              <div className="jsa-sub">
                <div className="jsa-sub-head">
                  <span className="jsa-sub-title">危害因素</span>
                  <Space size={6}>
                    <Button
                      size="small"
                      onClick={() => openLibrary('hazard', step.key)}
                    >
                      从库选择
                    </Button>
                    <Button
                      size="small"
                      onClick={() => openCustom('hazard', step.key)}
                    >
                      自定义新增
                    </Button>
                  </Space>
                </div>
                {step.hazards.length ? (
                  <div className="jsa-ref-list">
                    {step.hazards.map((item) => (
                      <div className="jsa-ref-row" key={item.id}>
                        <Tag color={refColor(item.level)}>{item.level}</Tag>
                        <span className="jsa-ref-text">{item.name}</span>
                        <Button
                          type="text"
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => removeRef(step.key, 'hazard', item.id)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="暂未选择危害因素"
                  />
                )}
              </div>

              <div className="jsa-sub is-measure">
                <div className="jsa-sub-head">
                  <span className="jsa-sub-title">风险控制措施</span>
                  <Space size={6}>
                    <Button
                      size="small"
                      onClick={() => openLibrary('measure', step.key)}
                    >
                      从库选择
                    </Button>
                    <Button
                      size="small"
                      onClick={() => openCustom('measure', step.key)}
                    >
                      自定义新增
                    </Button>
                  </Space>
                </div>
                {step.measures.length ? (
                  <div className="jsa-ref-list">
                    {step.measures.map((item) => (
                      <div className="jsa-ref-row" key={item.id}>
                        <Tag color={refColor(item.level)}>{item.level}</Tag>
                        <span className="jsa-ref-text">{item.name}</span>
                        <Button
                          type="text"
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() =>
                            removeRef(step.key, 'measure', item.id)
                          }
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="暂未选择风险控制措施"
                  />
                )}
              </div>
            </div>
          </article>
        ))}

        <Button
          type="dashed"
          block
          icon={<PlusOutlined />}
          onClick={addStep}
          className="jsa-add-step"
        >
          添加作业步骤
        </Button>
      </section>

      <div className="jsa-web-actions">
        <Button onClick={reset}>重置</Button>
        <Button type="primary" onClick={save}>
          保存配置
        </Button>
      </div>

      <Modal
        open={library.open}
        title={`添加${kindLabel(library.kind)}`}
        width={720}
        okText="添加所选"
        cancelText="取消"
        onOk={confirmLibrary}
        onCancel={() => setLibrary((prev) => ({ ...prev, open: false }))}
      >
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={`搜索${kindLabel(library.kind)}内容`}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          className="jsa-lib-search"
        />
        <div className="jsa-lib-list">
          {libraryItems.map((item) => {
            const checked = library.selected.includes(item.id);
            return (
              <label
                className={`jsa-lib-row${checked ? ' is-checked' : ''}`}
                key={item.id}
                htmlFor={`jsa-lib-${item.id}`}
              >
                <Checkbox
                  id={`jsa-lib-${item.id}`}
                  checked={checked}
                  onChange={(event) =>
                    setLibrary((prev) => ({
                      ...prev,
                      selected: event.target.checked
                        ? [...prev.selected, item.id]
                        : prev.selected.filter((id) => id !== item.id),
                    }))
                  }
                />
                <Tag color={refColor(item.level)}>{item.level}</Tag>
                <span>{item.name}</span>
              </label>
            );
          })}
          {!libraryItems.length && (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="没有匹配的内容"
            />
          )}
        </div>
        <div className="jsa-lib-tip">
          已选 {library.selected.length} 项 · 与步骤内已有内容自动去重
        </div>
      </Modal>

      <Modal
        open={custom.open}
        title={`自定义${kindLabel(custom.kind)}`}
        okText="添加"
        cancelText="取消"
        onOk={confirmCustom}
        onCancel={() => setCustom((prev) => ({ ...prev, open: false }))}
      >
        <div className="jsa-field">
          <span>级别</span>
          <Select
            value={custom.level}
            options={ITEM_LEVELS.map((item) => ({ label: item, value: item }))}
            onChange={(value) =>
              setCustom((prev) => ({ ...prev, level: value }))
            }
          />
        </div>
        <div className="jsa-field">
          <span>{kindLabel(custom.kind)}内容</span>
          <Input.TextArea
            rows={3}
            value={custom.name}
            placeholder={`请输入${kindLabel(custom.kind)}内容`}
            onChange={(event) =>
              setCustom((prev) => ({ ...prev, name: event.target.value }))
            }
          />
        </div>
      </Modal>
    </div>
  );
}
