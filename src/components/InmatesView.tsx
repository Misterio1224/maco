import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  Eye,
  FileDown,
  FileUp,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createInmate,
  deleteInmate,
  updateInmate,
} from '../lib/firestoreService';
import {
  exportCSV,
  exportInmatePDF,
  parseCSVFile,
} from '../lib/exportUtils';
import {
  INMATE_STATUS_LABELS,
  type Incarceration,
  type Inmate,
  type InmateStatus,
  type UserProfile,
} from '../types/models';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';

interface InmatesViewProps {
  user: UserProfile;
  inmates: Inmate[];
  incarcerations: Incarceration[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PAGE_SIZE = 8;

const EMPTY_FORM = {
  matricule: '',
  lastName: '',
  firstName: '',
  birthDate: '',
  birthPlace: '',
  gender: 'M' as 'M' | 'F',
  nationality: 'Burkinabè',
  address: '',
  admissionDate: new Date().toISOString().slice(0, 10),
  legalReason: '',
  judicialReference: '',
  sentenceMonths: '',
  expectedReleaseDate: '',
  currentStatus: 'DETENU' as InmateStatus,
  photoUrl: '',
};

export function InmatesView({
  user,
  inmates,
  incarcerations,
  onRefresh,
  onNotify,
}: InmatesViewProps) {
  const canArchive = user.role === 'ADMIN' || user.role === 'DIRECTOR';
  const canDelete = user.role === 'ADMIN';
  const fileRef = useRef<HTMLInputElement>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'matricule' | 'lastName' | 'admissionDate'>('admissionDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Inmate | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<Inmate | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ mode: 'archive' | 'delete'; inmate: Inmate } | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = inmates.filter((item) => {
      if (!showArchived && item.isArchived) return false;
      if (statusFilter !== 'ALL' && item.currentStatus !== statusFilter) return false;
      if (q) {
        const hay = `${item.matricule} ${item.lastName} ${item.firstName} ${item.judicialReference ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const av = (a[sortBy] ?? '').toString().toLowerCase();
      const bv = (b[sortBy] ?? '').toString().toLowerCase();
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [inmates, searchTerm, statusFilter, showArchived, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const openCreate = () => {
    setEditing(null);
    const nextNum = String(inmates.length + 1).padStart(3, '0');
    setForm({
      ...EMPTY_FORM,
      matricule: `MACO-${new Date().getFullYear()}-${nextNum}`,
      admissionDate: new Date().toISOString().slice(0, 10),
    });
    setFormOpen(true);
  };

  const openEdit = (inmate: Inmate) => {
    setEditing(inmate);
    setForm({
      matricule: inmate.matricule,
      lastName: inmate.lastName,
      firstName: inmate.firstName,
      birthDate: inmate.birthDate ?? '',
      birthPlace: inmate.birthPlace ?? '',
      gender: inmate.gender,
      nationality: inmate.nationality ?? '',
      address: inmate.address ?? '',
      admissionDate: inmate.admissionDate,
      legalReason: inmate.legalReason ?? '',
      judicialReference: inmate.judicialReference ?? '',
      sentenceMonths: inmate.sentenceMonths !== undefined ? String(inmate.sentenceMonths) : '',
      expectedReleaseDate: inmate.expectedReleaseDate ?? '',
      currentStatus: inmate.currentStatus,
      photoUrl: inmate.photoUrl ?? '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.matricule.trim() || !form.lastName.trim() || !form.firstName.trim()) {
      onNotify('error', 'Veuillez renseigner le matricule, le nom et le prénom.');
      return;
    }
    if (form.expectedReleaseDate && form.expectedReleaseDate < form.admissionDate) {
      onNotify('error', "La date prévisionnelle de libération ne peut pas être antérieure à la date d'admission.");
      return;
    }
    const duplicate = inmates.some(
      (i) => i.matricule.toUpperCase() === form.matricule.trim().toUpperCase() && i.id !== editing?.id,
    );
    if (duplicate) {
      onNotify('error', 'Ce numéro de matricule existe déjà dans le registre.');
      return;
    }

    setSaving(true);
    try {
      const sentenceNum = form.sentenceMonths !== '' ? Number(form.sentenceMonths) : undefined;
      if (editing) {
        await updateInmate(
          user,
          editing.id,
          {
            matricule: form.matricule,
            lastName: form.lastName,
            firstName: form.firstName,
            birthDate: form.birthDate,
            birthPlace: form.birthPlace,
            gender: form.gender,
            nationality: form.nationality,
            address: form.address,
            admissionDate: form.admissionDate,
            legalReason: form.legalReason,
            judicialReference: form.judicialReference,
            sentenceMonths: sentenceNum,
            expectedReleaseDate: form.expectedReleaseDate,
            currentStatus: form.currentStatus,
            photoUrl: form.photoUrl,
          },
          canArchive,
        );
        onNotify('success', 'Dossier détenu mis à jour.');
      } else {
        await createInmate(user, {
          matricule: form.matricule,
          lastName: form.lastName,
          firstName: form.firstName,
          birthDate: form.birthDate,
          birthPlace: form.birthPlace,
          gender: form.gender,
          nationality: form.nationality,
          address: form.address,
          admissionDate: form.admissionDate,
          legalReason: form.legalReason,
          judicialReference: form.judicialReference,
          sentenceMonths: sentenceNum,
          expectedReleaseDate: form.expectedReleaseDate,
          currentStatus: form.currentStatus,
          photoUrl: form.photoUrl,
          isArchived: false,
        });
        onNotify('success', 'Nouveau détenu enregistré avec succès.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch {
      onNotify('error', "Impossible d'enregistrer le dossier (vérifiez vos permissions).");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirmTarget) return;
    setSaving(true);
    try {
      if (confirmTarget.mode === 'archive') {
        await updateInmate(
          user,
          confirmTarget.inmate.id,
          { isArchived: !confirmTarget.inmate.isArchived },
          canArchive,
        );
        onNotify('success', confirmTarget.inmate.isArchived ? 'Dossier restauré.' : 'Dossier archivé.');
      } else {
        await deleteInmate(user, confirmTarget.inmate.id, confirmTarget.inmate.matricule);
        onNotify('success', 'Dossier supprimé.');
      }
      setConfirmTarget(null);
      await onRefresh();
    } catch {
      onNotify('error', 'Action refusée ou erreur réseau.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    exportCSV(
      `detenus_maco_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Matricule', 'Nom', 'Prénom', 'Sexe', 'Naissance', 'Lieu', 'Nationalité', 'Admission', 'Motif', 'Réf. judiciaire', 'Peine (mois)', 'Libération prévue', 'Statut', 'Archivé'],
      filtered.map((i) => [
        i.matricule,
        i.lastName,
        i.firstName,
        i.gender,
        i.birthDate,
        i.birthPlace,
        i.nationality,
        i.admissionDate,
        i.legalReason,
        i.judicialReference,
        i.sentenceMonths,
        i.expectedReleaseDate,
        INMATE_STATUS_LABELS[i.currentStatus],
        i.isArchived ? 'Oui' : 'Non',
      ]),
    );
    onNotify('success', 'Export CSV téléchargé.');
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseCSVFile(file);
      let imported = 0;
      for (const r of rows.slice(0, 50)) {
        const matricule = r.matricule || `IMP-${Date.now()}-${imported}`;
        const lastName = r.nom || r.lastname || '';
        const firstName = r.prénom || r.prenom || r.firstname || '';
        if (!lastName || !firstName) continue;
        await createInmate(user, {
          matricule,
          lastName,
          firstName,
          gender: (r.sexe || r.gender || 'M').toUpperCase().startsWith('F') ? 'F' : 'M',
          birthDate: r.naissance || r.birthdate || '',
          birthPlace: r.lieu || r.birthplace || '',
          nationality: r.nationalité || r.nationalite || r.nationality || 'Burkinabè',
          address: r.adresse || r.address || '',
          admissionDate: r.admission || r.admissiondate || new Date().toISOString().slice(0, 10),
          legalReason: r.motif || r.legalreason || '',
          judicialReference: r['réf. judiciaire'] || r.reference || '',
          expectedReleaseDate: r['libération prévue'] || '',
          currentStatus: 'DETENU',
          photoUrl: '',
          isArchived: false,
        });
        imported += 1;
      }
      onNotify('success', `${imported} dossier(s) importé(s) depuis le CSV.`);
      await onRefresh();
    } catch {
      onNotify('error', "Erreur lors de l'import CSV.");
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const statusTextColor = (s: InmateStatus) => {
    switch (s) {
      case 'DETENU':
        return 'text-blue-700';
      case 'PREVENU':
        return 'text-amber-700';
      case 'LIBERE':
        return 'text-emerald-700';
      case 'EVADE':
      case 'DECEDE':
        return 'text-red-700';
      default:
        return 'text-slate-600';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold font-display text-slate-900">Gestion des détenus</h1>
          <p className="text-sm text-slate-500 mt-1">
            {filtered.length} dossier(s) affiché(s) · Recherche, filtrage, tri, import/export et fiches PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImportCSV} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            Importer CSV
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un détenu
          </button>
        </div>
      </div>

      {/* Barre de recherche & filtres */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder="Rechercher par nom, prénom, matricule ou référence judiciaire…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
        >
          <option value="ALL">Tous les statuts</option>
          {(Object.keys(INMATE_STATUS_LABELS) as InmateStatus[]).map((key) => (
            <option key={key} value={key}>
              {INMATE_STATUS_LABELS[key]}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 px-2 whitespace-nowrap cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-slate-300 text-blue-700"
          />
          Inclure archivés
        </label>
      </div>

      {/* Tableau */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <button type="button" onClick={() => toggleSort('matricule')} className="inline-flex items-center gap-1 cursor-pointer">
                    Matricule <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">
                  <button type="button" onClick={() => toggleSort('lastName')} className="inline-flex items-center gap-1 cursor-pointer">
                    Nom et prénom <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">Réf. judiciaire</th>
                <th className="px-4 py-3 font-medium">
                  <button type="button" onClick={() => toggleSort('admissionDate')} className="inline-flex items-center gap-1 cursor-pointer">
                    Admission <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-4 py-3 font-medium text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                    Aucun détenu ne correspond aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                paginated.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {item.matricule}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {item.lastName.toUpperCase()} {item.firstName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.gender === 'M' ? 'Masculin' : 'Féminin'} · {item.nationality || '—'}
                        {item.isArchived ? ' · Archivé' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {item.judicialReference || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {item.admissionDate}
                    </td>
                    <td className={`px-4 py-3 text-xs font-semibold ${statusTextColor(item.currentStatus)} whitespace-nowrap`}>
                      {INMATE_STATUS_LABELS[item.currentStatus]}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelected(item)}
                          title="Voir la fiche"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title="Modifier"
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportInmatePDF(
                              item,
                              incarcerations.filter((inc) => inc.inmateId === item.id),
                            )
                          }
                          title="Télécharger la fiche PDF"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        {canArchive ? (
                          <button
                            type="button"
                            onClick={() => setConfirmTarget({ mode: 'archive', inmate: item })}
                            title={item.isArchived ? 'Restaurer' : 'Archiver'}
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md cursor-pointer"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => setConfirmTarget({ mode: 'delete', inmate: item })}
                            title="Supprimer définitivement"
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 no-print">
          <span>
            Page <strong className="tabular-nums">{page}</strong> sur <strong className="tabular-nums">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Précédent
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Suivant
            </button>
          </div>
        </div>
      </div>

      {/* Modal création / modification */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier le détenu — ${editing.matricule}` : 'Ajouter un nouveau détenu'}
        subtitle="Les champs marqués * sont obligatoires."
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Numéro de matricule *</label>
            <input
              type="text"
              required
              disabled={Boolean(editing && !canArchive)}
              value={form.matricule}
              onChange={(e) => setForm({ ...form, matricule: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Statut *</label>
            <select
              value={form.currentStatus}
              onChange={(e) => setForm({ ...form, currentStatus: e.target.value as InmateStatus })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {(Object.keys(INMATE_STATUS_LABELS) as InmateStatus[]).map((key) => (
                <option key={key} value={key}>
                  {INMATE_STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nom *</label>
            <input
              type="text"
              required
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prénom *</label>
            <input
              type="text"
              required
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date de naissance</label>
            <input
              type="date"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Lieu de naissance</label>
            <input
              type="text"
              value={form.birthPlace}
              onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sexe *</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value as 'M' | 'F' })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="M">Masculin</option>
              <option value="F">Féminin</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nationalité</label>
            <input
              type="text"
              value={form.nationality}
              onChange={(e) => setForm({ ...form, nationality: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Adresse connue</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date d’admission *</label>
            <input
              type="date"
              required
              value={form.admissionDate}
              onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Référence judiciaire</label>
            <input
              type="text"
              value={form.judicialReference}
              onChange={(e) => setForm({ ...form, judicialReference: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Motif légal de détention</label>
            <input
              type="text"
              value={form.legalReason}
              onChange={(e) => setForm({ ...form, legalReason: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Durée de la peine (mois)</label>
            <input
              type="number"
              min={0}
              max={1200}
              value={form.sentenceMonths}
              onChange={(e) => setForm({ ...form, sentenceMonths: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date prévisionnelle de libération</label>
            <input
              type="date"
              value={form.expectedReleaseDate}
              onChange={(e) => setForm({ ...form, expectedReleaseDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-end gap-3 pt-3 border-t border-slate-200 mt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer les modifications' : 'Créer le dossier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Fiche détaillée */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.lastName.toUpperCase()} ${selected.firstName}` : ''}
        subtitle={selected ? `Matricule ${selected.matricule} · ${INMATE_STATUS_LABELS[selected.currentStatus]}` : ''}
      >
        {selected ? (
          <div className="space-y-5 text-sm">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-slate-500">Date et lieu de naissance</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {selected.birthDate || '—'} à {selected.birthPlace || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Sexe & nationalité</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {selected.gender === 'M' ? 'Masculin' : 'Féminin'} · {selected.nationality || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Adresse</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{selected.address || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Date d’admission</dt>
                <dd className="font-mono text-xs text-slate-900 mt-0.5">{selected.admissionDate}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Référence judiciaire</dt>
                <dd className="font-mono text-xs text-slate-900 mt-0.5">{selected.judicialReference || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Motif légal de détention</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{selected.legalReason || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Durée de la peine</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {selected.sentenceMonths ? `${selected.sentenceMonths} mois` : 'Non applicable / provisoire'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Libération prévisionnelle</dt>
                <dd className="font-mono text-xs text-slate-900 mt-0.5">{selected.expectedReleaseDate || '—'}</dd>
              </div>
            </dl>
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() =>
                  exportInmatePDF(
                    selected,
                    incarcerations.filter((inc) => inc.inmateId === selected.id),
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                Télécharger la fiche PDF
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.mode === 'delete'
            ? 'Supprimer définitivement ce dossier ?'
            : confirmTarget?.inmate.isArchived
              ? 'Restaurer ce dossier détenu ?'
              : 'Archiver ce dossier détenu ?'
        }
        description={
          confirmTarget?.mode === 'delete'
            ? `Cette action supprimera définitivement le dossier ${confirmTarget.inmate.matricule}. Préférez l'archivage logique pour conserver la traçabilité judiciaire.`
            : `Le dossier ${confirmTarget?.inmate.matricule} sera ${confirmTarget?.inmate.isArchived ? 'remis dans les dossiers actifs' : 'placé dans les archives'}.`
        }
        danger={confirmTarget?.mode === 'delete'}
        confirmLabel={
          confirmTarget?.mode === 'delete'
            ? 'Supprimer'
            : confirmTarget?.inmate.isArchived
              ? 'Restaurer'
              : 'Archiver'
        }
        loading={saving}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
