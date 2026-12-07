import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import {
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  message,
  Popconfirm,
  Select,
  Space,
  Table,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import {
  buildCategoryTree,
  HAZARD_LIBRARY,
  JSA_TEMPLATES,
  type JsaStep,
  type JsaTemplate,
  MEASURE_LIBRARY,
  type RefItem,
  WORK_LEVELS,
  WORK_TYPES,
} from './data';

type RefKind = 'hazard' | 'measure';

type EditorMode = 'add' | 'edit' | 'view';

type EditorData = {
  title: string;
  workType: string;
  levels: string[];
  steps: JsaStep[];
};

type LibraryState = {
  open: boolean;
  kind: RefKind;
  stepKey: string;
  selected: string[];
  category: string;
};

type CustomState = {
  open: boolean;
  kind: RefKind;
  stepKey: string;
  category1: string;
  category2: string;
  name: string;
};

const kindLabel = (kind: RefKind) =>
  kind === 'hazard' ? '危害因素' : '风险控制措施';

const libraryOf = (kind: RefKind) =>
  kind === 'hazard' ? HAZARD_LIBRARY : MEASURE_LIBRARY;

function TemplateEditor({
  mode,
  initial,
  onBack,
  onSave,
}: {
  mode: EditorMode;
  initial?: JsaTemplate;
  onBack: () => void;
  onSave: (data: EditorData) => void;
}) {
  const readOnly = mode === 'view';
  const [title, setTitle] = useState(initial?.title ?? '');
  const [workType, setWorkType] = useState(initial?.workType ?? '动火作业');
  const [levels, setLevels] = useState<string[]>(initial?.levels ?? ['二级']);
  const [steps, setSteps] = useState<JsaStep[]>(() =>
    initial?.steps
      ? structuredClone(initial.steps)
      : [
          {
            key: `step-${Date.now()}`,
            name: '',
            hazards: [],
            measures: [],
          },
        ],
  );
  const [library, setLibrary] = useState<LibraryState>({
    open: false,
    kind: 'hazard',
    stepKey: '',
    selected: [],
    category: 'all',
  });
  const [custom, setCustom] = useState<CustomState>({
    open: false,
    kind: 'hazard',
    stepKey: '',
    category1: '',
    category2: '',
    name: '',
  });
  const [keyword, setKeyword] = useState('');

  const categoryTree = useMemo(
    () => buildCategoryTree(libraryOf(library.kind)),
    [library.kind],
  );

  const customTree = useMemo(
    () => buildCategoryTree(libraryOf(custom.kind)),
    [custom.kind],
  );

  const customChildren = useMemo(
    () =>
      customTree.find((item) => item.name === custom.category1)?.children ?? [],
    [customTree, custom.category1],
  );

  const libraryItems = useMemo(() => {
    const search = keyword.trim().toLowerCase();
    return libraryOf(library.kind).filter((item) => {
      const matchKeyword = item.name.toLowerCase().includes(search);
      const matchCategory =
        library.category === 'all' ||
        library.category === item.category1 ||
        library.category === `${item.category1}/${item.category2}`;
      return matchKeyword && matchCategory;
    });
  }, [library.kind, library.category, keyword]);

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
    setLibrary({ open: true, kind, stepKey, selected: [], category: 'all' });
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
      category1: '',
      category2: '',
      name: '',
    });
  };

  const confirmCustom = () => {
    if (!custom.category1 || !custom.category2) {
      message.warning(`请选择${kindLabel(custom.kind)}分类`);
      return;
    }
    if (!custom.name.trim()) {
      message.warning(`请输入${kindLabel(custom.kind)}内容`);
      return;
    }
    const item: RefItem = {
      id: `${custom.kind}-${Date.now()}`,
      category1: custom.category1,
      category2: custom.category2,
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

  const reset = () => {
    setTitle(initial?.title ?? '');
    setWorkType(initial?.workType ?? '动火作业');
    setLevels(initial?.levels ?? ['二级']);
    setSteps(
      initial?.steps
        ? structuredClone(initial.steps)
        : [
            {
              key: `step-${Date.now()}`,
              name: '',
              hazards: [],
              measures: [],
            },
          ],
    );
    message.success('已恢复初始配置');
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
    onSave({ title, workType, levels, steps });
  };

  return (
    <div className="jsa-web">
      <div className="jsa-editor-head">
        <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
          返回列表
        </Button>
        <span className="jsa-editor-title">
          {mode === 'add'
            ? '新增JSA模板'
            : mode === 'edit'
              ? '修改JSA模板'
              : '查看JSA模板'}
        </span>
      </div>

      <section className="jsa-panel">
        <div className="jsa-panel-head">
          <h3>基本信息</h3>
        </div>
        <div className="jsa-form-grid">
          <div className="jsa-field">
            <span>模板标题</span>
            <Input
              value={title}
              disabled={readOnly}
              placeholder="请输入模板标题"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="jsa-field">
            <span>关联作业票类型</span>
            <Select
              value={workType}
              disabled={readOnly}
              options={WORK_TYPES.map((item) => ({ label: item, value: item }))}
              onChange={setWorkType}
            />
          </div>
          <div className="jsa-field">
            <span>适用作业级别</span>
            <Select
              mode="multiple"
              value={levels}
              disabled={readOnly}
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
            每步至少 1 条危害因素与 1 条控制措施
          </span>
        </div>

        {steps.map((step, index) => (
          <article className="jsa-step" key={step.key}>
            <div className="jsa-step-head">
              <span className="jsa-step-num">{index + 1}</span>
              <Input
                value={step.name}
                disabled={readOnly}
                placeholder="请输入作业步骤名称"
                onChange={(event) => renameStep(step.key, event.target.value)}
              />
              {!readOnly && (
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => removeStep(step.key)}
                >
                  删除步骤
                </Button>
              )}
            </div>

            <div className="jsa-step-grid">
              <div className="jsa-sub">
                <div className="jsa-sub-head">
                  <span className="jsa-sub-title">危害因素</span>
                  {!readOnly && (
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
                  )}
                </div>
                {step.hazards.length ? (
                  <div className="jsa-ref-list">
                    {step.hazards.map((item) => (
                      <div className="jsa-ref-row" key={item.id}>
                        <span className="jsa-ref-category">
                          {item.category1} / {item.category2}
                        </span>
                        <span className="jsa-ref-text">{item.name}</span>
                        {!readOnly && (
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={() =>
                              removeRef(step.key, 'hazard', item.id)
                            }
                          />
                        )}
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
                  {!readOnly && (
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
                  )}
                </div>
                {step.measures.length ? (
                  <div className="jsa-ref-list">
                    {step.measures.map((item) => (
                      <div className="jsa-ref-row" key={item.id}>
                        <span className="jsa-ref-category">
                          {item.category1} / {item.category2}
                        </span>
                        <span className="jsa-ref-text">{item.name}</span>
                        {!readOnly && (
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={() =>
                              removeRef(step.key, 'measure', item.id)
                            }
                          />
                        )}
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

        {!readOnly && (
          <Button
            type="dashed"
            block
            icon={<PlusOutlined />}
            onClick={addStep}
            className="jsa-add-step"
          >
            添加作业步骤
          </Button>
        )}
      </section>

      <div className="jsa-web-actions">
        {readOnly ? (
          <Button onClick={onBack}>返回列表</Button>
        ) : (
          <>
            <Button onClick={reset}>重置</Button>
            <Button type="primary" onClick={save}>
              保存配置
            </Button>
          </>
        )}
      </div>

      <Modal
        open={library.open}
        title={`添加${kindLabel(library.kind)}`}
        width={860}
        okText="添加所选"
        cancelText="取消"
        onOk={confirmLibrary}
        onCancel={() => setLibrary((prev) => ({ ...prev, open: false }))}
      >
        <div className="jsa-lib-layout">
          <aside className="jsa-lib-tree">
            <div
              className={`jsa-lib-tree-node${
                library.category === 'all' ? ' is-active' : ''
              }`}
              onClick={() =>
                setLibrary((prev) => ({ ...prev, category: 'all' }))
              }
            >
              全部分类
            </div>
            {categoryTree.map((category) => (
              <div key={category.name}>
                <div
                  className={`jsa-lib-tree-node is-level1${
                    library.category === category.name ? ' is-active' : ''
                  }`}
                  onClick={() =>
                    setLibrary((prev) => ({
                      ...prev,
                      category: category.name,
                    }))
                  }
                >
                  {category.name}
                </div>
                {category.children.map((child) => {
                  const value = `${category.name}/${child}`;
                  return (
                    <div
                      key={value}
                      className={`jsa-lib-tree-node is-level2${
                        library.category === value ? ' is-active' : ''
                      }`}
                      onClick={() =>
                        setLibrary((prev) => ({ ...prev, category: value }))
                      }
                    >
                      {child}
                    </div>
                  );
                })}
              </div>
            ))}
          </aside>

          <div className="jsa-lib-main">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder={`搜索${kindLabel(library.kind)}内容`}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              className="jsa-lib-search"
            />
            <div className="jsa-lib-header">
              <span />
              <span>一级分类</span>
              <span>二级分类</span>
              <span>内容</span>
            </div>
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
                    <span>{item.category1}</span>
                    <span>{item.category2}</span>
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
          </div>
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
          <span>一级分类</span>
          <Select
            value={custom.category1 || undefined}
            placeholder="请选择一级分类"
            options={customTree.map((item) => ({
              label: item.name,
              value: item.name,
            }))}
            onChange={(value) =>
              setCustom((prev) => ({
                ...prev,
                category1: value,
                category2: '',
              }))
            }
          />
        </div>
        <div className="jsa-field">
          <span>二级分类</span>
          <Select
            value={custom.category2 || undefined}
            placeholder={
              custom.category1 ? '请选择二级分类' : '请先选择一级分类'
            }
            disabled={!custom.category1}
            options={customChildren.map((item) => ({
              label: item,
              value: item,
            }))}
            onChange={(value) =>
              setCustom((prev) => ({ ...prev, category2: value }))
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

export default function WebConfig() {
  const [templates, setTemplates] = useState<JsaTemplate[]>(() =>
    structuredClone(JSA_TEMPLATES),
  );
  const [editing, setEditing] = useState<{
    mode: EditorMode;
    template?: JsaTemplate;
  } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [updater, setUpdater] = useState('all');
  const [applied, setApplied] = useState({ keyword: '', updater: 'all' });

  const updaters = useMemo(
    () => Array.from(new Set(templates.map((item) => item.updatedBy))),
    [templates],
  );

  const filtered = useMemo(
    () =>
      templates.filter((item) => {
        const matchKeyword =
          !applied.keyword || item.title.includes(applied.keyword);
        const matchUpdater =
          applied.updater === 'all' || item.updatedBy === applied.updater;
        return matchKeyword && matchUpdater;
      }),
    [templates, applied],
  );

  const open = (mode: EditorMode, template?: JsaTemplate) => {
    setEditing({ mode, template });
  };

  const remove = (id: string) => {
    setTemplates((prev) => prev.filter((item) => item.id !== id));
    message.success('已删除该模板');
  };

  if (editing) {
    return (
      <TemplateEditor
        key={`${editing.mode}-${editing.template?.id ?? 'new'}`}
        mode={editing.mode}
        initial={editing.template}
        onBack={() => setEditing(null)}
        onSave={(data) => {
          if (editing.mode === 'add') {
            const next: JsaTemplate = {
              id: `tpl-${Date.now()}`,
              ...data,
              updatedBy: '当前用户',
              updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
            };
            setTemplates((prev) => [next, ...prev]);
            message.success('JSA模板已新增');
          } else if (editing.template) {
            const id = editing.template.id;
            setTemplates((prev) =>
              prev.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      ...data,
                      updatedBy: '当前用户',
                      updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
                    }
                  : item,
              ),
            );
            message.success('JSA模板已保存');
          }
          setEditing(null);
        }}
      />
    );
  }

  const columns: TableColumnsType<JsaTemplate> = [
    {
      title: '模板标题',
      dataIndex: 'title',
      render: (_, row) => (
        <Button
          type="link"
          className="jsa-title-link"
          onClick={() => open('view', row)}
        >
          {row.title}
        </Button>
      ),
    },
    {
      title: '模板步骤',
      dataIndex: 'steps',
      render: (_, row) =>
        row.steps
          .map((step) => step.name)
          .filter(Boolean)
          .join(' / ') || '-',
    },
    {
      title: '最近更新人',
      dataIndex: 'updatedBy',
      width: 130,
    },
    {
      title: '最近更新时间',
      dataIndex: 'updatedAt',
      width: 180,
    },
    {
      title: '操作',
      width: 190,
      render: (_, row) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => open('view', row)}>
            查看
          </Button>
          <Button type="link" size="small" onClick={() => open('edit', row)}>
            修改
          </Button>
          <Popconfirm
            title="确认删除该JSA模板？"
            okText="删除"
            cancelText="取消"
            onConfirm={() => remove(row.id)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="jsa-web">
      <section className="jsa-panel">
        <div className="jsa-panel-head">
          <h3>JSA模板</h3>
        </div>

        <div className="jsa-list-toolbar">
          <Space wrap size={10}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="请输入模板标题"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              style={{ width: 220 }}
            />
            <Select
              value={updater}
              onChange={setUpdater}
              style={{ width: 170 }}
              options={[
                { label: '全部更新人', value: 'all' },
                ...updaters.map((item) => ({ label: item, value: item })),
              ]}
            />
            <Button
              type="primary"
              onClick={() => setApplied({ keyword: keyword.trim(), updater })}
            >
              查询
            </Button>
            <Button
              onClick={() => {
                setKeyword('');
                setUpdater('all');
                setApplied({ keyword: '', updater: 'all' });
              }}
            >
              重置
            </Button>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => open('add')}
          >
            新增JSA模板
          </Button>
        </div>

        <Table<JsaTemplate>
          rowKey="id"
          columns={columns}
          dataSource={filtered}
          pagination={{
            pageSize: 5,
            showSizeChanger: false,
            showTotal: (total) => `共 ${total} 条`,
          }}
        />
      </section>
    </div>
  );
}
