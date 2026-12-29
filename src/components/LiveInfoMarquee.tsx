import { ArrowUpRight } from 'lucide-react';
import {
  RISK_LEVEL_LABELS,
  type AppRoute,
  type CriminalZone,
  type Incarceration,
  type Inmate,
  type NotificationRecord,
  type Officer,
  type Release,
  type Transfer,
} from '../types/models';

interface LiveInfoMarqueeProps {
  inmates: Inmate[];
  officers: Officer[];
  incarcerations: Incarceration[];
  transfers: Transfer[];
  releases: Release[];
  zones: CriminalZone[];
  notifications: NotificationRecord[];
  onNavigate: (route: AppRoute) => void;
}

interface MarqueeItem {
  id: string;
  category: string;
  text: string;
  route: AppRoute;
  tone: 'blue' | 'amber' | 'green' | 'red' | 'slate';
}

const TONE_CLASS: Record<MarqueeItem['tone'], string> = {
  blue: 'text-blue-300',
  amber: 'text-amber-300',
  green: 'text-emerald-300',
  red: 'text-red-300',
  slate: 'text-slate-300',
};

export function LiveInfoMarquee({
  inmates,
  officers,
  incarcerations,
  transfers,
  releases,
  zones,
  notifications,
  onNavigate,
}: LiveInfoMarqueeProps) {
  const activeDetained = inmates.filter(
    (i) => !i.isArchived && (i.currentStatus === 'DETENU' || i.currentStatus === 'PREVENU'),
  ).length;
  const activeOfficers = officers.filter((o) => !o.isArchived && o.status === 'ACTIF').length;
  const criticalZones = zones.filter((z) => z.riskLevel === 'CRITIQUE' || z.riskLevel === 'ELEVE');
  const pendingNotifs = notifications.filter((n) => n.status === 'EN_ATTENTE').length;
  const today = new Date().toISOString().slice(0, 10);
  const nextRelease = incarcerations
    .filter((i) => i.status !== 'LIBERE' && i.expectedReleaseDate && i.expectedReleaseDate >= today)
    .sort((a, b) => (a.expectedReleaseDate ?? '').localeCompare(b.expectedReleaseDate ?? ''))[0];

  const items: MarqueeItem[] = [
    {
      id: 'detained',
      category: 'Effectif actif',
      text: `${activeDetained} détenu(s) et prévenu(s) actuellement suivis`,
      route: 'inmates',
      tone: 'blue',
    },
    {
      id: 'officers',
      category: 'Garde pénitentiaire',
      text: `${activeOfficers} agent(s) en service actif`,
      route: 'officers',
      tone: 'green',
    },
    {
      id: 'inc',
      category: 'Incarcérations',
      text: `${incarcerations.length} écrou(s) enregistrés · ${transfers.length} transfert(s) · ${releases.length} libération(s)`,
      route: 'incarcerations',
      tone: 'slate',
    },
  ];

  if (nextRelease) {
    items.push({
      id: 'next-rel',
      category: 'Prochaine échéance',
      text: `${nextRelease.inmateName} — prévue le ${nextRelease.expectedReleaseDate}`,
      route: 'incarcerations',
      tone: 'amber',
    });
  }

  for (const z of criticalZones.slice(0, 2)) {
    items.push({
      id: `zone-${z.id}`,
      category: `Zone ${RISK_LEVEL_LABELS[z.riskLevel]}`,
      text: `${z.name} (${z.aggregatedIncidents} incidents agrégés)`,
      route: 'zones',
      tone: z.riskLevel === 'CRITIQUE' ? 'red' : 'amber',
    });
  }

  if (pendingNotifs > 0) {
    items.push({
      id: 'notifs',
      category: 'Notifications',
      text: `${pendingNotifs} alerte(s) en attente d’envoi externe`,
      route: 'notifications',
      tone: 'amber',
    });
  }

  // Duplique la séquence pour une boucle infinie sans coupure
  const loopItems = [...items, ...items];

  return (
    <div className="maco-marquee-container relative overflow-hidden rounded-xl bg-[#0F172A] text-white border border-slate-800 no-print">
      <div className="flex items-center">
        <div className="shrink-0 z-10 bg-[#1D4ED8] px-3.5 py-2.5 text-xs font-medium tracking-wide whitespace-nowrap">
          Fil opérationnel MACO
        </div>
        <div className="overflow-hidden flex-1 py-2.5">
          <div className="maco-marquee-track items-center">
            {loopItems.map((item, idx) => (
              <button
                key={`${item.id}-${idx}`}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="inline-flex items-center gap-2 px-6 text-xs hover:text-white transition-colors cursor-pointer whitespace-nowrap group"
              >
                <span className={`font-semibold ${TONE_CLASS[item.tone]}`}>{item.category}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-200 group-hover:underline underline-offset-4">
                  {item.text}
                </span>
                <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-white transition-colors" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
