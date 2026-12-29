import { useState } from 'react';
import { Save } from 'lucide-react';
import { updateMyProfile } from '../lib/firestoreService';
import { ROLE_LABELS, type UserProfile } from '../types/models';

interface ProfileViewProps {
  user: UserProfile;
  onRefreshProfile: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ProfileView({ user, onRefreshProfile, onNotify }: ProfileViewProps) {
  const [form, setForm] = useState({
    displayName: user.displayName || '',
    matriculePro: user.matriculePro || '',
    phone: user.phone || '',
    address: user.address || '',
    birthDate: user.birthDate || '',
    gender: (user.gender || '') as 'M' | 'F' | '',
    jobTitle: user.jobTitle || '',
    photoUrl: user.photoUrl || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.displayName.trim()) {
      onNotify('error', 'Le nom affiché est obligatoire.');
      return;
    }
    setSaving(true);
    try {
      await updateMyProfile(user.uid, form);
      await onRefreshProfile();
      onNotify('success', 'Profil mis à jour avec succès.');
    } catch {
      onNotify('error', 'Impossible de mettre à jour le profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold font-display text-slate-900">Mon profil</h1>
        <p className="text-sm text-slate-500 mt-1">
          Consultez votre rôle et mettez à jour vos informations professionnelles.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
        {form.photoUrl ? (
          <img
            src={form.photoUrl}
            alt={user.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-slate-200"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#0F172A] text-white flex items-center justify-center font-display font-semibold text-lg shrink-0">
            {user.displayName.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div>
          <h2 className="text-base font-semibold text-slate-900">{user.displayName}</h2>
          <p className="text-sm text-slate-600">{user.email}</p>
          <p className="text-xs font-medium text-blue-700 mt-1">
            {ROLE_LABELS[user.role]} · Compte {user.isActive ? 'actif' : 'inactif'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet *</label>
            <input
              type="text"
              required
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Matricule professionnel</label>
            <input
              type="text"
              value={form.matriculePro}
              onChange={(e) => setForm({ ...form, matriculePro: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fonction / Poste</label>
            <input
              type="text"
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Sexe</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value as 'M' | 'F' | '' })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Non précisé</option>
              <option value="M">Masculin</option>
              <option value="F">Féminin</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Adresse</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">URL de photo de profil</label>
            <input
              type="url"
              placeholder="https://..."
              value={form.photoUrl}
              onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Enregistrement…' : 'Enregistrer le profil'}
          </button>
        </div>
      </form>
    </div>
  );
}
