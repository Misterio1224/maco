import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  MACO_CONFIG,
  OperationType,
} from './firebase';
import type {
  ActivityLog,
  CriminalZone,
  Incarceration,
  Inmate,
  NotificationChannel,
  NotificationRecord,
  Officer,
  OfficerAssignment,
  Release,
  Transfer,
  UserProfile,
  UserRole,
} from '../types/models';

const MAX_READ = 200;

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

function cleanStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// Journalisation d'audit
// ---------------------------------------------------------------------------
export async function logActivity(params: {
  user: UserProfile;
  action: string;
  targetModel: string;
  targetId: string;
  description: string;
}): Promise<void> {
  const path = 'activityLogs';
  try {
    const ref = doc(collection(db, path));
    await setDoc(ref, {
      userId: params.user.uid,
      userEmail: cleanStr(params.user.email, 160),
      userRole: cleanStr(params.user.role, 40),
      action: cleanStr(params.action, 40),
      targetModel: cleanStr(params.targetModel, 60),
      targetId: cleanStr(params.targetId, 128),
      description: cleanStr(params.description, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-bloquant pour l'expérience utilisateur si les droits limitent l'audit, tout en traçant l'erreur.
    console.warn('Audit log skipped:', error);
  }
}

// ---------------------------------------------------------------------------
// Notifications (Email/SMS/WhatsApp configurables via service serveur ou interne)
// ---------------------------------------------------------------------------
export async function recordNotification(params: {
  user: UserProfile;
  channel: NotificationChannel;
  recipientContact: string;
  eventType: string;
  subject: string;
  message: string;
}): Promise<void> {
  const path = 'notifications';
  try {
    const ref = doc(collection(db, path));
    const isExternal = params.channel !== 'INTERNE';
    await setDoc(ref, {
      channel: params.channel,
      recipientContact: cleanStr(params.recipientContact, 160),
      eventType: cleanStr(params.eventType, 80),
      subject: cleanStr(params.subject, 160),
      message: cleanStr(params.message, 1000),
      status: isExternal ? 'EN_ATTENTE' : 'ENVOYE',
      errorDetail: isExternal
        ? 'Passerelle externe (Mailtrap / Twilio) prête à configurer côté serveur.'
        : '',
      createdBy: params.user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification non enregistrée:', error);
  }
}

// ---------------------------------------------------------------------------
// Comptes & Profils
// ---------------------------------------------------------------------------
export async function ensureUserProfile(authUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = `users/${authUser.uid}`;
  const ref = doc(db, 'users', authUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapDoc<UserProfile>(snap.id, snap.data());
    }
    const email = authUser.email ?? '';
    const isBootstrap = email.toLowerCase() === MACO_CONFIG.bootstrappedAdminEmail;
    const role: UserRole = isBootstrap ? 'ADMIN' : 'OFFICER';
    const displayName = cleanStr(authUser.displayName || email.split('@')[0] || 'Utilisateur MACO', 120);
    const payload = {
      uid: authUser.uid,
      email: cleanStr(email, 160),
      displayName,
      role,
      isActive: true,
      matriculePro: '',
      phone: '',
      address: '',
      birthDate: '',
      gender: '',
      jobTitle: isBootstrap ? 'Administrateur système' : 'Agent pénitentiaire',
      photoUrl: cleanStr(authUser.photoURL, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    return mapDoc<UserProfile>(createdSnap.id, createdSnap.data() ?? payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateMyProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'matriculePro' | 'phone' | 'address' | 'birthDate' | 'gender' | 'jobTitle' | 'photoUrl'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanStr(updates.displayName, 120),
      matriculePro: cleanStr(updates.matriculePro, 40),
      phone: cleanStr(updates.phone, 40),
      address: cleanStr(updates.address, 240),
      birthDate: cleanStr(updates.birthDate, 20),
      gender: updates.gender ?? '',
      jobTitle: cleanStr(updates.jobTitle, 100),
      photoUrl: cleanStr(updates.photoUrl, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserRole(
  actor: UserProfile,
  targetUid: string,
  role: UserRole,
  isActive: boolean,
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      isActive,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      user: actor,
      action: 'UPDATE',
      targetModel: 'User',
      targetId: targetUid,
      description: `Mise à jour du rôle vers ${role} (actif: ${isActive ? 'oui' : 'non'}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Chargement des collections (borné par limit)
// ---------------------------------------------------------------------------
export async function fetchAllData(isDirectorOrAdmin: boolean) {
  try {
    const [
      inmatesSnap,
      officersSnap,
      assignmentsSnap,
      incarcerationsSnap,
      transfersSnap,
      releasesSnap,
      zonesSnap,
      notificationsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'inmates'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'officers'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'officerAssignments'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'incarcerations'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'transfers'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'releases'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'criminalZones'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
    ]);

    let users: UserProfile[] = [];
    let activityLogs: ActivityLog[] = [];

    if (isDirectorOrAdmin) {
      const [usersSnap, logsSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(MAX_READ))),
        getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(MAX_READ))),
      ]);
      users = usersSnap.docs.map((d) => mapDoc<UserProfile>(d.id, d.data()));
      activityLogs = logsSnap.docs.map((d) => mapDoc<ActivityLog>(d.id, d.data()));
    }

    return {
      inmates: inmatesSnap.docs.map((d) => mapDoc<Inmate>(d.id, d.data())),
      officers: officersSnap.docs.map((d) => mapDoc<Officer>(d.id, d.data())),
      assignments: assignmentsSnap.docs.map((d) => mapDoc<OfficerAssignment>(d.id, d.data())),
      incarcerations: incarcerationsSnap.docs.map((d) => mapDoc<Incarceration>(d.id, d.data())),
      transfers: transfersSnap.docs.map((d) => mapDoc<Transfer>(d.id, d.data())),
      releases: releasesSnap.docs.map((d) => mapDoc<Release>(d.id, d.data())),
      zones: zonesSnap.docs.map((d) => mapDoc<CriminalZone>(d.id, d.data())),
      notifications: notificationsSnap.docs.map((d) => mapDoc<NotificationRecord>(d.id, d.data())),
      users,
      activityLogs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'collections');
  }
}

// ---------------------------------------------------------------------------
// CRUD Détenus
// ---------------------------------------------------------------------------
export async function createInmate(
  actor: UserProfile,
  data: Omit<Inmate, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = 'inmates';
  try {
    const ref = doc(collection(db, path));
    const payload: Record<string, unknown> = {
      matricule: cleanStr(data.matricule, 40).toUpperCase(),
      lastName: cleanStr(data.lastName, 80),
      firstName: cleanStr(data.firstName, 80),
      birthDate: cleanStr(data.birthDate, 20),
      birthPlace: cleanStr(data.birthPlace, 120),
      gender: data.gender,
      nationality: cleanStr(data.nationality, 80),
      address: cleanStr(data.address, 240),
      admissionDate: cleanStr(data.admissionDate, 20),
      legalReason: cleanStr(data.legalReason, 300),
      judicialReference: cleanStr(data.judicialReference, 80),
      expectedReleaseDate: cleanStr(data.expectedReleaseDate, 20),
      currentStatus: data.currentStatus,
      photoUrl: cleanStr(data.photoUrl, 500),
      isArchived: Boolean(data.isArchived),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof data.sentenceMonths === 'number' && Number.isFinite(data.sentenceMonths)) {
      payload.sentenceMonths = Math.max(0, Math.min(1200, Math.round(data.sentenceMonths)));
    }
    await setDoc(ref, payload);
    await logActivity({
      user: actor,
      action: 'CREATE',
      targetModel: 'Inmate',
      targetId: ref.id,
      description: `Ajout du détenu ${payload.lastName} ${payload.firstName} (${payload.matricule}).`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInmate(
  actor: UserProfile,
  id: string,
  data: Partial<Omit<Inmate, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
  canArchive: boolean,
): Promise<void> {
  const path = `inmates/${id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (canArchive && data.matricule !== undefined) {
      payload.matricule = cleanStr(data.matricule, 40).toUpperCase();
    }
    if (data.lastName !== undefined) payload.lastName = cleanStr(data.lastName, 80);
    if (data.firstName !== undefined) payload.firstName = cleanStr(data.firstName, 80);
    if (data.birthDate !== undefined) payload.birthDate = cleanStr(data.birthDate, 20);
    if (data.birthPlace !== undefined) payload.birthPlace = cleanStr(data.birthPlace, 120);
    if (data.gender !== undefined) payload.gender = data.gender;
    if (data.nationality !== undefined) payload.nationality = cleanStr(data.nationality, 80);
    if (data.address !== undefined) payload.address = cleanStr(data.address, 240);
    if (canArchive && data.admissionDate !== undefined) payload.admissionDate = cleanStr(data.admissionDate, 20);
    if (data.legalReason !== undefined) payload.legalReason = cleanStr(data.legalReason, 300);
    if (data.judicialReference !== undefined) payload.judicialReference = cleanStr(data.judicialReference, 80);
    if (data.expectedReleaseDate !== undefined) payload.expectedReleaseDate = cleanStr(data.expectedReleaseDate, 20);
    if (data.currentStatus !== undefined) payload.currentStatus = data.currentStatus;
    if (data.photoUrl !== undefined) payload.photoUrl = cleanStr(data.photoUrl, 500);
    if (canArchive && data.isArchived !== undefined) payload.isArchived = Boolean(data.isArchived);
    if (typeof data.sentenceMonths === 'number' && Number.isFinite(data.sentenceMonths)) {
      payload.sentenceMonths = Math.max(0, Math.min(1200, Math.round(data.sentenceMonths)));
    }
    await updateDoc(doc(db, 'inmates', id), payload);
    await logActivity({
      user: actor,
      action: data.isArchived ? 'ARCHIVE' : 'UPDATE',
      targetModel: 'Inmate',
      targetId: id,
      description: data.isArchived
        ? `Archivage du dossier détenu ${id}.`
        : `Modification du dossier détenu ${id}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInmate(actor: UserProfile, id: string, label: string): Promise<void> {
  const path = `inmates/${id}`;
  try {
    await deleteDoc(doc(db, 'inmates', id));
    await logActivity({
      user: actor,
      action: 'DELETE',
      targetModel: 'Inmate',
      targetId: id,
      description: `Suppression définitive du dossier détenu ${label}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// CRUD Agents & Affectations
// ---------------------------------------------------------------------------
export async function createOfficer(
  actor: UserProfile,
  data: Omit<Officer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = 'officers';
  try {
    const ref = doc(collection(db, path));
    await setDoc(ref, {
      matriculePro: cleanStr(data.matriculePro, 40).toUpperCase(),
      lastName: cleanStr(data.lastName, 80),
      firstName: cleanStr(data.firstName, 80),
      birthDate: cleanStr(data.birthDate, 20),
      gender: data.gender,
      phone: cleanStr(data.phone, 40),
      email: cleanStr(data.email, 160),
      address: cleanStr(data.address, 240),
      functionTitle: cleanStr(data.functionTitle, 100),
      rank: cleanStr(data.rank, 80),
      hireDate: cleanStr(data.hireDate, 20),
      status: data.status,
      currentUnit: cleanStr(data.currentUnit, 120),
      isArchived: Boolean(data.isArchived),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      user: actor,
      action: 'CREATE',
      targetModel: 'Officer',
      targetId: ref.id,
      description: `Ajout de l'agent ${data.lastName} ${data.firstName} (${data.matriculePro}).`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOfficer(
  actor: UserProfile,
  id: string,
  data: Partial<Omit<Officer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `officers/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (data.matriculePro !== undefined) payload.matriculePro = cleanStr(data.matriculePro, 40).toUpperCase();
    if (data.lastName !== undefined) payload.lastName = cleanStr(data.lastName, 80);
    if (data.firstName !== undefined) payload.firstName = cleanStr(data.firstName, 80);
    if (data.birthDate !== undefined) payload.birthDate = cleanStr(data.birthDate, 20);
    if (data.gender !== undefined) payload.gender = data.gender;
    if (data.phone !== undefined) payload.phone = cleanStr(data.phone, 40);
    if (data.email !== undefined) payload.email = cleanStr(data.email, 160);
    if (data.address !== undefined) payload.address = cleanStr(data.address, 240);
    if (data.functionTitle !== undefined) payload.functionTitle = cleanStr(data.functionTitle, 100);
    if (data.rank !== undefined) payload.rank = cleanStr(data.rank, 80);
    if (data.hireDate !== undefined) payload.hireDate = cleanStr(data.hireDate, 20);
    if (data.status !== undefined) payload.status = data.status;
    if (data.currentUnit !== undefined) payload.currentUnit = cleanStr(data.currentUnit, 120);
    if (data.isArchived !== undefined) payload.isArchived = Boolean(data.isArchived);
    await updateDoc(doc(db, 'officers', id), payload);
    await logActivity({
      user: actor,
      action: data.isArchived ? 'ARCHIVE' : 'UPDATE',
      targetModel: 'Officer',
      targetId: id,
      description: data.isArchived ? `Archivage de l'agent ${id}.` : `Mise à jour de l'agent ${id}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAssignment(
  actor: UserProfile,
  officer: Officer,
  data: { postOrUnit: string; functionAssigned: string; startDate: string; endDate?: string; notes?: string },
): Promise<string> {
  const path = 'officerAssignments';
  try {
    const ref = doc(collection(db, path));
    const batch = writeBatch(db);
    batch.set(ref, {
      officerId: officer.id,
      officerName: cleanStr(`${officer.lastName} ${officer.firstName}`, 160),
      postOrUnit: cleanStr(data.postOrUnit, 120),
      functionAssigned: cleanStr(data.functionAssigned, 120),
      startDate: cleanStr(data.startDate, 20),
      endDate: cleanStr(data.endDate, 20),
      notes: cleanStr(data.notes, 400),
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'officers', officer.id), {
      currentUnit: cleanStr(data.postOrUnit, 120),
      functionTitle: cleanStr(data.functionAssigned, 100),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await recordNotification({
      user: actor,
      channel: 'INTERNE',
      recipientContact: officer.email || officer.phone || officer.matriculePro,
      eventType: 'NOUVELLE_AFFECTATION',
      subject: `Nouvelle affectation — ${officer.matriculePro}`,
      message: `L'agent ${officer.lastName} ${officer.firstName} est affecté à "${data.postOrUnit}" (${data.functionAssigned}) à compter du ${data.startDate}.`,
    });
    await logActivity({
      user: actor,
      action: 'CREATE',
      targetModel: 'OfficerAssignment',
      targetId: ref.id,
      description: `Affectation de ${officer.lastName} ${officer.firstName} vers ${data.postOrUnit}.`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// CRUD Incarcérations, Transferts, Libérations
// ---------------------------------------------------------------------------
export async function createIncarceration(
  actor: UserProfile,
  inmate: Inmate,
  data: Omit<Incarceration, 'id' | 'inmateId' | 'inmateName' | 'inmateMatricule' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = 'incarcerations';
  try {
    const ref = doc(collection(db, path));
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      inmateId: inmate.id,
      inmateName: cleanStr(`${inmate.lastName} ${inmate.firstName}`, 160),
      inmateMatricule: cleanStr(inmate.matricule, 40),
      prisonRegisterNo: cleanStr(data.prisonRegisterNo, 50).toUpperCase(),
      entryDate: cleanStr(data.entryDate, 20),
      legalReason: cleanStr(data.legalReason, 300),
      judicialReference: cleanStr(data.judicialReference, 100),
      courtDecision: cleanStr(data.courtDecision, 300),
      expectedReleaseDate: cleanStr(data.expectedReleaseDate, 20),
      status: data.status,
      observations: cleanStr(data.observations, 800),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof data.sentenceMonths === 'number' && Number.isFinite(data.sentenceMonths)) {
      payload.sentenceMonths = Math.max(0, Math.min(1200, Math.round(data.sentenceMonths)));
    }
    batch.set(ref, payload);
    batch.update(doc(db, 'inmates', inmate.id), {
      currentStatus: data.status === 'DETENTION_PROVISOIRE' ? 'PREVENU' : 'DETENU',
      legalReason: cleanStr(data.legalReason, 300),
      judicialReference: cleanStr(data.judicialReference, 80),
      expectedReleaseDate: cleanStr(data.expectedReleaseDate, 20),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await recordNotification({
      user: actor,
      channel: 'INTERNE',
      recipientContact: 'Greffe MACO',
      eventType: 'NOUVELLE_INCARCERATION',
      subject: `Nouvelle incarcération — Écrou ${payload.prisonRegisterNo}`,
      message: `Entrée enregistrée pour ${inmate.lastName} ${inmate.firstName} (${inmate.matricule}) le ${data.entryDate}. Réf. ${data.judicialReference}.`,
    });
    await logActivity({
      user: actor,
      action: 'CREATE',
      targetModel: 'Incarceration',
      targetId: ref.id,
      description: `Enregistrement de l'écrou ${payload.prisonRegisterNo} pour ${inmate.matricule}.`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createTransfer(
  actor: UserProfile,
  inc: Incarceration,
  data: { destinationFacility: string; transferDate: string; reason: string; orderReference?: string },
): Promise<string> {
  const path = 'transfers';
  try {
    const ref = doc(collection(db, path));
    const batch = writeBatch(db);
    batch.set(ref, {
      incarcerationId: inc.id,
      inmateId: inc.inmateId,
      inmateName: inc.inmateName,
      originFacility: MACO_CONFIG.establishmentName,
      destinationFacility: cleanStr(data.destinationFacility, 160),
      transferDate: cleanStr(data.transferDate, 20),
      reason: cleanStr(data.reason, 300),
      orderReference: cleanStr(data.orderReference, 80),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'incarcerations', inc.id), {
      status: 'TRANSFERE',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'inmates', inc.inmateId), {
      currentStatus: 'TRANSFERE',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await recordNotification({
      user: actor,
      channel: 'INTERNE',
      recipientContact: 'Direction MACO',
      eventType: 'TRANSFERT',
      subject: `Transfert pénitentiaire — ${inc.inmateName}`,
      message: `Transfert vers ${data.destinationFacility} programmé/acté le ${data.transferDate}. Motif : ${data.reason}.`,
    });
    await logActivity({
      user: actor,
      action: 'TRANSFER',
      targetModel: 'Transfer',
      targetId: ref.id,
      description: `Transfert de ${inc.inmateName} vers ${data.destinationFacility}.`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createRelease(
  actor: UserProfile,
  inc: Incarceration,
  data: { actualReleaseDate: string; releaseType: Release['releaseType']; decisionReason: string; documentReference?: string },
): Promise<string> {
  const path = 'releases';
  try {
    const ref = doc(collection(db, path));
    const batch = writeBatch(db);
    batch.set(ref, {
      incarcerationId: inc.id,
      inmateId: inc.inmateId,
      inmateName: inc.inmateName,
      actualReleaseDate: cleanStr(data.actualReleaseDate, 20),
      releaseType: data.releaseType,
      decisionReason: cleanStr(data.decisionReason, 300),
      documentReference: cleanStr(data.documentReference, 100),
      validatedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'incarcerations', inc.id), {
      status: 'LIBERE',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'inmates', inc.inmateId), {
      currentStatus: 'LIBERE',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await recordNotification({
      user: actor,
      channel: 'INTERNE',
      recipientContact: 'Direction & Greffe',
      eventType: 'LIBERATION',
      subject: `Libération validée — ${inc.inmateName}`,
      message: `Levée d'écrou (${inc.prisonRegisterNo}) validée le ${data.actualReleaseDate}. Motif : ${data.decisionReason}.`,
    });
    await logActivity({
      user: actor,
      action: 'RELEASE',
      targetModel: 'Release',
      targetId: ref.id,
      description: `Libération validée pour ${inc.inmateName} (écrou ${inc.prisonRegisterNo}).`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// CRUD Zones criminogènes (données agrégées et anonymisées)
// ---------------------------------------------------------------------------
export async function createZone(
  actor: UserProfile,
  data: Omit<CriminalZone, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = 'criminalZones';
  try {
    const ref = doc(collection(db, path));
    await setDoc(ref, {
      name: cleanStr(data.name, 120),
      locationLabel: cleanStr(data.locationLabel, 180),
      latitude: Math.max(-90, Math.min(90, Number(data.latitude))),
      longitude: Math.max(-180, Math.min(180, Number(data.longitude))),
      riskLevel: data.riskLevel,
      aggregatedIncidents: Math.max(0, Math.round(Number(data.aggregatedIncidents))),
      mainCategory: cleanStr(data.mainCategory, 120),
      referencePeriod: cleanStr(data.referencePeriod, 60),
      description: cleanStr(data.description, 500),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      user: actor,
      action: 'CREATE',
      targetModel: 'CriminalZone',
      targetId: ref.id,
      description: `Ajout de la zone criminogène "${data.name}" (${data.riskLevel}).`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateZone(
  actor: UserProfile,
  id: string,
  data: Omit<CriminalZone, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `criminalZones/${id}`;
  try {
    await updateDoc(doc(db, 'criminalZones', id), {
      name: cleanStr(data.name, 120),
      locationLabel: cleanStr(data.locationLabel, 180),
      latitude: Math.max(-90, Math.min(90, Number(data.latitude))),
      longitude: Math.max(-180, Math.min(180, Number(data.longitude))),
      riskLevel: data.riskLevel,
      aggregatedIncidents: Math.max(0, Math.round(Number(data.aggregatedIncidents))),
      mainCategory: cleanStr(data.mainCategory, 120),
      referencePeriod: cleanStr(data.referencePeriod, 60),
      description: cleanStr(data.description, 500),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      user: actor,
      action: 'UPDATE',
      targetModel: 'CriminalZone',
      targetId: id,
      description: `Mise à jour de la zone "${data.name}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteZone(actor: UserProfile, id: string, name: string): Promise<void> {
  const path = `criminalZones/${id}`;
  try {
    await deleteDoc(doc(db, 'criminalZones', id));
    await logActivity({
      user: actor,
      action: 'DELETE',
      targetModel: 'CriminalZone',
      targetId: id,
      description: `Suppression de la zone criminogène "${name}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
