import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MACO_CONFIG } from './firebase';
import {
  INCARCERATION_STATUS_LABELS,
  INMATE_STATUS_LABELS,
  OFFICER_STATUS_LABELS,
  RELEASE_TYPE_LABELS,
  RISK_LEVEL_LABELS,
  type CriminalZone,
  type Incarceration,
  type Inmate,
  type Officer,
  type Release,
} from '../types/models';

function formatDateNow(): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());
}

function addOfficialHeader(doc: jsPDF, title: string, subtitle?: string): number {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('BURKINA FASO — ADMINISTRATION PÉNITENTIAIRE', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(MACO_CONFIG.establishmentName, 14, 18);
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Généré le ${formatDateNow()}`, 14, 24);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(title, 14, 42);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 14, 49);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 53, 196, 53);
    return 60;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 47, 196, 47);
  return 54;
}

function addSignatureFooter(doc: jsPDF, startY: number, leftLabel: string, rightLabel: string) {
  const y = Math.min(Math.max(startY + 14, 220), 255);
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y - 4, 196, y - 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(leftLabel, 14, y + 4);
  doc.text(rightLabel, 125, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Nom, signature et cachet', 14, y + 10);
  doc.text('Signature et visa officiel', 125, y + 10);

  doc.setFontSize(8);
  doc.text(`${MACO_CONFIG.establishmentName} · Document administratif officiel`, 14, 287);
  doc.text('Page 1 / 1', 180, 287);
}

export function exportInmatePDF(inmate: Inmate, incarcerations: Incarceration[] = []) {
  const doc = new jsPDF();
  const y = addOfficialHeader(
    doc,
    'Fiche individuelle du détenu',
    `Matricule : ${inmate.matricule} · Statut : ${INMATE_STATUS_LABELS[inmate.currentStatus]}`,
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9, textColor: [15, 23, 42] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 } },
    head: [['Rubrique', 'Information enregistrée']],
    body: [
      ['Numéro de matricule', inmate.matricule],
      ['Nom et prénom', `${inmate.lastName.toUpperCase()} ${inmate.firstName}`],
      ['Sexe', inmate.gender === 'M' ? 'Masculin' : 'Féminin'],
      ['Date et lieu de naissance', `${inmate.birthDate || '—'} à ${inmate.birthPlace || '—'}`],
      ['Nationalité', inmate.nationality || '—'],
      ['Adresse connue', inmate.address || '—'],
      ["Date d'admission", inmate.admissionDate],
      ['Motif légal de détention', inmate.legalReason || '—'],
      ['Référence judiciaire', inmate.judicialReference || '—'],
      ['Durée de peine', inmate.sentenceMonths ? `${inmate.sentenceMonths} mois` : 'Non applicable / provisoire'],
      ['Libération prévisionnelle', inmate.expectedReleaseDate || '—'],
      ['Statut du dossier', `${INMATE_STATUS_LABELS[inmate.currentStatus]}${inmate.isArchived ? ' (Archivé)' : ''}`],
    ],
  });

  let finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 90;

  if (incarcerations.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Historique des incarcérations associées', 14, finalY + 12);

    autoTable(doc, {
      startY: finalY + 16,
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.2 },
      head: [['N° Écrou', 'Entrée', 'Réf. judiciaire', 'Peine', 'Statut']],
      body: incarcerations.map((inc) => [
        inc.prisonRegisterNo,
        inc.entryDate,
        inc.judicialReference,
        inc.sentenceMonths ? `${inc.sentenceMonths} mois` : 'Provisoire',
        INCARCERATION_STATUS_LABELS[inc.status],
      ]),
    });
    finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? finalY + 40;
  }

  addSignatureFooter(doc, finalY, "Le Chef du greffe pénitentiaire", 'Le Directeur de la MACO');
  doc.save(`fiche_detenu_${inmate.matricule}.pdf`);
}

export function exportOfficerPDF(officer: Officer) {
  const doc = new jsPDF();
  const y = addOfficialHeader(
    doc,
    "Fiche d'agent de la garde pénitentiaire",
    `Matricule : ${officer.matriculePro} · Grade : ${officer.rank}`,
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9, textColor: [15, 23, 42] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 65 } },
    head: [['Rubrique', 'Information professionnelle']],
    body: [
      ['Matricule professionnel', officer.matriculePro],
      ['Nom et prénom', `${officer.lastName.toUpperCase()} ${officer.firstName}`],
      ['Sexe', officer.gender === 'M' ? 'Masculin' : 'Féminin'],
      ['Date de naissance', officer.birthDate || '—'],
      ['Grade', officer.rank],
      ['Fonction', officer.functionTitle],
      ['Affectation actuelle', officer.currentUnit || 'Non précisée'],
      ['Date de recrutement', officer.hireDate || '—'],
      ['Téléphone', officer.phone || '—'],
      ['Adresse électronique', officer.email || '—'],
      ['Adresse', officer.address || '—'],
      ['Statut professionnel', `${OFFICER_STATUS_LABELS[officer.status]}${officer.isArchived ? ' (Archivé)' : ''}`],
    ],
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 90;
  addSignatureFooter(doc, finalY, 'Service des ressources humaines', 'Le Directeur de la MACO');
  doc.save(`fiche_agent_${officer.matriculePro}.pdf`);
}

export function exportIncarcerationPDF(inc: Incarceration) {
  const doc = new jsPDF();
  const y = addOfficialHeader(
    doc,
    "Fiche d'écrou et d'incarcération",
    `N° d'écrou : ${inc.prisonRegisterNo} · Réf. judiciaire : ${inc.judicialReference}`,
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 65 } },
    head: [['Champ du registre', 'Détail']],
    body: [
      ["Numéro d'écrou", inc.prisonRegisterNo],
      ['Détenu concerné', `${inc.inmateName} (${inc.inmateMatricule})`],
      ["Date d'entrée", inc.entryDate],
      ['Motif légal', inc.legalReason],
      ['Référence judiciaire', inc.judicialReference],
      ['Décision de justice', inc.courtDecision || 'En attente de jugement définitif'],
      ['Durée de la peine', inc.sentenceMonths ? `${inc.sentenceMonths} mois` : 'Non déterminée'],
      ['Libération prévisionnelle', inc.expectedReleaseDate || '—'],
      ['Statut actuel', INCARCERATION_STATUS_LABELS[inc.status]],
      ['Observations', inc.observations || 'Aucune observation particulière'],
    ],
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 90;
  addSignatureFooter(doc, finalY, "L'Agent chargé du greffe", 'Le Directeur de la MACO');
  doc.save(`incarceration_${inc.prisonRegisterNo}.pdf`);
}

