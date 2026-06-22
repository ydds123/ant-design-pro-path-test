export interface TeamBase {
  id: string;
  unitId: string;
  unitName: string;
  unitType: string;
  businessArea: string;
  address: string;
  affiliation: string;
  total: number;
  directorId: string;
  directorName: string;
  longitude: number;
  latitude: number;
}

export interface TeamPersonnel {
  id: string;
  unitId: string;
  unitName: string;
  personnelId: string;
  personnelName: string;
  age: number;
  duty: string;
}

export interface TeamPPE {
  id: string;
  unitId: string;
  unitName: string;
  materialName: string;
  materialType: string;
  materialUse: string;
  numbers: number;
}

export interface TeamEquipment {
  id: string;
  unitId: string;
  unitName: string;
  equipmentType: string;
  numbers: number;
}

export interface TeamTraining {
  id: string;
  unitId: string;
  unitName: string;
  trainingDate: string;
  trainingContent: string;
}

export interface TeamParticipation {
  id: string;
  unitId: string;
  unitName: string;
  accidentDate: string;
  accidentName: string;
  location: string;
  directEconomicLoss: string;
}
