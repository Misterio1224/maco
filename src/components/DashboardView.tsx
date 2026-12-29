import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  FileDown,
  FileText,
  MapPin,
  Printer,
  Search,
  UserCog,
  Users,
} from 'lucide-react';
import { exportStatisticalReportPDF } from '../lib/exportUtils';
import { MACO_CONFIG } from '../lib/firebase';
import {
  INMATE_STATUS_LABELS,
  RISK_LEVEL_COLORS,
  RISK_LEVEL_LABELS,
  ROLE_LABELS,
  type AppRoute,
  type CriminalZone,
  type Incarceration,
  type Inmate,
  type NotificationRecord,
  type Officer,
  type Release,
  type RiskLevel,
  type Transfer,
  type UserProfile,
} from '../types/models';
import { AnimatedNumber } from './AnimatedNumber';
import { LiveInfoMarquee } from './LiveInfoMarquee';
import { AccordionPanel } from './AccordionPanel';

interface DashboardViewProps {
  user: UserProfile;
  inmates: Inmate[];
  officers: Officer[];
  incarcerations: Incarceration[];
  transfers: Transfer[];
  releases: Release[];
  zones: CriminalZone[];
  notifications: NotificationRecord[];
  onNavigate: (route: AppRoute) => void;
  onOpenCommand: () => void;
}

const PIE_COLORS = ['#1D4ED8', '#D97706', '#16A34A', '#64748B', '#DC2626', '#334155'];

