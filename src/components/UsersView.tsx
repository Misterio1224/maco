import { useState } from 'react';
import { Shield } from 'lucide-react';
import { adminUpdateUserRole } from '../lib/firestoreService';
import { ROLE_LABELS, type UserProfile, type UserRole } from '../types/models';

interface UsersViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function UsersView({ currentUser, users, onRefresh, onNotify }: UsersViewProps) {
  const isAdmin = currentUser.role === 'ADMIN';
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const handleRoleChange = async (target: UserProfile, newRole: UserRole) => {
    setBusyUid(target.uid);
    try {
      await adminUpdateUserRole(currentUser, target.uid, newRole, target.isActive);
      onNotify('success', `Rôle de ${target.displayName} mis à jour (${ROLE_LABELS[newRole]}).`);
      await onRefresh();
    } catch {
      onNotify('error', 'Modification refusée (réservée à l’Administrateur).');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleActive = async (target: UserProfile) => {
    if (target.uid === currentUser.uid) {
      onNotify('error', 'Vous ne pouvez pas désactiver votre propre compte administrateur.');
      return;
    }
    setBusyUid(target.uid);
    try {
      await adminUpdateUserRole(currentUser, target.uid, target.role, !target.isActive);
      onNotify('success', target.isActive ? 'Compte désactivé.' : 'Compte réactivé.');
      await onRefresh();
    } catch {
      onNotify('error', 'Action refusée.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold font-display text-slate-900">Comptes et rôles</h1>
        <p className="text-sm text-slate-500 mt-1">
          Application du principe du moindre privilège : seul l’Administrateur peut modifier les rôles et statuts d’activation.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Utilisateur</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Rôle</th>
                <th className="px-4 py-3 font-medium">État</th>
                {isAdmin ? <th className="px-4 py-3 font-medium text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="px-4 py-12 text-center text-slate-500">
                    <Shield className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                    Aucun compte utilisateur listé.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{u.displayName}</div>
                      <div className="text-xs text-slate-500">{u.jobTitle || 'Personnel MACO'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      {isAdmin && u.uid !== currentUser.uid ? (
                        <select
                          value={u.role}
                          disabled={busyUid === u.uid}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="ADMIN">Administrateur</option>
                          <option value="DIRECTOR">Directeur de prison</option>
                          <option value="OFFICER">Agent pénitentiaire</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-800">{ROLE_LABELS[u.role]}</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-xs font-semibold ${u.isActive ? 'text-emerald-700' : 'text-red-700'}`}>
                      {u.isActive ? 'Actif' : 'Désactivé'}
                    </td>
                    {isAdmin ? (
                      <td className="px-4 py-3 text-right">
                        {u.uid !== currentUser.uid ? (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => handleToggleActive(u)}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          >
                            {u.isActive ? 'Désactiver' : 'Réactiver'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Vous</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
