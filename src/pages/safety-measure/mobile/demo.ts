import {
  type ApplicabilityOption,
  applicabilityOptions,
  appliesTo,
} from '../applicability';

export const scenes = [
  'ready',
  'partial',
  'complete',
  'add',
  'choose',
  'select',
  'identify',
  'detail',
] as const;

export type Scene = (typeof scenes)[number];
export type Applicability = '' | ApplicabilityOption;

export interface Signer {
  key: string;
  name: string;
  roles: string[];
  signed: boolean;
  applicabilityOptions?: ApplicabilityOption[];
}

export interface Measure {
  id: string;
  group: string;
  text: string;
  applicability: Applicability;
  blank?: string;
  notes?: { key: string; name: string; value: string }[];
  ticket?: string;
  level?: string;
  signers: Signer[];
}

export const initialGroups = ['车间', '作业单位', '岗位'];
export const rankOptions = ['特级', '一级', '二级'];
export const roleOptions = ['现场负责人', '作业人员', '巡检员'];
export const ticketOptions = [
  '动火作业',
  '高处作业',
  '临时用电作业',
  '受限空间作业',
  '盲板抽堵作业',
  '断路作业',
  '动土作业',
  '吊装作业',
  '设备点检票',
];

export function levelsFor(ticket: string) {
  if (ticket === '动火作业') return rankOptions;
  if (ticket === '高处作业') return ['一级', '二级', '三级', '特级'];
  return [];
}

const rows: Omit<Measure, 'signers'>[] = [
  {
    id: 'M1',
    group: '车间',
    text: '清理作业区周边的可燃物，检查设备及临近通道，确认符合动火条件。',
    applicability: '涉及',
    notes: [{ key: 'note', name: '现场提示', value: '现场核对后填写' }],
  },
  {
    id: 'M2',
    group: '车间',
    text: '检查作业区隔离标识，现场准备灭火器（　）具。',
    applicability: '涉及',
    blank: '',
    notes: [{ key: 'note', name: '现场提示', value: '器材数量以现场为准' }],
  },
  {
    id: 'M3',
    group: '车间',
    text: '检查作业区的可燃物清理情况，复核隔离与警戒标志。作业过程中，按现场要求保持通道畅通。',
    applicability: '',
    notes: [{ key: 'note', name: '现场提示', value: '保持通道畅通' }],
  },
  {
    id: 'M4',
    group: '车间',
    text: '检查临时通道的疏散标识，确保通道在本次作业期间可用。',
    applicability: '不涉及',
  },
  {
    id: 'M5',
    group: '作业单位',
    text: '核对现场联络方式，明确异常情况的报告路径。',
    applicability: '不涉及',
  },
  {
    id: 'M6',
    group: '岗位',
    text: '确认警戒人员能够查看现场及邻近通道。',
    applicability: '不涉及',
  },
];

export function setupMeasures(scene: Scene): Measure[] {
  return rows.map((item) => {
    const completed = scene === 'complete' || scene === 'detail';
    const applicability =
      completed && !item.applicability ? '不涉及' : item.applicability;
    const first = item.id === 'M1';
    const makerSigned =
      (completed && applicability === '涉及') ||
      (scene === 'partial' && item.id === 'M2');
    return {
      ...item,
      applicability,
      blank: item.blank === undefined ? undefined : completed ? '2' : '',
      signers: first
        ? [
            {
              key: 'maker',
              name: '制定人',
              roles: ['现场负责人'],
              signed: makerSigned,
            },
            {
              key: 'exclusion',
              name: '不涉及说明人',
              roles: ['作业人员'],
              applicabilityOptions: ['不涉及'],
              signed: completed && applicability === '不涉及',
            },
            {
              key: 'confirmation',
              name: '确认人',
              roles: [],
              applicabilityOptions: [...applicabilityOptions],
              signed: completed,
            },
          ]
        : [
            {
              key: 'maker',
              name: '制定人',
              roles: ['现场负责人'],
              signed: makerSigned,
            },
            {
              key: 'worker',
              name: '落实人',
              roles: ['作业人员'],
              signed: completed && applicability === '涉及',
            },
          ],
    };
  });
}

export function activeSigners(row: Measure) {
  return row.signers.filter((signer) =>
    appliesTo(signer.applicabilityOptions, signer.name, row.applicability),
  );
}

export type Key = { id: string; signer: string };
export const keyOf = ({ id, signer }: Key) => `${id}/${signer}`;
export function available(rows: Measure[], group: string, name = ''): Key[] {
  return rows
    .filter((row) => row.group === group)
    .flatMap((row) =>
      activeSigners(row)
        .filter((signer) => !signer.signed && (!name || signer.name === name))
        .map((signer) => ({ id: row.id, signer: signer.key })),
    );
}

export function availableNames(rows: Measure[], group: string) {
  return [
    ...new Set(
      rows
        .filter((row) => row.group === group)
        .flatMap(activeSigners)
        .filter((signer) => !signer.signed)
        .map((signer) => signer.name),
    ),
  ];
}

export function nodeStatus(rows: Measure[]) {
  if (
    rows.length > 0 &&
    rows.every(
      (row) =>
        !!row.applicability &&
        (row.applicability !== '涉及' || row.signers.length > 0) &&
        activeSigners(row).every((signer) => signer.signed),
    )
  ) {
    return '已完成';
  }
  return rows.some((row) => activeSigners(row).some((signer) => signer.signed))
    ? '确认中'
    : '待确认';
}

export function writeSignatures(rows: Measure[], keys: Key[]): Measure[] {
  const selected = new Set(keys.map(keyOf));
  return rows.map((row) => {
    const signers = row.signers.map((signer) => {
      if (
        signer.signed ||
        !selected.has(keyOf({ id: row.id, signer: signer.key })) ||
        !appliesTo(signer.applicabilityOptions, signer.name, row.applicability)
      )
        return signer;
      return { ...signer, signed: true };
    });
    const signed = signers.some(
      (signer, index) => signer !== row.signers[index],
    );
    return {
      ...row,
      signers,
      blank:
        signed &&
        row.applicability === '不涉及' &&
        row.blank !== undefined &&
        !row.blank.trim()
          ? '/'
          : row.blank,
    };
  });
}
