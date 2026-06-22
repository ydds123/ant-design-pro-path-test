// ═══════════════════════════════════════════════════════════════
// Pure Type Definitions — 禁止运行时值
// ═══════════════════════════════════════════════════════════════

export interface EmergencyPlanBase {
  id: string;
  planCode: string;
  companyCode: string;
  areaCode: string;
  preparationDePartment?: string;
  planName: string;
  planType: '1' | '2' | '3' | '4';
  planLevel: '1' | '2' | '3';
  planReviewDate: string;
  planReviewComments: string;
  riskHasToldYesOrNo: '0' | '1';
  riskHasToldMaterial?: string;
  publishedFirstTimeDate?: string;
  isRecord: '0' | '1';
  recordFirstTimeDate?: string;
  recordNumber?: string;
  recordDepart?: string;
  recordDepartNature?: '01' | '02' | '99';
  planToRecordMaterial?: string;
  planFiles?: string;
  publishedRecentlyDate: string;
  reviewedRecentlyDate: string;
  recordedRecentlyDate?: string;
  reviewedRecentlyCycle: number;
  planReviewedState: '1' | '2';
  planReviewedComments: '1' | '2';
  planCentralized: '1' | '2';
  accidentTypeSafety?: string;
  accidentTypeEnvironmentalProtection?: string;
  isInvolveHazardSource?: '0' | '1';
  hazardSourceId?: string;
  reviseState: '1' | '2';
  deleted: '0' | '1';
  createDate: string;
  createBy: string;
  updateDate: string;
  updateBy: string;
}

export interface PlanStructure {
  id: string;
  emergencyPlanId: string;
  directoryName: string;
  content: string;
  sortOrder: number;
  updatedAt: string;
}

export interface ResponseLevel {
  id: string;
  emergencyPlanId: string;
  responseLevel: 'I级' | 'II级' | 'III级' | 'IV级';
  responseStandard: string;
  responseProgram: string;
}

export interface RescueGroup {
  id: string;
  emergencyPlanId: string;
  responseLevelId: string;
  baseGroupId: string;
  groupType: '1' | '2';
  groupName: string;
  responsibility: string;
}

export interface RescueMember {
  id: string;
  emergencyPlanId: string;
  groupId: string;
  personnelType: '1' | '2' | '3' | '4' | '5';
  personnelId: string;
  personnelName: string;
  phone: string;
}

export interface PlanProcess {
  id: string;
  emergencyPlanId: string;
  processName: string;
  content: string;
  attachment?: string;
  updatedAt: string;
}

export interface PlanMeasure {
  id: string;
  emergencyPlanId: string;
  disposalMeasures: string;
  updatedAt: string;
}

export interface PlanEvacuation {
  id: string;
  emergencyPlanId: string;
  evacuationRouteMap?: string;
  longitude: number;
  latitude: number;
  routeScope: string;
}

export interface PlanAssessment {
  id: string;
  emergencyPlanId: string;
  planReviewedDate: string;
  publishedRecentlyDate: string;
  planReviewedState: '1' | '2';
  planReviewedComments: '1' | '2';
  reviseState: '1' | '2';
  reviewedRecordFiles?: string;
  planFiles?: string;
  isRecord: '0' | '1';
  recordedRecentlyDate?: string;
  recordNumber?: string;
  recordDepart?: string;
  recordDepartNature?: '01' | '02' | '99';
  recordReceipt?: string;
}

export interface EnterpriseRescueGroupBase {
  id: string;
  groupName: string;
  groupType: '1' | '2';
  responsibility: string;
}

export interface PersonnelInfo {
  id: string;
  name: string;
  department: string;
  phone: string;
}

export interface PlanFullData {
  base: EmergencyPlanBase;
  structures: PlanStructure[];
  levels: ResponseLevel[];
  groups: RescueGroup[];
  members: RescueMember[];
  processes: PlanProcess[];
  measures: PlanMeasure[];
  evacuations: PlanEvacuation[];
  assessments: PlanAssessment[];
}
