import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  FileText, BookOpen, Film, Rocket, Smartphone, LayoutGrid, Sparkles, ArrowRight,
  ExternalLink, CheckCircle2, Layers, ShieldCheck, Cpu, Loader2, Search, Command, Zap, X
} from 'lucide-react';
import { ReavaLogo, ThemeToggle, AISettingsModal, ReavaErrorBoundary, getAIConfig, dbCount } from '@reava/core';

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
  glow: string;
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
    glow: 'hover:shadow-blue-500/20 hover:border-blue-500/50',
    badge: 'Bureautique Pro',
    soloPort: 5171,
    soloCmd: 'npm run dev:office',
    features: ['Import/Export .docx natif', 'Formules Excel + .xlsx', 'Slides + Export .pptx'],
    icon: <FileText className="w-6 h-6 text-white" />,
  },
  {
    id: 'notes',
    name: 'REava Notes',
    tagline: 'Carnet Automatique & Visio IA',
    description: 'Carnet de notes intelligent couplé à un appel vidéo WebRTC avec transcription temps réel et génération automatique de comptes-rendus via API IA.',
    gradient: 'from-indigo-600 via-cyan-600 to-teal-500',
    glow: 'hover:shadow-cyan-500/20 hover:border-cyan-500/50',
    badge: 'Visio + IA API',
    soloPort: 5172,
    soloCmd: 'npm run dev:notes',
    features: ['Appel Vidéo WebRTC PeerJS', 'Transcription Vocale Live', 'Synthèse & Actions IA'],
    icon: <BookOpen className="w-6 h-6 text-white" />,
  },
  {
    id: 'tok',
    name: 'REavaTok',
    tagline: 'Plateforme Vidéo Courte Verticale',
    description: 'Expérience vidéo verticale fluide 60fps type TikTok avec scroll-snap, likes double-tap, commentaires, abonnements et studio caméra/upload.',
    gradient: 'from-rose-600 via-fuchsia-600 to-cyan-500',
    glow: 'hover:shadow-rose-500/20 hover:border-rose-500/50',
    badge: 'Vidéo Sociale',
    soloPort: 5173,
    soloCmd: 'npm run dev:tok',
    features: ['Flux Vertical 60fps Autoplay', 'Studio Caméra / Upload', 'Commentaires & Favoris'],
    icon: <Film className="w-6 h-6 text-white" />,
  },
  {
    id: 'pitch',
    name: 'REava Pitch',
    tagline: 'Carnet de Pitch & Questions Investisseurs',
    description: 'Salle de comité VC dédiée aux fondateurs : banque de questions investisseurs, score de préparation chiffré, simulateur Partner VC IA et Shot Clock 45s.',
    gradient: 'from-violet-600 via-purple-600 to-amber-500',
    glow: 'hover:shadow-violet-500/20 hover:border-violet-500/50',
    badge: 'Spécial Fondateurs',
    soloPort: 5174,
    soloCmd: 'npm run dev:pitch',
    features: ['Banque Q&A Investisseurs', 'Simulateur VC IA', 'Salle Répétition & 45s Q&A'],
    icon: <Rocket className="w-6 h-6 text-white" />,
  },
  {
    id: 'notes-mobile',
    name: 'REava Notes Mobile',
    tagline: 'Version Téléphone PWA',
    description: 'Interface tactile conçue pour le pouce sur smartphone : capture vocale 1-tap, retours haptiques, visio mobile, hors-ligne IndexedDB et installation PWA.',
    gradient: 'from-emerald-600 via-cyan-600 to-blue-600',
    glow: 'hover:shadow-emerald-500/20 hover:border-emerald-500/50',
    badge: 'Mobile PWA',
    soloPort: 5175,
    soloCmd: 'npm run dev:notes-mobile',
    features: ['Navigation Pouce & Haptique', 'Dictée Vocale 1-Tap', 'Installable iOS/Android'],
    icon: <Smartphone className="w-6 h-6 text-white" />,
  },
];

