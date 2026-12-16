import {
  AppstoreOutlined,
  DesktopOutlined,
  HolderOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  type Collision,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { App, Button, Card, Tooltip } from 'antd';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  addFieldByClick,
  addSystemField,
  deleteCustomField,
  insertField,
  insertGroup,
  locateField,
  moveField,
  moveGroup,
  normalizeCanvas,
  removeGroup,
  removeSystemField,
  resolveClickTarget,
  undoDeleteCustomField,
} from '../../engine/rules/canvasOps';
import { validateFormForSave } from '../../engine/rules/draftValidation.form';
import {
  createField,
  createFieldId,
  createGroupId,
  defaultFieldName,
} from '../../engine/rules/fieldFactory';
import {
  deleteFieldWithRefCleanup,
  fieldRefCleanupMessage,
} from '../../engine/rules/fieldRefCleanup';
import { fieldHasRecordValues } from '../../engine/rules/publishCompat';
import { pendingDeleteImpacts } from '../../engine/rules/publishPreview';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import { nowStr } from '../../engine/time';
import type { FormConfig, ID } from '../../engine/types';
import { LAYOUT, useDesignerLayout, useFillHeight } from '../layout';
import { useWorkbench } from '../WorkbenchContext';
import Canvas, {
  type CanvasDropData,
  type FieldDragData,
  type GroupDragData,
  type StandaloneDragData,
} from './Canvas';
import ComponentLibrary, {
  type LibraryDragData,
  type LibraryDragItem,
  libraryItemLabel,
} from './ComponentLibrary';
import {
  DELETE_FIELD_CONFIRM_MESSAGE,
  deleteFieldImpactText,
} from './deleteConfirm';
import PropertyPanel from './PropertyPanel';
import DesktopPreview from './preview/DesktopPreview';
import MobilePreviewCard from './preview/MobilePreviewCard';
import './designer.css';

type DesignerDragData =
  | LibraryDragData
  | FieldDragData
  | StandaloneDragData
  | GroupDragData;

type Selected = { kind: 'group'; id: ID } | { kind: 'field'; id: ID } | null;

/** 落点 → 画布插入位置；分组标题与分组容器都落到该分组内。 */
function targetOf(drop: CanvasDropData, after: boolean) {
  switch (drop.source) {
    case 'field':
      return { groupId: drop.groupId, index: drop.index + (after ? 1 : 0) };
    case 'group-container':
      return { groupId: drop.groupId, index: drop.index };
    case 'group':
      return { groupId: drop.groupId, index: 0 };
    case 'canvas-gap':
      return { canvasIndex: drop.canvasIndex };
    case 'standalone':
      return { canvasIndex: drop.canvasIndex + (after ? 1 : 0) };
    default:
      return undefined;
  }
}

function groupCanvasIndex(form: FormConfig, groupId: ID): number {
  return form.canvas.findIndex(
    (node) => node.kind === 'group' && node.id === groupId,
  );
}

/** 拖入新分组时的画布落点（考虑指针在目标的前半 / 后半）。 */
function canvasIndexUnderDrop(
  form: FormConfig,
  drop: CanvasDropData,
  after: boolean,
): number {
  if (drop.source === 'canvas-gap') {
    return drop.canvasIndex;
  }
  if (drop.source === 'standalone') {
    return drop.canvasIndex + (after ? 1 : 0);
  }
  const index = groupCanvasIndex(form, drop.groupId);
  if (index < 0) {
    return form.canvas.length;
  }
  return index + (after ? 1 : 0);
}

