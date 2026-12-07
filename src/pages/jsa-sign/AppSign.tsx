import {
  ArrowLeftOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { Checkbox, Input, Modal, message } from 'antd';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import {
  APP_INFO,
  type AppStep,
  HAZARD_LIBRARY,
  INITIAL_APP_STEPS,
  JSA_TEMPLATES,
  MEASURE_LIBRARY,
  type RefItem,
  type SignRecord,
} from './data';

type SignerKind = 'leader' | 'member' | 'notifier';
type SignKind = SignerKind | 'executor';

type RecogTarget = { kind: SignKind; stepKey?: string };
type RecogPerson = { name: string; dept: string };

const RECOG_PEOPLE: Record<SignKind, RecogPerson[]> = {
  leader: [{ name: '张伟', dept: '车间主任' }],
  member: [
    { name: '李强', dept: '技术员' },
    { name: '王芳', dept: '安全员' },
  ],
  notifier: [{ name: '赵敏', dept: '作业负责人' }],
  executor: [{ name: '陈刚', dept: '焊工' }],
};

const SIGN_PATHS = [
  'M8 34 C26 26 30 8 26 8 C20 10 16 30 24 34 C40 36 44 14 48 20 C52 28 42 33 62 30 C70 20 86 26 94 22',
  'M8 30 C22 16 38 10 33 24 C27 30 25 38 34 35 C44 30 40 16 52 20 C58 34 70 28 78 18 C84 12 90 20 92 24',
  'M6 36 C24 22 34 6 30 22 C22 30 22 40 36 36 C50 26 44 14 58 16 C64 32 76 24 84 14 C88 10 92 18 94 28',
  'M8 32 C24 18 36 10 30 26 C22 34 30 40 46 34 C52 18 46 12 60 22 C66 34 78 26 86 16 C88 12 92 20 94 26',
];

const signatureCache = new Map<string, string>();

/** 签名图：APP 由识别页返回签名图，这里按人稳定生成一张示意签名。 */
function signatureOf(person: string): string {
  const hit = signatureCache.get(person);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 100;
  canvas.height = 50;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const seed = Array.from(person).reduce(
      (sum, ch) => sum + ch.charCodeAt(0),
      0,
    );
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#242938';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(SIGN_PATHS[seed % SIGN_PATHS.length]));
  }
  const url = canvas.toDataURL('image/png');
  signatureCache.set(person, url);
  return url;
}

const libraryOf = (kind: 'hazard' | 'measure'): RefItem[] =>
  kind === 'hazard' ? HAZARD_LIBRARY : MEASURE_LIBRARY;

