import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  FileDown,
  Plus,
  Search,
} from 'lucide-react';
import {
  createIncarceration,
  createRelease,
  createTransfer,
} from '../lib/firestoreService';
import {
  exportCSV,
  exportIncarcerationPDF,
  exportReleasePDF,
} from '../lib/exportUtils';
import {
  INCARCERATION_STATUS_LABELS,
  RELEASE_TYPE_LABELS,
  type Incarceration,
  type IncarcerationStatus,
  type Inmate,
  type Release,
  type ReleaseType,
  type Transfer,
  type UserProfile,
} from '../types/models';
import { Modal } from './Modal';

interface IncarcerationsViewProps {
  user: UserProfile;
  inmates: Inmate[];
  incarcerations: Incarceration[];
  transfers: Transfer[];
  releases: Release[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function IncarcerationsView({
  user,
  inmates,
  incarcerations,
  transfers,
  releases,
  onRefresh,
  onNotify,
}: IncarcerationsViewProps) {
  const canValidateRelease = user.role === 'ADMIN' || user.role === 'DIRECTOR';
  const [tab, setTab] = useState<'incarcerations' | 'transfers' | 'releases'>('incarcerations');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [incForm, setIncForm] = useState({
    inmateId: '',
    prisonRegisterNo: '',
    entryDate: new Date().toISOString().slice(0, 10),
    legalReason: '',
    judicialReference: '',
    courtDecision: '',
    sentenceMonths: '',
    expectedReleaseDate: '',
    status: 'EN_COURS' as IncarcerationStatus,
    observations: '',
  });

  const [transferTarget, setTransferTarget] = useState<Incarceration | null>(null);
  const [transferForm, setTransferForm] = useState({
    destinationFacility: '',
    transferDate: new Date().toISOString().slice(0, 10),
    reason: '',
    orderReference: '',
  });

  const [releaseTarget, setReleaseTarget] = useState<Incarceration | null>(null);
  const [releaseForm, setReleaseForm] = useState({
    actualReleaseDate: new Date().toISOString().slice(0, 10),
    releaseType: 'FIN_PEINE' as ReleaseType,
    decisionReason: '',
    documentReference: '',
  });

  const filteredInc = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return incarcerations.filter((inc) => {
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false;
      if (q) {
        const hay = `${inc.prisonRegisterNo} ${inc.inmateName} ${inc.inmateMatricule} ${inc.judicialReference}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [incarcerations, searchTerm, statusFilter]);

  const activeInmatesAvailable = inmates.filter((i) => !i.isArchived);

  const openNewIncarceration = () => {
    const nextNo = String(incarcerations.length + 1).padStart(3, '0');
    setIncForm({
      inmateId: activeInmatesAvailable[0]?.id ?? '',
      prisonRegisterNo: `ECR-${new Date().getFullYear()}-${nextNo}`,
      entryDate: new Date().toISOString().slice(0, 10),
      legalReason: '',
      judicialReference: '',
      courtDecision: '',
      sentenceMonths: '',
      expectedReleaseDate: '',
      status: 'EN_COURS',
      observations: '',
    });
    setNewOpen(true);
  };

  const handleCreateInc = async (e: React.FormEvent) => {
    e.preventDefault();
    const inmate = inmates.find((i) => i.id === incForm.inmateId);
    if (!inmate) {
      onNotify('error', 'Veuillez sélectionner un détenu valide.');
      return;
    }
    // Contrôle de cohérence métier : éviter double incarcération active
    const hasActive = incarcerations.some(
      (inc) => inc.inmateId === inmate.id && (inc.status === 'EN_COURS' || inc.status === 'DETENTION_PROVISOIRE'),
    );
    if (hasActive) {
      onNotify('error', "Ce détenu possède déjà une incarcération active. Clôturez-la avant d'en ouvrir une nouvelle.");
      return;
    }
    if (incForm.expectedReleaseDate && incForm.expectedReleaseDate < incForm.entryDate) {
      onNotify('error', "La date prévisionnelle de libération ne peut pas être antérieure à la date d'entrée.");
      return;
    }
    if (incForm.status === 'LIBERE') {
      onNotify('error', "Utilisez l'action officielle de libération pour clôturer une incarcération.");
      return;
    }

    setSaving(true);
    try {
      await createIncarceration(user, inmate, {
        prisonRegisterNo: incForm.prisonRegisterNo,
        entryDate: incForm.entryDate,
        legalReason: incForm.legalReason,
        judicialReference: incForm.judicialReference,
        courtDecision: incForm.courtDecision,
        sentenceMonths: incForm.sentenceMonths !== '' ? Number(incForm.sentenceMonths) : undefined,
        expectedReleaseDate: incForm.expectedReleaseDate,
        status: incForm.status,
        observations: incForm.observations,
      });
      onNotify('success', "Incarcération enregistrée et statut du détenu synchronisé.");
      setNewOpen(false);
      await onRefresh();
    } catch {
      onNotify('error', "Impossible d'enregistrer l'incarcération.");
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    if (transferForm.transferDate < transferTarget.entryDate) {
      onNotify('error', "La date de transfert ne peut pas être antérieure à la date d'entrée.");
      return;
    }
    setSaving(true);
    try {
      await createTransfer(user, transferTarget, transferForm);
      onNotify('success', 'Transfert enregistré et notification créée.');
      setTransferTarget(null);
      await onRefresh();
    } catch {
      onNotify('error', "Impossible d'enregistrer le transfert.");
    } finally {
      setSaving(false);
    }
  };

  const handleRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseTarget) return;
    if (releaseForm.actualReleaseDate < releaseTarget.entryDate) {
      onNotify('error', "La date de libération ne peut pas être antérieure à la date d'entrée.");
      return;
    }
    setSaving(true);
    try {
      await createRelease(user, releaseTarget, releaseForm);
      onNotify('success', 'Libération validée et levée d’écrou effectuée.');
      setReleaseTarget(null);
      await onRefresh();
    } catch {
      onNotify('error', 'Action refusée (réservée à la Direction ou Administrateur).');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    exportCSV(
      `incarcerations_maco_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Écrou', 'Détenu', 'Matricule', 'Entrée', 'Motif', 'Réf. judiciaire', 'Décision', 'Peine (mois)', 'Libération prévue', 'Statut'],
      filteredInc.map((i) => [
        i.prisonRegisterNo,
        i.inmateName,
        i.inmateMatricule,
        i.entryDate,
        i.legalReason,
        i.judicialReference,
        i.courtDecision,
        i.sentenceMonths,
        i.expectedReleaseDate,
        INCARCERATION_STATUS_LABELS[i.status],
      ]),
    );
    onNotify('success', 'Export CSV des incarcérations téléchargé.');
  };

  return (
    <div className="space-y-5">
      <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] text-white border border-slate-800">
        <img
          src="/src/assets/images/maco_justice_archive_1798554513258.jpg"
          alt="Registre judiciaire officiel et dossiers d'archives"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A] via-[#0F172A]/85 to-[#0F172A]/40"
        />
        <div className="relative z-10 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-300">Greffe pénitentiaire · MACO</p>
            <h1 className="text-xl sm:text-2xl font-semibold font-display text-white mt-1">
              Incarcérations, transferts et libérations
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              Contrôles automatiques de cohérence des dates, statuts et décisions judiciaires.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-white rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Exporter CSV
            </button>
            <button
              type="button"
              onClick={openNewIncarceration}
              disabled={activeInmatesAvailable.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-700 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouvelle incarcération
            </button>
          </div>
        </div>
      </div>

      {/* Onglets */}
      <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 no-print">
        <button
          type="button"
          onClick={() => setTab('incarcerations')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'incarcerations' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Incarcérations ({incarcerations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('transfers')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'transfers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Transferts ({transfers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('releases')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'releases' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Libérations ({releases.length})
        </button>
      </div>

      {tab === 'incarcerations' ? (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 no-print">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher par n° d'écrou, détenu, matricule ou référence judiciaire…"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Tous les statuts</option>
              {(Object.keys(INCARCERATION_STATUS_LABELS) as IncarcerationStatus[]).map((k) => (
                <option key={k} value={k}>
                  {INCARCERATION_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">N° Écrou</th>
                    <th className="px-4 py-3 font-medium">Détenu</th>
                    <th className="px-4 py-3 font-medium">Entrée / Échéance</th>
                    <th className="px-4 py-3 font-medium">Réf. judiciaire</th>
                    <th className="px-4 py-3 font-medium">Statut</th>
                    <th className="px-4 py-3 font-medium text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInc.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                        Aucune incarcération enregistrée.
                      </td>
                    </tr>
                  ) : (
                    filteredInc.map((inc) => {
                      const isClosed = inc.status === 'LIBERE';
                      return (
                        <tr key={inc.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            {inc.prisonRegisterNo}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{inc.inmateName}</div>
                            <div className="text-xs text-slate-500 font-mono">{inc.inmateMatricule}</div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            <div>Entrée : {inc.entryDate}</div>
                            <div className="text-slate-400">Prévue : {inc.expectedReleaseDate || '—'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs text-slate-700">{inc.judicialReference}</div>
                            <div className="text-xs text-slate-500 truncate max-w-xs">{inc.legalReason}</div>
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                              inc.status === 'LIBERE'
                                ? 'text-emerald-700'
                                : inc.status === 'DETENTION_PROVISOIRE'
                                  ? 'text-amber-700'
                                  : inc.status === 'TRANSFERE'
                                    ? 'text-slate-600'
                                    : 'text-blue-700'
                            }`}
                          >
                            {INCARCERATION_STATUS_LABELS[inc.status]}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => exportIncarcerationPDF(inc)}
                                title="PDF d'incarcération"
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                              >
                                <FileDown className="w-4 h-4" />
                              </button>
                              {!isClosed ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransferTarget(inc);
                                    setTransferForm({
                                      destinationFacility: '',
                                      transferDate: new Date().toISOString().slice(0, 10),
                                      reason: '',
                                      orderReference: '',
                                    });
                                  }}
                                  title="Enregistrer un transfert"
                                  className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-md cursor-pointer"
                                >
                                  <ArrowRightLeft className="w-4 h-4" />
                                </button>
                              ) : null}
                              {!isClosed && canValidateRelease ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReleaseTarget(inc);
                                    setReleaseForm({
                                      actualReleaseDate: new Date().toISOString().slice(0, 10),
                                      releaseType: 'FIN_PEINE',
                                      decisionReason: '',
                                      documentReference: `LIB-${new Date().getFullYear()}-${String(releases.length + 1).padStart(3, '0')}`,
                                    });
                                  }}
                                  title="Valider une libération"
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {tab === 'transfers' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Détenu</th>
                <th className="px-4 py-3 font-medium">Destination</th>
                <th className="px-4 py-3 font-medium">Motif</th>
                <th className="px-4 py-3 font-medium">Réf. ordre</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">Aucun transfert enregistré.</td>
                </tr>
              ) : (
                transfers.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{t.transferDate}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{t.inmateName}</td>
                    <td className="px-4 py-3 text-slate-700">{t.destinationFacility}</td>
                    <td className="px-4 py-3 text-slate-600">{t.reason}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{t.orderReference || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'releases' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Date effective</th>
                <th className="px-4 py-3 font-medium">Détenu libéré</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Référence</th>
                <th className="px-4 py-3 font-medium text-right no-print">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {releases.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">Aucune libération enregistrée.</td>
                </tr>
              ) : (
                releases.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs text-emerald-700 tabular-nums">{r.actualReleaseDate}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.inmateName}</td>
                    <td className="px-4 py-3 text-slate-700">{RELEASE_TYPE_LABELS[r.releaseType]}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.documentReference || '—'}</td>
                    <td className="px-4 py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() => exportReleasePDF(r, incarcerations.find((i) => i.id === r.incarcerationId))}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        PDF Libération
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Modal nouvelle incarcération */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Enregistrer une nouvelle incarcération">
        <form onSubmit={handleCreateInc} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Détenu *</label>
            <select
              required
              value={incForm.inmateId}
              onChange={(e) => setIncForm({ ...incForm, inmateId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {activeInmatesAvailable.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.matricule} — {i.lastName.toUpperCase()} {i.firstName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Numéro d’écrou *</label>
            <input type="text" required value={incForm.prisonRegisterNo} onChange={(e) => setIncForm({ ...incForm, prisonRegisterNo: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date d’entrée *</label>
            <input type="date" required value={incForm.entryDate} onChange={(e) => setIncForm({ ...incForm, entryDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Référence judiciaire *</label>
            <input type="text" required value={incForm.judicialReference} onChange={(e) => setIncForm({ ...incForm, judicialReference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Statut initial *</label>
            <select value={incForm.status} onChange={(e) => setIncForm({ ...incForm, status: e.target.value as IncarcerationStatus })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="EN_COURS">En cours (Condamné)</option>
              <option value="DETENTION_PROVISOIRE">Détention provisoire</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Motif légal *</label>
            <input type="text" required value={incForm.legalReason} onChange={(e) => setIncForm({ ...incForm, legalReason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Décision de justice</label>
            <input type="text" value={incForm.courtDecision} onChange={(e) => setIncForm({ ...incForm, courtDecision: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Durée de la peine (mois)</label>
            <input type="number" min={0} max={1200} value={incForm.sentenceMonths} onChange={(e) => setIncForm({ ...incForm, sentenceMonths: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date prévisionnelle de libération</label>
            <input type="date" value={incForm.expectedReleaseDate} onChange={(e) => setIncForm({ ...incForm, expectedReleaseDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Observations</label>
            <textarea rows={2} value={incForm.observations} onChange={(e) => setIncForm({ ...incForm, observations: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setNewOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal transfert */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Enregistrer un transfert"
        subtitle={transferTarget ? `${transferTarget.inmateName} · Écrou ${transferTarget.prisonRegisterNo}` : ''}
        size="md"
      >
        <form onSubmit={handleTransfer} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Établissement de destination *</label>
            <input type="text" required value={transferForm.destinationFacility} onChange={(e) => setTransferForm({ ...transferForm, destinationFacility: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date du transfert *</label>
            <input type="date" required value={transferForm.transferDate} onChange={(e) => setTransferForm({ ...transferForm, transferDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motif *</label>
            <input type="text" required value={transferForm.reason} onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Référence d’ordre</label>
            <input type="text" value={transferForm.orderReference} onChange={(e) => setTransferForm({ ...transferForm, orderReference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setTransferTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Validation…' : 'Confirmer le transfert'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal libération */}
      <Modal
        open={Boolean(releaseTarget)}
        onClose={() => setReleaseTarget(null)}
        title="Valider une libération officielle"
        subtitle={releaseTarget ? `${releaseTarget.inmateName} · Écrou ${releaseTarget.prisonRegisterNo}` : ''}
        size="md"
      >
        <form onSubmit={handleRelease} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date effective de libération *</label>
            <input type="date" required value={releaseForm.actualReleaseDate} onChange={(e) => setReleaseForm({ ...releaseForm, actualReleaseDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type de libération *</label>
            <select value={releaseForm.releaseType} onChange={(e) => setReleaseForm({ ...releaseForm, releaseType: e.target.value as ReleaseType })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {(Object.keys(RELEASE_TYPE_LABELS) as ReleaseType[]).map((k) => (
                <option key={k} value={k}>
                  {RELEASE_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motif / Décision judiciaire *</label>
            <input type="text" required value={releaseForm.decisionReason} onChange={(e) => setReleaseForm({ ...releaseForm, decisionReason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Référence du billet de libération</label>
            <input type="text" value={releaseForm.documentReference} onChange={(e) => setReleaseForm({ ...releaseForm, documentReference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setReleaseTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Validation…' : 'Acter la libération'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
