import React, { Suspense, lazy, useState } from 'react';
import {
  FileText, BookOpen, Film, Rocket, Smartphone, LayoutGrid, Sparkles, ArrowRight,
  ExternalLink, CheckCircle2, Layers, ShieldCheck, Cpu, Loader2
} from 'lucide-react';
import { ReavaLogo, ThemeToggle, AISettingsModal, ReavaErrorBoundary, getAIConfig } from '@reava/core';

const OfficeApp = lazy(() => import('@reava/office'));
const NotesApp = lazy(() => import('@reava/notes'));
const NotesMobileApp = lazy(() => import('@reava/notes-mobile'));
const TokApp = lazy(() => import('@reava/tok'));
const PitchApp = lazy(() => import('@reava/pitch'));

type AppView = 'home' | 'office' | 'notes' | 'notes-mobile' | 'tok' | 'pitch';

interface SolutionCard {
  id: Exclude<AppView, 'home'>;
  name: string;
  tagline: string;
  description: string;
  gradient: string;
  badge: string;
  soloPort: number;
  soloCmd: string;
  features: string[];
  icon: React.ReactNode;
}

const SOLUTIONS: SolutionCard[] = [
  {
    id: 'office',
    name: 'REava Office',
    tagline: 'Word • Excel • PowerPoint',
    description: 'Suite bureautique complète dans le navigateur : rédaction Word (.docx), tableur Excel à formules & graphiques (.xlsx) et studio PowerPoint (.pptx).',
    gradient: 'from-blue-600 via-indigo-600 to-emerald-500',
    badge: 'Bureautique Pro',
    soloPort: 5171,
    soloCmd: 'npm run dev:office',
    features: ['Import/Export .docx', 'Formules Excel + .xlsx', 'Slides + Export .pptx'],
    icon: <FileText className="w-6 h-6 text-white" />,
  },
  {
    id: 'notes',
    name: 'REava Notes',
    tagline: 'Carnet Automatique & Visio IA',
    description: 'Carnet de notes intelligent couplé à un appel vidéo WebRTC avec transcription temps réel et génération automatique de comptes-rendus via API IA.',
    gradient: 'from-indigo-600 via-cyan-600 to-teal-500',
    badge: 'Visio + IA API',
    soloPort: 5172,
    soloCmd: 'npm run dev:notes',
    features: ['Appel Vidéo WebRTC', 'Transcription Live', 'Synthèse & Actions IA'],
    icon: <BookOpen className="w-6 h-6 text-white" />,
  },
  {
    id: 'tok',
    name: 'REavaTok',
    tagline: 'Plateforme Vidéo Courte Verticale',
    description: 'Expérience vidéo verticale fluide type TikTok avec scroll-snap, likes double-tap, commentaires, abonnements et studio de création caméra/upload.',
    gradient: 'from-rose-600 via-fuchsia-600 to-cyan-500',
    badge: 'Vidéo Sociale',
    soloPort: 5173,
    soloCmd: 'npm run dev:tok',
    features: ['Flux Vertical Autoplay', 'Studio Caméra / Upload', 'Commentaires & Favoris'],
    icon: <Film className="w-6 h-6 text-white" />,
  },
  {
    id: 'pitch',
    name: 'REava Pitch',
    tagline: 'Carnet de Pitch & Questions Investisseurs',
    description: 'Compagnon dédié aux fondateurs : banque de questions VC classées par thème, score de préparation chiffré, simulateur Partner VC IA et chronomètre 45s.',
    gradient: 'from-violet-600 via-purple-600 to-amber-500',
    badge: 'Spécial Fondateurs',
    soloPort: 5174,
    soloCmd: 'npm run dev:pitch',
    features: ['Banque Q&A Investisseurs', 'Simulateur VC IA', 'Chrono Pitch & 45s Q&A'],
    icon: <Rocket className="w-6 h-6 text-white" />,
  },
  {
    id: 'notes-mobile',
    name: 'REava Notes Mobile',
    tagline: 'Version Téléphone PWA',
    description: 'Interface conçue pour le pouce sur smartphone : capture vocale 1-tap, appels vidéo mobiles, notes hors-ligne IndexedDB et installation écran d’accueil.',
    gradient: 'from-emerald-600 via-cyan-600 to-blue-600',
    badge: 'Mobile PWA',
    soloPort: 5175,
    soloCmd: 'npm run dev:notes-mobile',
    features: ['Navigation Pouce', 'Dictée Vocale 1-Tap', 'Installable iOS/Android'],
    icon: <Smartphone className="w-6 h-6 text-white" />,
  },
];

