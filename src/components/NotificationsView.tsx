import { useState } from 'react';
import { Bell, Plus, Send } from 'lucide-react';
import { recordNotification } from '../lib/firestoreService';
import type {
  NotificationChannel,
  NotificationRecord,
  UserProfile,
} from '../types/models';
import { Modal } from './Modal';

interface NotificationsViewProps {
  user: UserProfile;
  notifications: NotificationRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function NotificationsView({
  user,
  notifications,
  onRefresh,
  onNotify,
}: NotificationsViewProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    channel: 'INTERNE' as NotificationChannel,
    recipientContact: '',
    eventType: 'ALERTE_OPERATIONNELLE',
    subject: '',
    message: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await recordNotification({ user, ...form });
      onNotify(
        'success',
        form.channel === 'INTERNE'
          ? 'Notification interne envoyée.'
          : 'Notification mise en file d’attente (passerelle Mailtrap / Twilio côté serveur).',
      );
      setOpen(false);
      await onRefresh();
    } catch {
      onNotify('error', "Erreur lors de l'enregistrement de la notification.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold font-display text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">
            Historique des alertes internes, Emails (Mailtrap) et SMS / WhatsApp (Twilio).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Nouvelle notification
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
        Les alertes automatiques sont déclenchées lors de chaque nouvelle incarcération, transfert, libération ou affectation d’agent. Les clés API Mailtrap et Twilio ne sont jamais exposées dans le code client.
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Canal</th>
                <th className="px-4 py-3 font-medium">Destinataire</th>
                <th className="px-4 py-3 font-medium">Objet & message</th>
                <th className="px-4 py-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                    <Bell className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                    Aucune notification enregistrée.
                  </td>
                </tr>
              ) : (
                notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 text-xs font-mono text-slate-700 whitespace-nowrap">{n.channel}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{n.recipientContact}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{n.subject}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
                      {n.errorDetail ? <div className="text-xs text-amber-700 mt-1">{n.errorDetail}</div> : null}
                    </td>
                    <td
                      className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                        n.status === 'ENVOYE'
                          ? 'text-emerald-700'
                          : n.status === 'ECHEC'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {n.status === 'ENVOYE' ? 'Envoyée' : n.status === 'ECHEC' ? 'Échec' : 'En attente'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Composer une notification" size="md">
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Canal d’envoi *</label>
            <select
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value as NotificationChannel })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="INTERNE">Alerte interne registre</option>
              <option value="EMAIL">Email (Mailtrap SMTP)</option>
              <option value="SMS">SMS (Twilio)</option>
              <option value="WHATSAPP">WhatsApp (Twilio)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Destinataire *</label>
            <input
              type="text"
              required
              placeholder="email@domaine.bf, +226... ou service"
              value={form.recipientContact}
              onChange={(e) => setForm({ ...form, recipientContact: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Objet *</label>
            <input
              type="text"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Message *</label>
            <textarea
              rows={3}
              required
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              <Send className="w-3.5 h-3.5" />
              {saving ? 'Envoi…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