/** 指针落在目标卡片中心线下方时插到其后（F-07）。 */
function droppedAfter(event: DragEndEvent, form: FormConfig): boolean {
  const translated = event.active.rect.current.translated;
  const overRect = event.over?.rect;
  if (!translated || !overRect) {
    return false;
  }
  const overData = event.over?.data.current as CanvasDropData | undefined;
  const overFieldId =
    overData?.source === 'field' || overData?.source === 'standalone'
      ? overData.fieldId
      : null;
  // 50% 字段是横向铺排，按水平中心判断前后；100% / 分组 / 间隙按纵向。
  const horizontal = overFieldId
    ? form.fields[overFieldId]?.widthRatio === 50
    : false;
  return horizontal
    ? translated.left + translated.width / 2 >
        overRect.left + overRect.width / 2
    : translated.top + translated.height / 2 >
        overRect.top + overRect.height / 2;
}

const COLLISION: CollisionDetection = (args) => {
  const notSelf = (hit: Collision) => hit.id !== args.active.id;
  const hits = pointerWithin(args).filter(notSelf);
  return hits.length > 0 ? hits : rectIntersection(args).filter(notSelf);
};

/** 悬停在分组空白处时，按指针最近的字段决定插入位置（空右格就插到同排字段之后）。 */
function groupDropIndexAtPointer(
  form: FormConfig,
  groupId: ID,
  x: number,
  y: number,
): number {
  const group = form.canvas.find(
    (node) => node.kind === 'group' && node.id === groupId,
  );
  if (!group || group.kind !== 'group') {
    return 0;
  }
  let best: { dist: number; index: number; rect: DOMRect } | null = null;
  for (const [index, fieldId] of group.fieldIds.entries()) {
    const element = document.querySelector<HTMLElement>(
      `[data-field-id="${fieldId}"]`,
    );
    if (!element) {
      continue;
    }
    const rect = element.getBoundingClientRect();
    const dist =
      (x - (rect.left + rect.width / 2)) ** 2 +
      (y - (rect.top + rect.height / 2)) ** 2;
    if (!best || dist < best.dist) {
      best = { dist, index, rect };
    }
  }
  if (!best) {
    return group.fieldIds.length;
  }
  const halfWidth = best.rect.width < 560;
  const after = halfWidth
    ? x > best.rect.left + best.rect.width / 2
    : y > best.rect.top + best.rect.height / 2;
  return best.index + (after ? 1 : 0);
}

/** 指针落在哪个分组卡片上（用于 dnd-kit 未命中 droppable 的空白区域）。 */
function groupIdAtPoint(x: number, y: number): ID | null {
  for (const element of document.querySelectorAll<HTMLElement>(
    '[data-group-id]',
  )) {
    const rect = element.getBoundingClientRect();
    if (
      x >= rect.left &&
      x <= rect.right &&
      y >= rect.top &&
      y <= rect.bottom
    ) {
      return element.dataset.groupId ?? null;
    }
  }
  return null;
}

/** 拖的是否为「自带结构的组件」（自定义表格）：这类组件只能独立放置。 */
function isComponentDrag(
  form: FormConfig,
  data: DesignerDragData | undefined,
): boolean {
  if (!data) {
    return false;
  }
  if (data.source === 'library') {
    return data.item.fieldType === 'customTable';
  }
  if (data.source === 'field' || data.source === 'standalone') {
    return form.fields[data.fieldId]?.type === 'customTable';
  }
  return false;
}

function dragLabel(
  form: FormConfig,
  data: DesignerDragData | undefined,
): string {
  if (!data) {
    return '组件';
  }
  switch (data.source) {
    case 'library':
      return libraryItemLabel(data.item);
    case 'group': {
      const group = form.canvas.find(
        (node) => node.kind === 'group' && node.id === data.groupId,
      );
      return group && group.kind === 'group' ? group.name : '分组';
    }
    default:
      return form.fields[data.fieldId]?.name ?? '字段';
  }
}