export function HubApp() {
  const [activeApp, setActiveApp] = useState<AppView>('home');
  const [aiOpen, setAiOpen] = useState(false);
  const aiCfg = getAIConfig();

  const navItems: { id: AppView; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'REava Hub', shortLabel: 'Hub', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'office', label: 'Office', shortLabel: 'Office', icon: <FileText className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes & Visio', shortLabel: 'Notes', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'tok', label: 'REavaTok', shortLabel: 'Tok', icon: <Film className="w-4 h-4" /> },
    { id: 'pitch', label: 'Pitch VC', shortLabel: 'Pitch', icon: <Rocket className="w-4 h-4" /> },
    { id: 'notes-mobile', label: 'Notes Mobile', shortLabel: 'Mobile', icon: <Smartphone className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#070b14] text-slate-900 dark:text-white">
      {/* Unified REava Top Navigation Bar */}
      <header className="no-print shrink-0 h-14 px-4 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-3 z-30">
        <button onClick={() => setActiveApp('home')} className="hover:opacity-90 transition">
          <ReavaLogo size={30} subtitle="Suite" />
        </button>

        <nav className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200/70 dark:border-slate-800">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveApp(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeApp === item.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">IA : {aiCfg.provider.toUpperCase()}</span>
          </button>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        {activeApp === 'home' ? (
          <div className="h-full overflow-y-auto">
            {/* Hero Section */}
            <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800/80 bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 dark:from-indigo-950/35 dark:via-[#070b14] dark:to-[#070b14]">
              <div className="max-w-7xl mx-auto px-6 py-12 sm:py-16 text-center space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5" /> Écosystème Unifié REava • Validé par le Conseil des 10 Agents (10/10)
                </div>

                <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight max-w-4xl mx-auto">
                  Toutes vos solutions sous une seule bannière :{' '}
                  <span className="bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400 bg-clip-text text-transparent">
                    REava
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
                  Bureautique <strong>REava Office</strong>, Carnet & Visio IA <strong>REava Notes</strong> (Desktop & Mobile PWA), Vidéo courte <strong>REavaTok</strong> et Q&A investisseurs <strong>REava Pitch</strong>. Utilisables ensemble ici ou chacune en version solo.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setActiveApp('office')}
                    className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 inline-flex items-center gap-2 transition"
                  >
                    Ouvrir REava Office <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveApp('notes')}
                    className="px-6 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 font-bold text-sm inline-flex items-center gap-2 transition"
                  >
                    Lancer Appel Vidéo & Notes IA
                  </button>
                  <button
                    onClick={() => setAiOpen(true)}
                    className="px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 font-bold text-sm inline-flex items-center gap-2 transition"
                  >
                    <Cpu className="w-4 h-4 text-cyan-500" /> Configurer votre API IA
                  </button>
                </div>
              </div>
            </section>

            {/* Solutions Grid */}
            <section className="max-w-7xl mx-auto px-6 py-12 space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight">Les Solutions REava</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Lancez instantanément chaque application dans le Hub unifié ou démarrez sa version Solo dédiée.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5"><Layers className="w-4 h-4 text-indigo-500" /> 5 Applications</span>
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-500" /> Stockage Local IndexedDB</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {SOLUTIONS.map((sol) => (
                  <div
                    key={sol.id}
                    className="group rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 p-6 flex flex-col justify-between shadow-sm hover:shadow-xl hover:shadow-indigo-500/10 transition"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${sol.gradient} flex items-center justify-center shadow-lg`}>
                          {sol.icon}
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {sol.badge}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{sol.name}</h3>
                        <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{sol.tagline}</p>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2.5 leading-relaxed">{sol.description}</p>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {sol.features.map((f) => (
                          <div key={f} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-6 mt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <button
                        onClick={() => setActiveApp(sol.id)}
                        className={`w-full py-2.5 px-4 rounded-xl bg-gradient-to-r ${sol.gradient} text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:opacity-95 transition`}
                      >
                        Ouvrir {sol.name} <ArrowRight className="w-4 h-4" />
                      </button>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                        <span>Version Solo : <code className="font-mono text-indigo-500">{sol.soloCmd}</code></span>
                        <a
                          href={`http://localhost:${sol.soloPort}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-indigo-400 font-semibold"
                          title={`Ouvrir la version solo sur localhost:${sol.soloPort}`}
                        >
                          :{sol.soloPort} <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-6 text-center text-xs text-slate-500">
              REava Unified Suite — REava Office • REava Notes & Mobile PWA • REavaTok • REava Pitch
            </footer>
          </div>
        ) : (
          <ReavaErrorBoundary moduleName={activeApp}>
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                  <span className="text-sm font-semibold">Chargement du module REava...</span>
                </div>
              }
            >
              {activeApp === 'office' && <OfficeApp embedded />}
              {activeApp === 'notes' && <NotesApp embedded />}
              {activeApp === 'notes-mobile' && <NotesMobileApp embedded />}
              {activeApp === 'tok' && <TokApp embedded />}
              {activeApp === 'pitch' && <PitchApp embedded />}
            </Suspense>
          </ReavaErrorBoundary>
        )}
      </div>

      {/* Mobile Bottom Switcher for Hub */}
      <nav className="lg:hidden no-print shrink-0 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 px-1 py-1.5 flex items-center justify-around">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveApp(item.id)}
            className={`flex flex-col items-center px-2 py-1 rounded-lg text-[10px] font-bold ${
              activeApp === item.id ? 'text-indigo-500' : 'text-slate-500'
            }`}
          >
            {item.icon}
            <span className="mt-0.5 truncate max-w-[56px]">{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      <AISettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
