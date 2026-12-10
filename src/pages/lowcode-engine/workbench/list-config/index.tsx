import { useState } from 'react';
import CategorySettingsDrawer from './CategorySettingsDrawer';
import ListPreview from './ListPreview';
import ListSettingsDrawer from './ListSettingsDrawer';

/** 页面与列表配置页签（PRD 3.4）：画布预览 + 列表数据配置抽屉 + 分类树配置抽屉。 */
export default function ListConfigTab() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  return (
    <>
      <ListPreview
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCategorySettings={() => setCategoryOpen(true)}
      />
      <ListSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <CategorySettingsDrawer
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
      />
    </>
  );
}
