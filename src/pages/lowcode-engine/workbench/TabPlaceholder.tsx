import { Result } from 'antd';

/** 页签内占位：后续任务实现该页签前显示。 */
export default function TabPlaceholder({ task }: { task: string }) {
  return <Result status="info" title={`${task} 实现`} />;
}
