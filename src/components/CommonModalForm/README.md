# CommonModalForm 使用指南

## 组件说明

`CommonModalForm` 是统一的弹窗表单组件，适用于简单的新增/编辑/查看场景。

## 适用场景

✅ **适合使用**：
- 简单的 CRUD 表单
- 字段较少（< 10个）
- 无复杂业务逻辑
- 标准的新增/编辑/只读模式

❌ **不适合使用**：
- 复杂的多步骤表单
- 需要自定义布局的表单
- 有复杂联动逻辑的表单
- 需要自定义提交逻辑的表单

## 基础用法

```tsx
import { CommonModalForm } from '@/components';
import { ProFormText, ProFormSelect } from '@ant-design/pro-components';

function MyPage() {
  const [open, setOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MyRecord>();

  return (
    <CommonModalForm
      open={open}
      title="用户信息"
      editingRecord={editingRecord}
      onCancel={() => {
        setOpen(false);
        setEditingRecord(undefined);
      }}
      onSubmit={async (values) => {
        // 处理提交逻辑
        await saveData(values);
      }}
    >
      <ProFormText
        name="name"
        label="姓名"
        rules={[{ required: true }]}
      />
      <ProFormSelect
        name="status"
        label="状态"
        options={[
          { label: '启用', value: '1' },
          { label: '禁用', value: '0' },
        ]}
      />
    </CommonModalForm>
  );
}
```

## 三种模式

### 1. 新增模式
```tsx
<CommonModalForm
  open={open}
  onCancel={handleCancel}
  onSubmit={handleCreate}
>
  {/* 表单字段 */}
</CommonModalForm>
```

### 2. 编辑模式
```tsx
<CommonModalForm
  open={open}
  editingRecord={record}  // 传入编辑数据
  onCancel={handleCancel}
  onSubmit={handleUpdate}
>
  {/* 表单字段 */}
</CommonModalForm>
```

### 3. 只读模式
```tsx
<CommonModalForm
  open={open}
  editingRecord={record}
  readonly={true}  // 只读模式
  onCancel={handleCancel}
>
  {/* 表单字段 */}
</CommonModalForm>
```

## Props

| 参数 | 说明 | 类型 | 默认值 |
|------|------|------|--------|
| open | 是否显示 | boolean | - |
| title | 弹窗标题 | string | 自动生成 |
| editingRecord | 编辑数据 | T | - |
| readonly | 只读模式 | boolean | false |
| width | 弹窗宽度 | number | 720 |
| onCancel | 取消回调 | () => void | - |
| onSubmit | 提交回调 | (values: T) => void \| Promise<void> | - |
| children | 表单字段 | ReactNode | - |

## 注意事项

1. **自动标题**：不传 `title` 时，会根据模式自动生成（新增/编辑/详情）
2. **表单初始化**：传入 `editingRecord` 会自动填充表单
3. **提交处理**：`onSubmit` 完成后会自动关闭弹窗
4. **只读模式**：设置 `readonly={true}` 会隐藏提交按钮

## 复杂场景

对于复杂场景，建议直接使用 `Modal` + `ProForm` 自定义实现：
- 多步骤表单
- 复杂布局（多列、分组）
- 自定义提交逻辑
- 表单联动
- 数据转换

## 示例项目

参考 `/list/table-list` 页面的 `CreateForm` 组件。
