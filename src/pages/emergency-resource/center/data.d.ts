export interface CenterInfo {
  id: string;
  unitName: string;
  unitAbbreviation: string;
  unitNumber: string;
  unitType: string;
  director: string;
  telephone: string;
  email: string;
  dutyPhone: string;
  emergencyCall: string;
  radioNumber: string;
  areaCode: string;
  address: string;
  unitOverview: string;
  termsOfService: string;
  longitude: number;
  latitude: number;
  regionalScope: string;
  numberOfFirefighters?: number;
}

export interface CenterVehicle {
  id: string;
  centerId: string;
  centerName: string;
  vehicleType: string;
  numberOfVehicles: number;
  longitude: number;
  latitude: number;
}

export interface CenterFireEquip {
  id: string;
  centerId: string;
  centerName: string;
  equipmentType: string;
  numbers: string;
  longitude: number;
  latitude: number;
}
