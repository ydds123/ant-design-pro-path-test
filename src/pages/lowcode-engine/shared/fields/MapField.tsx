import { Button, Space } from 'antd';
import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { isMapValue } from '../../engine/rules/formValues';
import { isMapValueComplete, type MapMode } from '../../engine/rules/mapValue';
import type { MapField as MapFieldConfig, MapValue } from '../../engine/types';
import type { FieldEditProps, FieldViewProps } from './registry';

const CANVAS_W = 320;
const CANVAS_H = 180;

const HINT_POINT = '点击地图放置位置，再次点击可移动';
const HINT_AREA = '依次点击添加顶点，至少 3 个点';
const HINT_MISMATCH = '位置标记方式已变更，请按当前方式重新标记';

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 当前配置要求的标记方式：两项互斥，只剩「标范围」时为 area。 */
function configuredMode(field: MapFieldConfig): MapMode {
  return field.enableArea && !field.enablePoint ? 'area' : 'point';
}

interface MapCanvasProps {
  field: MapFieldConfig;
  value: MapValue | null;
  onChange?: (value: MapValue | null) => void;
  readOnly?: boolean;
}

function MapCanvas({ field, value, onChange, readOnly }: MapCanvasProps) {
  const bothEnabled = field.enablePoint && field.enableArea;
  const configMode = configuredMode(field);
  const [mode, setMode] = useState<MapMode>(configMode);
  const boxRef = useRef<HTMLDivElement>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  // 配置只剩一种方式时，录入始终按配置方式；两项都启用（配置中的临时状态）时才允许切换。
  useEffect(() => {
    if (!bothEnabled) {
      setMode(configMode);
    }
  }, [bothEnabled, configMode]);

  const points = value?.points ?? [];
  const valueMode = value?.mode ?? mode;
  const complete = value !== null && isMapValueComplete(value, 'area');
  const mismatch = !readOnly && value !== null && value.mode !== mode;
  const areaDraft = value?.mode === 'area';

  const placePoint = (event: MouseEvent<HTMLDivElement>) => {
    if (readOnly) {
      return;
    }
    const box = boxRef.current;
    if (!box) {
      return;
    }
    const rect = box.getBoundingClientRect();
    const point = {
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    };
    if (mode === 'point') {
      latestOnChange.current?.({ mode: 'point', points: [point] });
      return;
    }
    // 旧值的标记方式与当前配置不一致时，第一次点击按当前方式重新开始。
    const base = value?.mode === 'area' ? value.points : [];
    latestOnChange.current?.({ mode: 'area', points: [...base, point] });
  };

  const undoLastPoint = () => {
    if (!areaDraft || points.length === 0) {
      return;
    }
    const rest = points.slice(0, -1);
    latestOnChange.current?.(
      rest.length === 0 ? null : { mode: 'area', points: rest },
    );
  };

  return (
    <div>
      {readOnly ? null : (
        <div
          style={{
            color: 'rgba(0,0,0,0.45)',
            fontSize: 12,
            marginBottom: 8,
          }}
        >
          {mode === 'area' ? HINT_AREA : HINT_POINT}
        </div>
      )}
      {mismatch ? (
        <div style={{ color: '#faad14', fontSize: 12, marginBottom: 8 }}>
          {HINT_MISMATCH}
        </div>
      ) : null}
      {bothEnabled && !readOnly ? (
        <Space style={{ marginBottom: 8 }}>
          <Button
            size="small"
            type={mode === 'point' ? 'primary' : 'default'}
            onClick={() => {
              if (mode === 'point') {
                return;
              }
              setMode('point');
              latestOnChange.current?.(null);
            }}
          >
            标点
          </Button>
          <Button
            size="small"
            type={mode === 'area' ? 'primary' : 'default'}
            onClick={() => {
              if (mode === 'area') {
                return;
              }
              setMode('area');
              latestOnChange.current?.(null);
            }}
          >
            标范围
          </Button>
        </Space>
      ) : null}
      <div
        ref={boxRef}
        onClick={placePoint}
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          maxWidth: '100%',
          position: 'relative',
          border: '1px solid #d9d9d9',
          borderRadius: 6,
          overflow: 'hidden',
          background: '#fafafa',
          backgroundImage:
            'linear-gradient(#f0f0f0 1px, transparent 1px), linear-gradient(90deg, #f0f0f0 1px, transparent 1px)',
          backgroundSize: '32px 18px',
          cursor: readOnly ? 'default' : 'crosshair',
        }}
      >
        <svg
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
          }}
        >
          <title>地图标点底图</title>
          {valueMode === 'area' && points.length > 0 ? (
            <polygon
              points={points
                .map((point) => `${point.x * CANVAS_W},${point.y * CANVAS_H}`)
                .join(' ')}
              fill="rgba(22,119,255,0.18)"
              stroke="#1677ff"
              strokeWidth={1.5}
              strokeDasharray={complete ? undefined : '5 4'}
            />
          ) : null}
          {points.map((point) => (
            <circle
              key={`${point.x},${point.y}`}
              cx={point.x * CANVAS_W}
              cy={point.y * CANVAS_H}
              r={valueMode === 'point' ? 5 : 3.5}
              fill="#ff4d4f"
              stroke="#fff"
              strokeWidth={1}
            />
          ))}
        </svg>
      </div>
      {readOnly ? null : (
        <Space style={{ marginTop: 8 }}>
          {mode === 'area' ? (
            <Button
              size="small"
              disabled={!areaDraft || points.length === 0}
              onClick={undoLastPoint}
            >
              撤销上一点
            </Button>
          ) : null}
          <Button
            size="small"
            disabled={points.length === 0}
            onClick={() => latestOnChange.current?.(null)}
          >
            清除
          </Button>
        </Space>
      )}
    </div>
  );
}

/** 地图标点 / 标范围：简易底图，坐标存 0–1 比例（PRD 3.3）。 */
export default function MapField({ field, value, onChange }: FieldEditProps) {
  if (field.type !== 'map') {
    return null;
  }
  if (!field.enablePoint && !field.enableArea) {
    return <div style={{ color: 'rgba(0,0,0,0.45)' }}>未配置标点方式</div>;
  }
  return (
    <MapCanvas
      field={field}
      value={isMapValue(value) ? value : null}
      onChange={(next) => onChange(next)}
    />
  );
}

export function MapFieldView({ field, value }: FieldViewProps) {
  if (field.type !== 'map') {
    return null;
  }
  if (!field.enablePoint && !field.enableArea) {
    return <span style={{ color: 'rgba(0,0,0,0.45)' }}>未配置标点方式</span>;
  }
  return (
    <MapCanvas
      field={field}
      value={isMapValue(value) ? value : null}
      readOnly
    />
  );
}
