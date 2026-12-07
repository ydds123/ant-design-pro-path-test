import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import {
  APP_INFO,
  type AppStep,
  HAZARD_LIBRARY,
  INITIAL_APP_STEPS,
  INITIAL_NEW_APP_STEPS,
  JSA_TEMPLATES,
  MEASURE_LIBRARY,
  type NewAppStep,
  type NewHazard,
  type NewMeasure,
  type RefItem,
  type SignRecord,
  type StepMeasure,
} from './data';

type SignerKind = 'leader' | 'member' | 'notifier';
type SignKind = SignerKind | 'executor';

type RecogTarget = {
  kind: SignKind;
  stepKey?: string;
  hazardKey?: string;
  batchKeys?: string[];
};
type RecogPerson = { name: string; dept: string };

type PageState =
  | null
  | { name: 'pick'; pick: PickPage }
  | { name: 'batch'; stepKey: string }
  | { name: 'template' }
  | { name: 'detail'; index: number };

type PickPage = {
  kind: 'hazard' | 'measure';
  stepKey: string;
  hazardKey?: string;
};

type InvalidTarget =
  | { kind: 'signer'; signer: SignerKind }
  | { kind: 'hazard'; stepKey: string; hazardKey: string }
  | null;

type DialogState =
  | { type: 'input'; title: string; onOk: (value: string) => void }
  | { type: 'confirm'; title: string; content: string; onOk: () => void }
  | {
      type: 'edit';
      title: string;
      onSave: (value: string) => void;
      onDelete: () => void;
    };

