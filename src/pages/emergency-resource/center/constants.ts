import type { CenterInfo, CenterVehicle, CenterFireEquip } from './data.d';

/* ---------------- Shared Mock Data ---------------- */

export const mockCenters = [
  { id: 'c1', unitName: '上虞园区应急中心' },
  { id: 'c2', unitName: '杭州湾应急中心' },
];

/* ---------------- Mock Data ---------------- */

export const mockCenterInfoData: CenterInfo[] = [
  { id: 'c1', unitName: '上虞园区应急中心', unitAbbreviation: '上虞应急', unitNumber: 'SY-001', unitType: '企业应急中心', director: '张建国', telephone: '13800138001', email: 'syyj@example.com', dutyPhone: '0575-82110001', emergencyCall: '119', radioNumber: '呼号001', areaCode: '330682', address: '浙江省绍兴市上虞区杭州湾经济技术开发区', unitOverview: '覆盖上虞园区主要化工企业', termsOfService: '/files/terms/sy-001.pdf', longitude: 120.8711, latitude: 30.2711, regionalScope: '{"type":"Polygon","coordinates":[[[120.87,30.27],[120.88,30.27],[120.88,30.28],[120.87,30.28],[120.87,30.27]]]}', numberOfFirefighters: 45 },
  { id: 'c2', unitName: '杭州湾应急中心', unitAbbreviation: '杭州湾应急', unitNumber: 'HZW-001', unitType: '区域应急中心', director: '李明辉', telephone: '13800138002', email: 'hzwyj@example.com', dutyPhone: '0574-63990001', emergencyCall: '119', radioNumber: '呼号002', areaCode: '330282', address: '浙江省宁波市慈溪市杭州湾新区', unitOverview: '覆盖杭州湾新区全境', termsOfService: '/files/terms/hzw-001.pdf', longitude: 121.2547, latitude: 30.3347, regionalScope: '{"type":"Polygon","coordinates":[[[121.25,30.33],[121.26,30.33],[121.26,30.34],[121.25,30.34],[121.25,30.33]]]}', numberOfFirefighters: 62 },
  { id: 'c3', unitName: '宁波石化区应急中心', unitAbbreviation: '宁波石化', unitNumber: 'NBSH-001', unitType: '园区应急中心', director: '王海洋', telephone: '13800138003', email: 'nbsh@example.com', dutyPhone: '0574-86450001', emergencyCall: '119', radioNumber: '呼号003', areaCode: '330206', address: '浙江省宁波市北仑区石化区', unitOverview: '服务宁波石化经济技术开发区', termsOfService: '/files/terms/nbsh-001.pdf', longitude: 121.8425, latitude: 29.9245, regionalScope: '{"type":"Polygon","coordinates":[[[121.84,29.92],[121.85,29.92],[121.85,29.93],[121.84,29.93],[121.84,29.92]]]}', numberOfFirefighters: 38 },
  { id: 'c4', unitName: '嘉兴港区应急中心', unitAbbreviation: '嘉兴港区', unitNumber: 'JXGQ-001', unitType: '港区应急中心', director: '陈志远', telephone: '13800138004', email: 'jxgq@example.com', dutyPhone: '0573-85580001', emergencyCall: '119', radioNumber: '呼号004', areaCode: '330400', address: '浙江省嘉兴市乍浦镇嘉兴港区', unitOverview: '覆盖嘉兴港区及周边化工企业', termsOfService: '/files/terms/jxgq-001.pdf', longitude: 121.1125, latitude: 30.6145, regionalScope: '{"type":"Polygon","coordinates":[[[121.11,30.61],[121.12,30.61],[121.12,30.62],[121.11,30.62],[121.11,30.61]]]}', numberOfFirefighters: 51 },
];

export const mockVehicleData: CenterVehicle[] = [
  { id: 'v1', centerId: 'c1', centerName: '上虞园区应急中心', vehicleType: 'A', numberOfVehicles: 3, longitude: 120.871, latitude: 30.271 },
  { id: 'v2', centerId: 'c1', centerName: '上虞园区应急中心', vehicleType: 'B', numberOfVehicles: 2, longitude: 120.872, latitude: 30.272 },
  { id: 'v3', centerId: 'c1', centerName: '上虞园区应急中心', vehicleType: 'C', numberOfVehicles: 4, longitude: 120.873, latitude: 30.273 },
  { id: 'v4', centerId: 'c1', centerName: '上虞园区应急中心', vehicleType: 'D', numberOfVehicles: 2, longitude: 120.874, latitude: 30.274 },
  { id: 'v5', centerId: 'c2', centerName: '杭州湾应急中心', vehicleType: 'A', numberOfVehicles: 5, longitude: 121.255, latitude: 30.335 },
  { id: 'v6', centerId: 'c2', centerName: '杭州湾应急中心', vehicleType: 'B', numberOfVehicles: 3, longitude: 121.256, latitude: 30.336 },
  { id: 'v7', centerId: 'c2', centerName: '杭州湾应急中心', vehicleType: 'C', numberOfVehicles: 6, longitude: 121.257, latitude: 30.337 },
  { id: 'v8', centerId: 'c2', centerName: '杭州湾应急中心', vehicleType: 'D', numberOfVehicles: 2, longitude: 121.258, latitude: 30.338 },
];

