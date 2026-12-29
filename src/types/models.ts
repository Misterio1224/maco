import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'ADMIN' | 'DIRECTOR' | 'OFFICER';

export type InmateStatus =
  | 'DETENU'
  | 'PREVENU'
  | 'TRANSFERE'
  | 'LIBERE'
  | 'EVADE'
  | 'DECEDE';

export type OfficerStatus =
  | 'ACTIF'
  | 'CONGE'
  | 'SUSPENDU'
  | 'RETRAITE'
  | 'INACTIF';

export type IncarcerationStatus =
  | 'EN_COURS'
  | 'DETENTION_PROVISOIRE'
  | 'TRANSFERE'
  | 'LIBERE';

export type ReleaseType =
  | 'FIN_PEINE'
  | 'GRACE'
  | 'LIBERATION_CONDITIONNELLE'
  | 'DECISION_JUDICIAIRE'
  | 'AUTRE';

export type RiskLevel = 'FAIBLE' | 'MODERE' | 'ELEVE' | 'CRITIQUE';

export type NotificationChannel = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'INTERNE';

export type NotificationStatus = 'EN_ATTENTE' | 'ENVOYE' | 'ECHEC';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  matriculePro?: string;
  phone?: string;
  address?: string;
  birthDate?: string;
  gender?: 'M' | 'F' | '';
  jobTitle?: string;
  photoUrl?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Inmate {
  id: string;
  matricule: string;
  lastName: string;
  firstName: string;
  birthDate?: string;
  birthPlace?: string;
  gender: 'M' | 'F';
  nationality?: string;
  address?: string;
  admissionDate: string;
  legalReason?: string;
  judicialReference?: string;
  sentenceMonths?: number;
  expectedReleaseDate?: string;
  currentStatus: InmateStatus;
  photoUrl?: string;
  isArchived: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Officer {
  id: string;
  matriculePro: string;
  lastName: string;
  firstName: string;
  birthDate?: string;
  gender: 'M' | 'F';
  phone?: string;
  email?: string;
  address?: string;
  functionTitle: string;
  rank: string;
  hireDate?: string;
  status: OfficerStatus;
  currentUnit?: string;
  isArchived: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OfficerAssignment {
  id: string;
  officerId: string;
  officerName: string;
  postOrUnit: string;
  functionAssigned: string;
  startDate: string;
  endDate?: string;
  notes?: string;
  assignedBy: string;
  createdAt?: Timestamp | null;
}

export interface Incarceration {
  id: string;
  inmateId: string;
  inmateName: string;
  inmateMatricule: string;
  prisonRegisterNo: string;
  entryDate: string;
  legalReason: string;
  judicialReference: string;
  courtDecision?: string;
  sentenceMonths?: number;
  expectedReleaseDate?: string;
  status: IncarcerationStatus;
  observations?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Transfer {
  id: string;
  incarcerationId: string;
  inmateId: string;
  inmateName: string;
  originFacility: string;
  destinationFacility: string;
  transferDate: string;
  reason: string;
  orderReference?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface Release {
  id: string;
  incarcerationId: string;
  inmateId: string;
  inmateName: string;
  actualReleaseDate: string;
  releaseType: ReleaseType;
  decisionReason: string;
  documentReference?: string;
  validatedBy: string;
  createdAt?: Timestamp | null;
}

export interface CriminalZone {
  id: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  riskLevel: RiskLevel;
  aggregatedIncidents: number;
  mainCategory?: string;
  referencePeriod?: string;
  description?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationRecord {
  id: string;
  channel: NotificationChannel;
  recipientContact: string;
  eventType: string;
  subject: string;
  message: string;
  status: NotificationStatus;
  errorDetail?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userEmail: string;
  userRole: string;
  action: string;
  targetModel: string;
  targetId: string;
  description: string;
  createdAt?: Timestamp | null;
}

export type AppRoute =
  | 'dashboard'
  | 'inmates'
  | 'officers'
  | 'incarcerations'
  | 'zones'
  | 'notifications'
  | 'users'
  | 'audit'
  | 'profile';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrateur',
  DIRECTOR: 'Directeur de prison',
  OFFICER: 'Agent pénitentiaire',
};

export const INMATE_STATUS_LABELS: Record<InmateStatus, string> = {
  DETENU: 'Détenu',
  PREVENU: 'Prévenu',
  TRANSFERE: 'Transféré',
  LIBERE: 'Libéré',
  EVADE: 'Évadé',
  DECEDE: 'Décédé',
};

export const OFFICER_STATUS_LABELS: Record<OfficerStatus, string> = {
  ACTIF: 'Actif',
  CONGE: 'En congé',
  SUSPENDU: 'Suspendu',
  RETRAITE: 'Retraité',
  INACTIF: 'Inactif',
};

export const INCARCERATION_STATUS_LABELS: Record<IncarcerationStatus, string> = {
  EN_COURS: 'En cours',
  DETENTION_PROVISOIRE: 'Détention provisoire',
  TRANSFERE: 'Transféré',
  LIBERE: 'Libéré',
};

export const RELEASE_TYPE_LABELS: Record<ReleaseType, string> = {
  FIN_PEINE: 'Fin de peine',
  GRACE: 'Grâce présidentielle',
  LIBERATION_CONDITIONNELLE: 'Libération conditionnelle',
  DECISION_JUDICIAIRE: 'Décision judiciaire',
  AUTRE: 'Autre motif légal',
};

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  FAIBLE: 'Faible',
  MODERE: 'Modéré',
  ELEVE: 'Élevé',
  CRITIQUE: 'Critique',
};

export const RISK_LEVEL_COLORS: Record<RiskLevel, string> = {
  FAIBLE: '#16A34A',
  MODERE: '#D97706',
  ELEVE: '#EA580C',
  CRITIQUE: '#DC2626',
};
