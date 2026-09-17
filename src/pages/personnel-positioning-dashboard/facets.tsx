/**
 * 下拉里的分面计数 —— **总筛选区和明细弹窗共用这一份**。
 *
 * 口径（和明细弹窗完全一致）：**摘掉这一维自己的条件、其余条件照常生效**，
 * 数出来的是「选它会有多少条」。不摘自己的话，一旦选了一个区域，其余区域全是 0，
 * 「换一个区域会有多少条」就看不到了，统计也就白做。
 *
 * 为什么单独抽一个文件：这和 `inDateRange` 是同一个教训——同一条判定在两处各写一份，
 * 迟早会分叉（一个改了另一个忘）。所以这里只放**取值口径**和**计数实现**，
 * 「摘掉某一维之后怎么查」由调用方给（看板筛和明细筛选的字段名不同）。
 */
import { theme } from 'antd';
import type { FC, ReactNode } from 'react';
import {
  closedLoopStateOf,
  gatherLevelOf,
  LOW_BATTERY_THRESHOLD,
} from './aggregate';
import type { AlarmRecord, PersonPositionRecord } from './types';

/** 下拉选项：label 给眼睛看，count 是分面计数 */
export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

/** 报警侧的六个维度 */
export type AlarmFacetDim =
  | 'areas'
  | 'alarmTypes'
  | 'priorities'
  | 'departments'
  | 'closedLoop'
  | 'gatherLevel';

/** 人员侧的三个维度（区域另有报警口径，见各调用方注释） */
export type PositionFacetDim = 'identities' | 'orgs' | 'posts' | 'battery';

/** 数每个取值剩多少行 */
export function countBy<T>(
  rows: T[],
  pick: (row: T) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = pick(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * 报警五个维度的计数。只需要一个 `omit(dim)`：返回「摘掉这一维、其余照旧」的
 * 查询结果；条件怎么构造交给调用方（看板筛和明细筛选的字段名不一样）。
 */
export function alarmFacetCounts(
  omit: (dim: AlarmFacetDim) => AlarmRecord[],
): Record<AlarmFacetDim, Map<string, number>> {
  return {
    areas: countBy(omit('areas'), (r) => r.area),
    alarmTypes: countBy(omit('alarmTypes'), (r) => r.alarm_type),
    priorities: countBy(omit('priorities'), (r) => r.priority),
    // 责任部门可能是空的，空值不进任何选项（与筛选口径一致）
    departments: countBy(omit('departments'), (r) => r.department ?? ''),
    closedLoop: countBy(omit('closedLoop'), closedLoopStateOf),
    /**
     * 人员聚集等级：**先只留人员聚集报警再分档**。等级只有这类报警才有，
     * 若按全部报警数，「橙色报警 439 条」会和筛出来的行数对不上。
     * 解析不出等级的落在空键上，而选项只从 GATHER_LEVELS 生成，空键不会显示。
     */
    gatherLevel: countBy(
      omit('gatherLevel').filter((r) => gatherLevelOf(r) !== null),
      (r) => gatherLevelOf(r) ?? '',
    ),
  };
}

/** 人员侧三个维度的计数，omit 的含义同上 */
export function positionFacetCounts(
  omit: (dim: PositionFacetDim) => PersonPositionRecord[],
): Record<PositionFacetDim, Map<string, number>> {
  return {
    identities: countBy(omit('identities'), (r) => r.identity),
    orgs: countBy(omit('orgs'), (r) => r.org),
    posts: countBy(omit('posts'), (r) => r.post),
    // 电量分档线全局唯一（与看板、标签、生成脚本同源）
    battery: countBy(omit('battery'), (r) =>
      r.card_battery < LOW_BATTERY_THRESHOLD ? 'low' : 'ok',
    ),
  };
}

/**
 * config 的维度清单 + 计数表 → 带条数的下拉选项。
 * 计数表缺了也要能渲染（缺 = 0）：少一个维度不该把整页白屏掉。
 */
export const facetOptions = (
  list: { code: string; name: string }[],
  counts?: Map<string, number>,
): FacetOption[] =>
  list.map((item) => ({
    value: item.code,
    label: item.name,
    count: counts?.get(item.code) ?? 0,
  }));

/**
 * 选项内容：左边名称、右边条数，条数右对齐、等宽、次要色。
 *
 * 只接一个参数——它要直接交给 antd 的 `optionRender`，第二个参数是 `{ index }`，
 * 多写一个形参会被顶掉。所以调用方包一层箭头函数把 option.data.count 传进来。
 */
export const FacetOptionContent: FC<{ label?: ReactNode; count?: number }> = ({
  label,
  count,
}) => {
  const { token } = theme.useToken();
  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 16,
        width: '100%',
      }}
    >
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <span
        style={{
          flex: 'none',
          fontVariantNumeric: 'tabular-nums',
          color: token.colorTextTertiary,
        }}
      >
        {count ?? 0}
      </span>
    </span>
  );
};
