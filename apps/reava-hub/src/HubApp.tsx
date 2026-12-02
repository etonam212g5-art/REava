import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  FileText, BookOpen, Film, TrendingUp, Smartphone, LayoutGrid, SlidersHorizontal, ArrowRight,
  ExternalLink, CheckCircle2, Loader2, Search, X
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
  accentBg: string;
  soloPort: number;
  soloCmd: string;
  features: string[];
  icon: React.ReactNode;
}

const SOLUTIONS: SolutionCard[] = [
  {
    id: 'office',
    name: 'REava Office',
    tagline: 'Word, Excel, PowerPoint',
    description: 'Traitement de texte (.docx), tableur avec formules et graphiques (.xlsx) et éditeur de présentations (.pptx).',
    accentBg: 'bg-blue-600',
    soloPort: 5171,
    soloCmd: 'npm run dev:office',
    features: ['Import et export .docx', 'Formules tableur et .xlsx', 'Diapositives et export .pptx'],
    icon: <FileText className="w-5 h-5 text-white" />,
  },
  {
    id: 'notes',
    name: 'REava Notes',
    tagline: 'Carnet et visioconférence',
    description: 'Prise de notes continue par clavier ou dictée vocale, appels vidéo avec lien d’invitation et comptes-rendus structurés.',
    accentBg: 'bg-indigo-600',
    soloPort: 5172,
    soloCmd: 'npm run dev:notes',
    features: ['Dictée vocale persistante', 'Appel vidéo par lien', 'Synthèse et plan d’action'],
    icon: <BookOpen className="w-5 h-5 text-white" />,
  },
  {
    id: 'tok',
    name: 'REavaTok',
    tagline: 'Vidéos courtes verticales',
    description: 'Flux vidéo vertical avec onglets Pour toi, Abonnements et Explorer, interactions sociales et studio de publication.',
    accentBg: 'bg-rose-600',
    soloPort: 5173,
    soloCmd: 'npm run dev:tok',
    features: ['Flux vertical et grille Explorer', 'Studio caméra et import vidéo', 'Commentaires, favoris et partage'],
    icon: <Film className="w-5 h-5 text-white" />,
  },
  {
    id: 'pitch',
    name: 'REava Pitch',
    tagline: 'Préparation levée de fonds',
    description: 'Carnet de pitch en 8 sections, banque de questions investisseurs, évaluation des réponses et chronomètre de répétition.',
    accentBg: 'bg-violet-600',
    soloPort: 5174,
    soloCmd: 'npm run dev:pitch',
    features: ['Banque de questions investisseurs', 'Carnet de pitch structuré', 'Répétition chronométrée 45s'],
    icon: <TrendingUp className="w-5 h-5 text-white" />,
  },
  {
    id: 'notes-mobile',
    name: 'REava Notes Mobile',
    tagline: 'Application téléphone',
    description: 'Version conçue pour smartphone avec capture vocale rapide, visioconférence mobile et installation sur écran d’accueil.',
    accentBg: 'bg-emerald-600',
    soloPort: 5175,
    soloCmd: 'npm run dev:notes-mobile',
    features: ['Navigation tactile en bas d’écran', 'Dictée vocale rapide', 'Installation écran d’accueil'],
    icon: <Smartphone className="w-5 h-5 text-white" />,
  },
];

