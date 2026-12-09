import { useParams } from '@umijs/max';
import { Card, Result } from 'antd';
import { ledgerService } from '../engine/service';
import { useServiceRequest } from '../shared/useServiceRequest';

/** 平台既有功能的占位页（PRD 范围外的菜单）。 */
export default function PlaceholderPage() {
  const { menuId } = useParams<{ menuId: string }>();
  const { data: menus } = useServiceRequest(
    () => ledgerService.listMenus('web'),
    [],
  );
  const menu = menus?.find((item) => item.id === menuId);

  return (
    <Card>
      <Result
        status="info"
        title={menu?.name ?? '平台功能'}
        subTitle="该功能为平台既有功能，本演示不展开。"
      />
    </Card>
  );
}
