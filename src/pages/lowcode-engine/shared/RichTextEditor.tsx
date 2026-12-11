import {
  BoldOutlined,
  ClearOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  PictureOutlined,
  UnderlineOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { Button, message, Tooltip } from 'antd';
import {
  type ChangeEvent,
  type ClipboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  isRichTextEmpty,
  sanitizeRichTextValue,
  sanitizeTipHtml,
} from '../engine/rules/richText';

/** 富文本字段值的插图上限（自拟，PRD 未给具体值）。 */
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /**
   * 允许插入本地图片（PRD 3.3「支持文字和图片」）。
   * 富文本字段值与提示内容都开启插图（R1-A 第 4 条）。
   */
  allowImage?: boolean;
}

interface ToolbarAction {
  key: string;
  title: string;
  icon: ReactNode;
  command: string;
}

const TOOLBAR: ToolbarAction[] = [
  { key: 'bold', title: '加粗', icon: <BoldOutlined />, command: 'bold' },
  { key: 'italic', title: '斜体', icon: <ItalicOutlined />, command: 'italic' },
  {
    key: 'underline',
    title: '下划线',
    icon: <UnderlineOutlined />,
    command: 'underline',
  },
  {
    key: 'ordered',
    title: '有序列表',
    icon: <OrderedListOutlined />,
    command: 'insertOrderedList',
  },
  {
    key: 'unordered',
    title: '无序列表',
    icon: <UnorderedListOutlined />,
    command: 'insertUnorderedList',
  },
  {
    key: 'clear',
    title: '清除格式',
    icon: <ClearOutlined />,
    command: 'removeFormat',
  },
];

/** 图片按容器宽度缩放：清洗后的值只保留 src，宽度约束放在 DOM 上。 */
function fitImages(editor: HTMLDivElement | null): void {
  if (!editor) {
    return;
  }
  for (const image of Array.from(editor.querySelectorAll('img'))) {
    image.style.maxWidth = '100%';
    image.style.height = 'auto';
  }
}

/**
 * 富文本编辑器（PRD 3.3）：工具栏用 document.execCommand，
 * 下方 contentEditable 区域；粘贴只保留纯文本，输出前做 HTML 清洗。
 * allowImage 为 true 时可插入本地图片（富文本字段与提示内容都开启）。
 */
export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  allowImage = false,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const emittedRef = useRef<string | null>(null);
  const [focused, setFocused] = useState(false);

  // 只有外部 value 变化（如切换选中字段）时才重设内容，自己输入时不重设，避免光标跳动。
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || emittedRef.current === value) {
      return;
    }
    emittedRef.current = value;
    editor.innerHTML = value;
    fitImages(editor);
  }, [value]);

  const emit = (html: string) => {
    emittedRef.current = html;
    onChange(html);
  };

  const readEditor = (): string => {
    const editor = editorRef.current;
    if (!editor) {
      return '';
    }
    const cleaned = allowImage
      ? sanitizeRichTextValue(editor.innerHTML)
      : sanitizeTipHtml(editor.innerHTML);
    return isRichTextEmpty(cleaned) ? '' : cleaned;
  };

  const handleInput = () => {
    emit(readEditor());
  };

  const runCommand = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    emit(readEditor());
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
    emit(readEditor());
  };

  const openImagePicker = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    const range =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    savedRangeRef.current =
      range && editor?.contains(range.commonAncestorContainer)
        ? range.cloneRange()
        : null;
    fileInputRef.current?.click();
  };

  const insertImage = (src: string) => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    editor.focus();
    const selection = window.getSelection();
    if (selection && savedRangeRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }
    savedRangeRef.current = null;
    document.execCommand('insertHTML', false, `<img src="${src}">`);
    fitImages(editor);
    emit(readEditor());
  };

  const handleImageSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      message.error('图片不能超过 2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (src.length > 0) {
        insertImage(src);
      }
    };
    reader.readAsDataURL(file);
  };

  const empty = isRichTextEmpty(value);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          gap: 2,
          marginBottom: 4,
          paddingBottom: 4,
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        {TOOLBAR.map((action) => (
          <Tooltip key={action.key} title={action.title}>
            <Button
              type="text"
              size="small"
              icon={action.icon}
              aria-label={action.title}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runCommand(action.command)}
            />
          </Tooltip>
        ))}
        {allowImage ? (
          <Tooltip title="插入图片">
            <Button
              type="text"
              size="small"
              icon={<PictureOutlined />}
              aria-label="插入图片"
              onMouseDown={(event) => event.preventDefault()}
              onClick={openImagePicker}
            />
          </Tooltip>
        ) : null}
      </div>
      {allowImage ? (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg"
          style={{ display: 'none' }}
          onChange={handleImageSelected}
        />
      ) : null}
      <div style={{ position: 'relative' }}>
        {empty ? (
          <div
            style={{
              position: 'absolute',
              top: 5,
              insetInlineStart: 11,
              color: 'rgba(0,0,0,0.25)',
              pointerEvents: 'none',
              fontSize: 14,
              lineHeight: '22px',
            }}
          >
            {placeholder}
          </div>
        ) : null}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={handleInput}
          onPaste={handlePaste}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            minHeight: 80,
            maxHeight: 200,
            overflow: 'auto',
            padding: '4px 11px',
            border: `1px solid ${focused ? '#1677ff' : '#d9d9d9'}`,
            borderRadius: 6,
            outline: 'none',
            boxShadow: focused ? '0 0 0 2px rgba(5,145,255,0.1)' : undefined,
            fontSize: 14,
            lineHeight: '22px',
            wordBreak: 'break-word',
          }}
        />
      </div>
    </div>
  );
}
