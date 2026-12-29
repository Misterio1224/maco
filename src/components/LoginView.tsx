import { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Lock, FileText, MapPin } from 'lucide-react';
import { MACO_CONFIG } from '../lib/firebase';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

const LOGIN_PILLARS = [
  'Registre électronique sécurisé',
  'Contrôle d’accès RBAC strict',
  'Traçabilité Firestore immuable',
  'Documents officiels PDF & CSV',
  'Cartographie anonymisée de Ouagadougou',
  'Synchronisation temps réel',
];

export function LoginView({ onSignIn, error }: LoginViewProps) {
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  const loopPillars = [...LOGIN_PILLARS, ...LOGIN_PILLARS];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Panneau institutionnel gauche avec photographie architecturale */}
      <div className="relative lg:w-[56%] bg-[#0F172A] text-white overflow-hidden flex flex-col justify-between min-h-[420px] lg:min-h-screen">
        <motion.img
          src="/src/assets/images/maco_login_hero_1798554511912.jpg"
          alt="Siège administratif moderne à Ouagadougou"
          referrerPolicy="no-referrer"
          initial={{ scale: 1.06, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/75 to-[#0F172A]/45"
        />

        <div className="relative z-10 p-8 sm:p-12 lg:p-16">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-xs font-medium tracking-wider text-blue-200 uppercase mb-6"
          >
            Burkina Faso · Administration pénitentiaire
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="text-3xl sm:text-4xl lg:text-5xl font-semibold font-display leading-tight text-white max-w-xl text-balance"
          >
            {MACO_CONFIG.establishmentName}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-5 text-sm sm:text-base text-slate-200 leading-relaxed max-w-lg"
          >
            Plateforme centralisée de gestion des détenus, des agents pénitentiaires, des incarcérations et de la cartographie préventive des zones criminogènes.
          </motion.p>
        </div>

        <div className="relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25 }}
            className="px-8 sm:px-12 lg:px-16 pb-8 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Contrôle d’accès par rôle</p>
                <p className="text-slate-300 text-xs mt-0.5">Administrateur, Directeur et Agent pénitentiaire.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Traçabilité intégrale</p>
                <p className="text-slate-300 text-xs mt-0.5">Journal d’audit immuable et sécurisation Firestore.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Documents officiels PDF</p>
                <p className="text-slate-300 text-xs mt-0.5">Fiches détenus, écrous, libérations et rapports.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Cartographie anonymisée</p>
                <p className="text-slate-300 text-xs mt-0.5">Zones criminogènes centrées sur Ouagadougou.</p>
              </div>
            </div>
          </motion.div>

          {/* Bande déroulante institutionnelle */}
          <div className="maco-marquee-container border-t border-white/15 bg-slate-950/60 backdrop-blur-xs overflow-hidden py-3">
            <div className="maco-marquee-track maco-marquee-slow items-center text-xs text-slate-200 tracking-wide">
              {loopPillars.map((label, idx) => (
                <span key={idx} className="inline-flex items-center whitespace-nowrap px-6">
                  <span>{label}</span>
                  <span className="ml-6 text-blue-400">·</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Panneau de connexion droit */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm"
        >
          <p className="text-xs font-medium text-blue-700 mb-1">Portail authentifié</p>
          <h2 className="text-2xl font-semibold font-display text-slate-900 mb-2">Connexion</h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-8">
            Connectez-vous avec votre compte autorisé Google pour accéder au registre électronique de la {MACO_CONFIG.shortName}.
          </p>

          {error ? (
            <div className="mb-6 p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm">
              {error}
            </div>
          ) : null}

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            onClick={handleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[#1D4ED8] hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4 bg-white rounded-sm p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            {loading ? 'Connexion en cours…' : 'Se connecter avec Google'}
          </motion.button>

          <p className="mt-6 text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-5">
            Conformément au principe du moindre privilège, tout nouveau compte est initialement créé avec le rôle <strong className="font-medium text-slate-700">Agent pénitentiaire</strong> jusqu’à attribution éventuelle de privilèges supérieurs par l’Administrateur.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