export function HubApp() {
  const [activeApp, setActiveApp] = useState<AppView>('home');
  const [aiOpen, setAiOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [savedCount, setSavedCount] = useState(0);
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
      setSavedCount(office + notes + pitches + videos);
    })();
  }, [activeApp]);

  const navItems: { id: AppView; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Accueil', shortLabel: 'Accueil', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'office', label: 'Office', shortLabel: 'Office', icon: <FileText className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes', shortLabel: 'Notes', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'tok', label: 'REavaTok', shortLabel: 'Tok', icon: <Film className="w-4 h-4" /> },
    { id: 'pitch', label: 'Pitch', shortLabel: 'Pitch', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'notes-mobile', label: 'Mobile', shortLabel: 'Mobile', icon: <Smartphone className="w-4 h-4" /> },
  ];

  const commandActions = [
    { label: 'Accueil REava', sub: 'Vue d’ensemble des applications', action: () => setActiveApp('home') },
    { label: 'REava Office', sub: 'Word, Excel, PowerPoint', action: () => setActiveApp('office') },
    { label: 'REava Notes', sub: 'Carnet et appel vidéo', action: () => setActiveApp('notes') },
    { label: 'REavaTok', sub: 'Vidéos courtes verticales', action: () => setActiveApp('tok') },
    { label: 'REava Pitch', sub: 'Questions investisseurs et répétition', action: () => setActiveApp('pitch') },
    { label: 'REava Notes Mobile', sub: 'Interface téléphone', action: () => setActiveApp('notes-mobile') },
    { label: 'Paramètres API', sub: 'Configurer Gemini, OpenAI, Anthropic ou Ollama', action: () => setAiOpen(true) },
  ].filter((a) => `${a.label} ${a.sub}`.toLowerCase().includes(cmdQuery.toLowerCase()));

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100">
      {/* Top Navigation Bar */}
      <header className="no-print shrink-0 h-14 px-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 z-30">
        <button onClick={() => setActiveApp('home')} className="hover:opacity-90 transition" aria-label="Accueil REava">
          <ReavaLogo size={28} />
        </button>

        <nav aria-label="Navigation principale" className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveApp(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeApp === item.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900'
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
            aria-label="Recherche rapide (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 transition"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Rechercher</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200/70 dark:bg-slate-800 text-slate-500">Ctrl K</kbd>
          </button>
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">API : {aiCfg.provider}</span>
          </button>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeApp === 'home' ? (
          <div className="h-full overflow-y-auto">
            {/* Clean Enterprise Hero */}
            <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <div className="max-w-6xl mx-auto px-6 py-12 sm:py-16 space-y-6">
                <div className="max-w-3xl space-y-4">
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
                    Espace de travail unifié REava
                  </h1>
                  <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                    Accédez à REava Office, REava Notes, REavaTok, REava Pitch et REava Notes Mobile depuis un portail central ou lancez chaque application individuellement.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => setActiveApp('office')}
                      className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:opacity-90 transition"
                    >
                      Ouvrir REava Office <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setActiveApp('notes')}
                      className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 font-semibold text-sm transition"
                    >
                      Ouvrir Notes et Visio
                    </button>
                  </div>
                </div>

                {/* Compact Workspace Summary */}
                <div className="pt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-2xl">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Applications</div>
                    <div className="text-lg font-bold reava-tabular mt-0.5 text-slate-900 dark:text-white">5 modules</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Fournisseur IA</div>
                    <div className="text-lg font-bold capitalize mt-0.5 text-slate-900 dark:text-white">{aiCfg.provider}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Éléments enregistrés</div>
                    <div className="text-lg font-bold reava-tabular mt-0.5 text-slate-900 dark:text-white">{savedCount}</div>
                  </div>
                </div>
              </div>
            </section>

            {/* Solutions Grid */}
            <section className="max-w-6xl mx-auto px-6 py-10 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Applications disponibles</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {SOLUTIONS.map((sol) => (
                  <div
                    key={sol.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-5 flex flex-col justify-between transition"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl ${sol.accentBg} flex items-center justify-center shrink-0`}>
                          {sol.icon}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">{sol.name}</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{sol.tagline}</p>
                        </div>
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{sol.description}</p>

                      <div className="space-y-1.5">
                        {sol.features.map((f) => (
                          <div key={f} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 mt-5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <button
                        onClick={() => setActiveApp(sol.id)}
                        className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 transition"
                      >
                        Ouvrir <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
                        <code className="font-mono">{sol.soloCmd}</code>
                        <a
                          href={`http://localhost:${sol.soloPort}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white font-medium"
                        >
                          Port {sol.soloPort} <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <ReavaErrorBoundary moduleName={activeApp}>
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
                  <span className="text-xs font-medium">Chargement...</span>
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

      {/* Mobile Bottom Switcher */}
      <nav aria-label="Navigation mobile" className="lg:hidden no-print shrink-0 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 px-1 py-1.5 pb-safe flex items-center justify-around">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveApp(item.id)}
            className={`flex flex-col items-center px-2 py-1 rounded-lg text-[10px] font-semibold transition ${
              activeApp === item.id ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {item.icon}
            <span className="mt-0.5 truncate max-w-[56px]">{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* Ctrl+K Command Palette */}
      {cmdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recherche rapide"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Ouvrir une application ou un paramètre..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {commandActions.map((act) => (
                <button
                  key={act.label}
                  onClick={() => {
                    act.action();
                    setCmdOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{act.label}</div>
                    <div className="text-[11px] text-slate-500">{act.sub}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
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