const RECOG_PEOPLE: Record<SignKind, RecogPerson[]> = {
  leader: [{ name: '张伟', dept: '车间主任' }],
  member: [
    { name: '李强', dept: '技术员' },
    { name: '王芳', dept: '安全员' },
  ],
  notifier: [{ name: '赵敏', dept: '作业负责人' }],
  executor: [
    { name: '陈刚', dept: '焊工' },
    { name: '刘洋', dept: '焊工' },
  ],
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

const numbered = (list: string[]) =>
  list.map((item, index) => `${index + 1}. ${item}`).join('\n');

export type AppVariant = 'old' | 'new';

const newMeasure = (name: string): StepMeasure => ({
  key: `m-${Date.now()}-${name.slice(0, 6)}`,
  name,
  signature: null,
});

const newMeasureRow = (name: string, custom = false) => ({
  key: `nm-${Date.now()}-${name.slice(0, 6)}`,
  name,
  custom,
});

const newHazard = (name: string, custom = false): NewHazard => ({
  key: `h-${Date.now()}-${name.slice(0, 6)}`,
  name,
  measures: [],
  signature: null,
  custom,
});

export default function AppSign({ variant = 'old' }: { variant?: AppVariant }) {
  const [leader, setLeader] = useState<SignRecord | null>(null);
  const [members, setMembers] = useState<SignRecord[]>([]);
  const [notifiers, setNotifiers] = useState<SignRecord[]>([]);
  const [steps, setSteps] = useState<AppStep[]>(() =>
    structuredClone(INITIAL_APP_STEPS),
  );
  const [newSteps, setNewSteps] = useState<NewAppStep[]>(() =>
    structuredClone(INITIAL_NEW_APP_STEPS),
  );
  const [confirmed, setConfirmed] = useState(false);

  const [page, setPage] = useState<PageState>(null);
  const [pickTab, setPickTab] = useState<'todo' | 'done'>('todo');
  const [pickKeyword, setPickKeyword] = useState('');
  const [batchSelected, setBatchSelected] = useState<string[]>([]);
  const [customPool, setCustomPool] = useState<{
    hazard: RefItem[];
    measure: RefItem[];
  }>({ hazard: [], measure: [] });
  const [picked, setPicked] = useState<string[]>([]);

  const [recog, setRecog] = useState<RecogTarget | null>(null);
  const [recogStage, setRecogStage] = useState<
    'camera' | 'loading' | 'result' | 'error'
  >('camera');
  const [recogPerson, setRecogPerson] = useState<RecogPerson | null>(null);

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogValue, setDialogValue] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<InvalidTarget>(null);

  const toastTimer = useRef<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);
  const pickListRef = useRef<HTMLDivElement | null>(null);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  };

  const focusInvalid = (target: InvalidTarget) => {
    setInvalid(target);
    window.requestAnimationFrame(() => {
      const root = phoneRef.current;
      if (!root || !target) return;
      const selector =
        target.kind === 'signer'
          ? `[data-sig="${target.signer}"]`
          : `[data-hz="${target.stepKey}::${target.hazardKey}"]`;
      root
        .querySelector(selector)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const openText = (
    title: string,
    initial: string,
    onOk: (value: string) => void,
  ) => {
    setDialogValue(initial);
    setDialog({ type: 'input', title, onOk });
  };

  const openConfirm = (title: string, content: string, onOk: () => void) => {
    setDialog({ type: 'confirm', title, content, onOk });
  };

  const openEdit = (
    title: string,
    initial: string,
    onSave: (value: string) => void,
    onDelete: () => void,
  ) => {
    setDialogValue(initial);
    setDialog({ type: 'edit', title, onSave, onDelete });
  };

  const closeDialog = () => {
    setDialog(null);
    setDialogValue('');
  };

  const openRecog = (kind: SignKind, stepKey?: string, hazardKey?: string) => {
    setRecog({ kind, stepKey, hazardKey });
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
    const person = pool.find((item) => !used.includes(item.name)) ?? null;
    setRecogStage('loading');
    window.setTimeout(() => {
      if (!person) {
        setRecogPerson(null);
        setRecogStage('error');
        return;
      }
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
    } else if (recog.batchKeys?.length && recog.stepKey) {
      const { stepKey, batchKeys } = recog;
      setNewSteps((prev) =>
        prev.map((step) =>
          step.key === stepKey
            ? {
                ...step,
                hazards: step.hazards.map((hazard) =>
                  batchKeys.includes(hazard.key)
                    ? { ...hazard, signature: record }
                    : hazard,
                ),
              }
            : step,
        ),
      );
      setPage(null);
      setBatchSelected([]);
      showToast(`已为${batchKeys.length}个危害因素签字`);
    } else if (recog.hazardKey && recog.stepKey) {
      const { stepKey, hazardKey } = recog;
      setNewSteps((prev) =>
        prev.map((step) =>
          step.key === stepKey
            ? {
                ...step,
                hazards: step.hazards.map((hazard) =>
                  hazard.key === hazardKey
                    ? { ...hazard, signature: record }
                    : hazard,
                ),
              }
            : step,
        ),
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
    setInvalid(null);
  };

  const signSigner = (kind: SignerKind) => {
    if (kind === 'leader' && leader) {
      showToast('分析组长只能由一个人签字');
      return;
    }
    openRecog(kind);
  };

  const openBatch = (stepKey: string) => {
    const step = newSteps.find((item) => item.key === stepKey);
    if (!step) return;
    const eligible = step.hazards.filter(
      (hazard) => !hazard.signature && hazard.measures.length > 0,
    );
    if (!eligible.length) {
      showToast('当前步骤没有待签字的危害因素');
      return;
    }
    setBatchSelected(eligible.map((hazard) => hazard.key));
    setPage({ name: 'batch', stepKey });
  };

  const toggleBatch = (hazardKey: string) => {
    setBatchSelected((prev) =>
      prev.includes(hazardKey)
        ? prev.filter((key) => key !== hazardKey)
        : [...prev, hazardKey],
    );
  };

  const openBatchSign = (stepKey: string) => {
    if (!batchSelected.length) return;
    setRecog({ kind: 'executor', stepKey, batchKeys: batchSelected });
    setRecogStage('camera');
    setRecogPerson(null);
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

  const clearHazardSign = (stepKey: string, hazardKey: string) => {
    setNewSteps((prev) =>
      prev.map((step) =>
        step.key === stepKey
          ? {
              ...step,
              hazards: step.hazards.map((hazard) =>
                hazard.key === hazardKey
                  ? { ...hazard, signature: null }
                  : hazard,
              ),
            }
          : step,
      ),
    );
  };

  const editHazard = (stepKey: string, hazard: NewHazard) => {
    openEdit(
      '编辑危害因素',
      hazard.name,
      (value) => {
        const name = value.trim();
        if (!name || name === hazard.name) return;
        setNewSteps((prev) =>
          prev.map((step) =>
            step.key === stepKey
              ? {
                  ...step,
                  hazards: step.hazards.map((item) =>
                    item.key === hazard.key
                      ? { ...item, name, signature: null }
                      : item,
                  ),
                }
              : step,
          ),
        );
        if (hazard.signature) showToast('内容已变更，请重新签字');
      },
      () => {
        setNewSteps((prev) =>
          prev.map((step) =>
            step.key === stepKey
              ? {
                  ...step,
                  hazards: step.hazards.filter(
                    (item) => item.key !== hazard.key,
                  ),
                }
              : step,
          ),
        );
        showToast('已删除');
      },
    );
  };

  const editMeasure = (
    stepKey: string,
    hazardKey: string,
    measure: NewMeasure,
  ) => {
    const signed = Boolean(
      newSteps
        .find((step) => step.key === stepKey)
        ?.hazards.find((hazard) => hazard.key === hazardKey)?.signature,
    );
    openEdit(
      '编辑控制措施',
      measure.name,
      (value) => {
        const name = value.trim();
        if (!name || name === measure.name) return;
        setNewSteps((prev) =>
          prev.map((step) =>
            step.key === stepKey
              ? {
                  ...step,
                  hazards: step.hazards.map((hazard) =>
                    hazard.key === hazardKey
                      ? {
                          ...hazard,
                          measures: hazard.measures.map((item) =>
                            item.key === measure.key ? { ...item, name } : item,
                          ),
                          signature: null,
                        }
                      : hazard,
                  ),
                }
              : step,
          ),
        );
        if (signed) showToast('内容已变更，请重新签字');
      },
      () => {
        setNewSteps((prev) =>
          prev.map((step) =>
            step.key === stepKey
              ? {
                  ...step,
                  hazards: step.hazards.map((hazard) =>
                    hazard.key === hazardKey
                      ? {
                          ...hazard,
                          measures: hazard.measures.filter(
                            (item) => item.key !== measure.key,
                          ),
                          signature: null,
                        }
                      : hazard,
                  ),
                }
              : step,
          ),
        );
        showToast(signed ? '内容已变更，请重新签字' : '已删除');
      },
    );
  };

  const renameStep = (step: { key: string; name: string }) => {
    openText('修改作业步骤名称', step.name, (value) => {
      if (!value.trim()) return;
      if (variant === 'new') {
        setNewSteps((prev) =>
          prev.map((item) =>
            item.key === step.key ? { ...item, name: value.trim() } : item,
          ),
        );
        return;
      }
      setSteps((prev) =>
        prev.map((item) =>
          item.key === step.key ? { ...item, name: value.trim() } : item,
        ),
      );
    });
  };

  const deleteStep = (step: { key: string }) => {
    openConfirm(
      '提示',
      '删除后该步骤的危害因素、控制措施与签字将一并删除，确定删除吗？',
      () => {
        setInvalid(null);
        if (variant === 'new') {
          setNewSteps((prev) => prev.filter((item) => item.key !== step.key));
          return;
        }
        setSteps((prev) => prev.filter((item) => item.key !== step.key));
      },
    );
  };

  const addStep = () => {
    openText('新增作业步骤', '', (value) => {
      if (!value.trim()) return;
      if (variant === 'new') {
        setNewSteps((prev) => [
          ...prev,
          {
            key: `new-step-${Date.now()}`,
            name: value.trim(),
            hazards: [],
          },
        ]);
        return;
      }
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

  const addCustom = (
    stepKey: string,
    kind: 'hazard' | 'measure',
    hazardKey?: string,
  ) => {
    openText(
      kind === 'hazard' ? '新增危害因素' : '新增风险控制措施',
      '',
      (value) => {
        const text = value.trim();
        if (!text) return;
        if (variant === 'new') {
          const willInvalidate =
            kind === 'measure' &&
            Boolean(
              newSteps
                .find((step) => step.key === stepKey)
                ?.hazards.find((hazard) => hazard.key === hazardKey)?.signature,
            );
          setNewSteps((prev) =>
            prev.map((step) => {
              if (step.key !== stepKey) return step;
              if (kind === 'hazard') {
                return { ...step, hazards: [...step.hazards, newHazard(text)] };
              }
              return {
                ...step,
                hazards: step.hazards.map((hazard) =>
                  hazard.key === hazardKey
                    ? {
                        ...hazard,
                        measures: [...hazard.measures, newMeasureRow(text)],
                        signature: null,
                      }
                    : hazard,
                ),
              };
            }),
          );
          setInvalid(null);
          if (willInvalidate) showToast('措施已变更，请重新签字');
          return;
        }
        setSteps((prev) =>
          prev.map((item) => {
            if (item.key !== stepKey) return item;
            return kind === 'hazard'
              ? { ...item, hazards: [...item.hazards, text] }
              : { ...item, measures: [...item.measures, newMeasure(text)] };
          }),
        );
      },
    );
  };

  const openPick = (
    stepKey: string,
    kind: 'hazard' | 'measure',
    hazardKey?: string,
  ) => {
    const names = new Set(libraryOf(kind).map((item) => item.name));
    let current: string[] = [];
    if (variant === 'new') {
      const step = newSteps.find((item) => item.key === stepKey);
      current =
        kind === 'hazard'
          ? (step?.hazards.map((hazard) => hazard.name) ?? [])
          : (step?.hazards
              .find((hazard) => hazard.key === hazardKey)
              ?.measures.map((measure) => measure.name) ?? []);
    } else {
      const step = steps.find((item) => item.key === stepKey);
      current =
        kind === 'hazard'
          ? (step?.hazards ?? [])
          : (step?.measures.map((measure) => measure.name) ?? []);
    }
    const customSeeds: RefItem[] = current
      .filter((name) => !names.has(name))
      .map((name, index) => ({
        id: `seed-${kind}-${index}`,
        category1: '自定义',
        category2: '自定义',
        name,
      }));
    setCustomPool((prev) => ({
      ...prev,
      [kind]: [
        ...prev[kind],
        ...customSeeds.filter(
          (seed) => !prev[kind].some((item) => item.name === seed.name),
        ),
      ],
    }));
    setPicked(current);
    setPickTab('todo');
    setPickKeyword('');
    setPage({ name: 'pick', pick: { kind, stepKey, hazardKey } });
  };

  const togglePick = (name: string) => {
    setPicked((prev) =>
      prev.includes(name)
        ? prev.filter((item) => item !== name)
        : [...prev, name],
    );
  };

  const addPickCustom = () => {
    if (page?.name !== 'pick') return;
    const { kind } = page.pick;
    openText(
      kind === 'hazard' ? '新增危害因素' : '新增风险控制措施',
      '',
      (value) => {
        const name = value.trim();
        if (!name) return;
        const item: RefItem = {
          id: `custom-${kind}-${Date.now()}`,
          category1: '自定义',
          category2: '自定义',
          name,
        };
        setCustomPool((prev) => ({ ...prev, [kind]: [...prev[kind], item] }));
        setPicked((prev) => (prev.includes(name) ? prev : [...prev, name]));
        setPickKeyword('');
        window.requestAnimationFrame(() => {
          pickListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        });
      },
    );
  };

  const confirmPick = () => {
    if (page?.name !== 'pick') return;
    if (!picked.length) {
      showToast(
        `请至少选择一项${
          page.pick.kind === 'hazard' ? '危害因素' : '风险控制措施'
        }`,
      );
      return;
    }
    const { kind, stepKey, hazardKey } = page.pick;
    const libraryNames = new Set(libraryOf(kind).map((item) => item.name));

    if (variant === 'new') {
      const willInvalidate =
        kind === 'measure' &&
        Boolean(
          newSteps
            .find((step) => step.key === stepKey)
            ?.hazards.find((hazard) => hazard.key === hazardKey)?.signature,
        );
      setNewSteps((prev) =>
        prev.map((step) => {
          if (step.key !== stepKey) return step;
          if (kind === 'hazard') {
            return {
              ...step,
              hazards: picked.map(
                (name) =>
                  step.hazards.find((hazard) => hazard.name === name) ??
                  newHazard(name, !libraryNames.has(name)),
              ),
            };
          }
          return {
            ...step,
            hazards: step.hazards.map((hazard) => {
              if (hazard.key !== hazardKey) return hazard;
              return {
                ...hazard,
                measures: picked.map(
                  (name) =>
                    hazard.measures.find((measure) => measure.name === name) ??
                    newMeasureRow(name, !libraryNames.has(name)),
                ),
                signature: null,
              };
            }),
          };
        }),
      );
      setPage(null);
      setInvalid(null);
      if (willInvalidate) showToast('措施已变更，请重新签字');
      return;
    }

    setSteps((prev) =>
      prev.map((step) => {
        if (step.key !== stepKey) return step;
        if (kind === 'hazard') {
          return { ...step, hazards: picked };
        }
        return {
          ...step,
          measures: picked.map(
            (name) =>
              step.measures.find((measure) => measure.name === name) ??
              newMeasure(name),
          ),
        };
      }),
    );
    setPage(null);
  };

  const applyTemplate = (index: number) => {
    const template = JSA_TEMPLATES[index];
    if (!template) return;
    const activeSteps = variant === 'new' ? newSteps : steps;
    const replace = () => {
      setSteps(
        template.steps.map((step, stepIndex) => ({
          key: `tpl-${template.id}-${stepIndex}`,
          name: step.name,
          hazards: step.hazards.map((hazard) => hazard.name),
          measures: step.hazards.flatMap((hazard) =>
            hazard.measures.map((measure) => newMeasure(measure.name)),
          ),
          executors: [],
        })),
      );
      setNewSteps(
        template.steps.map((step, stepIndex) => ({
          key: `tpl-new-${template.id}-${stepIndex}`,
          name: step.name,
          hazards: step.hazards.map((hazard, hazardIndex) => ({
            key: `tpl-new-${template.id}-${stepIndex}-h${hazardIndex}`,
            name: hazard.name,
            measures: hazard.measures.map((measure, measureIndex) => ({
              key: `tpl-new-${template.id}-${stepIndex}-h${hazardIndex}-m${measureIndex}`,
              name: measure.name,
            })),
            signature: null,
          })),
        })),
      );
      setPage(null);
    };
    if (activeSteps.length) {
      openConfirm(
        '提示',
        '当前JSA已存在步骤内容，引用后将覆盖原有内容，是否继续',
        replace,
      );
      return;
    }
    replace();
  };

  const submit = () => {
    if (!APP_INFO.workName) {
      showToast('请填写作业名称');
      return;
    }
    if (!APP_INFO.area) {
      showToast('请填写区域/工艺过程');
      return;
    }
    if (!leader) {
      focusInvalid({ kind: 'signer', signer: 'leader' });
      showToast('分析组长请签字');
      return;
    }
    if (!members.length) {
      focusInvalid({ kind: 'signer', signer: 'member' });
      showToast('成员请签字');
      return;
    }
    if (!notifiers.length) {
      focusInvalid({ kind: 'signer', signer: 'notifier' });
      showToast('告知确认请签字');
      return;
    }
    if (variant === 'new') {
      if (!newSteps.length) {
        showToast('至少添加一条作业步骤');
        return;
      }
      for (let index = 0; index < newSteps.length; index += 1) {
        const step = newSteps[index];
        if (!step.hazards.length) {
          showToast(`请添加作业步骤第${index + 1}条危害因素`);
          return;
        }
        const noMeasure = step.hazards.findIndex(
          (hazard) => !hazard.measures.length,
        );
        if (noMeasure >= 0) {
          focusInvalid({
            kind: 'hazard',
            stepKey: step.key,
            hazardKey: step.hazards[noMeasure].key,
          });
          showToast(
            `第${index + 1}个作业步骤第${noMeasure + 1}个危害因素未添加风险控制措施`,
          );
          return;
        }
        const pending = step.hazards.findIndex((hazard) => !hazard.signature);
        if (pending >= 0) {
          focusInvalid({
            kind: 'hazard',
            stepKey: step.key,
            hazardKey: step.hazards[pending].key,
          });
          showToast(
            `第${index + 1}个作业步骤第${pending + 1}个危害因素未签字确认`,
          );
          return;
        }
      }
      setInvalid(null);
      setConfirmed(true);
      showToast('保存成功');
      return;
    }

    if (!steps.length) {
      showToast('至少添加一条作业步骤');
      return;
    }
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index];
      if (!step.hazards.length) {
        showToast(`请添加作业步骤第${index + 1}条危害因素`);
        return;
      }
      if (!step.measures.length) {
        showToast(`请添加作业步骤第${index + 1}条风险控制措施`);
        return;
      }
      if (!step.executors.length) {
        showToast(`请添加作业步骤第${index + 1}条的执行人签字`);
        return;
      }
    }
    setConfirmed(true);
    showToast('保存成功');
  };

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

  const pickKind = page?.name === 'pick' ? page.pick.kind : null;
  const pickLibrary = pickKind ? libraryOf(pickKind) : [];
  const pickCustom = pickKind ? customPool[pickKind] : [];
  const pickAll = [...pickCustom, ...pickLibrary];
  const pickList: RefItem[] =
    pickTab === 'todo'
      ? pickAll.filter(
          (item) => !pickKeyword || item.name.includes(pickKeyword),
        )
      : picked
          .map((name) => pickAll.find((item) => item.name === name))
          .filter((item): item is RefItem => Boolean(item));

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
    <div
      className={`jsa-app-signer${
        invalid?.kind === 'signer' && invalid.signer === kind
          ? ' is-invalid'
          : ''
      }`}
      data-sig={kind}
    >
      <span className="jsa-app-signer-label">
        {label}
        <i className="jsa-app-req">*</i>
      </span>
      {renderSignatures(records, (person) => removeSigner(kind, person))}
      <button
        type="button"
        className="jsa-app-sign-btn"
        aria-label={`${label}签字`}
        onClick={() => signSigner(kind)}
      >
        签字
      </button>
    </div>
  );

  const renderPickPage = () => {
    if (page?.name !== 'pick') return null;
    return (
      <div className="jsa-page is-pick">
        <div className="jsa-app-title">
          <button
            type="button"
            className="jsa-app-back"
            aria-label="返回"
            onClick={() => setPage(null)}
          >
            <ArrowLeftOutlined />
          </button>
          <span className="jsa-app-title-text">
            {page.pick.kind === 'hazard' ? '危害因素库' : '风险控制措施库'}
          </span>
          <button
            type="button"
            className="jsa-app-title-right"
            onClick={confirmPick}
          >
            确认
          </button>
        </div>

        <div className="jsa-pick-search">
          <span className="jsa-pick-search-icon">
            <SearchOutlined />
          </span>
          <input
            className="jsa-pick-search-input"
            value={pickKeyword}
            maxLength={6}
            placeholder={
              page?.pick.kind === 'hazard' ? '搜索危害因素' : '搜索风险控制措施'
            }
            onChange={(event) => setPickKeyword(event.target.value)}
          />
        </div>

        <div className="jsa-pick-tabs">
          <button
            type="button"
            className={pickTab === 'todo' ? 'is-active' : ''}
            onClick={() => setPickTab('todo')}
          >
            待选择
          </button>
          <button
            type="button"
            className={pickTab === 'done' ? 'is-active' : ''}
            onClick={() => setPickTab('done')}
          >
            已选择({picked.length})
          </button>
        </div>

        <div className="jsa-pick-list" ref={pickListRef}>
          {pickList.length === 0 && (
            <div className="jsa-empty">
              {pickKeyword ? '没有匹配的内容' : '暂无数据'}
            </div>
          )}
          {pickList.map((item) => {
            const selected = picked.includes(item.name);
            return (
              <button
                type="button"
                className="jsa-pick-row"
                key={item.id}
                onClick={() => togglePick(item.name)}
              >
                <span className="jsa-pick-info">
                  <span className="jsa-pick-name">{item.name}</span>
                  {item.category2 && (
                    <span className="jsa-pick-flag">{item.category2}</span>
                  )}
                </span>
                <span className={`jsa-pick-check${selected ? ' is-on' : ''}`}>
                  {selected ? (
                    <CheckCircleFilled />
                  ) : (
                    <span className="jsa-pick-dot" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="jsa-pick-custom">
          <button
            type="button"
            className="jsa-pick-custom-btn"
            onClick={addPickCustom}
          >
            <PlusOutlined />
            自定义新增
          </button>
        </div>
      </div>
    );
  };

  const renderBatchPage = () => {
    if (page?.name !== 'batch') return null;
    const step = newSteps.find((item) => item.key === page.stepKey);
    if (!step) return null;
    const eligible = step.hazards.filter(
      (hazard) => !hazard.signature && hazard.measures.length > 0,
    );
    const allSelected =
      eligible.length > 0 && batchSelected.length === eligible.length;

    return (
      <div className="jsa-page is-pick">
        <div className="jsa-app-title">
          <button
            type="button"
            className="jsa-app-back"
            aria-label="返回"
            onClick={() => {
              setPage(null);
              setBatchSelected([]);
            }}
          >
            <ArrowLeftOutlined />
          </button>
          <span className="jsa-app-title-text">批量签字</span>
        </div>

        <div className="jsa-batch-tip">
          选择本次签字的危害因素，签字后一并写入
        </div>

        <div className="jsa-pick-list">
          {step.hazards.map((hazard, index) => {
            const disabled =
              Boolean(hazard.signature) || !hazard.measures.length;
            const checked = batchSelected.includes(hazard.key);
            return (
              <button
                type="button"
                className="jsa-pick-row"
                key={hazard.key}
                disabled={disabled}
                onClick={() => toggleBatch(hazard.key)}
              >
                <span className="jsa-pick-info">
                  <span className="jsa-pick-name">
                    {index + 1}. {hazard.name}
                  </span>
                  <span className="jsa-pick-flag">
                    {hazard.signature
                      ? '已签'
                      : hazard.measures.length
                        ? `${hazard.measures.length} 条措施`
                        : '未添加措施'}
                  </span>
                </span>
                <span
                  className={`jsa-pick-check${checked ? ' is-on' : ''}${
                    hazard.signature ? ' is-done' : ''
                  }`}
                >
                  {hazard.signature || checked ? (
                    <CheckCircleFilled />
                  ) : (
                    <span className="jsa-pick-dot" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="jsa-batch-bar">
          <button
            type="button"
            className="jsa-link-btn"
            onClick={() =>
              setBatchSelected(
                allSelected ? [] : eligible.map((hazard) => hazard.key),
              )
            }
          >
            {allSelected ? '取消全选' : '全选'}
          </button>
          <button
            type="button"
            className="jsa-batch-sign"
            disabled={!batchSelected.length}
            onClick={() => openBatchSign(page.stepKey)}
          >
            签字{batchSelected.length ? `（${batchSelected.length}）` : ''}
          </button>
        </div>
      </div>
    );
  };

  const renderTemplatePage = () => {
    if (page?.name !== 'template') return null;
    return (
      <div className="jsa-page">
        <div className="jsa-app-title">
          <button
            type="button"
            className="jsa-app-back"
            aria-label="返回"
            onClick={() => setPage(null)}
          >
            <ArrowLeftOutlined />
          </button>
          <span className="jsa-app-title-text">JSA引用模板</span>
        </div>

        <div className="jsa-page-body">
          {JSA_TEMPLATES.map((template, index) => (
            <div className="jsa-tpl" key={template.id}>
              <div className="jsa-tpl-title">{template.title}</div>
              <div className="jsa-app-hr" />
              <div className="jsa-tpl-steps">
                模板步骤：{template.steps.map((step) => step.name).join('、')}
              </div>
              <div className="jsa-tpl-meta">
                <span>创建人：{template.updatedBy}</span>
                <span>更新时间：{template.updatedAt}</span>
              </div>
              <div className="jsa-tpl-acts">
                <button
                  type="button"
                  className="jsa-tpl-btn is-ghost"
                  onClick={() => setPage({ name: 'detail', index })}
                >
                  查看
                </button>
                <button
                  type="button"
                  className="jsa-tpl-btn is-primary"
                  onClick={() => applyTemplate(index)}
                >
                  引用此模板
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderDetailPage = () => {
    if (page?.name !== 'detail') return null;
    const template = JSA_TEMPLATES[page.index];
    if (!template) return null;
    return (
      <div className="jsa-page">
        <div className="jsa-app-title">
          <button
            type="button"
            className="jsa-app-back"
            aria-label="返回"
            onClick={() => setPage({ name: 'template' })}
          >
            <ArrowLeftOutlined />
          </button>
          <span className="jsa-app-title-text">{template.title}</span>
        </div>

        <div className="jsa-page-body">
          {template.steps.map((step, index) => (
            <div className="jsa-app-step" key={step.key}>
              <div className="jsa-app-step-head">
                <span className="jsa-app-num">{index + 1}</span>
                <span className="jsa-app-step-name is-static">{step.name}</span>
              </div>
              <div className="jsa-app-hr" />

              {step.hazards.map((hazard, hazardIndex) => (
                <div className="jsa-app-block" key={hazard.id}>
                  <div className="jsa-app-block-head">
                    <span className="jsa-app-block-title">危害因素</span>
                  </div>
                  <div className="jsa-app-content jsa-app-hazard">
                    {hazardIndex + 1}. {hazard.name}
                  </div>

                  <div className="jsa-app-block-head">
                    <span className="jsa-app-block-title">风险控制措施</span>
                  </div>
                  {hazard.measures.length > 0 && (
                    <div className="jsa-app-content jsa-app-measure">
                      {numbered(hazard.measures.map((item) => item.name))}
                    </div>
                  )}

                  <div className="jsa-app-executor">
                    <div className="jsa-app-executor-head">
                      <span className="jsa-app-block-title">执行人</span>
                    </div>
                    <div className="jsa-app-detail-tip">模板引用后指定</div>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="jsa-app-footer">
          <button
            type="button"
            className="jsa-app-commit"
            onClick={() => applyTemplate(page.index)}
          >
            引用此模板
          </button>
        </div>
      </div>
    );
  };

  const renderMainPage = () => (
    <>
      <div className="jsa-app-title">
        <span className="jsa-app-back">
          <ArrowLeftOutlined />
        </span>
        <span className="jsa-app-title-text">作业安全分析记录表</span>
        {!confirmed && (
          <button
            type="button"
            className="jsa-app-title-right"
            onClick={() => setPage({ name: 'template' })}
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
            <span className="jsa-app-meta-label">区域/工艺过程</span>
            <span className="jsa-app-meta-value">{APP_INFO.area}</span>
            <i className="jsa-app-arrow">›</i>
          </div>
          <div className="jsa-app-meta jsa-app-date">
            <span className="jsa-app-meta-label">分析日期</span>
            <span className="jsa-app-meta-value">{APP_INFO.analysisTime}</span>
          </div>
        </div>

        <div className="jsa-app-card jsa-app-signers">
          {renderSigner('分析组长', 'leader', leader ? [leader] : [])}
          <div className="jsa-app-hr jsa-app-hr-inset" />
          {renderSigner('成员', 'member', members)}
          <div className="jsa-app-hr jsa-app-hr-inset" />
          {renderSigner('告知确认', 'notifier', notifiers)}
        </div>

        {variant === 'new'
          ? newSteps.map((step, index) => (
              <div className="jsa-step-section" key={step.key}>
                <div className="jsa-step-head">
                  <span className="jsa-step-num">{index + 1}</span>
                  <button
                    type="button"
                    className="jsa-step-title"
                    onClick={() => renameStep(step)}
                  >
                    {step.name}
                    <EditOutlined />
                  </button>
                  <button
                    type="button"
                    className="jsa-step-del"
                    aria-label={`删除${step.name}`}
                    onClick={() => deleteStep(step)}
                  >
                    <DeleteOutlined />
                  </button>
                </div>

                <div className="jsa-step-meta">
                  <button
                    type="button"
                    className="jsa-link-btn"
                    onClick={() => openPick(step.key, 'hazard')}
                  >
                    选择危害因素
                  </button>
                  {step.hazards.length > 0 && (
                    <button
                      type="button"
                      className="jsa-link-btn"
                      onClick={() => openBatch(step.key)}
                    >
                      批量签字
                    </button>
                  )}
                </div>

                {step.hazards.length === 0 && (
                  <div className="jsa-step-empty">尚未添加危害因素</div>
                )}

                {step.hazards.map((hazard, hazardIndex) => {
                  const hazardInvalid =
                    invalid?.kind === 'hazard' &&
                    invalid.stepKey === step.key &&
                    invalid.hazardKey === hazard.key;
                  return (
                    <div
                      className={`jsa-hz-card${hazardInvalid ? ' is-invalid' : ''}`}
                      key={hazard.key}
                      data-hz={`${step.key}::${hazard.key}`}
                    >
                      <div className="jsa-hz-title">
                        <i className="jsa-hz-bar" />
                        <span className="jsa-hz-name">
                          {hazardIndex + 1}. {hazard.name}
                        </span>
                        {hazard.custom && (
                          <button
                            type="button"
                            className="jsa-hz-edit"
                            aria-label={`编辑${hazard.name}`}
                            onClick={() => editHazard(step.key, hazard)}
                          >
                            <EditOutlined />
                          </button>
                        )}
                        <span
                          className={`jsa-hz-status${
                            hazard.signature ? ' is-signed' : ''
                          }${hazardInvalid ? ' is-invalid' : ''}`}
                        >
                          {hazard.signature ? '已签' : '待签'}
                        </span>
                      </div>

                      <div className="jsa-hz-body">
                        <div className="jsa-hz-measures-head">
                          <button
                            type="button"
                            className="jsa-link-btn"
                            onClick={() =>
                              openPick(step.key, 'measure', hazard.key)
                            }
                          >
                            选择控制措施
                          </button>
                        </div>

                        {hazard.measures.length > 0 ? (
                          <div className="jsa-hz-list">
                            {hazard.measures.map((measure) => (
                              <div className="jsa-hz-item" key={measure.key}>
                                <i className="jsa-hz-bullet" />
                                <span className="jsa-hz-item-text">
                                  {measure.name}
                                </span>
                                {measure.custom && (
                                  <button
                                    type="button"
                                    className="jsa-hz-edit is-inline"
                                    aria-label={`编辑${measure.name}`}
                                    onClick={() =>
                                      editMeasure(step.key, hazard.key, measure)
                                    }
                                  >
                                    <EditOutlined />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div
                            className={`jsa-hz-empty${
                              hazardInvalid ? ' is-error' : ''
                            }`}
                          >
                            尚未添加控制措施
                          </div>
                        )}

                        <div className="jsa-hz-sign">
                          <span className="jsa-hz-sign-label">执行人</span>
                          <span className="jsa-app-sigs jsa-hz-sign-sigs">
                            {hazard.signature?.image && (
                              <span className="jsa-app-sig">
                                <img
                                  src={hazard.signature.image}
                                  alt={hazard.signature.person}
                                />
                                <button
                                  type="button"
                                  className="jsa-app-sig-del"
                                  aria-label={`删除${hazard.signature.person}的签字`}
                                  onClick={() =>
                                    clearHazardSign(step.key, hazard.key)
                                  }
                                >
                                  <CloseOutlined />
                                </button>
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            className="jsa-sign-btn"
                            disabled={hazard.measures.length === 0}
                            aria-label={`${hazard.name}执行人签字`}
                            onClick={() =>
                              openRecog('executor', step.key, hazard.key)
                            }
                          >
                            签字
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          : steps.map((step, index) => (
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
                        onClick={() => openPick(step.key, 'hazard')}
                      >
                        选择
                      </button>
                      <button
                        type="button"
                        className="jsa-app-chip"
                        onClick={() => addCustom(step.key, 'hazard')}
                      >
                        新增
                      </button>
                    </span>
                  </div>
                  {step.hazards.length > 0 && (
                    <div className="jsa-app-content jsa-app-hazard">
                      {numbered(step.hazards)}
                    </div>
                  )}

                  <div className="jsa-app-block-head">
                    <span className="jsa-app-block-title">风险控制措施</span>
                    <span className="jsa-app-block-acts">
                      <button
                        type="button"
                        className="jsa-app-chip"
                        onClick={() => openPick(step.key, 'measure')}
                      >
                        选择
                      </button>
                      <button
                        type="button"
                        className="jsa-app-chip"
                        onClick={() => addCustom(step.key, 'measure')}
                      >
                        新增
                      </button>
                    </span>
                  </div>
                  {step.measures.length > 0 && (
                    <div className="jsa-app-content jsa-app-measure">
                      {numbered(step.measures.map((measure) => measure.name))}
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
                          onClick={() =>
                            removeExecutor(step.key, record.person)
                          }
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
          <span className="jsa-app-add-text">新增作业步骤</span>
        </button>
      </div>

      <div className="jsa-app-footer">
        {!confirmed && (
          <button
            type="button"
            className="jsa-app-temp"
            onClick={() => showToast('暂存成功')}
          >
            暂 存
          </button>
        )}
        <button type="button" className="jsa-app-commit" onClick={submit}>
          提 交
        </button>
      </div>
    </>
  );

  return (
    <div className="jsa-app-phone" ref={phoneRef}>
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

      {page ? (
        <>
          {page.name === 'pick' && renderPickPage()}
          {page.name === 'batch' && renderBatchPage()}
          {page.name === 'template' && renderTemplatePage()}
          {page.name === 'detail' && renderDetailPage()}
        </>
      ) : (
        renderMainPage()
      )}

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
              <span className="jsa-app-result-text">处理中…</span>
            </div>
          )}

          {recogStage === 'result' && recogPerson && (
            <div className="jsa-app-result">
              <span className="jsa-app-avatar">
                {recogPerson.name.slice(0, 1)}
              </span>
              <span className="jsa-app-result-main">
                <span className="jsa-app-result-name">{recogPerson.name}</span>
                <span className="jsa-app-result-dept">{recogPerson.dept}</span>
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

          {recogStage === 'error' && (
            <div className="jsa-app-result">
              <span className="jsa-app-result-text is-left">
                识别失败，请重拍
              </span>
              <button
                type="button"
                className="jsa-app-result-ok"
                onClick={() => setRecogStage('camera')}
              >
                重拍
              </button>
            </div>
          )}
        </div>
      )}

      {dialog && (
        <div className="jsa-dialog-mask">
          <div className="jsa-dialog">
            <div className="jsa-dialog-title">{dialog.title}</div>
            {dialog.type === 'confirm' ? (
              <div className="jsa-dialog-content">{dialog.content}</div>
            ) : (
              <input
                className="jsa-dialog-input"
                value={dialogValue}
                onChange={(event) => setDialogValue(event.target.value)}
              />
            )}
            <div className="jsa-dialog-actions">
              {dialog.type === 'edit' ? (
                <>
                  <button
                    type="button"
                    className="jsa-dialog-btn is-danger"
                    onClick={() => {
                      const handler = dialog.onDelete;
                      closeDialog();
                      handler();
                    }}
                  >
                    删除
                  </button>
                  <button
                    type="button"
                    className="jsa-dialog-btn is-primary"
                    onClick={() => {
                      if (!dialogValue.trim()) {
                        showToast('内容不能为空');
                        return;
                      }
                      const handler = dialog.onSave;
                      const value = dialogValue;
                      closeDialog();
                      handler(value);
                    }}
                  >
                    保存
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="jsa-dialog-btn"
                    onClick={closeDialog}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="jsa-dialog-btn is-primary"
                    onClick={() => {
                      const handler = dialog.onOk;
                      const value = dialogValue;
                      closeDialog();
                      handler(value);
                    }}
                  >
                    确定
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="jsa-toast">{toast}</div>}
    </div>
  );
}
