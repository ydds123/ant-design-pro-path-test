// ============================================================
// Corp Equipment - Data layer: interfaces, factory functions, mock data
// Phase 1 foundation; all other Corp module files depend on this.
// ============================================================

// ===================== Core Interfaces =====================

/** 设备基础信息主表 (18 fields) */
export interface EquipmentBase {
  id: string;
  companyCode: string; // always 'shangyu' in mock
  regionId: string;
  equipName: string;
  equipCode: string;
  model?: string;
  tagNum: string;
  runningState: '1' | '2' | '3' | '4'; // 1停用 2在用 3维修中 4报废
  produceFactory?: string;
  deviceUsage?: string;
  factoryDate?: string; // yyyyMMdd
  factoryNum?: string;
  useDate: string;
  useLife: number;
  responsibleDepartment?: string;
  personChargeId: string;
  longitude: number;
  latitude: number;
  deviceCategory: '关键设备' | '特种设备';
  deviceType: string;
}

/** 关键设备通用补充 (12 fields, * = conditional) */
export interface KeyEquipmentExt {
  isOldEquipment: '0' | '1';
  oldEquipmentType?: '1' | '2' | '3';
  isSpecial: '0' | '1';
  registraDate?: string;
  registraCode?: string;
  cycle?: number;
  cycleUnit?: '1' | '2' | '3';
  lastInspectionDate?: string;
  speciaLmanagId?: string;
  isHazardousChemicals: '0' | '1';
  hazardousChemicals?: string[];
  hazardousNonchemicals?: string;
}

// ---- Device-type-specific extensions (key equipment) ----

export interface ReactorExt {
  reactorType: string;
  operationMode: string;
  deviceMaterial: string;
  pressureDesign: number;
  pressureMax: number;
  tempratureMin: number;
  tempratureMax: number;
  operationTemperature: number;
  volume: number;
}

export interface HeatExchangerExt {
  heatExchangeType: string;
  heatExchangeRunningWay: string;
  deviceMaterial: string;
  pressureDesign: number;
  pressureMax: number;
  tempratureMin: number;
  tempratureMax: number;
  operationTemperature: number;
}

export interface TowerExt {
  towerType: string;
  productionCell: string;
  towerPressureType: string;
  liquidLevel: number;
  liquidLevelUnit: string;
  deviceMaterial: string;
  pressureDesign: number;
  pressureMax: number;
  tempratureMin: number;
  tempratureMax: number;
  operationTemperature: number;
  volume: number;
}

export interface PumpExt {
  pumpType: string;
  partMaterial: string;
  conveyedMedium: string;
  flowRate: number;
  head: number;
  temperature: number;
  power: number;
  speed: number;
  ratedCurrent: number;
  sealingForm: string;
}

export interface CompressorExt {
  compressorType: string;
  material: string;
  compressedMedium: string;
  volumetriFlowRate: number;
  suctionPressure: number;
  exhaustPressure: number;
  suctionTemperature: number;
  exhaustTemperature: number;
  displacement: number;
  compressionLevel: string;
  power: number;
  speed: number;
  ratedCurrent: number;
  sealingForm: string;
}

// ---- Device-type-specific extensions (special equipment) ----

export interface BoilerExt {
  specType: string;
  designWorkPressure: number;
  licensingPressure: number;
  heatinMethod?: string;
  fuelType: string;
  smokeDustMethods?: string;
  deaerationMethod?: string;
}

export interface CraneExt {
  usageCertificateNumber?: string;
  ratedLiftingCapacity: number;
  ratedLiftingTorque?: number;
  liftHeight: number;
  liftSpeed: number;
}

export interface ElevatorExt {
  registrationCode?: string;
  ratedLoad: number;
  ratedSpeed: number;
  numberFloor: number;
  controlMode?: string;
  maintenanceUnit?: string;
}

export interface VehicleExt {
  motorVehicleType: string;
  vehiclePlateNumber?: string;
  ratedLoad: number;
  chassisNumber?: string;
  engineNumber?: string;
  topSpeed?: number;
}

export interface PressureVesselExt {
  isHazardousChemicals: '0' | '1';
  hazardousChemicals?: string[];
  hazardousNonchemicals?: string;
  containerType?: string;
  deviceMaterial?: string;
  designWorkPressure: number;
  workingPressure: number;
  designWorkTemperature: number;
  operationTemperature: number;
}

/** Union of all type-specific extensions */
export type DeviceTypeExt =
  | ReactorExt
  | HeatExchangerExt
  | TowerExt
  | PumpExt
  | CompressorExt
  | BoilerExt
  | CraneExt
  | ElevatorExt
  | VehicleExt
  | PressureVesselExt;

/** Full equipment record union */
export type EquipmentRecord = EquipmentBase & KeyEquipmentExt & Record<string, any>;

// ---- Sub-records ----

/** 检维修记录 */
export interface MaintenanceRecord {
  id: string;
  companyCode: string;
  equipId: string;
  equipName?: string;
  inspectMaintenanceTime: string;
  inspectMaintenancePersonId: string;
  personName?: string;
  remark?: string;
  inspectMaintenanceRecord?: string;
}

/** 特种设备定检记录 */
export interface SpecialInspectionRecord {
  id: string;
  companyCode: string;
  equipId: string;
  equipName?: string;
  inspectionDate: string;
  inspectorId: string;
  personName?: string;
  inspectionStatus: '0' | '1';
  remark?: string;
  inspectionReport: string;
  inspectionCertificate: string;
}

/** 安全装置 */
export interface SafetyDeviceRecord {
  id: string;
  companyCode: string;
  belDeviceId: string;
  belDeviceName?: string;
  equipName: string;
  equipCode: string;
  model?: string;
  tagNum?: string;
  runningState: string;
  produceFactory?: string;
  deviceUsage?: string;
  factoryDate?: string;
  factoryNum?: string;
  useDate: string;
  useLife: number;
  responsibleDepartment?: string;
  personChargeId: string;
  personName?: string;
  cycle: number;
  cycleUnit: string;
  lastInspectionDate: string;
  equipType: '安全阀' | '爆破片' | '安全仪表联锁';
  [key: string]: any;
}

/** 安全检验记录 */
export interface SafetyInspectionRecord {
  id: string;
  companyCode: string;
  inspectionDate: string;
  inspectorId: string;
  personName?: string;
  inspectionStatus: '0' | '1';
  remark?: string;
  inspectionReport: string;
  linkedDevices?: Array<{
    equipId: string;
    equipName: string;
    equipType: string;
  }>;
}

/** 人员 */
export interface Personnel {
  id: string;
  name: string;
  department: string;
  role: string;
}

/** Unified device record for merged equipment + safety-device list */
export type UnifiedDeviceRecord =
  | (EquipmentRecord & { recordType: 'equipment' })
  | (SafetyDeviceRecord & { recordType: 'safety-device' });