export function DashboardView({
  user,
  inmates,
  officers,
  incarcerations,
  transfers,
  releases,
  zones,
  notifications,
  onNavigate,
  onOpenCommand,
}: DashboardViewProps) {
  const [periodMonths, setPeriodMonths] = useState<6 | 12>(12);
  const [clock, setClock] = useState('');

  // Horloge officielle Africa/Ouagadougou (UTC+0)
  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Intl.DateTimeFormat('fr-FR', {
          timeZone: 'Africa/Ouagadougou',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date()),
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    const activeInmates = inmates.filter((i) => !i.isArchived);
    const currentlyDetained = activeInmates.filter(
      (i) => i.currentStatus === 'DETENU' || i.currentStatus === 'PREVENU',
    ).length;
    const releasedCount = inmates.filter((i) => i.currentStatus === 'LIBERE').length;
    const activeOfficers = officers.filter((o) => !o.isArchived && o.status === 'ACTIF').length;

    return {
      totalInmates: inmates.length,
      currentlyDetained,
      releasedCount,
      totalIncarcerations: incarcerations.length,
      activeOfficers,
      totalZones: zones.length,
    };
  }, [inmates, officers, incarcerations, zones]);

  const statusChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const inmate of inmates) {
      const label = INMATE_STATUS_LABELS[inmate.currentStatus];
      counts[label] = (counts[label] ?? 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [inmates]);

  const riskChartData = useMemo(() => {
    const levels: RiskLevel[] = ['FAIBLE', 'MODERE', 'ELEVE', 'CRITIQUE'];
    return levels.map((lvl) => ({
      name: RISK_LEVEL_LABELS[lvl],
      incidents: zones
        .filter((z) => z.riskLevel === lvl)
        .reduce((acc, z) => acc + z.aggregatedIncidents, 0),
      color: RISK_LEVEL_COLORS[lvl],
    }));
  }, [zones]);

  const monthlyFlowData = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; entrees: number; sorties: number }[] = [];
    const formatter = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' });

    for (let i = periodMonths - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: formatter.format(d),
        entrees: 0,
        sorties: 0,
      });
    }

    const indexMap = new Map(months.map((m, idx) => [m.key, idx]));
    for (const inc of incarcerations) {
      const key = (inc.entryDate || '').slice(0, 7);
      const idx = indexMap.get(key);
      if (idx !== undefined) months[idx].entrees += 1;
    }
    for (const rel of releases) {
      const key = (rel.actualReleaseDate || '').slice(0, 7);
      const idx = indexMap.get(key);
      if (idx !== undefined) months[idx].sorties += 1;
    }
    return months;
  }, [incarcerations, releases, periodMonths]);

  const upcomingReleases = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return incarcerations
      .filter((i) => i.status !== 'LIBERE' && i.expectedReleaseDate && i.expectedReleaseDate >= today)
      .sort((a, b) => (a.expectedReleaseDate ?? '').localeCompare(b.expectedReleaseDate ?? ''))
      .slice(0, 6);
  }, [incarcerations]);

  const topRiskZones = useMemo(
    () => [...zones].sort((a, b) => b.aggregatedIncidents - a.aggregatedIncidents).slice(0, 4),
    [zones],
  );

  const kpis = [
    { label: 'Total des détenus', value: stats.totalInmates, note: 'Registre global', route: 'inmates' as AppRoute },
    { label: 'Actuellement incarcérés', value: stats.currentlyDetained, note: 'Condamnés & prévenus', route: 'inmates' as AppRoute },
    { label: 'Détenus libérés', value: stats.releasedCount, note: 'Levées d’écrou', route: 'incarcerations' as AppRoute },
    { label: 'Incarcérations enregistrées', value: stats.totalIncarcerations, note: 'Total des écrous', route: 'incarcerations' as AppRoute },
    { label: 'Agents actifs', value: stats.activeOfficers, note: 'Garde pénitentiaire', route: 'officers' as AppRoute },
    { label: 'Zones criminogènes', value: stats.totalZones, note: 'Données agrégées', route: 'zones' as AppRoute },
  ];

  const quickModules = [
    { label: 'Détenus', desc: 'Fiches, import/export CSV & PDF', icon: Users, route: 'inmates' as AppRoute },
    { label: 'Garde pénitentiaire', desc: 'Agents, grades et affectations', icon: UserCog, route: 'officers' as AppRoute },
    { label: 'Incarcérations', desc: 'Écrous, transferts & libérations', icon: FileText, route: 'incarcerations' as AppRoute },
    { label: 'Carte préventive', desc: 'Zones agrégées à Ouagadougou', icon: MapPin, route: 'zones' as AppRoute },
  ];

  return (
    <div className="space-y-6">
      {/* Bannière institutionnelle éditoriale */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-2xl overflow-hidden bg-[#0F172A] text-white border border-slate-800"
      >
        <img
          src="/src/assets/images/maco_dashboard_banner_1798554511637.jpg"
          alt="Façade architecturale institutionnelle de la MACO"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A] via-[#0F172A]/85 to-[#0F172A]/35"
        />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-blue-300 capitalize">
              {clock || 'Ouagadougou'} · {ROLE_LABELS[user.role]}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold font-display text-white mt-2 text-balance">
              Bienvenue, {user.displayName.split(' ')[0]}
            </h1>
            <p className="text-sm text-slate-200 mt-2 leading-relaxed">
              Pilotage centralisé de la {MACO_CONFIG.establishmentName}. Les indicateurs ci-dessous sont calculés en direct depuis Firebase Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={onOpenCommand}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              Rechercher
              <kbd className="ml-1 px-1.5 py-0.5 text-[10px] font-mono text-slate-200 bg-slate-900/50 rounded">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() =>
                exportStatisticalReportPDF({ inmates, officers, incarcerations, releases, zones })
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Rapport PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimer
            </button>
          </div>
        </div>
      </motion.section>

      {/* Bande déroulante en direct connectée à Firestore */}
      <LiveInfoMarquee
        inmates={inmates}
        officers={officers}
        incarcerations={incarcerations}
        transfers={transfers}
        releases={releases}
        zones={zones}
        notifications={notifications}
        onNavigate={onNavigate}
      />

      {/* Grille des KPI animés */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi, idx) => (
          <motion.button
            key={kpi.label}
            type="button"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.045, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -2 }}
            onClick={() => onNavigate(kpi.route)}
            className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
              <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-700 transition-colors" />
            </div>
            <p className="text-3xl font-semibold font-display text-slate-900 mt-2">
              <AnimatedNumber value={kpi.value} />
            </p>
            <p className="text-xs text-slate-400 mt-1">{kpi.note}</p>
          </motion.button>
        ))}
      </div>

      {/* Bande horizontale d'accès rapide */}
      <div className="overflow-x-auto no-scrollbar pb-1 no-print">
        <div className="flex lg:grid lg:grid-cols-4 gap-3 min-w-max lg:min-w-0">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <motion.button
                key={mod.route}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => onNavigate(mod.route)}
                className="w-60 lg:w-auto text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-4 py-3.5 flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{mod.label}</p>
                  <p className="text-xs text-slate-500 truncate">{mod.desc}</p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Graphiques */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold font-display text-slate-900">
                Évolution des entrées et sorties
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Flux mensuels d’incarcérations et de libérations
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 no-print">
              <button
                type="button"
                onClick={() => setPeriodMonths(6)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  periodMonths === 6 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 mois
              </button>
              <button
                type="button"
                onClick={() => setPeriodMonths(12)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  periodMonths === 12 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12 mois
              </button>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyFlowData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="entrees"
                  name="Entrées"
                  stroke="#1D4ED8"
                  fill="#DBEAFE"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="sorties"
                  name="Sorties"
                  stroke="#16A34A"
                  fill="#DCFCE7"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold font-display text-slate-900">
            Répartition par statut
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Situation administrative actuelle</p>
          {statusChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              Aucune donnée à afficher.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {statusChartData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Volets déroulants opérationnels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <AccordionPanel
          title="Prochaines échéances de libération"
          subtitle="Dossiers actifs classés par date prévisionnelle"
          meta={`${upcomingReleases.length}`}
          defaultOpen={true}
        >
          {upcomingReleases.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Aucune échéance de libération à venir.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="py-2 font-medium">N° Écrou</th>
                    <th className="py-2 font-medium">Détenu</th>
                    <th className="py-2 font-medium text-right">Date prévue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingReleases.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                        {inc.prisonRegisterNo}
                      </td>
                      <td className="py-2.5 text-slate-900 font-medium">{inc.inmateName}</td>
                      <td className="py-2.5 text-right font-mono text-xs text-amber-700 tabular-nums">
                        {inc.expectedReleaseDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AccordionPanel>

        <AccordionPanel
          title="Incidents agrégés par niveau de risque"
          subtitle="Synthèse anonymisée des zones criminogènes"
          meta={`${zones.length} zones`}
          defaultOpen={true}
        >
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="incidents" name="Incidents agrégés" radius={[4, 4, 0, 0]}>
                  {riskChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AccordionPanel>
      </div>

      {/* Cartes éditoriales visuelles (Ouagadougou & Archives officielles) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] text-white min-h-[220px] flex flex-col justify-end group">
          <img
            src="/src/assets/images/maco_ouaga_aerial_1798554512098.jpg"
            alt="Vue aérienne de Ouagadougou au crépuscule"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/65 to-transparent"
          />
          <div className="relative z-10 p-6">
            <p className="text-xs font-medium text-blue-300">Cartographie préventive · Ouagadougou</p>
            <h3 className="text-lg font-semibold font-display mt-1">
              {topRiskZones.length > 0
                ? `${topRiskZones[0].name} (${topRiskZones[0].aggregatedIncidents} incidents)`
                : 'Explorer les zones criminogènes'}
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              Données géographiques strictement agrégées et anonymisées, sans aucun lien vers les fiches nominatives des détenus.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('zones')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-blue-300 cursor-pointer no-print"
            >
              Ouvrir la carte interactive <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] text-white min-h-[220px] flex flex-col justify-end group">
          <img
            src="/src/assets/images/maco_justice_archive_1798554513258.jpg"
            alt="Registre judiciaire officiel et dossiers d'archives"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/70 to-transparent"
          />
          <div className="relative z-10 p-6">
            <p className="text-xs font-medium text-blue-300">Greffe & Archivage officiel</p>
            <h3 className="text-lg font-semibold font-display mt-1">
              {incarcerations.length} écrou(s) · {releases.length} libération(s) actée(s)
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              Générez des fiches individuelles, billets de libération et rapports statistiques PDF officiels avec en-tête de la MACO et zones de signatures.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('incarcerations')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-blue-300 cursor-pointer no-print"
            >
              Consulter le registre d’écrou <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
