import type { ActionType, ProColumns, ProTableProps } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import React, { useRef } from 'react';

export interface CommonTableProps<T extends Record<string, any>> extends Omit<ProTableProps<T, any>, 'actionRef'> {
  columns: ProColumns<T>[];
  request?: ProTableProps<T, any>['request'];
  dataSource?: T[];
  onActionRef?: (ref: React.MutableRefObject<ActionType | undefined>) => void;
}

function CommonTable<T extends Record<string, any>>({
  columns,
  request,
  dataSource,
  onActionRef,
  rowKey = 'id',
  search,
  pagination,
  scroll,
  ...restProps
}: CommonTableProps<T>) {
  const actionRef = useRef<ActionType>();

  React.useEffect(() => {
    if (onActionRef) {
      onActionRef(actionRef);
    }
  }, [onActionRef]);

  const resolvedPagination = pagination !== undefined ? pagination : { defaultPageSize: 10, showSizeChanger: true };
  const resolvedScroll = scroll !== undefined ? scroll : (pagination !== undefined ? { y: 'calc(100vh - 360px)' } : undefined);

  return (
    <ProTable<T>
      actionRef={actionRef}
      rowKey={rowKey}
      columns={columns}
      request={request}
      dataSource={dataSource}
      search={search !== undefined ? search : { labelWidth: 120 }}
      pagination={resolvedPagination}
      scroll={resolvedScroll}
      {...restProps}
    />
  );
}

export default CommonTable;
