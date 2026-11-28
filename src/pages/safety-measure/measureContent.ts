// “插入填空” writes an empty full-width parenthesis pair into the measure text.
export const blankMarker = '（　）';
const marker = /（[^\S\r\n]*）/u;

export function contentKind(text: string) {
  return marker.test(text) ? '填空' : '文本';
}

export function contentParts(text: string) {
  return text.split(marker);
}

type Fill = { text: string; blank: string; extraBlanks?: string[] };

export function blankValues(row: Fill) {
  const count = contentParts(row.text).length - 1;
  return Array.from({ length: count }, (_, i) =>
    i === 0 || !row.extraBlanks ? row.blank : (row.extraBlanks[i - 1] ?? ''),
  );
}

export function storeBlanks(values: string[]) {
  return { blank: values[0] ?? '', extraBlanks: values.slice(1) };
}

export function filledContent(row: Fill, preview: boolean) {
  const values = blankValues(row);
  return contentParts(row.text).reduce((text, part, i) => {
    if (i === 0) return part;
    const value = values[i - 1];
    return `${text}（${preview && !value.trim() ? '/' : value}）${part}`;
  }, '');
}
