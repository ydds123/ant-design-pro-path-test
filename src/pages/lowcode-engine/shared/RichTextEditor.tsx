import {
  BoldOutlined,
  ClearOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  UnderlineOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import {
  type ClipboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { isRichTextEmpty, sanitizeTipHtml } from '../engine/rules/richText';

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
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

/**
 * 提示内容的富文本编辑器（PRD 3.3）：工具栏用 document.execCommand，
 * 下方 contentEditable 区域；粘贴只保留纯文本，输出前做 HTML 清洗。
 */
export default function RichTextEditor({
  value,
  onChange,
  placeholder,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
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
    const cleaned = sanitizeTipHtml(editor.innerHTML);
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
      </div>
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
