import { useMemo, useState } from 'react';
import {
  Archive,
  Briefcase,
  FileDown,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import {
  createAssignment,
  createOfficer,
  updateOfficer,
} from '../lib/firestoreService';
import { exportCSV, exportOfficerPDF } from '../lib/exportUtils';
import {
  OFFICER_STATUS_LABELS,
  type Officer,
  type OfficerAssignment,
  type OfficerStatus,
  type UserProfile,
} from '../types/models';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';

interface OfficersViewProps {
  user: UserProfile;
  officers: Officer[];
  assignments: OfficerAssignment[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const EMPTY_FORM = {
  matriculePro: '',
  lastName: '',
  firstName: '',
  birthDate: '',
  gender: 'M' as 'M' | 'F',
  phone: '',
  email: '',
  address: '',
  functionTitle: '',
  rank: '',
  hireDate: new Date().toISOString().slice(0, 10),
  status: 'ACTIF' as OfficerStatus,
  currentUnit: '',
};

export function OfficersView({
  user,
  officers,
  assignments,
  onRefresh,
  onNotify,
}: OfficersViewProps) {
  const canManage = user.role === 'ADMIN' || user.role === 'DIRECTOR';
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Officer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [assignOfficer, setAssignOfficer] = useState<Officer | null>(null);
  const [assignForm, setAssignForm] = useState({
    postOrUnit: '',
    functionAssigned: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    notes: '',
  });

  const [archiveTarget, setArchiveTarget] = useState<Officer | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return officers.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.matriculePro} ${o.lastName} ${o.firstName} ${o.rank} ${o.functionTitle} ${o.currentUnit ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [officers, searchTerm, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      matriculePro: `GSP-${100 + officers.length + 1}`,
    });
    setFormOpen(true);
  };

  const openEdit = (off: Officer) => {
    setEditing(off);
    setForm({
      matriculePro: off.matriculePro,
      lastName: off.lastName,
      firstName: off.firstName,
      birthDate: off.birthDate ?? '',
      gender: off.gender,
      phone: off.phone ?? '',
      email: off.email ?? '',
      address: off.address ?? '',
      functionTitle: off.functionTitle,
      rank: off.rank,
      hireDate: off.hireDate ?? '',
      status: off.status,
      currentUnit: off.currentUnit ?? '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateOfficer(user, editing.id, form);
        onNotify('success', "Fiche de l'agent mise à jour.");
      } else {
        await createOfficer(user, { ...form, isArchived: false });
        onNotify('success', 'Agent pénitentiaire enregistré.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch {
      onNotify('error', "Erreur lors de l'enregistrement de l'agent.");
    } finally {
      setSaving(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignOfficer) return;
    if (assignForm.endDate && assignForm.endDate < assignForm.startDate) {
      onNotify('error', 'La date de fin ne peut pas précéder la date de début.');
      return;
    }
    setSaving(true);
    try {
      await createAssignment(user, assignOfficer, assignForm);
      onNotify('success', "Affectation enregistrée et notification créée.");
      setAssignOfficer(null);
      await onRefresh();
    } catch {
      onNotify('error', "Impossible d'enregistrer l'affectation.");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      await updateOfficer(user, archiveTarget.id, {
        isArchived: !archiveTarget.isArchived,
        status: !archiveTarget.isArchived ? 'INACTIF' : 'ACTIF',
      });
      onNotify('success', archiveTarget.isArchived ? 'Agent réactivé.' : 'Compte agent désactivé/archivé.');
      setArchiveTarget(null);
      await onRefresh();
    } catch {
      onNotify('error', 'Action refusée.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    exportCSV(
      `agents_maco_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Matricule', 'Nom', 'Prénom', 'Sexe', 'Grade', 'Fonction', 'Affectation', 'Téléphone', 'Email', 'Recrutement', 'Statut'],
      filtered.map((o) => [
        o.matriculePro,
        o.lastName,
        o.firstName,
        o.gender,
        o.rank,
        o.functionTitle,
        o.currentUnit,
        o.phone,
        o.email,
        o.hireDate,
        OFFICER_STATUS_LABELS[o.status],
      ]),
    );
    onNotify('success', 'Export CSV des agents téléchargé.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold font-display text-slate-900">Garde pénitentiaire</h1>
          <p className="text-sm text-slate-500 mt-1">
            {filtered.length} agent(s) · Gestion des grades, fonctions, affectations et fiches PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter un agent
            </button>
          ) : null}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Rechercher par matricule, nom, grade, fonction ou unité…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Tous les statuts</option>
          {(Object.keys(OFFICER_STATUS_LABELS) as OfficerStatus[]).map((k) => (
            <option key={k} value={k}>
              {OFFICER_STATUS_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Matricule</th>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium">Grade & fonction</th>
                <th className="px-4 py-3 font-medium">Affectation</th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-4 py-3 font-medium text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Aucun agent trouvé.
                  </td>
                </tr>
              ) : (
                filtered.map((off) => (
                  <tr key={off.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {off.matriculePro}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {off.lastName.toUpperCase()} {off.firstName}
                      </div>
                      <div className="text-xs text-slate-500">{off.phone || off.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{off.rank}</div>
                      <div className="text-xs text-slate-500">{off.functionTitle}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{off.currentUnit || 'Non affecté'}</td>
                    <td
                      className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                        off.status === 'ACTIF'
                          ? 'text-emerald-700'
                          : off.status === 'SUSPENDU'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {OFFICER_STATUS_LABELS[off.status]}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => exportOfficerPDF(off)}
                          title="Fiche PDF"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAssignOfficer(off);
                                setAssignForm({
                                  postOrUnit: off.currentUnit || '',
                                  functionAssigned: off.functionTitle || '',
                                  startDate: new Date().toISOString().slice(0, 10),
                                  endDate: '',
                                  notes: '',
                                });
                              }}
                              title="Nouvelle affectation"
                              className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-md cursor-pointer"
                            >
                              <Briefcase className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(off)}
                              title="Modifier"
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(off)}
                              title={off.isArchived ? 'Réactiver' : 'Désactiver / Archiver'}
                              className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md cursor-pointer"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historique récent des affectations */}
      {assignments.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold font-display text-slate-900 mb-3">
            Historique récent des affectations
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2 font-medium">Agent</th>
                  <th className="py-2 font-medium">Unité / Poste</th>
                  <th className="py-2 font-medium">Fonction</th>
                  <th className="py-2 font-medium">Début</th>
                  <th className="py-2 font-medium">Fin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.slice(0, 8).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 font-medium text-slate-900">{a.officerName}</td>
                    <td className="py-2 text-slate-700">{a.postOrUnit}</td>
                    <td className="py-2 text-slate-600">{a.functionAssigned}</td>
                    <td className="py-2 font-mono text-slate-600">{a.startDate}</td>
                    <td className="py-2 font-mono text-slate-500">{a.endDate || 'En cours'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier l'agent — ${editing.matriculePro}` : 'Ajouter un agent pénitentiaire'}
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Matricule professionnel *</label>
            <input
              type="text"
              required
              value={form.matriculePro}
              onChange={(e) => setForm({ ...form, matriculePro: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Statut professionnel *</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as OfficerStatus })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {(Object.keys(OFFICER_STATUS_LABELS) as OfficerStatus[]).map((k) => (
                <option key={k} value={k}>
                  {OFFICER_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nom *</label>
            <input type="text" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prénom *</label>
            <input type="text" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Grade *</label>
            <input type="text" required value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fonction *</label>
            <input type="text" required value={form.functionTitle} onChange={(e) => setForm({ ...form, functionTitle: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Affectation actuelle</label>
            <input type="text" value={form.currentUnit} onChange={(e) => setForm({ ...form, currentUnit: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sexe *</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'M' | 'F' })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="M">Masculin</option>
              <option value="F">Féminin</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date de naissance</label>
            <input type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date de recrutement</label>
            <input type="date" value={form.hireDate} onChange={(e) => setForm({ ...form, hireDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
            <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Adresse</label>
            <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(assignOfficer)}
        onClose={() => setAssignOfficer(null)}
        title="Nouvelle affectation"
        subtitle={assignOfficer ? `${assignOfficer.lastName.toUpperCase()} ${assignOfficer.firstName} (${assignOfficer.matriculePro})` : ''}
        size="md"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Unité / Quartier / Poste *</label>
            <input type="text" required value={assignForm.postOrUnit} onChange={(e) => setAssignForm({ ...assignForm, postOrUnit: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fonction affectée *</label>
            <input type="text" required value={assignForm.functionAssigned} onChange={(e) => setAssignForm({ ...assignForm, functionAssigned: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date début *</label>
              <input type="date" required value={assignForm.startDate} onChange={(e) => setAssignForm({ ...assignForm, startDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date fin (optionnel)</label>
              <input type="date" value={assignForm.endDate} onChange={(e) => setAssignForm({ ...assignForm, endDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea rows={2} value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setAssignOfficer(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Enregistrement…' : 'Affecter'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title={archiveTarget?.isArchived ? 'Réactiver cet agent ?' : 'Désactiver / Archiver cet agent ?'}
        description={`Le compte professionnel ${archiveTarget?.matriculePro} sera marqué comme ${archiveTarget?.isArchived ? 'ACTIF' : 'INACTIF et archivé'}.`}
        danger={!archiveTarget?.isArchived}
        confirmLabel={archiveTarget?.isArchived ? 'Réactiver' : 'Archiver'}
        loading={saving}
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
