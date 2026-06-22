import type {
  EquipmentRecord,
  MaintenanceRecord,
  SpecialInspectionRecord,
  SafetyDeviceRecord,
  SafetyInspectionRecord,
} from './data';
import { TREE_KEY_PREFIX } from './constants';

/** Parse tree key: 'key_反应器' → { category: '关键设备', deviceType: '反应器' } */
export function parseTreeKey(
  key: string,
): { category?: '关键设备' | '特种设备'; deviceType?: string } {
  if (!key) {
    return {};
  }

  if (key === TREE_KEY_PREFIX.key) {
    return { category: '关键设备' };
  }

  if (key === TREE_KEY_PREFIX.special) {
    return { category: '特种设备' };
  }

  if (key.startsWith(TREE_KEY_PREFIX.key)) {
    return {
      category: '关键设备',
      deviceType: key.slice(TREE_KEY_PREFIX.key.length),
    };
  }

  if (key.startsWith(TREE_KEY_PREFIX.special)) {
    return {
      category: '特种设备',
      deviceType: key.slice(TREE_KEY_PREFIX.special.length),
    };
  }

  return {};
}

/** Filter equipment by tree selection */
export function filterEquipmentsByTree(
  equipments: EquipmentRecord[],
  selectedKey: string,
): EquipmentRecord[] {
  if (!selectedKey) {
    return equipments;
  }

  const { category, deviceType } = parseTreeKey(selectedKey);

  return equipments.filter((item) => {
    if (category && item.deviceCategory !== category) {
      return false;
    }

    if (deviceType && item.deviceType !== deviceType) {
      return false;
    }

    return true;
  });
}

/** Filter records by equipment ID */
export function filterRecordsByEquipId<T extends { equipId: string }>(
  records: T[],
  equipId: string,
): T[] {
  if (!equipId) {
    return records;
  }

  return records.filter((record) => record.equipId === equipId);
}

/** Filter safety devices by linked base equipment ID */
export function filterSafetyDevicesByBelDeviceId(
  records: SafetyDeviceRecord[],
  belDeviceId: string,
): SafetyDeviceRecord[] {
  if (!belDeviceId) {
    return records;
  }

  return records.filter((record) => record.belDeviceId === belDeviceId);
}

/** Get equipment record by id */
export function getEquipmentById(
  equipments: EquipmentRecord[],
  equipId: string,
): EquipmentRecord | undefined {
  return equipments.find((item) => item.id === equipId);
}

/** Get equipment display label */
export function getEquipmentDisplayName(equipment: EquipmentRecord): string {
  return `${equipment.equipName}（${equipment.equipCode}）`;
}

/** Sort records by date string descending */
export function sortByDateDesc<T>(
  records: T[],
  getDate: (record: T) => string,
): T[] {
  return [...records].sort((a, b) =>
    getDate(b).localeCompare(getDate(a), 'zh-CN'),
  );
}

/** Get maintenance records of one equipment */
export function getMaintenanceRecordsByEquipId(
  records: MaintenanceRecord[],
  equipId: string,
): MaintenanceRecord[] {
  return filterRecordsByEquipId(records, equipId);
}

/** Get special inspection records of one equipment */
export function getSpecialInspectionRecordsByEquipId(
  records: SpecialInspectionRecord[],
  equipId: string,
): SpecialInspectionRecord[] {
  return filterRecordsByEquipId(records, equipId);
}

/** Get safety inspection records of one safety device */
export function getSafetyInspectionRecordsByDeviceId(
  records: SafetyInspectionRecord[],
  deviceId: string,
): SafetyInspectionRecord[] {
  if (!deviceId) {
    return records;
  }

  return records.filter((record) =>
    record.linkedDevices?.some((device) => device.equipId === deviceId),
  );
}
