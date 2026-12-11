import { DesktopOutlined } from '@ant-design/icons';
import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { App, Button, Card } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addSystemField,
  deleteCustomField,
  insertField,
  insertGroup,
  moveField,
  moveGroup,
  normalizeCanvas,
  removeGroup,
  removeSystemField,
  undoDeleteCustomField,
} from '../../engine/rules/canvasOps';
import { validateFormForSave } from '../../engine/rules/draftValidation.form';
import {
  createField,
  createFieldId,
  createGroupId,
  defaultFieldName,
} from '../../engine/rules/fieldFactory';
import { nowStr } from '../../engine/time';
import type { FormConfig, ID } from '../../engine/types';
import { useWorkbench } from '../WorkbenchContext';
import Canvas, {
  type CanvasDropData,
  type FieldDragData,
  type GroupDragData,
  type StandaloneDragData,
} from './Canvas';
import ComponentLibrary, { type LibraryDragData } from './ComponentLibrary';
import PropertyPanel from './PropertyPanel';
import DesktopPreview from './preview/DesktopPreview';
import MobilePreviewCard from './preview/MobilePreviewCard';

type DesignerDragData =
  | LibraryDragData
  | FieldDragData
  | StandaloneDragData
  | GroupDragData;

type Selected = { kind: 'group'; id: ID } | { kind: 'field'; id: ID } | null;

/** 落点 → 画布插入位置；分组标题与分组容器都落到该分组内。 */
function targetOf(drop: CanvasDropData | undefined) {
  if (!drop) {
    return undefined;
  }
  switch (drop.source) {
    case 'field':
    case 'group-container':
      return { groupId: drop.groupId, index: drop.index };
    case 'group':
      return { groupId: drop.groupId, index: 0 };
    case 'canvas-gap':
    case 'standalone':
      return { canvasIndex: drop.canvasIndex };
    default:
      return undefined;
  }
}

function groupCanvasIndex(form: FormConfig, groupId: ID): number {
  return form.canvas.findIndex(
    (node) => node.kind === 'group' && node.id === groupId,
  );
}

function canvasIndexUnderDrop(
  form: FormConfig,
  drop: CanvasDropData | undefined,
): number {
  if (!drop) {
    return form.canvas.length;
  }
  if (drop.source === 'canvas-gap') {
    return drop.canvasIndex;
  }
  if (drop.source === 'standalone') {
    return drop.canvasIndex;
  }
  const index = groupCanvasIndex(form, drop.groupId);
  return index >= 0 ? index + 1 : form.canvas.length;
}

const COLLISION: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : rectIntersection(args);
};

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

/** 「表单与字段配置」页签：组件库、画布、拖拽与字段属性面板（PRD 3.3）。 */
export default function FormDesignerTab() {
  const { snapshot, updateSnapshot, issues, ledger, dirty } = useWorkbench();
  const { message } = App.useApp();
  const [selected, setSelected] = useState<Selected>(null);
  const [dragging, setDragging] = useState(false);
  const [draggingComponent, setDraggingComponent] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const form = snapshot.form;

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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const publishedFieldIds = useMemo<ID[]>(() => {
    if (!ledger) {
      return [];
    }
    const version = ledger.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    return version ? Object.keys(version.snapshot.form.fields) : [];
  }, [ledger]);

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
  const selectedIssue = selected
    ? formIssues.find((issue) => issue.target === selected.id)?.message
    : undefined;

  // 保存校验失败时选中第一个出错对象，便于在属性面板看到原因。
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
  }, [issues]);

  const applyForm = (next: FormConfig) => {
    updateSnapshot((draft) => {
      draft.form = next;
    });
  };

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

  const handleToggleDelete = (fieldId: ID) => {
    const field = form.fields[fieldId];
    if (!field) {
      return;
    }
    const next = field.pendingDelete
      ? undoDeleteCustomField(form, fieldId)
      : deleteCustomField(form, fieldId, publishedFieldIds);
    applyForm(next);
    if (next.fields[fieldId]) {
      setSelected({ kind: 'field', id: fieldId });
    } else {
      setSelected(null);
    }
  };

  const handleRemoveSystem = (fieldId: ID) => {
    applyForm(removeSystemField(form, fieldId));
    setSelected(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    setDraggingComponent(false);
    const drag = event.active.data.current as DesignerDragData | undefined;
    if (!drag) {
      return;
    }
    const drop = event.over?.data.current as CanvasDropData | undefined;

    if (drag.source === 'library') {
      const item = drag.item;
      if (item.itemType === 'group') {
        const groupId = createGroupId(
          form.canvas
            .filter((node) => node.kind === 'group')
            .map((node) => node.id),
        );
        applyForm(
          insertGroup(form, canvasIndexUnderDrop(form, drop), {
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
        applyForm(
          addSystemField(
            form,
            key,
            targetOf(drop) ?? { canvasIndex: form.canvas.length },
            { id, now: nowStr() },
          ),
        );
        setSelected({ kind: 'field', id });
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
      const field = createField(fieldType, { id, name, now: nowStr() });
      const placed = insertField(
        form,
        field,
        targetOf(drop) ?? { canvasIndex: form.canvas.length },
      );
      applyForm(placed.form);
      if (placed.componentStandalone) {
        message.info('组件需独立放置，已放在分组下方');
      }
      setSelected({ kind: 'field', id });
      return;
    }

    if (drag.source === 'group') {
      let toIndex: number | undefined;
      if (drop?.source === 'canvas-gap' || drop?.source === 'group') {
        toIndex = drop.canvasIndex;
      } else if (
        drop?.source === 'field' ||
        drop?.source === 'group-container'
      ) {
        const index = groupCanvasIndex(form, drop.groupId);
        toIndex = index >= 0 ? index : undefined;
      }
      if (toIndex === undefined) {
        return;
      }
      applyForm(moveGroup(form, drag.groupId, toIndex));
      return;
    }

    const target = targetOf(drop);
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

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={COLLISION}
      onDragStart={(event) => {
        setDragging(true);
        setDraggingComponent(
          isComponentDrag(
            form,
            event.active.data.current as DesignerDragData | undefined,
          ),
        );
      }}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setDragging(false);
        setDraggingComponent(false);
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: 16,
          height: 'calc(100vh - 260px)',
          minHeight: 520,
        }}
      >
        <div style={{ width: 240, flex: '0 0 240px', height: '100%' }}>
          <ComponentLibrary form={form} />
        </div>
        <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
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
              <MobilePreviewCard ledgerId={ledger?.id ?? null} dirty={dirty} />
            </div>
            <Canvas
              form={form}
              selected={selected}
              errorIds={errorIds}
              dragging={dragging}
              draggingComponent={draggingComponent}
              onSelectGroup={(groupId) =>
                setSelected({ kind: 'group', id: groupId })
              }
              onSelectField={(fieldId) =>
                setSelected({ kind: 'field', id: fieldId })
              }
              onRemoveGroup={handleRemoveGroup}
              onToggleDelete={handleToggleDelete}
              onRemoveSystem={handleRemoveSystem}
            />
          </Card>
        </div>
        <div style={{ width: 320, flex: '0 0 320px', height: '100%' }}>
          <PropertyPanel
            form={form}
            snapshot={snapshot}
            selected={selected}
            issueMessage={selectedIssue}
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
        </div>
      </div>
      {previewOpen ? (
        <DesktopPreview onClose={() => setPreviewOpen(false)} />
      ) : null}
    </DndContext>
  );
}
