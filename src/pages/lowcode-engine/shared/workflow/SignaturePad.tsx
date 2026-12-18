import { Button, theme } from 'antd';
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

export interface SignaturePadProps {
  /** 已保存的签字图片（PNG dataURL）；为空时表示尚未签字 */
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  ariaLabel?: string;
  /** 隐藏内置「清除」按钮（补录签名场景由外层底部一行统一摆放「清除 / 保存 / 返回」） */
  hideClear?: boolean;
}

const CANVAS_WIDTH = 520;
const CANVAS_HEIGHT = 140;

/**
 * 手写签字板：canvas 自绘（不引入依赖），带「清除」按钮。
 * 用 pointer 事件绘制，笔迹结束后把 PNG dataURL 通过 onChange 交给上层。
 */
export default function SignaturePad({
  value,
  onChange,
  disabled = false,
  ariaLabel = '签字板',
  hideClear = false,
}: SignaturePadProps) {
  const { token } = theme.useToken();
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(Boolean(value));

  const contextOf = (canvas: HTMLCanvasElement) => {
    try {
      return canvas.getContext('2d');
    } catch {
      return null;
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = contextOf(canvas);
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    drawingRef.current = false;
    lastPointRef.current = null;
    setHasInk(false);
  };

  // 外部值清空时同步清画布；外部已有签字时回显到画布。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    if (!value) {
      clearCanvas();
      return;
    }
    const ctx = contextOf(canvas);
    if (!ctx) {
      setHasInk(true);
      return;
    }
    let cancelled = false;
    try {
      const image = new Image();
      image.onload = () => {
        if (cancelled) {
          return;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        setHasInk(true);
      };
      image.src = value;
    } catch {
      setHasInk(true);
    }
    return () => {
      cancelled = true;
    };
  }, [value]);

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = contextOf(canvas);
    if (!ctx) {
      return;
    }
    event.preventDefault();
    drawingRef.current = true;
    const point = pointOf(event);
    lastPointRef.current = point;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = tokenRef.current.colorText;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    ctx.lineTo(point.x + 0.1, point.y + 0.1);
    ctx.stroke();
    setHasInk(true);
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // jsdom 无 pointer capture，忽略
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) {
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas ? contextOf(canvas) : null;
    if (!canvas || !ctx) {
      return;
    }
    event.preventDefault();
    const point = pointOf(event);
    const last = lastPointRef.current ?? point;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPointRef.current = point;
  };

  const finishStroke = () => {
    if (!drawingRef.current) {
      return;
    }
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) {
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      if (dataUrl && dataUrl.length > 0) {
        onChange(dataUrl);
      }
    } catch {
      // jsdom 等环境不支持 toDataURL 时不写值
    }
  };

  const handleClear = () => {
    clearCanvas();
    onChange(null);
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        aria-label={ariaLabel}
        role="img"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onPointerLeave={finishStroke}
        style={{
          width: '100%',
          maxWidth: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          display: 'block',
          border: `1px dashed ${token.colorBorder}`,
          borderRadius: 8,
          background: token.colorBgContainer,
          cursor: disabled ? 'not-allowed' : 'crosshair',
          touchAction: 'none',
        }}
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: 6,
          gap: 8,
        }}
      >
        <span style={{ color: token.colorTextTertiary, fontSize: 13 }}>
          {hasInk ? '已签字' : '请在此处手写签字'}
        </span>
        {hideClear ? null : (
          <Button size="small" disabled={disabled} onClick={handleClear}>
            清除
          </Button>
        )}
      </div>
    </div>
  );
}
