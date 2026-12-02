import React, { Suspense, lazy, useState } from 'react';
import { FileText, Table2, Presentation, Sparkles, Loader2 } from 'lucide-react';
import { ReavaLogo, ThemeToggle, AISettingsModal, ReavaErrorBoundary } from '@reava/core';

const WordEditor = lazy(() => import('./WordEditor').then((m) => ({ default: m.WordEditor })));
const ExcelEditor = lazy(() => import('./ExcelEditor').then((m) => ({ default: m.ExcelEditor })));
const PowerPointEditor = lazy(() => import('./PowerPointEditor').then((m) => ({ default: m.PowerPointEditor })));

type OfficeTab = 'word' | 'excel' | 'powerpoint';

export function OfficeApp({ embedded = false, initialTab = 'word' }: { embedded?: boolean; initialTab?: OfficeTab }) {
  const [tab, setTab] = useState<OfficeTab>(initialTab);
  const [aiOpen, setAiOpen] = useState(false);

  const tabs: { id: OfficeTab; label: string; color: string; icon: React.ReactNode }[] = [
    { id: 'word', label: 'REava Word', color: 'bg-blue-600', icon: <FileText className="w-4 h-4" /> },
    { id: 'excel', label: 'REava Excel', color: 'bg-emerald-600', icon: <Table2 className="w-4 h-4" /> },
    { id: 'powerpoint', label: 'REava PowerPoint', color: 'bg-orange-600', icon: <Presentation className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 dark:bg-slate-950">
      <header className="no-print flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 gap-3">
        <div className="flex items-center gap-4">
          {!embedded && <ReavaLogo size={28} subtitle="Office" />}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  tab === t.id
                    ? `${t.color} text-white shadow-sm`
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {!embedded && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
            >
              <Sparkles className="w-3.5 h-3.5" /> API IA
            </button>
            <ThemeToggle />
          </div>
        )}
      </header>

      <main className="flex-1 overflow-hidden">
        <ReavaErrorBoundary moduleName="REava Office">
          <Suspense
            fallback={
              <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
                <span className="text-xs font-semibold">Chargement de l’éditeur...</span>
              </div>
            }
          >
            {tab === 'word' && <WordEditor />}
            {tab === 'excel' && <ExcelEditor />}
            {tab === 'powerpoint' && <PowerPointEditor />}
          </Suspense>
        </ReavaErrorBoundary>
      </main>

      <AISettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}

export default OfficeApp;
