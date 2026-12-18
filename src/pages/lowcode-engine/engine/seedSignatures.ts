/**
 * 种子手写示例签名（FX14）：
 * 用 canvas 画几笔折线生成约 240×80 的 PNG dataURL，仅用于演示「李四」的电子签名。
 * 无 canvas / jsdom 环境（Jest、SSR）回退到同一组折线生成的 PNG 常量，保证测试与种子稳定。
 */

export const SAMPLE_SIGNATURE_WIDTH = 240;
export const SAMPLE_SIGNATURE_HEIGHT = 80;

/** 折线笔画（与回退 PNG 使用同一组坐标，看起来是手写的「李四」）。 */
const SAMPLE_STROKES: Array<Array<[number, number]>> = [
  [
    [36, 22],
    [88, 18],
    [74, 26],
    [64, 32],
  ],
  [
    [62, 10],
    [60, 46],
    [52, 60],
  ],
  [
    [34, 46],
    [82, 42],
    [46, 64],
    [80, 66],
  ],
  [
    [54, 70],
    [86, 68],
  ],
  [
    [122, 20],
    [174, 18],
    [172, 58],
    [120, 60],
    [122, 20],
  ],
  [
    [136, 28],
    [134, 50],
  ],
  [
    [158, 28],
    [160, 52],
  ],
  [
    [126, 62],
    [168, 62],
  ],
];

/** 回退 PNG（240×80，透明底、深色笔画），与 canvas 折线一致。 */
const FALLBACK_SIGNATURE_DATA_URL =
  'data:image/png;base64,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';

function drawSampleStrokes(ctx: CanvasRenderingContext2D): void {
  const bodyStyle =
    typeof window !== 'undefined' && typeof document !== 'undefined'
      ? window.getComputedStyle(document.body)
      : null;
  ctx.clearRect(0, 0, SAMPLE_SIGNATURE_WIDTH, SAMPLE_SIGNATURE_HEIGHT);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = bodyStyle?.color || 'CanvasText';
  for (const stroke of SAMPLE_STROKES) {
    if (stroke.length === 0) {
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(stroke[0][0], stroke[0][1]);
    for (let index = 1; index < stroke.length; index += 1) {
      ctx.lineTo(stroke[index][0], stroke[index][1]);
    }
    ctx.stroke();
  }
}

function createCanvasSignatureDataUrl(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  if (
    typeof navigator !== 'undefined' &&
    /jsdom/i.test(navigator.userAgent ?? '')
  ) {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIGNATURE_WIDTH;
    canvas.height = SAMPLE_SIGNATURE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    drawSampleStrokes(ctx);
    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.startsWith('data:image/png;base64,') ? dataUrl : null;
  } catch {
    return null;
  }
}

let cachedSignature: string | null = null;

/** 种子手写示例签名（PNG dataURL）；浏览器用 canvas 现画，测试环境回退到同款 PNG。 */
export function sampleSignatureImage(): string {
  if (cachedSignature) {
    return cachedSignature;
  }
  cachedSignature =
    createCanvasSignatureDataUrl() ?? FALLBACK_SIGNATURE_DATA_URL;
  return cachedSignature;
}