/** 收起的左右栏：44px 图标条，点图标展开（R2-A 重点第 1 条）。 */
function CollapsedRail({
  side,
  onExpand,
  triggerRef,
}: {
  side: 'left' | 'right';
  onExpand: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const label = side === 'left' ? '展开组件库' : '展开字段属性';
  return (
    <section
      className="lc-rail"
      aria-label={side === 'left' ? '组件库（已收起）' : '字段属性（已收起）'}
      style={
        side === 'right'
          ? {
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              width: LAYOUT.rail,
              zIndex: 5,
              boxShadow: '-2px 0 8px rgba(0,0,0,0.06)',
            }
          : { width: LAYOUT.rail, flex: `0 0 ${LAYOUT.rail}px` }
      }
    >
      <Tooltip title={label} placement={side === 'left' ? 'right' : 'left'}>
        <Button
          ref={triggerRef}
          type="text"
          icon={side === 'left' ? <AppstoreOutlined /> : <SettingOutlined />}
          aria-label={label}
          onClick={onExpand}
        />
      </Tooltip>
      <span
        aria-hidden
        style={{
          writingMode: 'vertical-rl',
          fontSize: 12,
          color: 'rgba(0,0,0,0.45)',
          letterSpacing: 2,
        }}
      >
        {side === 'left' ? '组件库' : '字段属性'}
      </span>
    </section>
  );
}

/** 让 200×44 的拖拽缩略层以指针为中心（与 @dnd-kit/modifiers 的 snapCenterToCursor 同算法）。 */
const snapThumbnailToCursor: Modifier = ({
  activatorEvent,
  draggingNodeRect,
  transform,
}) => {
  if (!draggingNodeRect || !activatorEvent) {
    return transform;
  }
  const event = activatorEvent as PointerEvent;
  if (typeof event.clientX !== 'number' || typeof event.clientY !== 'number') {
    return transform;
  }
  const offsetX = event.clientX - draggingNodeRect.left;
  const offsetY = event.clientY - draggingNodeRect.top;
  return {
    ...transform,
    x: transform.x + offsetX - draggingNodeRect.width / 2,
    y: transform.y + offsetY - draggingNodeRect.height / 2,
  };
};

/** 拖拽中的缩略浮层：200×44 图标 + 名称 + 阴影（F-07、布局方案 4.3）。 */
function DragThumbnail({ label, width }: { label: string; width: number }) {
  const previewWidth = Math.min(Math.max(width, 220), 460);
  return (
    <div
      style={{
        width: previewWidth,
        padding: 8,
        border: '1px solid #1677ff',
        borderRadius: 8,
        background: '#fff',
        boxShadow: '0 10px 24px rgba(0,0,0,0.18)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <HolderOutlined style={{ color: '#1677ff' }} />
        <span
          style={{
            fontSize: 13,
            fontWeight: 600,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
      </div>
      <div
        style={{
          marginTop: 8,
          height: 32,
          borderRadius: 6,
          border: '1px solid #f0f0f0',
          background: '#fafafa',
        }}
      />
    </div>
  );
}

/** 「表单与字段配置」页签：组件库、画布、拖拽与字段属性面板（PRD 3.3）。 */
export default function FormDesignerTab() {
  const {
    snapshot,
    updateSnapshot,
    issues,
    ledger,
    dirty,
    saveWith,
    reloadLatest,
    reportIssues,
    reportConflict,
  } = useWorkbench();
  const { message, modal } = App.useApp();
  const [selected, setSelected] = useState<Selected>(null);
  const [dragging, setDragging] = useState(false);
  const [draggingComponent, setDraggingComponent] = useState(false);
  const [libraryDrag, setLibraryDrag] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activeDrag, setActiveDrag] = useState<{
    label: string;
    width: number;
  } | null>(null);
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [focusToken, setFocusToken] = useState(0);

  const layout = useDesignerLayout();
  const fill = useFillHeight<HTMLDivElement>();
  const rightTriggerRef = useRef<HTMLButtonElement>(null);

  const form = snapshot.form;
  const rightOverlayOpen = layout.rightOverlayOpen;
  const rightInline = !layout.narrow && !layout.rightCollapsed;
  const rightRailVisible = !rightInline && !rightOverlayOpen;

  // 载入草稿时归一一次：旧数据里混进分组的自定义表格移出为独立节点（PRD 3.3）。
  const normalizedRef = useRef(false);
  useEffect(() => {
    if (normalizedRef.current) {
      return;
    }
    normalizedRef.current = true;
    const normalized = normalizeCanvas(form);
    if (JSON.stringify(normalized) === JSON.stringify(form)) {
      return;
    }
    updateSnapshot((draft) => {
      draft.form = normalized;
    });
  }, [form, updateSnapshot]);

  // 键盘拖放：PointerSensor 之外注册 KeyboardSensor（R2-A 重点第 3 条）。
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const formIssues = useMemo(
    () => issues.filter((issue) => issue.tab === 'form'),
    [issues],
  );
  // 画布标红实时跟随属性校验，不必等保存草稿。
  const liveIssues = useMemo(
    () => [
      ...validateFormForSave({
        snapshot,
        ledgerId: ledger?.id ?? null,
        menus: [],
        ledgers: [],
      }),
      ...formIssues,
    ],
    [snapshot, ledger, formIssues],
  );
  const errorIds = useMemo(
    () => new Set(liveIssues.map((issue) => issue.target)),
    [liveIssues],
  );
  // 选中对象的第一条校验原因：画布红框与属性面板共用（F-16）。
  const selectedIssue = selected
    ? liveIssues.find((issue) => issue.target === selected.id)?.message
    : undefined;

  // 保存校验失败时选中第一个出错对象，并把它滚动到可视区域（F-17）。
  useEffect(() => {
    const first = issues.find((issue) => issue.tab === 'form');
    if (!first) {
      return;
    }
    if (
      form.canvas.some(
        (node) => node.kind === 'group' && node.id === first.target,
      )
    ) {
      setSelected({ kind: 'group', id: first.target });
    } else if (form.fields[first.target]) {
      setSelected({ kind: 'field', id: first.target });
    }
  }, [issues, form.canvas, form.fields]);

  // 切换选中对象时把画布卡片滚到可视区域。
  useEffect(() => {
    if (!selected) {
      return;
    }
    const id =
      selected.kind === 'field'
        ? `canvas-field-${selected.id}`
        : `canvas-group-${selected.id}`;
    document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  // 新增字段后聚焦属性面板的字段名称（F-21）。
  useEffect(() => {
    if (focusToken === 0) {
      return;
    }
    document.getElementById('lc-field-name-input')?.focus();
  }, [focusToken]);

  // 覆盖层 Esc 关闭，焦点回到触发按钮（布局方案 4.2）。
  useEffect(() => {
    if (!rightOverlayOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        layout.closeRightOverlay();
        window.requestAnimationFrame(() => rightTriggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rightOverlayOpen, layout]);

  const applyForm = (next: FormConfig) => {
    updateSnapshot((draft) => {
      draft.form = next;
    });
  };

  const focusNewField = () => setFocusToken((token) => token + 1);

  const handleRemoveGroup = (groupId: ID) => {
    const result = removeGroup(form, groupId);
    if (!result.ok) {
      message.warning(`请先移走分组内的字段：${result.fieldNames.join('、')}`);
      return;
    }
    applyForm(result.form);
    if (selected?.kind === 'group' && selected.id === groupId) {
      setSelected(null);
    }
  };

  /** 本台账记录里该字段是否已有值；查询失败时按「有值」保守处理。 */
  const fieldHasValues = async (fieldId: ID): Promise<boolean> => {
    if (!ledger || ledger.currentVersion === 0) {
      return false;
    }
    try {
      const pageSize = 1000;
      for (let page = 1; page <= 20; page += 1) {
        const result = await ledgerService.queryRecords({
          ledgerId: ledger.id,
          terminal: 'web',
          category: 'all',
          filters: {},
          sort: { refKey: 'sys:createTime', order: 'desc' },
          page,
          pageSize,
        });
        if (fieldHasRecordValues(fieldId, result.rows)) {
          return true;
        }
        if (page * pageSize >= result.total) {
          return false;
        }
      }
      return true;
    } catch {
      return true;
    }
  };

  /** 删除 / 撤销删除：待删除可撤销；无记录值直接删除，有值才弹二次确认（PRD 5.1）。 */
  const handleToggleDelete = async (fieldId: ID) => {
    const field = form.fields[fieldId];
    if (!field) {
      return;
    }
    if (field.type === 'system') {
      handleRemoveSystem(fieldId);
      return;
    }
    if (field.pendingDelete) {
      applyForm(undoDeleteCustomField(form, fieldId));
      setSelected({ kind: 'field', id: fieldId });
      return;
    }
    const hasValues = await fieldHasValues(fieldId);
    if (!hasValues) {
      // 用户设计的两条删除路径（Q4-Q5 评审 Q06-4、UX1 1.5-4 保留）：
      // 没有记录值的字段不弹确认，直接从画布移除，并在同一次操作里清理草稿
      // 中对它的引用（FX8 / UX1-2），避免保存或发布时报引用失效。
      const cleaned = deleteFieldWithRefCleanup(snapshot, fieldId);
      updateSnapshot((draft) => {
        draft.form = cleaned.snapshot.form;
        draft.list = cleaned.snapshot.list;
        draft.workflow = cleaned.snapshot.workflow;
      });
      setSelected(null);
      if (cleaned.summary.total > 0) {
        message.info(fieldRefCleanupMessage(field.name, cleaned.summary));
      } else {
        message.success(`字段「${field.name}」已删除`);
      }
      return;
    }
    const impacts = pendingDeleteImpacts(snapshot, fieldId);
    modal.confirm({
      title: `删除字段「${field.name}」`,
      content: (
        <div>
          <div>{DELETE_FIELD_CONFIRM_MESSAGE}</div>
          <div style={{ marginTop: 8 }}>
            {deleteFieldImpactText(field.name, impacts)}
          </div>
        </div>
      ),
      okText: '保存并发布',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        const saved = await saveWith((draft) => {
          draft.form = deleteCustomField(draft.form, fieldId, [fieldId]);
        });
        if (!saved) {
          return;
        }
        try {
          const preview = await ledgerService.preparePublish(saved.ledger.id);
          const version = await ledgerService.publish({
            ledgerId: saved.ledger.id,
            baseDraftRev: preview.draftRev,
            note: '',
          });
          message.success(`已发布 V${version.version}，字段已删除`);
          setSelected(null);
          await reloadLatest();
        } catch (failure) {
          const error = failure as ServiceError;
          if (error.code === 'VALIDATION' && error.issues.length > 0) {
            reportIssues(error.issues);
            message.error('发布校验未通过，请按问题清单修正后重试');
            return;
          }
          if (error.code === 'CONFLICT') {
            reportConflict(error.message);
            return;
          }
          message.error(error.message || '发布失败，请重试');
        }
      },
    });
  };

  const handleRemoveSystem = (fieldId: ID) => {
    applyForm(removeSystemField(form, fieldId));
    setSelected(null);
  };

  /** 点击组件库卡片：追加到当前分组末尾并选中、聚焦名称（R2-A 重点第 2 条）。 */
  const handleAddFromLibrary = (item: LibraryDragItem) => {
    if (item.itemType === 'group') {
      const groupId = createGroupId(
        form.canvas
          .filter((node) => node.kind === 'group')
          .map((node) => node.id),
      );
      applyForm(
        insertGroup(form, form.canvas.length, { id: groupId, name: '新分组' }),
      );
      setSelected({ kind: 'group', id: groupId });
      return;
    }
    if (item.itemType === 'system') {
      const key = item.systemKey;
      if (!key) {
        return;
      }
      const existing = Object.values(form.fields).find(
        (field) => field.type === 'system' && field.systemKey === key,
      );
      const id = existing?.id ?? createFieldId(Object.keys(form.fields));
      applyForm(
        addSystemField(form, key, resolveClickTarget(form, selected), {
          id,
          now: nowStr(),
        }),
      );
      setSelected({ kind: 'field', id });
      focusNewField();
      return;
    }
    const fieldType = item.fieldType;
    if (!fieldType) {
      return;
    }
    const id = createFieldId(Object.keys(form.fields));
    const name = defaultFieldName(
      fieldType,
      Object.values(form.fields).map((field) => field.name),
    );
    const placed = addFieldByClick(
      form,
      createField(fieldType, { id, name, now: nowStr() }),
      selected,
    );
    applyForm(placed.form);
    if (placed.componentStandalone) {
      message.info('组件需独立放置，已放在分组下方');
    }
    if (placed.createdGroup) {
      message.info('已自动创建「基本信息」分组');
    }
    setSelected({ kind: 'field', id });
    focusNewField();
  };

  /** 键盘调序：Ctrl/⌘ + ↑/↓。 */
  const handleReorder = (fieldId: ID, offset: -1 | 1) => {
    const at = locateField(form, fieldId);
    if (!at) {
      return;
    }
    if ('groupId' in at) {
      const group = form.canvas.find(
        (node) => node.kind === 'group' && node.id === at.groupId,
      );
      if (!group || group.kind !== 'group') {
        return;
      }
      const target = at.index + (offset > 0 ? 2 : -1);
      if (target < 0 || target > group.fieldIds.length) {
        return;
      }
      applyForm(
        moveField(form, fieldId, { groupId: at.groupId, index: target }).form,
      );
      setSelected({ kind: 'field', id: fieldId });
      return;
    }
    const target = at.canvasIndex + offset;
    if (target < 0 || target >= form.canvas.length) {
      return;
    }
    applyForm(moveField(form, fieldId, { canvasIndex: target }).form);
    setSelected({ kind: 'field', id: fieldId });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as DesignerDragData | undefined;
    setDragging(true);
    setDraggingComponent(isComponentDrag(form, data));
    setLibraryDrag(data?.source === 'library');
    const label = dragLabel(form, data);
    const sourceCard = [
      ...document.querySelectorAll<HTMLElement>(
        'button[aria-label^="选中字段："]',
      ),
    ]
      .find(
        (button) => button.getAttribute('aria-label') === `选中字段：${label}`,
      )
      ?.closest<HTMLElement>('.lc-field-card');
    setActiveDrag({
      label,
      width: sourceCard?.getBoundingClientRect().width ?? 260,
    });
  };

  const endDrag = () => {
    setDragging(false);
    setDraggingComponent(false);
    setLibraryDrag(false);
    setActiveDrag(null);
    setDragPoint(null);
  };

  const handleDragMove = (event: DragMoveEvent) => {
    const activator = event.activatorEvent as PointerEvent;
    if (
      typeof activator.clientX !== 'number' ||
      typeof activator.clientY !== 'number'
    ) {
      return;
    }
    setDragPoint({
      x: activator.clientX + event.delta.x,
      y: activator.clientY + event.delta.y,
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    endDrag();
    const drag = event.active.data.current as DesignerDragData | undefined;
    const drop = event.over?.data.current as CanvasDropData | undefined;
    // 拖到画布外（属性面板、页面空白）松手 = 取消，不新增（F-08）。
    if (!drag || !drop) {
      // dnd-kit 未命中 droppable 时，若指针落在分组空白处，按几何位置落位。
      if (drag?.source === 'field') {
        const activator = event.activatorEvent as PointerEvent;
        if (
          typeof activator.clientX === 'number' &&
          typeof activator.clientY === 'number'
        ) {
          const px = activator.clientX + event.delta.x;
          const py = activator.clientY + event.delta.y;
          const groupId = groupIdAtPoint(px, py);
          if (groupId) {
            applyForm(
              moveField(form, drag.fieldId, {
                groupId,
                index: groupDropIndexAtPointer(form, groupId, px, py),
              }).form,
            );
            return;
          }
        }
      }
      return;
    }
    const after = droppedAfter(event, form);

    if (drag.source === 'library') {
      const item = drag.item;
      if (item.itemType === 'group') {
        const groupId = createGroupId(
          form.canvas
            .filter((node) => node.kind === 'group')
            .map((node) => node.id),
        );
        applyForm(
          insertGroup(form, canvasIndexUnderDrop(form, drop, after), {
            id: groupId,
            name: '新分组',
          }),
        );
        setSelected({ kind: 'group', id: groupId });
        return;
      }
      if (item.itemType === 'system') {
        const key = item.systemKey;
        if (!key) {
          return;
        }
        const existing = Object.values(form.fields).find(
          (field) => field.type === 'system' && field.systemKey === key,
        );
        const id = existing?.id ?? createFieldId(Object.keys(form.fields));
        const target = targetOf(drop, after);
        if (!target) {
          return;
        }
        applyForm(addSystemField(form, key, target, { id, now: nowStr() }));
        setSelected({ kind: 'field', id });
        focusNewField();
        return;
      }
      const fieldType = item.fieldType;
      if (!fieldType) {
        return;
      }
      const target = targetOf(drop, after);
      if (!target) {
        return;
      }
      const id = createFieldId(Object.keys(form.fields));
      const name = defaultFieldName(
        fieldType,
        Object.values(form.fields).map((field) => field.name),
      );
      const placed = insertField(
        form,
        createField(fieldType, { id, name, now: nowStr() }),
        target,
      );
      applyForm(placed.form);
      if (placed.componentStandalone) {
        message.info('组件需独立放置，已放在分组下方');
      }
      if (placed.createdGroup) {
        message.info('已自动创建「基本信息」分组');
      }
      setSelected({ kind: 'field', id });
      focusNewField();
      return;
    }

    if (drag.source === 'group') {
      applyForm(
        moveGroup(form, drag.groupId, canvasIndexUnderDrop(form, drop, after)),
      );
      return;
    }

    let target = targetOf(drop, after);
    if (drag.source === 'field' && drop.source === 'group-container') {
      const activator = event.activatorEvent as PointerEvent;
      if (
        typeof activator.clientX === 'number' &&
        typeof activator.clientY === 'number'
      ) {
        target = {
          groupId: drop.groupId,
          index: groupDropIndexAtPointer(
            form,
            drop.groupId,
            activator.clientX + event.delta.x,
            activator.clientY + event.delta.y,
          ),
        };
      }
    }
    if (!target) {
      return;
    }
    const moved = moveField(form, drag.fieldId, target);
    applyForm(moved.form);
    if (moved.componentStandalone) {
      message.info('组件需独立放置，已放在分组下方');
    }
    setSelected({ kind: 'field', id: drag.fieldId });
  };

  const panel = (overlay: boolean) => (
    <PropertyPanel
      form={form}
      snapshot={snapshot}
      selected={selected}
      issueMessage={selectedIssue}
      overlay={overlay}
      onClose={
        overlay
          ? () => {
              layout.closeRightOverlay();
              window.requestAnimationFrame(() =>
                rightTriggerRef.current?.focus(),
              );
            }
          : undefined
      }
      onRemoveGroup={handleRemoveGroup}
      onToggleDelete={handleToggleDelete}
      onUpdateField={(fieldId, mutator) => {
        updateSnapshot((draft) => {
          const field = draft.form.fields[fieldId];
          if (field) {
            mutator(field);
          }
        });
      }}
      onRenameGroup={(groupId, name) => {
        updateSnapshot((draft) => {
          const group = draft.form.canvas.find(
            (node) => node.kind === 'group' && node.id === groupId,
          );
          if (group && group.kind === 'group') {
            group.name = name;
          }
        });
      }}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={COLLISION}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            '按空格键拾起，使用方向键移动，按空格键放下，按 Esc 取消。',
        },
        announcements: {
          onDragStart: ({ active }) =>
            `已拾起「${dragLabel(
              form,
              active.data.current as DesignerDragData | undefined,
            )}」，使用方向键移动，按空格键放下，按 Esc 取消。`,
          onDragOver: ({ active, over }) =>
            over
              ? `「${dragLabel(
                  form,
                  active.data.current as DesignerDragData | undefined,
                )}」已移动到目标位置。`
              : '当前不在可放置区域。',
          onDragEnd: ({ active, over }) =>
            over
              ? `已放下「${dragLabel(
                  form,
                  active.data.current as DesignerDragData | undefined,
                )}」。`
              : '已取消放置。',
          onDragCancel: ({ active }) =>
            `已取消拖动「${dragLabel(
              form,
              active.data.current as DesignerDragData | undefined,
            )}」。`,
        },
      }}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
    >
      <div
        ref={fill.ref}
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          height: fill.height,
          width: '100%',
        }}
      >
        <a className="lc-skip-link" href="#lc-canvas">
          跳到画布
        </a>
        <div
          style={{
            display: 'flex',
            flex: 1,
            minHeight: 0,
            gap: LAYOUT.gap,
          }}
        >
          <section
            aria-label="字段组件库"
            style={{
              width: LAYOUT.left,
              flex: `0 0 ${LAYOUT.left}px`,
              minHeight: 0,
            }}
          >
            <ComponentLibrary form={form} onAdd={handleAddFromLibrary} />
          </section>

          <section
            aria-label="表单画布"
            style={{ flex: 1, minWidth: 0, minHeight: 0 }}
          >
            <Card
              styles={{
                body: {
                  padding: 0,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                },
              }}
              style={{ height: '100%' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <Button
                  size="small"
                  icon={<DesktopOutlined />}
                  onClick={() => setPreviewOpen(true)}
                >
                  桌面预览
                </Button>
                <MobilePreviewCard
                  ledgerId={ledger?.id ?? null}
                  dirty={dirty}
                />
              </div>
              <Canvas
                form={form}
                selected={selected}
                errorIds={errorIds}
                dragging={dragging}
                draggingComponent={draggingComponent}
                libraryDrag={libraryDrag}
                dragPoint={dragPoint}
                rightInset={rightRailVisible ? LAYOUT.rail : 0}
                onSelectGroup={(groupId) =>
                  setSelected({ kind: 'group', id: groupId })
                }
                onSelectField={(fieldId) =>
                  setSelected({ kind: 'field', id: fieldId })
                }
                onRemoveGroup={handleRemoveGroup}
                onToggleDelete={handleToggleDelete}
                onRemoveSystem={handleRemoveSystem}
                onReorderField={handleReorder}
              />
            </Card>
          </section>

          {rightInline ? (
            <section
              aria-label="字段属性"
              style={{
                width: LAYOUT.right,
                flex: `0 0 ${LAYOUT.right}px`,
                minHeight: 0,
              }}
            >
              {panel(false)}
            </section>
          ) : null}
        </div>

        {rightRailVisible ? (
          <CollapsedRail
            side="right"
            triggerRef={rightTriggerRef}
            onExpand={() => layout.toggleRight()}
          />
        ) : null}

        {rightOverlayOpen ? (
          <div
            className="lc-overlay-panel"
            role="dialog"
            aria-modal="false"
            aria-label="字段属性"
            style={{ width: LAYOUT.rightOverlay }}
          >
            {panel(true)}
          </div>
        ) : null}
      </div>

      <DragOverlay dropAnimation={null} modifiers={[snapThumbnailToCursor]}>
        {activeDrag ? (
          <DragThumbnail label={activeDrag.label} width={activeDrag.width} />
        ) : null}
      </DragOverlay>

      {previewOpen ? (
        <DesktopPreview onClose={() => setPreviewOpen(false)} />
      ) : null}
    </DndContext>
  );
}
