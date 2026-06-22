export interface SupplyBase {
  id: string;
  materialId: string;
  materialName: string;
  materialModel: string;
  materialType: string;
  materialUse: string;
  storageTransportRequirement: string;
  affiliation: string;
  address: string;
  longitude: number;
  latitude: number;
  number: number;
  directorId: string;
  directorName: string;
  equipmentDate: string;
  materialcentralized: string;
  emergencyFunction: string;
  isValidity: string;
  validityDate: string;
  isCheck: string;
  lastVerificationDate: string;
  checkPeriod: number;
  materialStatus: string;
}

export interface SupplyInspection {
  id: string;
  materialId: string;
  materialName: string;
  manageUserId: string;
  managerName: string;
  verificationDate: string;
  files: string;
}

export interface SupplyAvailability {
  id: string;
  materialId: string;
  materialName: string;
  evaluationDate: string;
  evaluationComments: string;
  materialAvailability: string;
}

export interface SupplyCompleteness {
  id: string;
  materialId: string;
  materialName: string;
  evaluationDate: string;
  evaluator: string;
  evaluationComments: string;
  suggestion: string;
  evaluationResults: string;
}