// ===================== Factory Functions =====================

/** Create a base equipment object with sensible defaults */
function baseEquipment(
  id: string,
  overrides: Partial<EquipmentBase> = {},
): EquipmentBase {
  const defaults: EquipmentBase = {
    id,
    companyCode: 'shangyu',
    regionId: '330682',
    equipName: '',
    equipCode: '',
    tagNum: '',
    runningState: '2',
    useDate: '2018-06-01',
    useLife: 15,
    personChargeId: 'p-person-001',
    longitude: 120.86,
    latitude: 30.03,
    deviceCategory: '关键设备',
    deviceType: '',
    model: undefined,
    produceFactory: undefined,
    deviceUsage: undefined,
    factoryDate: undefined,
    factoryNum: undefined,
    responsibleDepartment: undefined,
  };
  return { ...defaults, ...overrides };
}

/** Create key equipment extension */
function keyExt(opts: {
  isOld?: boolean;
  oldType?: '1' | '2' | '3';
  isSpecial?: boolean;
  isHaz?: boolean;
  hazChems?: string[];
  hazNonChems?: string;
  regDate?: string;
  regCode?: string;
  cycleDays?: number;
  lastInsp?: string;
  specialistId?: string;
}): KeyEquipmentExt {
  const result: KeyEquipmentExt = {
    isOldEquipment: opts.isOld ? '1' : '0',
    isSpecial: opts.isSpecial ? '1' : '0',
    isHazardousChemicals: opts.isHaz ? '1' : '0',
  };

  if (opts.isOld && opts.oldType) {
    result.oldEquipmentType = opts.oldType;
  }
  if (opts.isSpecial) {
    result.registraDate = opts.regDate ?? '2020-03-15';
    result.registraCode = opts.regCode ?? 'R2020-001';
    result.cycle = opts.cycleDays ?? 365;
    result.cycleUnit = '1';
    result.lastInspectionDate = opts.lastInsp ?? '2025-06-15';
    result.speciaLmanagId = opts.specialistId ?? 'p-person-001';
  }
  if (opts.isHaz) {
    result.hazardousChemicals = opts.hazChems ?? ['甲醇', '一氧化碳'];
  } else {
    result.hazardousNonchemicals = opts.hazNonChems ?? '无';
  }

  return result;
}

// ---- Key equipment type-specific factories ----

function reactorExt(overrides: Partial<ReactorExt> = {}): ReactorExt {
  return {
    reactorType: '釜式',
    operationMode: '间歇',
    deviceMaterial: '316L不锈钢',
    pressureDesign: 2.5,
    pressureMax: 1.8,
    tempratureMin: -10,
    tempratureMax: 280,
    operationTemperature: 220,
    volume: 50,
    ...overrides,
  };
}

function heatExchangerExt(overrides: Partial<HeatExchangerExt> = {}): HeatExchangerExt {
  return {
    heatExchangeType: '管壳式',
    heatExchangeRunningWay: '逆流',
    deviceMaterial: '碳钢',
    pressureDesign: 1.6,
    pressureMax: 1.2,
    tempratureMin: -5,
    tempratureMax: 200,
    operationTemperature: 150,
    ...overrides,
  };
}

function towerExt(overrides: Partial<TowerExt> = {}): TowerExt {
  return {
    towerType: '填料塔',
    productionCell: '甲醇精馏单元',
    towerPressureType: '常压',
    liquidLevel: 1.5,
    liquidLevelUnit: 'm',
    deviceMaterial: '304不锈钢',
    pressureDesign: 0.8,
    pressureMax: 0.5,
    tempratureMin: 0,
    tempratureMax: 180,
    operationTemperature: 120,
    volume: 80,
    ...overrides,
  };
}

function pumpExt(overrides: Partial<PumpExt> = {}): PumpExt {
  return {
    pumpType: '离心泵',
    partMaterial: '304不锈钢',
    conveyedMedium: '甲醇',
    flowRate: 50,
    head: 60,
    temperature: 40,
    power: 37,
    speed: 2950,
    ratedCurrent: 68,
    sealingForm: '机械密封',
    ...overrides,
  };
}

function compressorExt(overrides: Partial<CompressorExt> = {}): CompressorExt {
  return {
    compressorType: '离心式',
    material: '碳钢',
    compressedMedium: '合成气',
    volumetriFlowRate: 12000,
    suctionPressure: 0.1,
    exhaustPressure: 2.5,
    suctionTemperature: 35,
    exhaustTemperature: 120,
    displacement: 85,
    compressionLevel: '三级压缩',
    power: 1500,
    speed: 9800,
    ratedCurrent: 180,
    sealingForm: '干气密封',
    ...overrides,
  };
}

// ---- Special equipment type-specific factories ----

function boilerExt(overrides: Partial<BoilerExt> = {}): BoilerExt {
  return {
    specType: '蒸汽锅炉',
    designWorkPressure: 1.25,
    licensingPressure: 1.0,
    fuelType: '天然气',
    ...overrides,
  };
}

function craneExt(overrides: Partial<CraneExt> = {}): CraneExt {
  return {
    ratedLiftingCapacity: 10,
    liftHeight: 15,
    liftSpeed: 5,
    ...overrides,
  };
}

function elevatorExt(overrides: Partial<ElevatorExt> = {}): ElevatorExt {
  return {
    ratedLoad: 1600,
    ratedSpeed: 1.5,
    numberFloor: 6,
    ...overrides,
  };
}

function vehicleExt(overrides: Partial<VehicleExt> = {}): VehicleExt {
  return {
    motorVehicleType: '叉车',
    ratedLoad: 3000,
    ...overrides,
  };
}

function pressureVesselExt(overrides: Partial<PressureVesselExt> = {}): PressureVesselExt {
  return {
    isHazardousChemicals: '1',
    containerType: '立式储罐',
    deviceMaterial: '碳钢',
    designWorkPressure: 1.6,
    workingPressure: 1.2,
    designWorkTemperature: 80,
    operationTemperature: 55,
    ...overrides,
  };
}

// ===================== Mock Data =====================

/**
 * 20 key equipment records (4 per type x 5 types)
 * Covers all 8 combinations of isOldEquipment x isSpecial x isHazardousChemicals.
 */
