import {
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
import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildCategoryTree,
  HAZARD_LIBRARY,
  JSA_TEMPLATES,
  type JsaStep,
  type JsaTemplate,
  MEASURE_LIBRARY,
  type RefItem,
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
  hazardId?: string;
  selected: string[];
  category: string;
};

type CustomState = {
  open: boolean;
  kind: RefKind;
  stepKey: string;
  hazardId?: string;
  category1: string;
  category2: string;
  name: string;
};

const kindLabel = (kind: RefKind) =>
  kind === 'hazard' ? '危害因素' : '风险控制措施';

const libraryOf = (kind: RefKind) =>
  kind === 'hazard' ? HAZARD_LIBRARY : MEASURE_LIBRARY;

export type TemplateEditorHandle = {
  save: () => void;
};

const TemplateEditor = forwardRef<
  TemplateEditorHandle,
  {
    mode: EditorMode;
    initial?: JsaTemplate;
    onSave: (data: EditorData) => void;
  }
>(function TemplateEditor({ mode, initial, onSave }, ref) {
  const readOnly = mode === 'view';
  const [title, setTitle] = useState(initial?.title ?? '');
  const workType = initial?.workType ?? '动火作业';
  const levels = initial?.levels ?? ['二级'];
  const [steps, setSteps] = useState<JsaStep[]>(() =>
    initial?.steps
      ? structuredClone(initial.steps)
      : [
          {
            key: `step-${Date.now()}`,
            name: '',
            hazards: [],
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

  const libraryTarget = useMemo(() => {
    const step = steps.find((item) => item.key === library.stepKey);
    if (!step) return '';
    if (library.kind === 'hazard') {
      return `所属作业步骤：${step.name || '未命名步骤'}`;
    }
    const hazard = step.hazards.find((item) => item.id === library.hazardId);
    return `所属危害因素：${hazard?.name ?? '-'}`;
  }, [steps, library.kind, library.stepKey, library.hazardId]);

  const customTarget = useMemo(() => {
    const step = steps.find((item) => item.key === custom.stepKey);
    if (!step) return '';
    if (custom.kind === 'hazard') {
      return `所属作业步骤：${step.name || '未命名步骤'}`;
    }
    const hazard = step.hazards.find((item) => item.id === custom.hazardId);
    return `所属危害因素：${hazard?.name ?? '-'}`;
  }, [steps, custom.kind, custom.stepKey, custom.hazardId]);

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

  const openLibrary = (kind: RefKind, stepKey: string, hazardId?: string) => {
    setKeyword('');
    const step = steps.find((item) => item.key === stepKey);
    const libraryIds = new Set(libraryOf(kind).map((item) => item.id));
    const currentIds =
      kind === 'hazard'
        ? (step?.hazards.map((item) => item.id) ?? [])
        : (step?.hazards
            .find((item) => item.id === hazardId)
            ?.measures.map((item) => item.id) ?? []);
    setLibrary({
      open: true,
      kind,
      stepKey,
      hazardId,
      selected: currentIds.filter((id) => libraryIds.has(id)),
      category: 'all',
    });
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
        const libraryIds = new Set(
          libraryOf(library.kind).map((item) => item.id),
        );
        if (library.kind === 'hazard') {
          const kept = step.hazards.filter(
            (hazard) =>
              !libraryIds.has(hazard.id) ||
              library.selected.includes(hazard.id),
          );
          const keptIds = new Set(kept.map((hazard) => hazard.id));
          const added = picked
            .filter((item) => !keptIds.has(item.id))
            .map((item) => ({ ...item, measures: [] }));
          return { ...step, hazards: [...kept, ...added] };
        }
        return {
          ...step,
          hazards: step.hazards.map((hazard) => {
            if (hazard.id !== library.hazardId) return hazard;
            const kept = hazard.measures.filter(
              (measure) =>
                !libraryIds.has(measure.id) ||
                library.selected.includes(measure.id),
            );
            const keptIds = new Set(kept.map((measure) => measure.id));
            const added = picked.filter((item) => !keptIds.has(item.id));
            return { ...hazard, measures: [...kept, ...added] };
          }),
        };
      }),
    );
    setLibrary((prev) => ({ ...prev, open: false }));
    message.success(`已保存 ${picked.length} 项${kindLabel(library.kind)}`);
  };

  const openCustom = (kind: RefKind, stepKey: string, hazardId?: string) => {
    setCustom({
      open: true,
      kind,
      stepKey,
      hazardId,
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
        if (custom.kind === 'hazard') {
          return {
            ...step,
            hazards: [...step.hazards, { ...item, measures: [] }],
          };
        }
        return {
          ...step,
          hazards: step.hazards.map((hazard) =>
            hazard.id === custom.hazardId
              ? { ...hazard, measures: [...hazard.measures, item] }
              : hazard,
          ),
        };
      }),
    );
    setCustom((prev) => ({ ...prev, open: false }));
    message.success(`已新增${kindLabel(custom.kind)}`);
  };

  const removeHazard = (stepKey: string, hazardId: string) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.key === stepKey
          ? {
              ...step,
              hazards: step.hazards.filter((item) => item.id !== hazardId),
            }
          : step,
      ),
    );
  };

  const removeMeasure = (
    stepKey: string,
    hazardId: string,
    measureId: string,
  ) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.key === stepKey
          ? {
              ...step,
              hazards: step.hazards.map((hazard) =>
                hazard.id === hazardId
                  ? {
                      ...hazard,
                      measures: hazard.measures.filter(
                        (item) => item.id !== measureId,
                      ),
                    }
                  : hazard,
              ),
            }
          : step,
      ),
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
        message.error(`第${index + 1}个作业步骤请选择危害因素`);
        return;
      }
      const missing = step.hazards.findIndex(
        (hazard) => !hazard.measures.length,
      );
      if (missing >= 0) {
        message.error(
          `第${index + 1}个作业步骤第${missing + 1}个危害因素请选择风险控制措施`,
        );
        return;
      }
    }
    onSave({ title, workType, levels, steps });
  };

  useImperativeHandle(ref, () => ({ save }));

  return (
    <div className="jsa-web">
      <div className="jsa-form-row">
        <label className="jsa-form-label" htmlFor="jsa-template-title">
          <span className="jsa-required">*</span>
          模板标题
        </label>
        <Input
          id="jsa-template-title"
          className="jsa-title-input"
          value={title}
          disabled={readOnly}
          placeholder="请输入模板标题"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <div className="jsa-step-section">
        <div className="jsa-section-title">作业步骤</div>

        {steps.map((step, index) => (
          <article className="jsa-step" key={step.key}>
            <div className="jsa-step-head">
              <span className="jsa-step-num">{index + 1}</span>
              <Input
                className="jsa-step-name-input"
                value={step.name}
                disabled={readOnly}
                placeholder="请输入作业步骤名称"
                onChange={(event) => renameStep(step.key, event.target.value)}
              />
              {!readOnly && (
                <Popconfirm
                  title="确认删除该作业步骤？"
                  description="步骤下的危害因素与控制措施会一并删除"
                  okText="删除"
                  cancelText="取消"
                  onConfirm={() => removeStep(step.key)}
                >
                  <Button type="link" danger icon={<DeleteOutlined />}>
                    删除步骤
                  </Button>
                </Popconfirm>
              )}
            </div>

            <div className="jsa-step-block">
              <div className="jsa-step-block-head">
                <span className="jsa-step-block-title">危害因素</span>
                {!readOnly && (
                  <Space size={10}>
                    <Button
                      type="link"
                      size="small"
                      icon={<SearchOutlined />}
                      onClick={() => openLibrary('hazard', step.key)}
                    >
                      选择危害因素
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() => openCustom('hazard', step.key)}
                    >
                      新增危害因素
                    </Button>
                  </Space>
                )}
              </div>

              {!step.hazards.length && (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="暂无危害因素，可通过上方「选择」或「新增」添加"
                />
              )}

              {step.hazards.map((hazard, hazardIndex) => (
                <div className="jsa-hazard-block" key={hazard.id}>
                  <div className="jsa-hazard-head">
                    <span className="jsa-hazard-index">{hazardIndex + 1}</span>
                    <span className="jsa-hazard-name">{hazard.name}</span>
                    <span className="jsa-hazard-level">
                      {hazard.category1} / {hazard.category2}
                    </span>
                    {!readOnly && (
                      <Popconfirm
                        title="确认删除该危害因素？"
                        description="其下的控制措施会一并删除"
                        okText="删除"
                        cancelText="取消"
                        onConfirm={() => removeHazard(step.key, hazard.id)}
                      >
                        <Button type="link" size="small" danger>
                          删除危害
                        </Button>
                      </Popconfirm>
                    )}
                  </div>

                  <div className="jsa-step-block">
                    <div className="jsa-step-block-head">
                      <span className="jsa-step-block-title">风险控制措施</span>
                    </div>
                    <Table<RefItem>
                      rowKey="id"
                      size="small"
                      pagination={false}
                      dataSource={hazard.measures}
                      locale={{ emptyText: '暂无控制措施' }}
                      columns={[
                        {
                          title: '级别',
                          dataIndex: 'category1',
                          width: '36%',
                          render: (_, item) =>
                            `${item.category1} / ${item.category2}`,
                        },
                        { title: '风险控制措施', dataIndex: 'name' },
                        {
                          title: '操作',
                          width: 96,
                          render: (_, item) =>
                            readOnly ? null : (
                              <Popconfirm
                                title="确认删除该控制措施？"
                                okText="删除"
                                cancelText="取消"
                                onConfirm={() =>
                                  removeMeasure(step.key, hazard.id, item.id)
                                }
                              >
                                <Button type="link" size="small" danger>
                                  删除措施
                                </Button>
                              </Popconfirm>
                            ),
                        },
                      ]}
                    />
                    {!readOnly && (
                      <div className="jsa-step-block-foot">
                        <Button
                          type="link"
                          size="small"
                          icon={<SearchOutlined />}
                          onClick={() =>
                            openLibrary('measure', step.key, hazard.id)
                          }
                        >
                          选择控制措施
                        </Button>
                        <Button
                          type="link"
                          size="small"
                          icon={<PlusOutlined />}
                          onClick={() =>
                            openCustom('measure', step.key, hazard.id)
                          }
                        >
                          新增控制措施
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}

        {!readOnly && (
          <div className="jsa-add-step-wrap">
            <Button type="primary" icon={<PlusOutlined />} onClick={addStep}>
              新增作业步骤
            </Button>
          </div>
        )}
      </div>

      <Modal
        open={library.open}
        title={`选择${kindLabel(library.kind)}`}
        width={860}
        okText="添加所选"
        cancelText="取消"
        onOk={confirmLibrary}
        onCancel={() => setLibrary((prev) => ({ ...prev, open: false }))}
      >
        <div className="jsa-lib-target">{libraryTarget}</div>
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
        title={`新增${kindLabel(custom.kind)}`}
        okText="添加"
        cancelText="取消"
        onOk={confirmCustom}
        onCancel={() => setCustom((prev) => ({ ...prev, open: false }))}
      >
        <div className="jsa-lib-target">{customTarget}</div>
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
});

export default function WebConfig() {
  const [templates, setTemplates] = useState<JsaTemplate[]>(() =>
    structuredClone(JSA_TEMPLATES),
  );
  const [editing, setEditing] = useState<{
    mode: EditorMode;
    template?: JsaTemplate;
  } | null>(null);
  const editorRef = useRef<TemplateEditorHandle>(null);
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

  const closeEditor = () => setEditing(null);

  const handleSave = (data: EditorData) => {
    if (!editing) return;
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
  };

  const columns: TableColumnsType<JsaTemplate> = [
    {
      title: '模板标题',
      dataIndex: 'title',
      width: '24%',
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
      width: '25%',
      render: (_, row) =>
        row.steps
          .map((step) => step.name)
          .filter(Boolean)
          .join(' / ') || '-',
    },
    {
      title: '危害因素 / 措施',
      width: '12%',
      render: (_, row) => {
        const hazards = row.steps.reduce(
          (total, step) => total + step.hazards.length,
          0,
        );
        const measures = row.steps.reduce(
          (total, step) =>
            total +
            step.hazards.reduce(
              (count, hazard) => count + hazard.measures.length,
              0,
            ),
          0,
        );
        return `${hazards} 个 / ${measures} 条`;
      },
    },
    {
      title: '最近更新人',
      dataIndex: 'updatedBy',
      width: '10%',
    },
    {
      title: '最近更新时间',
      dataIndex: 'updatedAt',
      width: '15%',
    },
    {
      title: '操作',
      width: '14%',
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
            description="删除后不可恢复"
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
              placeholder="搜索模板标题"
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
          tableLayout="fixed"
          columns={columns}
          dataSource={filtered}
          pagination={{
            pageSize: 5,
            showSizeChanger: false,
            showTotal: (total) => `共 ${total} 条`,
          }}
        />
      </section>

      <Modal
        open={Boolean(editing)}
        title={
          editing?.mode === 'add'
            ? '新增JSA模板'
            : editing?.mode === 'edit'
              ? '修改JSA模板'
              : '查看JSA模板'
        }
        width={1000}
        style={{ top: 32 }}
        destroyOnHidden
        okText="保存"
        cancelText={editing?.mode === 'view' ? '关闭' : '取消'}
        footer={
          editing?.mode === 'view' ? (
            <Button onClick={closeEditor}>关闭</Button>
          ) : undefined
        }
        onOk={() => editorRef.current?.save()}
        onCancel={closeEditor}
        styles={{ body: { maxHeight: '68vh', overflowY: 'auto' } }}
      >
        {editing && (
          <TemplateEditor
            key={`${editing.mode}-${editing.template?.id ?? 'new'}`}
            ref={editorRef}
            mode={editing.mode}
            initial={editing.template}
            onSave={handleSave}
          />
        )}
      </Modal>
    </div>
  );
}