export function HubApp() {
  const [activeApp, setActiveApp] = useState<AppView>('home');
  const [aiOpen, setAiOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [stats, setStats] = useState({ office: 0, notes: 0, pitches: 0, videos: 0 });
  const aiCfg = getAIConfig();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    (async () => {
      const [office, notes, pitches, videos] = await Promise.all([
        dbCount('office'),
        dbCount('notes'),
        dbCount('pitches'),
        dbCount('videos'),
      ]);
      setStats({ office, notes, pitches, videos });
    })();
  }, [activeApp]);

  const navItems: { id: AppView; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'REava Hub', shortLabel: 'Hub', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'office', label: 'Office', shortLabel: 'Office', icon: <FileText className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes & Visio', shortLabel: 'Notes', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'tok', label: 'REavaTok', shortLabel: 'Tok', icon: <Film className="w-4 h-4" /> },
    { id: 'pitch', label: 'Pitch VC', shortLabel: 'Pitch', icon: <Rocket className="w-4 h-4" /> },
    { id: 'notes-mobile', label: 'Notes Mobile', shortLabel: 'Mobile', icon: <Smartphone className="w-4 h-4" /> },
  ];

  const commandActions = [
    { label: 'Accueil REava Hub', sub: 'Vue d’ensemble de la suite', action: () => setActiveApp('home') },
    { label: 'Ouvrir REava Office (Word / Excel / PowerPoint)', sub: 'Bureautique .docx / .xlsx / .pptx', action: () => setActiveApp('office') },
    { label: 'Ouvrir REava Notes & Appel Vidéo IA', sub: 'Carnet automatique + WebRTC', action: () => setActiveApp('notes') },
    { label: 'Ouvrir REavaTok', sub: 'Flux vidéo vertical 60fps', action: () => setActiveApp('tok') },
    { label: 'Ouvrir REava Pitch (Questions Investisseurs)', sub: 'Banque Q&A VC + Shot Clock 45s', action: () => setActiveApp('pitch') },
    { label: 'Ouvrir REava Notes Mobile (PWA)', sub: 'Interface téléphone tactile', action: () => setActiveApp('notes-mobile') },
    { label: 'Configurer API IA (Gemini / OpenAI / Claude / Ollama)', sub: 'Paramètres globaux IA', action: () => setAiOpen(true) },
  ].filter((a) => `${a.label} ${a.sub}`.toLowerCase().includes(cmdQuery.toLowerCase()));

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#030712] text-slate-900 dark:text-white">
      {/* Unified Frosted Glass Top Navigation Bar */}
      <header className="no-print shrink-0 h-14 px-4 reava-glass border-b flex items-center justify-between gap-3 z-30">
        <button onClick={() => setActiveApp('home')} className="hover:opacity-90 transition" aria-label="Accueil REava">
          <ReavaLogo size={30} subtitle="Suite" />
        </button>

        <nav aria-label="Navigation principale REava" className="hidden lg:flex items-center gap-1 bg-slate-200/60 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-300/60 dark:border-slate-800">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveApp(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeApp === item.id
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800/80'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
            }}
            aria-label="Ouvrir la palette de commandes (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/80 text-slate-500 dark:text-slate-300 hover:border-indigo-500/50 transition"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Rechercher...</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-500">Ctrl K</kbd>
          </button>
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">IA : {aiCfg.provider.toUpperCase()}</span>
          </button>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeApp === 'home' ? (
          <div className="h-full overflow-y-auto reava-mesh-bg">
            {/* Executive Hero Section */}
            <section className="relative border-b border-slate-200/80 dark:border-slate-800/80">
              <div className="max-w-7xl mx-auto px-6 py-12 sm:py-16 text-center space-y-6">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full reava-glass border text-indigo-600 dark:text-indigo-300 text-xs font-bold shadow-sm">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  REava Command Center • Architecture Ultra-Fluide (Dynamic Splitting)
                </div>

                <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.08] max-w-4xl mx-auto">
                  Toutes vos solutions sous une seule bannière :{' '}
                  <span className="bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400 bg-clip-text text-transparent">
                    REava
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  <strong>REava Office</strong>, <strong>REava Notes</strong> (Visio IA & Mobile PWA), <strong>REavaTok</strong> et <strong>REava Pitch</strong> réunis dans un seul poste de commande — tout en conservant chaque application en version Solo indépendante.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setActiveApp('office')}
                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 inline-flex items-center gap-2 transition"
                  >
                    Ouvrir REava Office <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveApp('notes')}
                    className="px-6 py-3 rounded-2xl reava-glass border hover:border-cyan-500/60 font-bold text-sm inline-flex items-center gap-2 transition"
                  >
                    Lancer Appel Vidéo & Notes IA
                  </button>
                  <button
                    onClick={() => setCmdOpen(true)}
                    className="px-5 py-3 rounded-2xl reava-glass border hover:border-indigo-500/50 font-bold text-sm inline-flex items-center gap-2 transition"
                  >
                    <Command className="w-4 h-4 text-cyan-500" /> Palette Rapide (Ctrl+K)
                  </button>
                </div>

                {/* Live Workspace Telemetry Bar */}
                <div className="max-w-3xl mx-auto pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Applications', value: '5 + Hub', color: 'text-indigo-500' },
                    { label: 'Moteur IA', value: aiCfg.provider.toUpperCase(), color: 'text-cyan-500' },
                    { label: 'Éléments Sauvés', value: String(stats.office + stats.notes + stats.pitches + stats.videos), color: 'text-emerald-500' },
                    { label: 'Mode Stockage', value: 'IndexedDB', color: 'text-violet-500' },
                  ].map((kpi) => (
                    <div key={kpi.label} className="reava-glass rounded-2xl border px-4 py-3 text-left">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{kpi.label}</div>
                      <div className={`text-lg font-extrabold reava-tabular mt-0.5 ${kpi.color}`}>{kpi.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Solutions Grid */}
            <section className="max-w-7xl mx-auto px-6 py-12 space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight">Les Solutions REava</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Lancez chaque module instantanément dans le Hub ou exécutez sa version Solo autonome.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5"><Layers className="w-4 h-4 text-indigo-500" /> 5 Solutions Complètes</span>
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-500" /> Zéro Latence • Lazy-Loaded</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {SOLUTIONS.map((sol) => (
                  <div
                    key={sol.id}
                    className={`group rounded-3xl reava-glass-card border border-slate-200/90 dark:border-slate-800/90 p-6 flex flex-col justify-between shadow-sm hover:shadow-2xl ${sol.glow}`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${sol.gradient} flex items-center justify-center shadow-lg`}>
                          {sol.icon}
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {sol.badge}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{sol.name}</h3>
                        <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{sol.tagline}</p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">{sol.description}</p>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {sol.features.map((f) => (
                          <div key={f} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-5 mt-5 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <button
                        onClick={() => setActiveApp(sol.id)}
                        className={`w-full py-2.5 px-4 rounded-xl bg-gradient-to-r ${sol.gradient} text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:opacity-95 transition`}
                      >
                        Ouvrir {sol.name} <ArrowRight className="w-4 h-4" />
                      </button>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                        <span>Version Solo : <code className="font-mono text-indigo-500 dark:text-indigo-400">{sol.soloCmd}</code></span>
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
            <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-8 px-6 text-center text-xs text-slate-500">
              REava Unified Suite — REava Office • REava Notes & Mobile PWA • REavaTok • REava Pitch
            </footer>
          </div>
        ) : (
          <ReavaErrorBoundary moduleName={activeApp}>
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                  <span className="text-sm font-semibold">Chargement instantané du module REava...</span>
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
      <nav aria-label="Navigation mobile REava" className="lg:hidden no-print shrink-0 reava-glass border-t px-1 py-1.5 pb-safe flex items-center justify-around">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveApp(item.id)}
            className={`flex flex-col items-center px-2 py-1 rounded-xl text-[10px] font-bold transition ${
              activeApp === item.id ? 'text-indigo-500 bg-indigo-500/10' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {item.icon}
            <span className="mt-0.5 truncate max-w-[56px]">{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* ARIA-Compliant Ctrl+K Command Palette */}
      {cmdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Palette de commandes REava"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-indigo-500" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Aller vers une application ou action REava..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {commandActions.map((act) => (
                <button
                  key={act.label}
                  onClick={() => {
                    act.action();
                    setCmdOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{act.label}</div>
                    <div className="text-[11px] text-slate-500">{act.sub}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <AISettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