const mockKeyEquipment: EquipmentRecord[] = [
  // ---- 反应器 (4) ----
  {
    ...baseEquipment('eq-reactor-001', {
      equipName: '甲醇合成反应器A', equipCode: 'R-101', tagNum: 'R-101',
      runningState: '2', produceFactory: '上海化工机械厂', deviceUsage: '甲醇合成',
      factoryDate: '20170520', useDate: '2018-01-15', useLife: 15,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '反应器',
      model: 'K-JS-5000',
    }),
    ...keyExt({ isOld: true, oldType: '3', isSpecial: false, isHaz: true, hazChems: ['甲醇', '一氧化碳', '氢气'] }),
    ...reactorExt({ volume: 50 }),
  },
  {
    ...baseEquipment('eq-reactor-002', {
      equipName: '甲醇合成反应器B', equipCode: 'R-102', tagNum: 'R-102',
      runningState: '2', produceFactory: '上海化工机械厂', deviceUsage: '甲醇合成',
      factoryDate: '20180610', useDate: '2019-03-01', useLife: 15,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '反应器',
    }),
    ...keyExt({ isOld: false, isSpecial: true, isHaz: true, hazChems: ['甲醇', '一氧化碳'], regDate: '2019-05-20', regCode: 'R2019-002', lastInsp: '2025-08-10' }),
    ...reactorExt({ pressureDesign: 3.0, pressureMax: 2.2, volume: 65 }),
  },
  {
    ...baseEquipment('eq-reactor-003', {
      equipName: '甲醇合成反应器C', equipCode: 'R-103', tagNum: 'R-103',
      runningState: '3', produceFactory: '大连化工机械厂', deviceUsage: '甲醇合成',
      factoryDate: '20150910', useDate: '2016-07-01', useLife: 12,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-003',
      deviceCategory: '关键设备', deviceType: '反应器', model: 'K-JS-3000',
    }),
    ...keyExt({ isOld: true, oldType: '1', isSpecial: true, isHaz: false, hazNonChems: '无', regDate: '2016-08-10', regCode: 'R2016-003', lastInsp: '2024-12-20' }),
    ...reactorExt({ operationMode: '连续', deviceMaterial: '304不锈钢', volume: 35 }),
  },
  {
    ...baseEquipment('eq-reactor-004', {
      equipName: '甲醇合成反应器D', equipCode: 'R-104', tagNum: 'R-104',
      runningState: '1', produceFactory: '上海化工机械厂', deviceUsage: '备用',
      factoryDate: '20120315', useDate: '2013-05-01', useLife: 20,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '反应器',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...reactorExt({ reactorType: '管式', pressureDesign: 1.6, pressureMax: 1.0, tempratureMax: 200, operationTemperature: 160, volume: 20 }),
  },

  // ---- 换热器 (4) ----
  {
    ...baseEquipment('eq-he-001', {
      equipName: '一级冷凝器', equipCode: 'E-101', tagNum: 'E-101',
      runningState: '2', produceFactory: '天津换热器厂', deviceUsage: '甲醇冷凝',
      factoryDate: '20180620', useDate: '2019-01-10', useLife: 10,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '换热器',
    }),
    ...keyExt({ isOld: true, oldType: '2', isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...heatExchangerExt(),
  },
  {
    ...baseEquipment('eq-he-002', {
      equipName: '二级冷凝器', equipCode: 'E-102', tagNum: 'E-102',
      runningState: '2', produceFactory: '天津换热器厂', deviceUsage: '甲醇冷凝',
      factoryDate: '20190905', useDate: '2020-04-01', useLife: 10,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '换热器',
    }),
    ...keyExt({ isOld: false, isSpecial: true, isHaz: false, hazNonChems: '无', regDate: '2020-05-15', regCode: 'R2020-004', lastInsp: '2025-05-20' }),
    ...heatExchangerExt({ pressureDesign: 2.0, pressureMax: 1.5, operationTemperature: 80 }),
  },
  {
    ...baseEquipment('eq-he-003', {
      equipName: '塔顶冷凝器', equipCode: 'E-103', tagNum: 'E-103',
      runningState: '2', produceFactory: '天津换热器厂', deviceUsage: '塔顶冷凝',
      factoryDate: '20171110', useDate: '2018-06-15', useLife: 10,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-003',
      deviceCategory: '关键设备', deviceType: '换热器',
    }),
    ...keyExt({ isOld: true, oldType: '1', isSpecial: true, isHaz: true, hazChems: ['甲醇'], regDate: '2018-08-20', regCode: 'R2018-005', lastInsp: '2025-03-10' }),
    ...heatExchangerExt({ heatExchangeType: '浮头式', deviceMaterial: '304不锈钢', pressureDesign: 2.5, pressureMax: 2.0, operationTemperature: 100 }),
  },
  {
    ...baseEquipment('eq-he-004', {
      equipName: '再沸器', equipCode: 'E-104', tagNum: 'E-104',
      runningState: '3', produceFactory: '江苏换热器厂', deviceUsage: '精馏再沸',
      factoryDate: '20160410', useDate: '2017-02-01', useLife: 8,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-004',
      deviceCategory: '关键设备', deviceType: '换热器',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: true, hazChems: ['甲醇', '二甲醚'] }),
    ...heatExchangerExt({ heatExchangeType: 'U形管式', heatExchangeRunningWay: '沸腾', deviceMaterial: '碳钢', pressureDesign: 1.0, pressureMax: 0.8, operationTemperature: 130 }),
  },

  // ---- 塔类 (4) ----
  {
    ...baseEquipment('eq-tower-001', {
      equipName: '甲醇精馏塔', equipCode: 'T-101', tagNum: 'T-101',
      runningState: '2', produceFactory: '沈阳塔器厂', deviceUsage: '甲醇精馏',
      factoryDate: '20180515', useDate: '2019-01-20', useLife: 20,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '塔类',
    }),
    ...keyExt({ isOld: true, oldType: '2', isSpecial: false, isHaz: true, hazChems: ['甲醇', '乙醇'] }),
    ...towerExt({ productionCell: '甲醇精馏单元' }),
  },
  {
    ...baseEquipment('eq-tower-002', {
      equipName: '甲醇回收塔', equipCode: 'T-102', tagNum: 'T-102',
      runningState: '2', produceFactory: '沈阳塔器厂', deviceUsage: '甲醇回收',
      factoryDate: '20190820', useDate: '2020-05-01', useLife: 20,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '塔类',
    }),
    ...keyExt({ isOld: false, isSpecial: true, isHaz: true, hazChems: ['甲醇', '水'], regDate: '2020-06-15', regCode: 'R2020-006', lastInsp: '2025-07-15' }),
    ...towerExt({ towerType: '筛板塔', productionCell: '甲醇回收单元', volume: 60 }),
  },
  {
    ...baseEquipment('eq-tower-003', {
      equipName: '脱轻塔', equipCode: 'T-103', tagNum: 'T-103',
      runningState: '4', produceFactory: '沈阳塔器厂', deviceUsage: '轻组分脱除',
      factoryDate: '20140910', useDate: '2015-03-15', useLife: 10,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-003',
      deviceCategory: '关键设备', deviceType: '塔类', model: 'TQ-2000',
    }),
    ...keyExt({ isOld: true, oldType: '3', isSpecial: true, isHaz: false, hazNonChems: '无', regDate: '2015-05-10', regCode: 'R2015-007', lastInsp: '2023-11-20' }),
    ...towerExt({ towerType: '浮阀塔', productionCell: '脱轻单元', liquidLevel: 1.2, volume: 45 }),
  },
  {
    ...baseEquipment('eq-tower-004', {
      equipName: '汽提塔', equipCode: 'T-104', tagNum: 'T-104',
      runningState: '2', produceFactory: '山东塔器厂', deviceUsage: '废水汽提',
      factoryDate: '20200310', useDate: '2020-10-01', useLife: 15,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-004',
      deviceCategory: '关键设备', deviceType: '塔类',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '废水（无危险化学品）' }),
    ...towerExt({ towerType: '填料塔', towerPressureType: '负压', productionCell: '废水处理单元', liquidLevel: 0.8, volume: 30 }),
  },

  // ---- 高危机泵 (4) ----
  {
    ...baseEquipment('eq-pump-001', {
      equipName: '甲醇进料泵A', equipCode: 'P-101A', tagNum: 'P-101A',
      runningState: '2', produceFactory: '沈阳水泵厂', deviceUsage: '甲醇进料',
      factoryDate: '20180320', useDate: '2018-09-01', useLife: 8,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '高危机泵',
    }),
    ...keyExt({ isOld: true, oldType: '3', isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...pumpExt({ conveyedMedium: '甲醇', flowRate: 50, power: 37 }),
  },
  {
    ...baseEquipment('eq-pump-002', {
      equipName: '甲醇进料泵B', equipCode: 'P-101B', tagNum: 'P-101B',
      runningState: '2', produceFactory: '沈阳水泵厂', deviceUsage: '甲醇进料',
      factoryDate: '20200515', useDate: '2020-11-01', useLife: 8,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '高危机泵',
    }),
    ...keyExt({ isOld: false, isSpecial: true, isHaz: false, hazNonChems: '无', regDate: '2020-12-10', regCode: 'R2020-008', lastInsp: '2025-04-20' }),
    ...pumpExt({ pumpType: '屏蔽泵', conveyedMedium: '甲醇', flowRate: 40, power: 30, sealingForm: '无密封（屏蔽）' }),
  },
  {
    ...baseEquipment('eq-pump-003', {
      equipName: '回流泵', equipCode: 'P-201', tagNum: 'P-201',
      runningState: '2', produceFactory: '大连耐酸泵厂', deviceUsage: '塔顶回流',
      factoryDate: '20171105', useDate: '2018-04-15', useLife: 8,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-003',
      deviceCategory: '关键设备', deviceType: '高危机泵',
    }),
    ...keyExt({ isOld: true, oldType: '1', isSpecial: true, isHaz: true, hazChems: ['甲醇', '二甲醚'], regDate: '2018-06-20', regCode: 'R2018-009', lastInsp: '2025-02-28' }),
    ...pumpExt({ pumpType: '离心泵', partMaterial: '316L不锈钢', conveyedMedium: '回流液', flowRate: 30, head: 45, power: 22, speed: 2900, ratedCurrent: 42, sealingForm: '双端面机械密封' }),
  },
  {
    ...baseEquipment('eq-pump-004', {
      equipName: '釜液泵', equipCode: 'P-202', tagNum: 'P-202',
      runningState: '3', produceFactory: '大连耐酸泵厂', deviceUsage: '塔底出料',
      factoryDate: '20210310', useDate: '2021-08-01', useLife: 8,
      responsibleDepartment: '精馏车间', personChargeId: 'p-person-004',
      deviceCategory: '关键设备', deviceType: '高危机泵',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: true, hazChems: ['甲醇', '重质组分'] }),
    ...pumpExt({ pumpType: '磁力泵', partMaterial: '304不锈钢', conveyedMedium: '釜液', flowRate: 20, head: 35, temperature: 120, power: 15, speed: 2900, ratedCurrent: 28, sealingForm: '磁力驱动' }),
  },

  // ---- 压缩机 (4) ----
  {
    ...baseEquipment('eq-comp-001', {
      equipName: '合成气压缩机', equipCode: 'C-101', tagNum: 'C-101',
      runningState: '2', produceFactory: '沈阳鼓风机厂', deviceUsage: '合成气压缩',
      factoryDate: '20180410', useDate: '2018-12-01', useLife: 20,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
      deviceCategory: '关键设备', deviceType: '压缩机',
    }),
    ...keyExt({ isOld: true, oldType: '2', isSpecial: false, isHaz: true, hazChems: ['一氧化碳', '氢气', '甲烷'] }),
    ...compressorExt(),
  },
  {
    ...baseEquipment('eq-comp-002', {
      equipName: '循环气压缩机', equipCode: 'C-102', tagNum: 'C-102',
      runningState: '2', produceFactory: '沈阳鼓风机厂', deviceUsage: '循环气加压',
      factoryDate: '20200120', useDate: '2020-07-01', useLife: 20,
      responsibleDepartment: '合成车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '压缩机',
    }),
    ...keyExt({ isOld: false, isSpecial: true, isHaz: true, hazChems: ['氢气', '甲烷', '一氧化碳'], regDate: '2020-08-15', regCode: 'R2020-010', lastInsp: '2025-09-10' }),
    ...compressorExt({ compressorType: '往复式', suctionPressure: 0.5, exhaustPressure: 3.0, compressionLevel: '二级压缩', speed: 375, power: 800, ratedCurrent: 120 }),
  },
  {
    ...baseEquipment('eq-comp-003', {
      equipName: '空气压缩机', equipCode: 'C-201', tagNum: 'C-201',
      runningState: '3', produceFactory: '无锡压缩机厂', deviceUsage: '仪表空气',
      factoryDate: '20160520', useDate: '2017-01-15', useLife: 15,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-003',
      deviceCategory: '关键设备', deviceType: '压缩机',
    }),
    ...keyExt({ isOld: true, oldType: '1', isSpecial: true, isHaz: false, hazNonChems: '压缩空气（无危险化学品）', regDate: '2017-03-10', regCode: 'R2017-011', lastInsp: '2024-12-15' }),
    ...compressorExt({ compressorType: '螺杆式', material: '铸铁', compressedMedium: '空气', volumetriFlowRate: 6000, suctionPressure: 0.1, exhaustPressure: 0.8, suctionTemperature: 30, exhaustTemperature: 85, displacement: 40, compressionLevel: '单级', power: 250, speed: 1480, ratedCurrent: 450, sealingForm: '迷宫密封' }),
  },
  {
    ...baseEquipment('eq-comp-004', {
      equipName: '氮气压缩机', equipCode: 'C-202', tagNum: 'C-202',
      runningState: '4', produceFactory: '无锡压缩机厂', deviceUsage: '氮气增压',
      factoryDate: '20130310', useDate: '2014-06-01', useLife: 12,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-002',
      deviceCategory: '关键设备', deviceType: '压缩机',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...compressorExt({ compressorType: '往复式', compressedMedium: '氮气', volumetriFlowRate: 3000, suctionPressure: 0.05, exhaustPressure: 1.0, suctionTemperature: 25, exhaustTemperature: 95, displacement: 20, compressionLevel: '二级压缩', power: 132, speed: 500, ratedCurrent: 240, sealingForm: '填料密封' }),
  },
];

/**
 * 12 special equipment records (2-3 per type x 5 types)
 * Covers all 4 runningState values.
 */
export const mockSpecialEquipments: EquipmentRecord[] = [
  // ---- 锅炉 (3) ----
  {
    ...baseEquipment('te-boiler-001', {
      equipName: '燃气蒸汽锅炉1#', equipCode: 'B-001', tagNum: 'B-001',
      runningState: '2', produceFactory: '杭州锅炉厂', deviceUsage: '工艺蒸汽',
      factoryDate: '20180510', useDate: '2018-12-01', useLife: 15,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-002',
      deviceCategory: '特种设备', deviceType: '锅炉',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...boilerExt({ specType: 'WNS10-1.25-Q', designWorkPressure: 1.25, licensingPressure: 1.0 }),
  },
  {
    ...baseEquipment('te-boiler-002', {
      equipName: '燃气蒸汽锅炉2#', equipCode: 'B-002', tagNum: 'B-002',
      runningState: '2', produceFactory: '杭州锅炉厂', deviceUsage: '采暖蒸汽',
      factoryDate: '20200415', useDate: '2020-10-01', useLife: 15,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-002',
      deviceCategory: '特种设备', deviceType: '锅炉',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...boilerExt({ specType: 'WNS6-1.25-Q', designWorkPressure: 1.25, licensingPressure: 1.0, heatinMethod: '自动燃烧机' }),
  },
  {
    ...baseEquipment('te-boiler-003', {
      equipName: '导热油炉', equipCode: 'B-003', tagNum: 'B-003',
      runningState: '3', produceFactory: '常州锅炉厂', deviceUsage: '导热油加热',
      factoryDate: '20161020', useDate: '2017-05-01', useLife: 12,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-003',
      deviceCategory: '特种设备', deviceType: '锅炉',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '导热油' }),
    ...boilerExt({ specType: 'YLW-3500-M', designWorkPressure: 0.8, licensingPressure: 0.6, fuelType: '煤炭', heatinMethod: '链条炉排' }),
  },

  // ---- 起重机械 (2) ----
  {
    ...baseEquipment('te-crane-001', {
      equipName: '双梁桥式起重机', equipCode: 'CR-001', tagNum: 'CR-001',
      runningState: '2', produceFactory: '河南卫华起重', deviceUsage: '设备吊装',
      factoryDate: '20190910', useDate: '2020-03-01', useLife: 20,
      responsibleDepartment: '维修车间', personChargeId: 'p-person-003',
      deviceCategory: '特种设备', deviceType: '起重机械',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...craneExt({ usageCertificateNumber: '起浙A0001', ratedLiftingCapacity: 20, ratedLiftingTorque: 50, liftHeight: 18, liftSpeed: 4.5 }),
  },
  {
    ...baseEquipment('te-crane-002', {
      equipName: '电动葫芦', equipCode: 'CR-002', tagNum: 'CR-002',
      runningState: '4', produceFactory: '浙江起重机械厂', deviceUsage: '物料吊装',
      factoryDate: '20120715', useDate: '2013-01-10', useLife: 12,
      responsibleDepartment: '维修车间', personChargeId: 'p-person-004',
      deviceCategory: '特种设备', deviceType: '起重机械',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...craneExt({ ratedLiftingCapacity: 5, liftHeight: 12, liftSpeed: 3 }),
  },

  // ---- 电梯 (3) ----
  {
    ...baseEquipment('te-elev-001', {
      equipName: '办公区客梯', equipCode: 'EL-001', tagNum: 'EL-001',
      runningState: '2', produceFactory: '上海三菱电梯', deviceUsage: '载客',
      factoryDate: '20190520', useDate: '2019-11-01', useLife: 15,
      responsibleDepartment: '办公室', personChargeId: 'p-person-005',
      deviceCategory: '特种设备', deviceType: '电梯',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...elevatorExt({ registrationCode: '梯浙A0001', ratedLoad: 1600, ratedSpeed: 1.5, numberFloor: 6, controlMode: '集选控制', maintenanceUnit: '上海三菱电梯绍兴分公司' }),
  },
  {
    ...baseEquipment('te-elev-002', {
      equipName: '车间货梯', equipCode: 'EL-002', tagNum: 'EL-002',
      runningState: '2', produceFactory: '苏州迅达电梯', deviceUsage: '载货',
      factoryDate: '20200510', useDate: '2020-09-01', useLife: 15,
      responsibleDepartment: '维修车间', personChargeId: 'p-person-003',
      deviceCategory: '特种设备', deviceType: '电梯',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...elevatorExt({ registrationCode: '梯浙A0002', ratedLoad: 3000, ratedSpeed: 0.5, numberFloor: 3, controlMode: '按钮控制', maintenanceUnit: '苏州迅达电梯杭州分公司' }),
  },
  {
    ...baseEquipment('te-elev-003', {
      equipName: '中控楼客梯', equipCode: 'EL-003', tagNum: 'EL-003',
      runningState: '1', produceFactory: '上海三菱电梯', deviceUsage: '载客',
      factoryDate: '20150410', useDate: '2015-10-01', useLife: 15,
      responsibleDepartment: '办公室', personChargeId: 'p-person-005',
      deviceCategory: '特种设备', deviceType: '电梯',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...elevatorExt({ registrationCode: '梯浙A0003', ratedLoad: 1000, ratedSpeed: 1.0, numberFloor: 4, controlMode: '按钮控制', maintenanceUnit: '上海三菱电梯绍兴分公司' }),
  },

  // ---- 场内机动车辆 (2) ----
  {
    ...baseEquipment('te-vehicle-001', {
      equipName: '3吨内燃叉车', equipCode: 'FL-001', tagNum: 'FL-001',
      runningState: '2', produceFactory: '安徽合力叉车', deviceUsage: '物料搬运',
      factoryDate: '20191101', useDate: '2020-02-01', useLife: 8,
      responsibleDepartment: '仓储部', personChargeId: 'p-person-003',
      deviceCategory: '特种设备', deviceType: '场内机动车辆',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...vehicleExt({ motorVehicleType: '内燃平衡重式叉车', vehiclePlateNumber: '场内浙A0001', ratedLoad: 3000, chassisNumber: 'LKAC123456', engineNumber: 'E2020-001', topSpeed: 18 }),
  },
  {
    ...baseEquipment('te-vehicle-002', {
      equipName: '5吨内燃叉车', equipCode: 'FL-002', tagNum: 'FL-002',
      runningState: '3', produceFactory: '安徽合力叉车', deviceUsage: '物料搬运',
      factoryDate: '20210615', useDate: '2021-10-01', useLife: 8,
      responsibleDepartment: '仓储部', personChargeId: 'p-person-004',
      deviceCategory: '特种设备', deviceType: '场内机动车辆',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...vehicleExt({ motorVehicleType: '内燃平衡重式叉车', vehiclePlateNumber: '场内浙A0002', ratedLoad: 5000, topSpeed: 16 }),
  },

  // ---- 压力容器 (2) ----
  {
    ...baseEquipment('te-pv-001', {
      equipName: '甲醇中间储罐', equipCode: 'V-101', tagNum: 'V-101',
      runningState: '2', produceFactory: '浙江金盾压力容器', deviceUsage: '甲醇储存',
      factoryDate: '20180710', useDate: '2019-01-10', useLife: 20,
      responsibleDepartment: '仓储部', personChargeId: 'p-person-001',
      deviceCategory: '特种设备', deviceType: '压力容器',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...pressureVesselExt({ isHazardousChemicals: '1', hazardousChemicals: ['甲醇'], containerType: '立式储罐', designWorkPressure: 0.8, workingPressure: 0.5, designWorkTemperature: 60, operationTemperature: 35 }),
  },
  {
    ...baseEquipment('te-pv-002', {
      equipName: '氮气缓冲罐', equipCode: 'V-201', tagNum: 'V-201',
      runningState: '2', produceFactory: '杭州容泰压力容器', deviceUsage: '氮气缓冲',
      factoryDate: '20200320', useDate: '2020-09-01', useLife: 20,
      responsibleDepartment: '公用车间', personChargeId: 'p-person-002',
      deviceCategory: '特种设备', deviceType: '压力容器',
    }),
    ...keyExt({ isOld: false, isSpecial: false, isHaz: false, hazNonChems: '无' }),
    ...pressureVesselExt({ isHazardousChemicals: '0', hazardousNonchemicals: '氮气', containerType: '卧式储罐', deviceMaterial: '碳钢', designWorkPressure: 1.2, workingPressure: 0.9, designWorkTemperature: 50, operationTemperature: 35 }),
  },
];

export const mockEquipment: EquipmentRecord[] = [
  ...mockKeyEquipment,
  ...mockSpecialEquipments,
];

/**
 * 8 maintenance records.
 * Distributed across 6 key equipment; of the 4 primary equipment,
 * 2 have records (eq-reactor-001, eq-tower-001) and 2 have 0 records.
 */
export const mockMaintenanceRecords: MaintenanceRecord[] = [
  {
    id: 'mt-001', companyCode: 'shangyu', equipId: 'eq-reactor-001',
    equipName: '甲醇合成反应器A', inspectMaintenanceTime: '2025-11-15 09:00',
    inspectMaintenancePersonId: 'p-person-003', personName: '王强',
    remark: '更换催化剂', inspectMaintenanceRecord: '更换催化剂约5吨，检查内衬完好，封头垫片更换。',
  },
  {
    id: 'mt-002', companyCode: 'shangyu', equipId: 'eq-reactor-001',
    equipName: '甲醇合成反应器A', inspectMaintenanceTime: '2025-08-20 14:00',
    inspectMaintenancePersonId: 'p-person-003', personName: '王强',
    remark: '安全阀校验', inspectMaintenanceRecord: '对反应器顶部安全阀进行离线校验，整定压力2.75MPa，合格。',
  },
  {
    id: 'mt-003', companyCode: 'shangyu', equipId: 'eq-reactor-001',
    equipName: '甲醇合成反应器A', inspectMaintenanceTime: '2025-05-10 10:30',
    inspectMaintenancePersonId: 'p-person-004', personName: '赵刚',
    remark: '定期巡检',
  },
  {
    id: 'mt-004', companyCode: 'shangyu', equipId: 'eq-tower-001',
    equipName: '甲醇精馏塔', inspectMaintenanceTime: '2025-12-05 08:00',
    inspectMaintenancePersonId: 'p-person-003', personName: '王强',
    remark: '塔盘清洗', inspectMaintenanceRecord: '对全塔40层浮阀塔盘进行清洗，清理聚合物结垢，更换损坏浮阀12个。',
  },
  {
    id: 'mt-005', companyCode: 'shangyu', equipId: 'eq-tower-001',
    equipName: '甲醇精馏塔', inspectMaintenanceTime: '2025-09-18 13:00',
    inspectMaintenancePersonId: 'p-person-003', personName: '王强',
    remark: '液位计维修', inspectMaintenanceRecord: '更换塔底磁翻板液位计，量程0-2m。',
  },
  {
    id: 'mt-006', companyCode: 'shangyu', equipId: 'eq-tower-001',
    equipName: '甲醇精馏塔', inspectMaintenanceTime: '2025-07-02 09:30',
    inspectMaintenancePersonId: 'p-person-004', personName: '赵刚',
    remark: '保温层修复', inspectMaintenanceRecord: '对塔体北侧保温层破损处进行修复，更换岩棉保温材料约3m²。',
  },
  {
    id: 'mt-007', companyCode: 'shangyu', equipId: 'eq-tower-001',
    equipName: '甲醇精馏塔', inspectMaintenanceTime: '2025-04-15 11:00',
    inspectMaintenancePersonId: 'p-person-004', personName: '赵刚',
    remark: '法兰紧固',
  },
  {
    id: 'mt-008', companyCode: 'shangyu', equipId: 'eq-pump-003',
    equipName: '回流泵', inspectMaintenanceTime: '2025-10-22 15:00',
    inspectMaintenancePersonId: 'p-person-004', personName: '赵刚',
    remark: '机封更换', inspectMaintenanceRecord: '更换双端面机械密封，检查轴承磨损情况，加注润滑脂。',
  },
];

/**
 * 6 special inspection records (4 normal + 2 abnormal).
 * Equipment that have isSpecial: '1' in keyExt.
 */
export const mockSpecialInspectionRecords: SpecialInspectionRecord[] = [
  {
    id: 'si-001', companyCode: 'shangyu', equipId: 'eq-reactor-002',
    equipName: '甲醇合成反应器B', inspectionDate: '2025-08-10',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '0',
    inspectionReport: 'R-102-20250810-定期检验报告.pdf',
    inspectionCertificate: 'R-102-20250810-检验合格证.pdf',
    remark: '年度定期检验，各项指标合格',
  },
  {
    id: 'si-002', companyCode: 'shangyu', equipId: 'eq-reactor-003',
    equipName: '甲醇合成反应器C', inspectionDate: '2024-12-20',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '0',
    inspectionReport: 'R-103-20241220-定期检验报告.pdf',
    inspectionCertificate: 'R-103-20241220-检验合格证.pdf',
  },
  {
    id: 'si-003', companyCode: 'shangyu', equipId: 'eq-he-003',
    equipName: '塔顶冷凝器', inspectionDate: '2025-03-10',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '0',
    inspectionReport: 'E-103-20250310-定期检验报告.pdf',
    inspectionCertificate: 'E-103-20250310-检验合格证.pdf',
    remark: '壁厚检测合格，无腐蚀减薄',
  },
  {
    id: 'si-004', companyCode: 'shangyu', equipId: 'eq-tower-003',
    equipName: '脱轻塔', inspectionDate: '2023-11-20',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '0',
    inspectionReport: 'T-103-20231120-定期检验报告.pdf',
    inspectionCertificate: 'T-103-20231120-检验合格证.pdf',
  },
  {
    id: 'si-005', companyCode: 'shangyu', equipId: 'eq-pump-002',
    equipName: '甲醇进料泵B', inspectionDate: '2025-04-20',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '1',
    inspectionReport: 'P-101B-20250420-定期检验报告.pdf',
    inspectionCertificate: 'P-101B-20250420-检验合格证.pdf',
    remark: '机械密封处有微量泄漏，需安排维修',
  },
  {
    id: 'si-006', companyCode: 'shangyu', equipId: 'eq-comp-003',
    equipName: '空气压缩机', inspectionDate: '2024-12-15',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '1',
    inspectionReport: 'C-201-20241215-定期检验报告.pdf',
    inspectionCertificate: 'C-201-20241215-检验合格证.pdf',
    remark: '二级排气温度偏高（135℃），建议检查冷却系统',
  },
];

/**
 * 12 safety device records (5 valves + 4 rupture discs + 3 interlocks).
 * belDeviceId points to key equipment records.
 */
export const mockSafetyDevices: SafetyDeviceRecord[] = [
  // ---- 安全阀 (5) ----
  {
    id: 'sd-001', companyCode: 'shangyu', belDeviceId: 'eq-reactor-001',
    belDeviceName: '甲醇合成反应器A', equipName: '反应器顶部安全阀',
    equipCode: 'SV-101', tagNum: 'SV-101', model: 'A42Y-25C',
    runningState: '2', produceFactory: '上海阀门厂', deviceUsage: '超压保护',
    factoryDate: '20180520', useDate: '2019-01-15', useLife: 6,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
    personName: '张伟', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-08-15',
    equipType: '安全阀',
  },
  {
    id: 'sd-002', companyCode: 'shangyu', belDeviceId: 'eq-reactor-002',
    belDeviceName: '甲醇合成反应器B', equipName: '反应器顶部安全阀',
    equipCode: 'SV-102', tagNum: 'SV-102', model: 'A42Y-40C',
    runningState: '2', produceFactory: '上海阀门厂', deviceUsage: '超压保护',
    factoryDate: '20190610', useDate: '2020-03-01', useLife: 6,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
    personName: '张伟', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-06-20',
    equipType: '安全阀',
  },
  {
    id: 'sd-003', companyCode: 'shangyu', belDeviceId: 'eq-he-001',
    belDeviceName: '一级冷凝器', equipName: '冷凝器安全阀',
    equipCode: 'SV-201', tagNum: 'SV-201', model: 'A28H-16C',
    runningState: '2', produceFactory: '永嘉阀门厂', deviceUsage: '超压保护',
    factoryDate: '20190620', useDate: '2020-01-10', useLife: 6,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
    personName: '张伟', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-04-10',
    equipType: '安全阀',
  },
  {
    id: 'sd-004', companyCode: 'shangyu', belDeviceId: 'eq-tower-001',
    belDeviceName: '甲醇精馏塔', equipName: '精馏塔安全阀',
    equipCode: 'SV-301', tagNum: 'SV-301', model: 'A42Y-16C',
    runningState: '2', produceFactory: '上海阀门厂', deviceUsage: '超压保护',
    factoryDate: '20200515', useDate: '2020-08-20', useLife: 6,
    responsibleDepartment: '精馏车间', personChargeId: 'p-person-002',
    personName: '李明', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-03-25',
    equipType: '安全阀',
  },
  {
    id: 'sd-005', companyCode: 'shangyu', belDeviceId: 'eq-pump-001',
    belDeviceName: '甲醇进料泵A', equipName: '泵出口安全阀',
    equipCode: 'SV-401', tagNum: 'SV-401', model: 'A21H-25C',
    runningState: '3', produceFactory: '永嘉阀门厂', deviceUsage: '超压保护',
    factoryDate: '20180320', useDate: '2018-09-01', useLife: 4,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-003',
    personName: '王强', cycle: 365, cycleUnit: '1', lastInspectionDate: '2024-11-30',
    equipType: '安全阀',
  },

  // ---- 爆破片 (4) ----
  {
    id: 'sd-006', companyCode: 'shangyu', belDeviceId: 'eq-reactor-003',
    belDeviceName: '甲醇合成反应器C', equipName: '反应器爆破片装置',
    equipCode: 'BD-101', tagNum: 'BD-101', model: 'YF-100-2.5',
    runningState: '2', produceFactory: '大连理工安全装备', deviceUsage: '超压泄放',
    factoryDate: '20160910', useDate: '2017-07-01', useLife: 3,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-003',
    personName: '王强', cycle: 1095, cycleUnit: '1', lastInspectionDate: '2025-01-15',
    equipType: '爆破片',
  },
  {
    id: 'sd-007', companyCode: 'shangyu', belDeviceId: 'eq-he-002',
    belDeviceName: '二级冷凝器', equipName: '冷凝器爆破片',
    equipCode: 'BD-201', tagNum: 'BD-201', model: 'YF-80-2.0',
    runningState: '2', produceFactory: '大连理工安全装备', deviceUsage: '超压泄放',
    factoryDate: '20200905', useDate: '2020-11-01', useLife: 3,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-002',
    personName: '李明', cycle: 1095, cycleUnit: '1', lastInspectionDate: '2025-02-20',
    equipType: '爆破片',
  },
  {
    id: 'sd-008', companyCode: 'shangyu', belDeviceId: 'eq-tower-002',
    belDeviceName: '甲醇回收塔', equipName: '回收塔爆破片',
    equipCode: 'BD-301', tagNum: 'BD-301', model: 'YF-150-1.0',
    runningState: '2', produceFactory: '大连理工安全装备', deviceUsage: '超压泄放',
    factoryDate: '20200820', useDate: '2020-12-01', useLife: 3,
    responsibleDepartment: '精馏车间', personChargeId: 'p-person-002',
    personName: '李明', cycle: 1095, cycleUnit: '1', lastInspectionDate: '2025-06-10',
    equipType: '爆破片',
  },
  {
    id: 'sd-009', companyCode: 'shangyu', belDeviceId: 'eq-pump-002',
    belDeviceName: '甲醇进料泵B', equipName: '进料泵爆破片',
    equipCode: 'BD-401', tagNum: 'BD-401', model: 'YF-50-3.0',
    runningState: '2', produceFactory: '大连理工安全装备', deviceUsage: '超压泄放',
    factoryDate: '20210515', useDate: '2021-08-01', useLife: 3,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-004',
    personName: '赵刚', cycle: 1095, cycleUnit: '1', lastInspectionDate: '2025-04-20',
    equipType: '爆破片',
  },

  // ---- 安全仪表联锁 (3) ----
  {
    id: 'sd-010', companyCode: 'shangyu', belDeviceId: 'eq-tower-003',
    belDeviceName: '脱轻塔', equipName: '塔釜液位联锁系统',
    equipCode: 'SIS-301', tagNum: 'SIS-301',
    runningState: '4', produceFactory: '浙江中控', deviceUsage: '液位联锁保护',
    factoryDate: '20140910', useDate: '2015-03-15', useLife: 10,
    responsibleDepartment: '精馏车间', personChargeId: 'p-person-003',
    personName: '王强', cycle: 365, cycleUnit: '1', lastInspectionDate: '2023-11-20',
    equipType: '安全仪表联锁',
  },
  {
    id: 'sd-011', companyCode: 'shangyu', belDeviceId: 'eq-pump-003',
    belDeviceName: '回流泵', equipName: '泵出口压力联锁',
    equipCode: 'SIS-401', tagNum: 'SIS-401',
    runningState: '2', produceFactory: '浙江中控', deviceUsage: '压力联锁保护',
    factoryDate: '20171105', useDate: '2018-04-15', useLife: 8,
    responsibleDepartment: '精馏车间', personChargeId: 'p-person-003',
    personName: '王强', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-02-28',
    equipType: '安全仪表联锁',
  },
  {
    id: 'sd-012', companyCode: 'shangyu', belDeviceId: 'eq-comp-001',
    belDeviceName: '合成气压缩机', equipName: '压缩机振动联锁',
    equipCode: 'SIS-501', tagNum: 'SIS-501',
    runningState: '2', produceFactory: '浙江中控', deviceUsage: '振动联锁保护',
    factoryDate: '20180410', useDate: '2018-12-01', useLife: 8,
    responsibleDepartment: '合成车间', personChargeId: 'p-person-001',
    personName: '张伟', cycle: 365, cycleUnit: '1', lastInspectionDate: '2025-07-15',
    equipType: '安全仪表联锁',
  },
];

/**
 * 6 safety inspection records:
 * 3 single-device, 2 multi-device, 1 empty (no linked devices).
 */
export const mockSafetyInspections: SafetyInspectionRecord[] = [
  {
    id: 'sa-001', companyCode: 'shangyu', inspectionDate: '2025-11-20',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '0',
    inspectionReport: 'SI-20251120-反应器区安全检验.pdf',
    linkedDevices: [
      { equipId: 'sd-001', equipName: '反应器顶部安全阀', equipType: '安全阀' },
    ],
    remark: '反应器区安全装置检验合格',
  },
  {
    id: 'sa-002', companyCode: 'shangyu', inspectionDate: '2025-10-15',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '0',
    inspectionReport: 'SI-20251015-精馏塔区安全检验.pdf',
    linkedDevices: [
      { equipId: 'sd-004', equipName: '精馏塔安全阀', equipType: '安全阀' },
      { equipId: 'sd-008', equipName: '回收塔爆破片', equipType: '爆破片' },
    ],
    remark: '精馏塔安全阀、爆破片均工作正常',
  },
  {
    id: 'sa-003', companyCode: 'shangyu', inspectionDate: '2025-09-08',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '0',
    inspectionReport: 'SI-20250908-换热器区安全检验.pdf',
    linkedDevices: [
      { equipId: 'sd-003', equipName: '冷凝器安全阀', equipType: '安全阀' },
    ],
  },
  {
    id: 'sa-004', companyCode: 'shangyu', inspectionDate: '2025-08-25',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '0',
    inspectionReport: 'SI-20250825-反应器区综合检验.pdf',
    linkedDevices: [
      { equipId: 'sd-002', equipName: '反应器顶部安全阀', equipType: '安全阀' },
      { equipId: 'sd-006', equipName: '反应器爆破片装置', equipType: '爆破片' },
    ],
    remark: '两套反应器安全装置联检通过',
  },
  {
    id: 'sa-005', companyCode: 'shangyu', inspectionDate: '2025-07-30',
    inspectorId: 'p-person-005', personName: '刘芳', inspectionStatus: '1',
    inspectionReport: 'SI-20250730-机泵区安全检验.pdf',
    linkedDevices: [
      { equipId: 'sd-005', equipName: '泵出口安全阀', equipType: '安全阀' },
      { equipId: 'sd-009', equipName: '进料泵爆破片', equipType: '爆破片' },
      { equipId: 'sd-011', equipName: '泵出口压力联锁', equipType: '安全仪表联锁' },
    ],
    remark: 'P-101B 关联安全装置需复核，已安排维修',
  },
  {
    id: 'sa-006', companyCode: 'shangyu', inspectionDate: '2025-12-01',
    inspectorId: 'p-person-006', personName: '陈静', inspectionStatus: '0',
    inspectionReport: 'SI-20251201-空区安全巡检.pdf',
    remark: '未发现异常，设备区域巡检正常',
  },
];

/** 6 personnel (2 managers + 2 maintenance + 2 inspectors) */
export const mockPersonnel: Personnel[] = [
  { id: 'p-person-001', name: '张伟', department: '设备管理部', role: '设备主管' },
  { id: 'p-person-002', name: '李明', department: '设备管理部', role: '设备工程师' },
  { id: 'p-person-003', name: '王强', department: '维修车间', role: '维修班长' },
  { id: 'p-person-004', name: '赵刚', department: '维修车间', role: '维修工' },
  { id: 'p-person-005', name: '刘芳', department: '质检部', role: '检验员' },
  { id: 'p-person-006', name: '陈静', department: '质检部', role: '检验员' },
];

/** Unified device list — equipment and safety devices merged */
export const mockUnifiedDevices: UnifiedDeviceRecord[] = [
  ...mockEquipment.map((item) => ({ ...item, recordType: 'equipment' as const })),
  ...mockSafetyDevices.map((item) => ({ ...item, recordType: 'safety-device' as const })),
];

/** Convenience lookup: get person name by id */
export function getPersonName(personId: string): string | undefined {
  return mockPersonnel.find((p) => p.id === personId)?.name;
}
