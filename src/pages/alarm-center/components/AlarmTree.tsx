import { Tree } from 'antd';
import type { FC } from 'react';
import type { TreeNodeData } from '../data.d';
import { treeData } from '../constants';

interface AlarmTreeProps {
  onSelect: (businessTemplate: string, alarmType: string) => void;
}

const AlarmTree: FC<AlarmTreeProps> = ({ onSelect }) => {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 6,
        padding: 12,
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          fontWeight: 600,
          fontSize: 14,
          marginBottom: 12,
          color: 'rgba(0,0,0,0.85)',
        }}
      >
        报警模块
      </div>
      <Tree
        treeData={treeData as any}
        defaultExpandAll
        fieldNames={{ title: 'dictLabel', key: 'dictValue', children: 'children' }}
        onSelect={(selectedKeys, info) => {
          const node = info.node as any;
          if (node.children) return; // 父节点不触发
          const parentLabel = node.parentLabel ?? '';
          const childLabel = node.dictLabel ?? '';
          onSelect(parentLabel, childLabel);
        }}
        style={{ fontSize: 13, flex: 1, minHeight: 0, overflow: 'auto' }}
      />
    </div>
  );
};

export default AlarmTree;