export const mockFireEquipData: CenterFireEquip[] = [
  { id: 'e1', centerId: 'c1', centerName: '上虞园区应急中心', equipmentType: 'A', numbers: '8台', longitude: 120.871, latitude: 30.271 },
  { id: 'e2', centerId: 'c1', centerName: '上虞园区应急中心', equipmentType: 'B', numbers: '20套', longitude: 120.872, latitude: 30.272 },
  { id: 'e3', centerId: 'c1', centerName: '上虞园区应急中心', equipmentType: 'C', numbers: '50具', longitude: 120.873, latitude: 30.273 },
  { id: 'e4', centerId: 'c1', centerName: '上虞园区应急中心', equipmentType: 'D', numbers: '15台', longitude: 120.874, latitude: 30.274 },
  { id: 'e5', centerId: 'c1', centerName: '上虞园区应急中心', equipmentType: 'E', numbers: '100件', longitude: 120.875, latitude: 30.275 },
  { id: 'e6', centerId: 'c2', centerName: '杭州湾应急中心', equipmentType: 'A', numbers: '12台', longitude: 121.255, latitude: 30.335 },
  { id: 'e7', centerId: 'c2', centerName: '杭州湾应急中心', equipmentType: 'B', numbers: '30套', longitude: 121.256, latitude: 30.336 },
  { id: 'e8', centerId: 'c2', centerName: '杭州湾应急中心', equipmentType: 'C', numbers: '80具', longitude: 121.257, latitude: 30.337 },
  { id: 'e9', centerId: 'c2', centerName: '杭州湾应急中心', equipmentType: 'D', numbers: '25台', longitude: 121.258, latitude: 30.338 },
  { id: 'e10', centerId: 'c2', centerName: '杭州湾应急中心', equipmentType: 'F', numbers: '10套', longitude: 121.259, latitude: 30.339 },
];

/* ---------------- Enum Options ---------------- */

export const unitTypeOptions = [
  { value: '企业应急中心', label: '企业应急中心' },
  { value: '区域应急中心', label: '区域应急中心' },
  { value: '园区应急中心', label: '园区应急中心' },
  { value: '港区应急中心', label: '港区应急中心' },
];

/* ---------------- Cascader Options ---------------- */

export const vehicleTypeOptions = [
  { value: 'A', label: '灭火抢险救援车', children: [
    { value: 'A1', label: 'A1 水罐/泵浦' }, { value: 'A2', label: 'A2 水罐/泡沫' }, { value: 'A3', label: 'A3 干粉泡沫联用' }, { value: 'A4', label: 'A4 干粉' }, { value: 'A5', label: 'A5 无线遥控(机器人)' },
  ]},
  { value: 'B', label: '举高抢险救援车', children: [
    { value: 'B1', label: 'B1 登高平台' }, { value: 'B2', label: 'B2 云梯' }, { value: 'B3', label: 'B3 举高喷射' },
  ]},
  { value: 'C', label: '专勤抢险救援车', children: [
    { value: 'C1', label: 'C1 气防车' }, { value: 'C2', label: 'C2 多功能' }, { value: 'C3', label: 'C3 照明/排烟' }, { value: 'C4', label: 'C4 危化品/防化洗消' }, { value: 'C5', label: 'C5 通信指挥' }, { value: 'C6', label: 'C6 供气' },
  ]},
  { value: 'D', label: '后勤抢险救援车', children: [
    { value: 'D1', label: 'D1 自装卸式(器材/生活/供液)' }, { value: 'D2', label: 'D2 器材/供水' },
  ]},
];

export const fireEquipTypeOptions = [
  { value: 'A', label: '侦检器材', children: [
    { value: 'A1', label: 'A1 有毒气体检测仪' }, { value: 'A2', label: 'A2 可燃气体检测仪' }, { value: 'A3', label: 'A3 军事毒剂侦检仪' }, { value: 'A4', label: 'A4 水质分析仪' }, { value: 'A5', label: 'A5 电子气象仪' }, { value: 'A6', label: 'A6 红外热像仪' },
  ]},
  { value: 'B', label: '警戒器材', children: [
    { value: 'B1', label: 'B1 警戒标志杆' }, { value: 'B2', label: 'B2 锥形事故标志柱' }, { value: 'B3', label: 'B3 隔离警示带' }, { value: 'B4', label: 'B4 危险警示牌' },
  ]},
  { value: 'C', label: '灭火器材', children: [
    { value: 'C1', label: 'C1 手提式灭火器' }, { value: 'C2', label: 'C2 推车式灭火器' }, { value: 'C3', label: 'C3 灭火器箱' }, { value: 'C4', label: 'C4 A,B类比例混合器' }, { value: 'C5', label: 'C5 高倍数泡沫发生器' },
  ]},
  { value: 'D', label: '通信器材', children: [
    { value: 'D1', label: 'D1 对讲机' }, { value: 'D2', label: 'D2 手持扩音器' },
  ]},
  { value: 'E', label: '救生物资', children: [
    { value: 'E1', label: 'E1 救生衣' }, { value: 'E2', label: 'E2 救生圈' }, { value: 'E3', label: 'E3 救生绳' },
  ]},
  { value: 'F', label: '破拆器材', children: [
    { value: 'F1', label: 'F1 手动破拆工具' }, { value: 'F2', label: 'F2 液压破拆工具' },
  ]},
];

/* ---------------- Label Maps ---------------- */

export const vehicleTypeLabelMap: Record<string, string> = {};
vehicleTypeOptions.forEach((cat) => {
  vehicleTypeLabelMap[cat.value] = cat.label;
  cat.children?.forEach((child) => { vehicleTypeLabelMap[child.value] = child.label; });
});

export const fireEquipTypeLabelMap: Record<string, string> = {};
fireEquipTypeOptions.forEach((cat) => {
  fireEquipTypeLabelMap[cat.value] = cat.label;
  cat.children?.forEach((child) => { fireEquipTypeLabelMap[child.value] = child.label; });
});

/* ---------------- Helpers ---------------- */

export const makeId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
