import { useMemo, useState } from 'react';
import { FileDown, Search } from 'lucide-react';
import { exportCSV } from '../lib/exportUtils';
import type { ActivityLog } from '../types/models';

interface AuditLogsViewProps {
  logs: ActivityLog[];
}

function formatTs(log: ActivityLog): string {
  const ts = log.createdAt;
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(ts.toDate());
}

export function AuditLogsView({ logs }: AuditLogsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      `${l.action} ${l.userEmail} ${l.targetModel} ${l.description}`.toLowerCase().includes(q),
    );
  }, [logs, searchTerm]);

  const handleExport = () => {
    exportCSV(
      `journal_audit_maco_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Utilisateur', 'Rôle', 'Action', 'Entité', 'ID Cible', 'Description'],
      filtered.map((l) => [
        formatTs(l),
        l.userEmail,
        l.userRole,
        l.action,
        l.targetModel,
        l.targetId,
        l.description,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold font-display text-slate-900">Journal d’audit</h1>
          <p className="text-sm text-slate-500 mt-1">
            Historique immuable des créations, modifications, transferts, libérations et archivages.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer no-print"
        >
          <FileDown className="w-3.5 h-3.5" />
          Exporter CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrer par action, utilisateur, module ou description…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Horodatage</th>
                <th className="px-4 py-3 font-medium">Acteur</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                    Aucune entrée dans le journal d’audit.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTs(log)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-900">{log.userEmail}</div>
                      <div className="text-xs text-slate-400">{log.userRole}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-blue-700 whitespace-nowrap">
                      {log.action} · {log.targetModel}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{log.description}</td>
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