export function exportReleasePDF(release: Release, inc?: Incarceration) {
  const doc = new jsPDF();
  const y = addOfficialHeader(
    doc,
    'Billet officiel de libération',
    `Référence acte : ${release.documentReference || release.id.slice(0, 10).toUpperCase()}`,
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 68 } },
    head: [['Élément de levée d’écrou', 'Valeur validée']],
    body: [
      ['Détenu libéré', release.inmateName],
      ["N° d'écrou clôturé", inc?.prisonRegisterNo || release.incarcerationId],
      ["Date d'entrée initiale", inc?.entryDate || '—'],
      ['Date effective de libération', release.actualReleaseDate],
      ['Type de libération', RELEASE_TYPE_LABELS[release.releaseType]],
      ['Motif / Décision', release.decisionReason],
      ['Référence du document', release.documentReference || '—'],
    ],
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 80;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "La présente pièce atteste de la levée d'écrou effective enregistrée dans le registre électronique de la MACO.",
    14,
    finalY + 12,
  );

  addSignatureFooter(doc, finalY + 10, 'Le Greffier en chef', 'Le Directeur de la MACO');
  doc.save(`liberation_${release.inmateName.replace(/\s+/g, '_')}.pdf`);
}

export function exportStatisticalReportPDF(params: {
  inmates: Inmate[];
  officers: Officer[];
  incarcerations: Incarceration[];
  releases: Release[];
  zones: CriminalZone[];
}) {
  const { inmates, officers, incarcerations, releases, zones } = params;
  const doc = new jsPDF();
  const y = addOfficialHeader(
    doc,
    'Rapport statistique et administratif',
    'Synthèse agrégée issue des données temps réel Firebase Firestore',
  );

  const currentlyIncarcerated = inmates.filter(
    (i) => !i.isArchived && (i.currentStatus === 'DETENU' || i.currentStatus === 'PREVENU'),
  ).length;
  const totalReleased = inmates.filter((i) => i.currentStatus === 'LIBERE').length;
  const activeOfficers = officers.filter((o) => !o.isArchived && o.status === 'ACTIF').length;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216], textColor: 255 },
    head: [['Indicateur clé', 'Effectif']],
    body: [
      ['Total des détenus enregistrés', String(inmates.length)],
      ['Détenus actuellement incarcérés / prévenus', String(currentlyIncarcerated)],
      ['Détenus libérés', String(totalReleased)],
      ['Total des incarcérations enregistrées', String(incarcerations.length)],
      ['Total des libérations actées', String(releases.length)],
      ['Agents pénitentiaires actifs', String(activeOfficers)],
      ['Zones criminogènes suivies (agrégées)', String(zones.length)],
    ],
  });

  const y2 = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60) + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Synthèse des zones criminogènes (données anonymisées)', 14, y2);

  autoTable(doc, {
    startY: y2 + 4,
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2 },
    head: [['Zone', 'Localisation', 'Niveau de risque', 'Incidents agrégés', 'Période']],
    body: zones.slice(0, 15).map((z) => [
      z.name,
      z.locationLabel,
      RISK_LEVEL_LABELS[z.riskLevel],
      String(z.aggregatedIncidents),
      z.referencePeriod || '—',
    ]),
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y2 + 40;
  addSignatureFooter(doc, finalY, "Service d'analyse et statistiques", 'Le Directeur de la MACO');
  doc.save(`rapport_statistique_maco_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportCSV(filename: string, headers: string[], rows: (string | number | boolean | undefined | null)[][]) {
  const escapeCell = (value: string | number | boolean | undefined | null) => {
    const str = value === null || value === undefined ? '' : String(value);
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function parseCSVFile(file: File): Promise<Record<string, string>[]> {
  const text = await file.text();
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const splitLine = (line: string) =>
    line
      .split(delimiter)
      .map((cell) => cell.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'));

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}
