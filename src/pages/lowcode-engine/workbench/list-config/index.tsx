import { useState } from 'react';
import ListPreview from './ListPreview';
import ListSettingsDrawer from './ListSettingsDrawer';

/** 页面与列表配置页签（PRD 3.4）：画布预览 + 列表数据配置抽屉。 */
export default function ListConfigTab() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ListPreview onOpenSettings={() => setOpen(true)} />
      <ListSettingsDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
