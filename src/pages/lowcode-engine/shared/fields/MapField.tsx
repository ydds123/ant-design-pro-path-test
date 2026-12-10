import { Button, Space } from 'antd';
import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { isMapValue } from '../../engine/rules/formValues';
import type { MapField as MapFieldConfig, MapValue } from '../../engine/types';
import type { FieldEditProps, FieldViewProps } from './registry';

const CANVAS_W = 320;
const CANVAS_H = 180;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

interface MapCanvasProps {
  field: MapFieldConfig;
  value: MapValue | null;
  onChange?: (value: MapValue | null) => void;
  readOnly?: boolean;
}

function MapCanvas({ field, value, onChange, readOnly }: MapCanvasProps) {
  const [mode, setMode] = useState<'point' | 'area'>(() =>
    value
      ? value.mode
      : field.enableArea && !field.enablePoint
        ? 'area'
        : 'point',
  );
  const boxRef = useRef<HTMLDivElement>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  useEffect(() => {
    if (value) {
      setMode(value.mode);
    }
  }, [value]);

  const points = value && value.mode === mode ? value.points : [];
  const bothEnabled = field.enablePoint && field.enableArea;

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
    } else {
      latestOnChange.current?.({ mode: 'area', points: [...points, point] });
    }
  };

  return (
    <div>
      {bothEnabled && !readOnly ? (
        <Space style={{ marginBottom: 8 }}>
          <Button
            size="small"
            type={mode === 'point' ? 'primary' : 'default'}
            onClick={() => {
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
          {mode === 'area' && points.length > 0 ? (
            <polygon
              points={points
                .map((point) => `${point.x * CANVAS_W},${point.y * CANVAS_H}`)
                .join(' ')}
              fill="rgba(22,119,255,0.18)"
              stroke="#1677ff"
              strokeWidth={1.5}
            />
          ) : null}
          {points.map((point) => (
            <circle
              key={`${point.x},${point.y}`}
              cx={point.x * CANVAS_W}
              cy={point.y * CANVAS_H}
              r={mode === 'point' ? 5 : 3.5}
              fill="#ff4d4f"
              stroke="#fff"
              strokeWidth={1}
            />
          ))}
        </svg>
      </div>
      {readOnly ? null : (
        <div style={{ marginTop: 8 }}>
          <Button
            size="small"
            disabled={points.length === 0}
            onClick={() => latestOnChange.current?.(null)}
          >
            清除
          </Button>
        </div>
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
