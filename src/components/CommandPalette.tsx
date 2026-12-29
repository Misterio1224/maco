import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  FileDown,
  FileText,
  LayoutDashboard,
  MapPin,
  Search,
  UserCog,
  Users,
} from 'lucide-react';
import {
  INMATE_STATUS_LABELS,
  RISK_LEVEL_LABELS,
  type AppRoute,
  type CriminalZone,
  type Incarceration,
  type Inmate,
  type Officer,
} from '../types/models';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onExportReport: () => void;
  inmates: Inmate[];
  officers: Officer[];
  incarcerations: Incarceration[];
  zones: CriminalZone[];
}

interface SearchHit {
  id: string;
  group: string;
  label: string;
  detail: string;
  icon: typeof Search;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onExportReport,
  inmates,
  officers,
  incarcerations,
  zones,
}: CommandPaletteProps) {
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQueryText('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = queryText.trim().toLowerCase();
    const go = (route: AppRoute) => () => {
      onNavigate(route);
      onClose();
    };

    const quickActions: SearchHit[] = [
      {
        id: 'nav-dashboard',
        group: 'Navigation rapide',
        label: 'Tableau de bord',
        detail: 'KPI, graphiques et synthèses en direct',
        icon: LayoutDashboard,
        action: go('dashboard'),
      },
      {
        id: 'nav-inmates',
        group: 'Navigation rapide',
        label: 'Gestion des détenus',
        detail: 'Rechercher, ajouter, exporter en PDF/CSV',
        icon: Users,
        action: go('inmates'),
      },
      {
        id: 'nav-officers',
        group: 'Navigation rapide',
        label: 'Garde pénitentiaire',
        detail: 'Agents, grades et affectations',
        icon: UserCog,
        action: go('officers'),
      },
      {
        id: 'nav-inc',
        group: 'Navigation rapide',
        label: 'Incarcérations, transferts & libérations',
        detail: 'Registre d’écrou et contrôles de cohérence',
        icon: FileText,
        action: go('incarcerations'),
      },
      {
        id: 'nav-zones',
        group: 'Navigation rapide',
        label: 'Carte des zones criminogènes',
        detail: 'Cartographie interactive anonymisée à Ouagadougou',
        icon: MapPin,
        action: go('zones'),
      },
      {
        id: 'act-pdf',
        group: 'Actions',
        label: 'Télécharger le rapport statistique PDF',
        detail: 'Document officiel MACO avec zone de signatures',
        icon: FileDown,
        action: () => {
          onExportReport();
          onClose();
        },
      },
    ];

    if (!q) return quickActions;

    const hits: SearchHit[] = quickActions.filter((a) =>
      `${a.label} ${a.detail}`.toLowerCase().includes(q),
    );

    for (const i of inmates) {
      const hay = `${i.matricule} ${i.lastName} ${i.firstName} ${i.judicialReference ?? ''}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `inm-${i.id}`,
          group: 'Détenus',
          label: `${i.lastName.toUpperCase()} ${i.firstName}`,
          detail: `${i.matricule} · ${INMATE_STATUS_LABELS[i.currentStatus]}`,
          icon: Users,
          action: go('inmates'),
        });
      }
      if (hits.length >= 20) break;
    }

    for (const o of officers) {
      const hay = `${o.matriculePro} ${o.lastName} ${o.firstName} ${o.rank}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `off-${o.id}`,
          group: 'Garde pénitentiaire',
          label: `${o.lastName.toUpperCase()} ${o.firstName}`,
          detail: `${o.matriculePro} · ${o.rank}`,
          icon: UserCog,
          action: go('officers'),
        });
      }
      if (hits.length >= 24) break;
    }

    for (const inc of incarcerations) {
      const hay = `${inc.prisonRegisterNo} ${inc.inmateName} ${inc.judicialReference}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `inc-${inc.id}`,
          group: 'Incarcérations',
          label: `Écrou ${inc.prisonRegisterNo}`,
          detail: `${inc.inmateName} · ${inc.judicialReference}`,
          icon: FileText,
          action: go('incarcerations'),
        });
      }
      if (hits.length >= 28) break;
    }

    for (const z of zones) {
      const hay = `${z.name} ${z.locationLabel} ${z.mainCategory ?? ''}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `zone-${z.id}`,
          group: 'Zones criminogènes',
          label: z.name,
          detail: `${z.locationLabel} · Risque ${RISK_LEVEL_LABELS[z.riskLevel]}`,
          icon: MapPin,
          action: go('zones'),
        });
      }
    }

    return hits.slice(0, 14);
  }, [queryText, inmates, officers, incarcerations, zones, onNavigate, onClose, onExportReport]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] p-4 no-print"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Recherche globale MACO"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Rechercher un détenu, matricule, agent, écrou, zone ou action…"
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
              />
              <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono text-slate-500 border border-slate-200 rounded">
                ESC
              </kbd>
            </div>

            <div className="max-h-[55vh] overflow-y-auto py-2">
              {results.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  Aucun résultat pour « {queryText} ».
                </div>
              ) : (
                <ul className="divide-y divide-slate-50">
                  {results.map((hit) => {
                    const Icon = hit.icon;
                    return (
                      <li key={hit.id}>
                        <button
                          type="button"
                          onClick={hit.action}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/70 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">{hit.label}</p>
                              <p className="text-xs text-slate-500 truncate">
                                {hit.group} · {hit.detail}
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-700 shrink-0" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
