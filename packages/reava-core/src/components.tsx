import React, { useEffect, useState } from 'react';
import { Moon, Sun, Sparkles, X, Check, ShieldCheck, AlertTriangle } from 'lucide-react';
import { getAIConfig, saveAIConfig, type AIConfig, type AIProvider } from './ai';

export function ReavaLogo({ size = 32, showWordmark = true, subtitle }: { size?: number; showWordmark?: boolean; subtitle?: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
        <defs>
          <linearGradient id="reavaGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="50%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="11" fill="url(#reavaGrad)" />
        <path d="M11 29V11H21.2C24.9 11 27.4 13.1 27.4 16.4C27.4 18.9 25.9 20.8 23.4 21.5L28.5 29H23.7L19.2 22.1H15.2V29H11ZM15.2 18.6H20.6C22.2 18.6 23.2 17.7 23.2 16.4C23.2 15.1 22.2 14.3 20.6 14.3H15.2V18.6Z" fill="white" />
        <circle cx="30" cy="11.5" r="2.5" fill="#FDE047" />
      </svg>
      {showWordmark && (
        <div className="leading-none">
          <span className="font-extrabold tracking-tight text-lg bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400 bg-clip-text text-transparent">
            REava
          </span>
          {subtitle && (
            <span className="ml-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function useReavaTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('reava_theme');
      if (saved) return saved === 'dark';
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('reava_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  return { dark, setDark, toggle: () => setDark((d) => !d) };
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { dark, toggle } = useReavaTheme();
  return (
    <button
      onClick={toggle}
      title={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition ${className}`}
    >
      {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
    </button>
  );
}

export function AISettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [cfg, setCfg] = useState<AIConfig>(getAIConfig);
  const [saved, setSaved] = useState(false);

  if (!open) return null;

  const providers: { id: AIProvider; label: string; defaultModel: string; desc: string }[] = [
    { id: 'local', label: 'REava AI Local (Gratuit)', defaultModel: 'reava-local-v1', desc: 'Fonctionne hors-ligne sans clé API.' },
    { id: 'gemini', label: 'Google Gemini API', defaultModel: 'gemini-2.0-flash', desc: 'Rapide, multimodal et idéal pour les comptes-rendus.' },
    { id: 'openai', label: 'OpenAI API', defaultModel: 'gpt-4o-mini', desc: 'GPT-4o / GPT-4o-mini pour notes & pitch.' },
    { id: 'anthropic', label: 'Anthropic Claude API', defaultModel: 'claude-3-5-sonnet-latest', desc: 'Analyse stratégique approfondie.' },
    { id: 'custom', label: 'Custom / Ollama / OpenRouter', defaultModel: 'llama3.2', desc: 'Endpoint compatible OpenAI (local ou cloud).' },
  ];

  const handleSave = () => {
    saveAIConfig(cfg);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            <h3 className="font-bold text-slate-900 dark:text-white">Configuration API IA — REava Suite</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-2">
            {providers.map((p) => (
              <button
                key={p.id}
                onClick={() => setCfg({ ...cfg, provider: p.id, model: p.defaultModel })}
                className={`text-left p-3 rounded-xl border transition ${
                  cfg.provider === p.id
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">{p.label}</span>
                  {cfg.provider === p.id && <Check className="w-4 h-4 text-indigo-500" />}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.desc}</p>
              </button>
            ))}
          </div>

          {cfg.provider !== 'local' && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Clé API (stockée uniquement dans votre navigateur)</label>
                <input
                  type="password"
                  value={cfg.apiKey}
                  onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                  placeholder="sk-... / AIza..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Modèle</label>
                <input
                  type="text"
                  value={cfg.model}
                  onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              {cfg.provider === 'custom' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">URL de base (OpenAI-compatible)</label>
                  <input
                    type="text"
                    value={cfg.baseUrl || ''}
                    onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
                    placeholder="http://localhost:11434/v1"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Partagée automatiquement entre REava Notes, REava Pitch, REava Office et REava Hub.</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800">
            Annuler
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm flex items-center gap-1.5"
          >
            {saved ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            {saved ? 'Enregistré' : 'Sauvegarder'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ReavaErrorBoundary extends React.Component<{ children: React.ReactNode; moduleName?: string }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode; moduleName?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Erreur inattendue' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] p-8 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-500 mb-3" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Le module {this.props.moduleName || 'REava'} a rencontré une erreur
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">{this.state.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500"
          >
            Recharger le module
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
