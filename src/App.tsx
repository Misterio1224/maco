import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Bell,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Shield,
  UserCircle2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider, MACO_CONFIG, testConnection } from './lib/firebase';
import {
  ensureUserProfile,
  fetchAllData,
} from './lib/firestoreService';
import { exportStatisticalReportPDF } from './lib/exportUtils';
import {
  ROLE_LABELS,
  type ActivityLog,
  type AppRoute,
  type CriminalZone,
  type Incarceration,
  type Inmate,
  type NotificationRecord,
  type Officer,
  type OfficerAssignment,
  type Release,
  type Transfer,
  type UserProfile,
} from './types/models';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { Toast, type ToastMessage } from './components/Toast';
import { CommandPalette } from './components/CommandPalette';
import { DashboardView } from './components/DashboardView';
import { InmatesView } from './components/InmatesView';
import { OfficersView } from './components/OfficersView';
import { IncarcerationsView } from './components/IncarcerationsView';
import { CriminalZonesView } from './components/CriminalZonesView';
import { NotificationsView } from './components/NotificationsView';
import { UsersView } from './components/UsersView';
import { AuditLogsView } from './components/AuditLogsView';
import { ProfileView } from './components/ProfileView';

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Tableau de bord',
  inmates: 'Gestion des détenus',
  officers: 'Garde pénitentiaire',
  incarcerations: 'Incarcérations',
  zones: 'Zones criminogènes',
  notifications: 'Notifications',
  users: 'Comptes et rôles',
  audit: "Journal d'audit",
  profile: 'Mon profil',
};

function MacoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [inmates, setInmates] = useState<Inmate[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [assignments, setAssignments] = useState<OfficerAssignment[]>([]);
  const [incarcerations, setIncarcerations] = useState<Incarceration[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [releases, setReleases] = useState<Release[]>([]);
  const [zones, setZones] = useState<CriminalZone[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    window.setTimeout(() => {
      setToast((current) => (current?.text === text ? null : current));
    }, 4500);
  }, []);

  const refreshData = useCallback(
    async (profileOverride?: UserProfile) => {
      const active = profileOverride ?? user;
      if (!active) return;
      setLoadingData(true);
      try {
        const isDirOrAdmin = active.role === 'ADMIN' || active.role === 'DIRECTOR';
        const data = await fetchAllData(isDirOrAdmin);
        setInmates(data.inmates);
        setOfficers(data.officers);
        setAssignments(data.assignments);
        setIncarcerations(data.incarcerations);
        setTransfers(data.transfers);
        setReleases(data.releases);
        setZones(data.zones);
        setNotifications(data.notifications);
        setUsers(data.users);
        setActivityLogs(data.activityLogs);
      } catch (err) {
        console.error(err);
        notify('error', 'Erreur lors du chargement des données Firestore.');
      } finally {
        setLoadingData(false);
      }
    },
    [user, notify],
  );

  const refreshProfile = useCallback(async () => {
    const authUser = auth.currentUser;
    if (!authUser) return;
    const profile = await ensureUserProfile(authUser);
    setUser(profile);
  }, []);

  // Raccourci clavier global Ctrl+K / Cmd+K pour la palette de recherche
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Vérification initiale de connectivité Firestore + auth state gate (monté une seule fois)
  useEffect(() => {
    void testConnection();
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setAuthError(null);
      if (!firebaseUser) {
        if (!cancelled) {
          setUser(null);
          setAuthReady(true);
        }
        return;
      }
      try {
        const profile = await ensureUserProfile(firebaseUser);
        if (cancelled) return;
        if (!profile.isActive) {
          setAuthError('Votre compte est actuellement désactivé. Contactez un Administrateur.');
          await signOut(auth);
          setUser(null);
          setAuthReady(true);
          return;
        }
        setUser(profile);
        setLoadingData(true);
        const isDirOrAdmin = profile.role === 'ADMIN' || profile.role === 'DIRECTOR';
        const data = await fetchAllData(isDirOrAdmin);
        if (!cancelled) {
          setInmates(data.inmates);
          setOfficers(data.officers);
          setAssignments(data.assignments);
          setIncarcerations(data.incarcerations);
          setTransfers(data.transfers);
          setReleases(data.releases);
          setZones(data.zones);
          setNotifications(data.notifications);
          setUsers(data.users);
          setActivityLogs(data.activityLogs);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setAuthError("Impossible d'initialiser votre profil sécurisé dans Firestore.");
        }
      } finally {
        if (!cancelled) {
          setLoadingData(false);
          setAuthReady(true);
        }
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'La connexion Google a été interrompue ou refusée.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUser(null);
    setRoute('dashboard');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-slate-500"
        >
          Initialisation de la session sécurisée…
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <LoginView onSignIn={handleSignIn} error={authError} />;
  }

  const isDirectorOrAdmin = user.role === 'ADMIN' || user.role === 'DIRECTOR';

  const navItems: { id: AppRoute; label: string; icon: typeof LayoutDashboard; restricted?: boolean }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'inmates', label: 'Détenus', icon: Users },
    { id: 'officers', label: 'Garde pénitentiaire', icon: UserCog },
    { id: 'incarcerations', label: 'Incarcérations', icon: FileText },
    { id: 'zones', label: 'Zones criminogènes', icon: MapPin },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'users', label: 'Comptes & rôles', icon: Shield, restricted: true },
    { id: 'audit', label: "Journal d'audit", icon: History, restricted: true },
    { id: 'profile', label: 'Mon profil', icon: UserCircle2 },
  ];

  const visibleNav = navItems.filter((item) => !item.restricted || isDirectorOrAdmin);

  const navigate = (target: AppRoute) => {
    setRoute(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Overlay mobile */}
      <AnimatePresence>
        {mobileMenuOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        ) : null}
      </AnimatePresence>

      {/* Barre latérale institutionnelle */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#0F172A] text-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-base font-semibold font-display text-white tracking-tight">
              {MACO_CONFIG.shortName}
            </p>
            <p className="text-[11px] text-slate-400">Ouagadougou · Administration</p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`relative w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-white font-medium' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="activeNavIndicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#1D4ED8]"
                  />
                ) : null}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{user.displayName}</p>
            <p className="text-[11px] text-slate-400 truncate">{ROLE_LABELS[user.role]}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Contenu principal */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">{MACO_CONFIG.shortName}</span>
              <span className="hidden sm:inline mx-2">/</span>
              <span className="font-medium text-slate-900">{ROUTE_TITLES[route]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden md:inline">Recherche rapide</span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-white border border-slate-200 rounded">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={route}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {route === 'dashboard' ? (
                <DashboardView
                  user={user}
                  inmates={inmates}
                  officers={officers}
                  incarcerations={incarcerations}
                  transfers={transfers}
                  releases={releases}
                  zones={zones}
                  notifications={notifications}
                  onNavigate={navigate}
                  onOpenCommand={() => setCommandOpen(true)}
                />
              ) : null}

              {route === 'inmates' ? (
                <InmatesView
                  user={user}
                  inmates={inmates}
                  incarcerations={incarcerations}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'officers' ? (
                <OfficersView
                  user={user}
                  officers={officers}
                  assignments={assignments}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'incarcerations' ? (
                <IncarcerationsView
                  user={user}
                  inmates={inmates}
                  incarcerations={incarcerations}
                  transfers={transfers}
                  releases={releases}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'zones' ? (
                <CriminalZonesView
                  user={user}
                  zones={zones}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'notifications' ? (
                <NotificationsView
                  user={user}
                  notifications={notifications}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'users' && isDirectorOrAdmin ? (
                <UsersView
                  currentUser={user}
                  users={users}
                  onRefresh={() => refreshData()}
                  onNotify={notify}
                />
              ) : null}

              {route === 'audit' && isDirectorOrAdmin ? (
                <AuditLogsView logs={activityLogs} />
              ) : null}

              {route === 'profile' ? (
                <ProfileView
                  user={user}
                  onRefreshProfile={refreshProfile}
                  onNotify={notify}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={navigate}
        onExportReport={() =>
          exportStatisticalReportPDF({ inmates, officers, incarcerations, releases, zones })
        }
        inmates={inmates}
        officers={officers}
        incarcerations={incarcerations}
        zones={zones}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <MacoApp />
      </ErrorBoundary>
    </MotionConfig>
  );
}
