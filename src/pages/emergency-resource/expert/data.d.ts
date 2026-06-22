export interface ExpertBase {
  id: string;
  expertId: string;
  expertName: string;
  gender: string;
  dateOfBirth: string;
  education: string;
  major: string;
  title: string;
  affiliation: string;
  telephone: string;
  email: string;
  isPass: string;
  businessDomain: string;
  address: string;
  longitude: number;
  latitude: number;
  expertise: string;
}

export interface ExpertTask {
  id: string;
  expertId: string[];
  expertName: string[];
  execDate: string;
  content: string;
  executionResult: string;
}

export interface ExpertParticipation {
  id: string;
  expertId: string[];
  expertName: string[];
  execDate: string;
  content: string;
}