export default function AppSign() {
  const [leader, setLeader] = useState<SignRecord | null>(null);
  const [members, setMembers] = useState<SignRecord[]>([]);
  const [notifiers, setNotifiers] = useState<SignRecord[]>([]);
  const [steps, setSteps] = useState<AppStep[]>(() =>
    structuredClone(INITIAL_APP_STEPS),
  );
  const [confirmed, setConfirmed] = useState(false);

  const [recog, setRecog] = useState<RecogTarget | null>(null);
  const [recogStage, setRecogStage] = useState<'camera' | 'loading' | 'result'>(
    'camera',
  );
  const [recogPerson, setRecogPerson] = useState<RecogPerson | null>(null);

  const [textDialog, setTextDialog] = useState<{
    title: string;
    onOk: (value: string) => void;
  } | null>(null);
  const [textValue, setTextValue] = useState('');

  const [pickTarget, setPickTarget] = useState<{
    kind: 'hazard' | 'measure';
    stepKey: string;
  } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  const [templateOpen, setTemplateOpen] = useState(false);
  const dragFrom = useRef<number | null>(null);

  const openText = (title: string, onOk: (value: string) => void) => {
    setTextDialog({ title, onOk });
    setTextValue('');
  };

  const openRecog = (kind: SignKind, stepKey?: string) => {
    setRecog({ kind, stepKey });
    setRecogStage('camera');
    setRecogPerson(null);
  };

  const usedNames = (kind: SignKind, stepKey?: string): string[] => {
    if (kind === 'leader') return leader ? [leader.person] : [];
    if (kind === 'member') return members.map((item) => item.person);
    if (kind === 'notifier') return notifiers.map((item) => item.person);
    return (
      steps
        .find((step) => step.key === stepKey)
        ?.executors.map((item) => item.person) ?? []
    );
  };

  const shoot = () => {
    if (!recog) return;
    const pool = RECOG_PEOPLE[recog.kind];
    const used = usedNames(recog.kind, recog.stepKey);
    const person = pool.find((item) => !used.includes(item.name)) ?? pool[0];
    setRecogStage('loading');
    window.setTimeout(() => {
      setRecogPerson(person);
      setRecogStage('result');
    }, 700);
  };

  const confirmRecog = () => {
    if (!recog || !recogPerson) return;
    const record: SignRecord = {
      person: recogPerson.name,
      time: dayjs().format('YYYY-MM-DD HH:mm'),
      image: signatureOf(recogPerson.name),
    };
    if (recog.kind === 'leader') {
      setLeader(record);
    } else if (recog.kind === 'member') {
      setMembers((prev) =>
        prev.some((item) => item.person === record.person)
          ? prev
          : [...prev, record],
      );
    } else if (recog.kind === 'notifier') {
      setNotifiers((prev) =>
        prev.some((item) => item.person === record.person)
          ? prev
          : [...prev, record],
      );
    } else if (recog.stepKey) {
      const stepKey = recog.stepKey;
      setSteps((prev) =>
        prev.map((step) =>
          step.key === stepKey &&
          !step.executors.some((item) => item.person === record.person)
            ? { ...step, executors: [...step.executors, record] }
            : step,
        ),
      );
    }
    setRecog(null);
    setRecogPerson(null);
  };

  const signSigner = (kind: SignerKind) => {
    if (kind === 'leader' && leader) {
      message.warning('分析组长只能由一个人签字');
      return;
    }
    openRecog(kind);
  };

  const removeSigner = (kind: SignerKind, person: string) => {
    if (kind === 'leader') setLeader(null);
    else if (kind === 'member')
      setMembers((prev) => prev.filter((item) => item.person !== person));
    else setNotifiers((prev) => prev.filter((item) => item.person !== person));
  };

  const removeExecutor = (stepKey: string, person: string) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.key === stepKey
          ? {
              ...step,
              executors: step.executors.filter(
                (item) => item.person !== person,
              ),
            }
          : step,
      ),
    );
  };

  const renameStep = (step: AppStep) => {
    openText('修改作业步骤名称', (value) => {
      if (!value.trim()) return;
      setSteps((prev) =>
        prev.map((item) =>
          item.key === step.key ? { ...item, name: value.trim() } : item,
        ),
      );
    });
  };

  const deleteStep = (step: AppStep) => {
    Modal.confirm({
      title: '提示',
      content: '确定删除吗？',
      okText: '确定',
      cancelText: '取消',
      onOk: () => {
        setSteps((prev) => prev.filter((item) => item.key !== step.key));
      },
    });
  };

  const addStep = () => {
    openText('添加作业步骤', (value) => {
      if (!value.trim()) return;
      setSteps((prev) => [
        ...prev,
        {
          key: `step-${Date.now()}`,
          name: value.trim(),
          hazards: [],
          measures: [],
          executors: [],
        },
      ]);
    });
  };

  const addCustom = (step: AppStep, kind: 'hazard' | 'measure') => {
    openText(
      kind === 'hazard' ? '添加危害因素' : '添加风险控制措施',
      (value) => {
        if (!value.trim()) return;
        setSteps((prev) =>
          prev.map((item) => {
            if (item.key !== step.key) return item;
            return kind === 'hazard'
              ? { ...item, hazards: [...item.hazards, value.trim()] }
              : { ...item, measures: [...item.measures, value.trim()] };
          }),
        );
      },
    );
  };

  const openPick = (step: AppStep, kind: 'hazard' | 'measure') => {
    const names = new Set(libraryOf(kind).map((item) => item.name));
    const current = kind === 'hazard' ? step.hazards : step.measures;
    setPicked(current.filter((name) => names.has(name)));
    setPickTarget({ kind, stepKey: step.key });
  };

  const confirmPick = () => {
    if (!pickTarget) return;
    const names = new Set(libraryOf(pickTarget.kind).map((item) => item.name));
    const { kind, stepKey } = pickTarget;
    setSteps((prev) =>
      prev.map((step) => {
        if (step.key !== stepKey) return step;
        if (kind === 'hazard') {
          const customs = step.hazards.filter((name) => !names.has(name));
          return { ...step, hazards: [...customs, ...picked] };
        }
        const customs = step.measures.filter((name) => !names.has(name));
        return { ...step, measures: [...customs, ...picked] };
      }),
    );
    setPickTarget(null);
  };

  const applyTemplate = (index: number) => {
    const template = JSA_TEMPLATES[index];
    if (!template) return;
    const replace = () => {
      setSteps(
        template.steps.map((step, stepIndex) => ({
          key: `tpl-${template.id}-${stepIndex}`,
          name: step.name,
          hazards: step.hazards.map((item) => item.name),
          measures: step.measures.map((item) => item.name),
          executors: [],
        })),
      );
      setTemplateOpen(false);
    };
    if (steps.length) {
      Modal.confirm({
        title: '提示',
        content: '当前JSA已存在步骤内容,引用后将覆盖原有内容，是否继续',
        okText: '确定',
        cancelText: '取消',
        onOk: replace,
      });
      return;
    }
    replace();
  };

  const submit = () => {
    if (!APP_INFO.workName) {
      message.warning('请填写作业名称');
      return;
    }
    if (!APP_INFO.area) {
      message.warning('请填写区域/工艺过程');
      return;
    }
    if (!leader) {
      message.warning('分析组长请签字');
      return;
    }
    if (!members.length) {
      message.warning('成员请签字');
      return;
    }
    if (!notifiers.length) {
      message.warning('告知确认请签字');
      return;
    }
    if (!steps.length) {
      message.warning('至少添加一条作业步骤');
      return;
    }
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index];
      if (!step.hazards.length) {
        message.warning(`请添加作业步骤第${index + 1}条危害因素`);
        return;
      }
      if (!step.measures.length) {
        message.warning(`请添加作业步骤第${index + 1}条风险控制措施`);
        return;
      }
      if (!step.executors.length) {
        message.warning(`请添加作业步骤第${index + 1}条的执行人签字`);
        return;
      }
    }
    setConfirmed(true);
    message.success('保存成功');
  };

  const renderSignatures = (
    records: SignRecord[],
    onRemove: (person: string) => void,
  ) => (
    <span className="jsa-app-sigs">
      {records.map((record) => (
        <span className="jsa-app-sig" key={record.person}>
          {record.image ? (
            <img src={record.image} alt={record.person} />
          ) : (
            <span className="jsa-app-sig-name">{record.person}</span>
          )}
          <button
            type="button"
            className="jsa-app-sig-del"
            aria-label={`删除${record.person}的签字`}
            onClick={() => onRemove(record.person)}
          >
            <CloseOutlined />
          </button>
        </span>
      ))}
    </span>
  );

  const renderSigner = (
    label: string,
    kind: SignerKind,
    records: SignRecord[],
  ) => (
    <div className="jsa-app-signer">
      <span className="jsa-app-signer-label">
        {label}
        <i className="jsa-app-req">*</i>
      </span>
      {renderSignatures(records, (person) => removeSigner(kind, person))}
      <button
        type="button"
        className="jsa-app-sign-btn"
        onClick={() => signSigner(kind)}
      >
        签字
      </button>
    </div>
  );

  const dropAt = (index: number) => {
    const from = dragFrom.current;
    dragFrom.current = null;
    if (from === null || from === index) return;
    setSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(index, 0, moved);
      return next;
    });
  };

  return (
    <div className="jsa-app-tab">
      <div className="jsa-app-phone">
        <div className="jsa-app-status">
          <span>9:41</span>
          <span className="jsa-app-status-icons">
            <span className="jsa-app-bars">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="jsa-app-5g">5G</span>
            <span className="jsa-app-battery" />
          </span>
        </div>

        <div className="jsa-app-title">
          <span className="jsa-app-back">
            <ArrowLeftOutlined />
          </span>
          <span className="jsa-app-title-text">作业安全分析记录表</span>
          {!confirmed && (
            <button
              type="button"
              className="jsa-app-title-right"
              onClick={() => setTemplateOpen(true)}
            >
              引用
            </button>
          )}
        </div>

        <div className="jsa-app-scroll">
          <div className="jsa-app-card jsa-app-info">
            <div className="jsa-app-code">{APP_INFO.code}</div>
            <div className="jsa-app-hr" />
            <div className="jsa-app-name">
              <span>{APP_INFO.workName}</span>
              <i className="jsa-app-arrow">›</i>
            </div>
            <div className="jsa-app-meta">
              <span>区域/工艺过程&nbsp;&nbsp;&nbsp;&nbsp;{APP_INFO.area}</span>
              <i className="jsa-app-arrow">›</i>
            </div>
            <div className="jsa-app-meta jsa-app-date">
              <span>
                分析日期&nbsp;&nbsp;&nbsp;&nbsp;{APP_INFO.analysisTime}
              </span>
            </div>
          </div>

          <div className="jsa-app-card jsa-app-signers">
            {renderSigner('分析组长', 'leader', leader ? [leader] : [])}
            <div className="jsa-app-hr jsa-app-hr-inset" />
            {renderSigner('成员', 'member', members)}
            <div className="jsa-app-hr jsa-app-hr-inset" />
            {renderSigner('告知确认', 'notifier', notifiers)}
          </div>

          {steps.map((step, index) => (
            <div
              className="jsa-app-step"
              key={step.key}
              draggable
              onDragStart={() => {
                dragFrom.current = index;
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => dropAt(index)}
            >
              <div className="jsa-app-step-head">
                <span className="jsa-app-num">{index + 1}</span>
                <button
                  type="button"
                  className="jsa-app-step-name"
                  onClick={() => renameStep(step)}
                >
                  {step.name}
                  <EditOutlined />
                </button>
                <button
                  type="button"
                  className="jsa-app-step-del"
                  aria-label={`删除${step.name}`}
                  onClick={() => deleteStep(step)}
                >
                  <DeleteOutlined />
                </button>
              </div>
              <div className="jsa-app-hr" />

              <div className="jsa-app-block">
                <div className="jsa-app-block-head">
                  <span className="jsa-app-block-title">危害因素</span>
                  <span className="jsa-app-block-acts">
                    <button
                      type="button"
                      className="jsa-app-chip"
                      onClick={() => openPick(step, 'hazard')}
                    >
                      选择
                    </button>
                    <button
                      type="button"
                      className="jsa-app-chip"
                      onClick={() => addCustom(step, 'hazard')}
                    >
                      新增
                    </button>
                  </span>
                </div>
                {step.hazards.length > 0 && (
                  <div className="jsa-app-content jsa-app-hazard">
                    {step.hazards
                      .map(
                        (hazard, hazardIndex) =>
                          `${hazardIndex + 1}. ${hazard}`,
                      )
                      .join('\n')}
                  </div>
                )}

                <div className="jsa-app-block-head">
                  <span className="jsa-app-block-title">风险控制措施</span>
                  <span className="jsa-app-block-acts">
                    <button
                      type="button"
                      className="jsa-app-chip"
                      onClick={() => openPick(step, 'measure')}
                    >
                      选择
                    </button>
                    <button
                      type="button"
                      className="jsa-app-chip"
                      onClick={() => addCustom(step, 'measure')}
                    >
                      新增
                    </button>
                  </span>
                </div>
                {step.measures.length > 0 && (
                  <div className="jsa-app-content jsa-app-measure">
                    {step.measures
                      .map(
                        (measure, measureIndex) =>
                          `${measureIndex + 1}. ${measure}`,
                      )
                      .join('\n')}
                  </div>
                )}
              </div>

              <div className="jsa-app-executor">
                <div className="jsa-app-executor-head">
                  <span className="jsa-app-block-title">执行人</span>
                  <button
                    type="button"
                    className="jsa-app-chip"
                    onClick={() => openRecog('executor', step.key)}
                  >
                    签字
                  </button>
                </div>
                <div className="jsa-app-executor-sigs">
                  {step.executors.map((record) => (
                    <span className="jsa-app-sig" key={record.person}>
                      {record.image ? (
                        <img src={record.image} alt={record.person} />
                      ) : (
                        <span className="jsa-app-sig-name">
                          {record.person}
                        </span>
                      )}
                      <button
                        type="button"
                        className="jsa-app-sig-del"
                        aria-label={`删除${record.person}的签字`}
                        onClick={() => removeExecutor(step.key, record.person)}
                      >
                        <CloseOutlined />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}

          <button type="button" className="jsa-app-add" onClick={addStep}>
            <span className="jsa-app-add-circle">
              <PlusOutlined />
            </span>
            <span className="jsa-app-add-text">添加作业步骤</span>
          </button>
        </div>

        <div className="jsa-app-footer">
          {!confirmed && (
            <button
              type="button"
              className="jsa-app-temp"
              onClick={() => message.success('暂存成功')}
            >
              暂 存
            </button>
          )}
          <button type="button" className="jsa-app-commit" onClick={submit}>
            提 交
          </button>
        </div>

        {recog && (
          <div className="jsa-app-recog">
            <div className="jsa-app-recog-head">
              <button
                type="button"
                className="jsa-app-recog-back"
                aria-label="返回"
                onClick={() => setRecog(null)}
              >
                <ArrowLeftOutlined />
              </button>
              <span className="jsa-app-recog-title">人员识别</span>
              <span className="jsa-app-recog-flash">
                <ThunderboltOutlined />
              </span>
            </div>

            <div className="jsa-app-recog-body">
              <p className="jsa-app-recog-tip">请将人像对准取景框</p>
              <p className="jsa-app-recog-sub">单人正脸出镜，并保持静止</p>
              <div className="jsa-app-face" />
            </div>

            <div className="jsa-app-recog-foot">
              <button
                type="button"
                className="jsa-app-shutter"
                aria-label="拍照"
                onClick={shoot}
              />
            </div>

            {recogStage === 'loading' && (
              <div className="jsa-app-result">
                <span className="jsa-app-result-text">处理中..</span>
              </div>
            )}

            {recogStage === 'result' && recogPerson && (
              <div className="jsa-app-result">
                <span className="jsa-app-avatar">
                  {recogPerson.name.slice(0, 1)}
                </span>
                <span className="jsa-app-result-main">
                  <span className="jsa-app-result-name">
                    {recogPerson.name}
                  </span>
                  <span className="jsa-app-result-dept">
                    {recogPerson.dept}
                  </span>
                </span>
                <button
                  type="button"
                  className="jsa-app-result-ok"
                  onClick={confirmRecog}
                >
                  确定
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(textDialog)}
        title={textDialog?.title}
        okText="确定"
        cancelText="取消"
        onOk={() => {
          const value = textValue;
          const handler = textDialog?.onOk;
          setTextDialog(null);
          setTextValue('');
          handler?.(value);
        }}
        onCancel={() => {
          setTextDialog(null);
          setTextValue('');
        }}
      >
        <Input
          value={textValue}
          onChange={(event) => setTextValue(event.target.value)}
          placeholder={textDialog?.title}
        />
      </Modal>

      <Modal
        open={Boolean(pickTarget)}
        title={pickTarget?.kind === 'hazard' ? '危害因素库' : '风险控制措施库'}
        width={520}
        okText="确定"
        cancelText="取消"
        onOk={confirmPick}
        onCancel={() => setPickTarget(null)}
      >
        <Checkbox.Group
          value={picked}
          onChange={(values) => setPicked(values as string[])}
          className="jsa-app-pick"
        >
          {pickTarget &&
            libraryOf(pickTarget.kind).map((item) => (
              <Checkbox key={item.id} value={item.name}>
                {item.name}
                <i className="jsa-app-pick-cat">
                  {item.category1} / {item.category2}
                </i>
              </Checkbox>
            ))}
        </Checkbox.Group>
      </Modal>

      <Modal
        open={templateOpen}
        title="JSA引用模板"
        footer={null}
        width={520}
        onCancel={() => setTemplateOpen(false)}
      >
        <div className="jsa-app-tpl-list">
          {JSA_TEMPLATES.map((template, index) => (
            <button
              type="button"
              className="jsa-app-tpl"
              key={template.id}
              onClick={() => applyTemplate(index)}
            >
              <span className="jsa-app-tpl-title">{template.title}</span>
              <span className="jsa-app-tpl-meta">
                {template.steps.length} 个步骤
              </span>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
