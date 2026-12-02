import React, { useEffect, useState } from 'react';
import {
  TrendingUp, HelpCircle, BookMarked, Timer, Sparkles, Plus, Download, CheckCircle2,
  AlertCircle, Shuffle, Play, Pause, RotateCcw, Settings, ShieldAlert
} from 'lucide-react';
import {
  ReavaLogo, ThemeToggle, AISettingsModal, ReavaErrorBoundary,
  dbGet, dbSet, callReavaAI
} from '@reava/core';
import { INITIAL_QUESTIONS, INITIAL_SECTIONS, type InvestorQuestion, type PitchSection, type QACategory } from './data';

const CATEGORIES: ('Toutes' | QACategory)[] = [
  'Toutes',
  'Marché & Vision',
  'Traction & Unit Economics',
  'Produit & Moat',
  'Go-To-Market',
  'Finances & Levée',
  'Équipe & Risques',
];

function evaluateReadiness(answer: string): { status: 'ready' | 'needs-metrics' | 'empty'; label: string } {
  const trimmed = answer.trim();
  if (trimmed.length < 25) return { status: 'empty', label: 'À préparer' };
  const hasMetrics = /\d+%|\$|€|k€|m€|arr|mrr|cac|ltv|mois|ans|x\b|\d+/i.test(trimmed);
  if (!hasMetrics) return { status: 'needs-metrics', label: 'À chiffrer' };
  return { status: 'ready', label: 'Prêt VC' };
}

export function PitchApp({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<'qa' | 'notebook' | 'rehearsal'>('qa');
  const [startupName, setStartupName] = useState('REava');
  const [questions, setQuestions] = useState<InvestorQuestion[]>(INITIAL_QUESTIONS);
  const [sections, setSections] = useState<PitchSection[]>(INITIAL_SECTIONS);
  const [selectedQId, setSelectedQId] = useState<string>(INITIAL_QUESTIONS[0].id);
  const [catFilter, setCatFilter] = useState<'Toutes' | QACategory>('Toutes');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [newQText, setNewQText] = useState('');

  // Rehearsal & Shot Clock state
  const [pitchMinutes, setPitchMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);
  const [shotClock, setShotClock] = useState(45);
  const [shotRunning, setShotRunning] = useState(false);
  const [drillQ, setDrillQ] = useState<InvestorQuestion>(INITIAL_QUESTIONS[0]);

  useEffect(() => {
    (async () => {
      const saved = await dbGet<{ startupName: string; questions: InvestorQuestion[]; sections: PitchSection[] }>('pitches', 'pitch_current');
      if (saved) {
        setStartupName(saved.startupName || 'REava');
        if (saved.questions?.length) setQuestions(saved.questions);
        if (saved.sections?.length) setSections(saved.sections);
      }
    })();
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!shotRunning) return;
    const id = setInterval(() => setShotClock((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [shotRunning]);

  const persist = (nextQ = questions, nextS = sections, nextName = startupName) => {
    setQuestions(nextQ);
    setSections(nextS);
    void dbSet('pitches', 'pitch_current', { startupName: nextName, questions: nextQ, sections: nextS, updatedAt: Date.now() });
  };

  const filteredQuestions = questions.filter((q) => catFilter === 'Toutes' || q.category === catFilter);
  const selectedQ = questions.find((q) => q.id === selectedQId) || questions[0];

  const readyCount = questions.filter((q) => evaluateReadiness(q.answer).status === 'ready').length;
  const readinessPct = Math.round((readyCount / Math.max(1, questions.length)) * 100);

  const handleAICritique = async () => {
    if (!selectedQ || aiBusy) return;
    setAiBusy(true);
    try {
      const feedback = await callReavaAI(
        'Tu es un Partner VC exigeant et bienveillant en comité d’investissement. Évalue la réponse du fondateur en français : donne les points forts, les chiffres manquants et 2 questions de relance pièges.',
        `Startup : ${startupName}\nQuestion investisseur (${selectedQ.category}) : ${selectedQ.question}\nRéponse du fondateur : ${selectedQ.answer || '(Aucune réponse rédigée pour le moment)'}`
      );
      const next = questions.map((q) => (q.id === selectedQ.id ? { ...q, aiFeedback: feedback } : q));
      persist(next);
    } finally {
      setAiBusy(false);
    }
  };

  const addCustomQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQText.trim()) return;
    const q: InvestorQuestion = {
      id: `q-${Date.now()}`,
      category: catFilter === 'Toutes' ? 'Marché & Vision' : catFilter,
      stage: 'Seed',
      difficulty: 'Essentielle',
      question: newQText.trim(),
      followUpProbe: 'Quelles données concrètes prouvent cette affirmation ?',
      answer: '',
    };
    const next = [q, ...questions];
    persist(next);
    setSelectedQId(q.id);
    setNewQText('');
  };

  const exportPitchBook = () => {
    const md = [
      `# REava Pitch Book — ${startupName}`,
      `Score de préparation VC : ${readinessPct}% (${readyCount}/${questions.length} réponses chiffrées)\n`,
      '## Carnet de Pitch',
      ...sections.map((s) => `### ${s.title}\n${s.notes || '_À compléter_'}\n`),
      '## Questions Investisseurs & Réponses',
      ...questions.map((q, i) => `### Q${i + 1} [${q.category}] — ${q.question}\n**Relance VC :** ${q.followUpProbe}\n\n**Réponse :** ${q.answer || '_À préparer_'}\n`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `REava_Pitch_${startupName.replace(/[^a-z0-9]/gi, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fmtTime = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 gap-3">
        <div className="flex items-center gap-3">
          {!embedded && <ReavaLogo size={28} subtitle="Pitch" />}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setTab('qa')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                tab === 'qa' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <HelpCircle className="w-4 h-4" /> Questions Investisseurs ({questions.length})
            </button>
            <button
              onClick={() => setTab('notebook')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                tab === 'notebook' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BookMarked className="w-4 h-4" /> Carnet de Pitch
            </button>
            <button
              onClick={() => setTab('rehearsal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                tab === 'rehearsal' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Timer className="w-4 h-4" /> Répétition & Q&A Live
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/25 text-xs font-bold text-violet-600 dark:text-violet-300">
            <TrendingUp className="w-3.5 h-3.5" /> Préparation : {readinessPct}%
          </div>
          <button
            onClick={exportPitchBook}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Download className="w-3.5 h-3.5" /> Exporter
          </button>
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
          >
            <Settings className="w-3.5 h-3.5" /> API IA
          </button>
          {!embedded && <ThemeToggle />}
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        <ReavaErrorBoundary moduleName="REava Pitch">
          {tab === 'qa' && (
            <div className="flex h-full overflow-hidden">
              {/* Left Questions List */}
              <aside className="w-80 sm:w-96 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
                <div className="p-3 space-y-2 border-b border-slate-200 dark:border-slate-800">
                  <form onSubmit={addCustomQuestion} className="flex gap-1.5">
                    <input
                      value={newQText}
                      onChange={(e) => setNewQText(e.target.value)}
                      placeholder="Ajouter une question investisseur..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-violet-600 text-white hover:bg-violet-500">
                      <Plus className="w-4 h-4" />
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCatFilter(c)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          catFilter === c
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {filteredQuestions.map((q) => {
                    const r = evaluateReadiness(q.answer);
                    return (
                      <button
                        key={q.id}
                        onClick={() => setSelectedQId(q.id)}
                        className={`w-full text-left p-3 rounded-xl border transition ${
                          selectedQ.id === q.id
                            ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/40'
                            : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                            {q.category} • {q.stage}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              r.status === 'ready'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : r.status === 'needs-metrics'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {r.label}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-2">{q.question}</p>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Right Answer & AI VC Simulator */}
              <section className="flex-1 overflow-y-auto p-6 space-y-5 max-w-4xl">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-violet-600 text-white">{selectedQ.category}</span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {selectedQ.stage}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                      {selectedQ.difficulty}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    « {selectedQ.question} »
                  </h2>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                    <div>
                      <strong>Relance VC probable :</strong> {selectedQ.followUpProbe}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Votre réponse structurée (incluez des chiffres précis pour valider le score VC)
                    </label>
                    <span className="inline-flex items-center gap-1 text-xs font-bold">
                      {evaluateReadiness(selectedQ.answer).status === 'ready' ? (
                        <><CheckCircle2 className="w-4 h-4 text-emerald-500" /> <span className="text-emerald-500">Réponse chiffrée & prête</span></>
                      ) : (
                        <><AlertCircle className="w-4 h-4 text-amber-500" /> <span className="text-amber-500">{evaluateReadiness(selectedQ.answer).label}</span></>
                      )}
                    </span>
                  </div>
                  <textarea
                    value={selectedQ.answer}
                    onChange={(e) => {
                      const next = questions.map((q) => (q.id === selectedQ.id ? { ...q, answer: e.target.value } : q));
                      persist(next);
                    }}
                    rows={7}
                    placeholder="Rédigez votre réponse concise (objectif : 30-45 secondes à l'oral avec preuves & métriques)..."
                    className="w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={handleAICritique}
                      disabled={aiBusy}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      {aiBusy ? 'Comité VC en cours...' : 'Simuler un Partner VC IA sur cette réponse'}
                    </button>
                  </div>
                </div>

                {selectedQ.aiFeedback && (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-violet-500/10 to-indigo-500/10 border border-violet-500/30 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {selectedQ.aiFeedback}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'notebook' && (
            <div className="h-full overflow-y-auto p-6">
              <div className="max-w-5xl mx-auto space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-500">Projet / Startup</div>
                    <input
                      value={startupName}
                      onChange={(e) => {
                        setStartupName(e.target.value);
                        persist(questions, sections, e.target.value);
                      }}
                      className="text-xl font-extrabold bg-transparent text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                  <div className="text-xs text-slate-500">Carnet de Pitch 8 sections — Sauvegarde automatique IndexedDB</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sections.map((sec) => (
                    <div key={sec.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                      <h3 className="font-bold text-sm text-indigo-600 dark:text-indigo-400">{sec.title}</h3>
                      <p className="text-xs text-slate-500">{sec.prompt}</p>
                      <textarea
                        value={sec.notes}
                        onChange={(e) => {
                          const next = sections.map((s) => (s.id === sec.id ? { ...s, notes: e.target.value } : s));
                          persist(questions, next);
                        }}
                        rows={4}
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'rehearsal' && (
            <div className="h-full overflow-y-auto bg-slate-950 text-white p-6">
              <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Pitch Countdown + Bullet Teleprompter */}
                <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm uppercase tracking-wider text-amber-400">Chronomètre de Pitch</h3>
                    <div className="flex gap-1">
                      {[3, 5, 10].map((m) => (
                        <button
                          key={m}
                          onClick={() => {
                            setPitchMinutes(m);
                            setSecondsLeft(m * 60);
                            setTimerRunning(false);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold ${pitchMinutes === m ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-300'}`}
                        >
                          {m} min
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={`text-6xl font-mono font-black reava-tabular text-center py-4 ${secondsLeft < 30 ? 'text-rose-500 animate-pulse' : 'text-white'}`}>
                    {fmtTime(secondsLeft)}
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${secondsLeft < 30 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-400 to-indigo-500'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (secondsLeft / (pitchMinutes * 60)) * 100))}%` }}
                    />
                  </div>
                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => setTimerRunning((r) => !r)}
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5"
                    >
                      {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {timerRunning ? 'Pause' : 'Démarrer le Pitch'}
                    </button>
                    <button
                      onClick={() => {
                        setTimerRunning(false);
                        setSecondsLeft(pitchMinutes * 60);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" /> Reset
                    </button>
                  </div>

                  <div className="border-t border-slate-800 pt-4 space-y-2 max-h-64 overflow-y-auto">
                    <div className="text-xs font-bold uppercase text-slate-400">Repères Téléprompteur (Bullet Cues)</div>
                    {sections.map((s) => (
                      <div key={s.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <div className="text-xs font-bold text-indigo-400">{s.title}</div>
                        <div className="text-xs text-slate-300 mt-0.5">{s.notes}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 45s VC Q&A Shot Clock */}
                <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-extrabold text-sm uppercase tracking-wider text-violet-400">Q&A Investisseurs — Shot Clock 45s</h3>
                      <button
                        onClick={() => {
                          const rnd = questions[Math.floor(Math.random() * questions.length)];
                          setDrillQ(rnd);
                          setShotClock(45);
                          setShotRunning(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Shuffle className="w-3.5 h-3.5" /> Question Aléatoire
                      </button>
                    </div>

                    <div className={`text-5xl font-mono font-black reava-tabular text-center py-2 ${shotClock <= 10 ? 'text-rose-500 animate-pulse' : 'text-cyan-400'}`}>
                      00:{String(shotClock).padStart(2, '0')}
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${shotClock <= 10 ? 'bg-rose-500' : 'bg-gradient-to-r from-cyan-400 to-violet-500'}`}
                        style={{ width: `${Math.max(0, Math.min(100, (shotClock / 45) * 100))}%` }}
                      />
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-violet-500/30 space-y-2">
                      <span className="text-[11px] font-bold uppercase text-violet-400">{drillQ.category}</span>
                      <p className="text-base font-bold text-white leading-snug">« {drillQ.question} »</p>
                      <p className="text-xs text-amber-300 pt-1">Relance : {drillQ.followUpProbe}</p>
                    </div>

                    {drillQ.answer && (
                      <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200">
                        <strong>Votre antisèche :</strong> {drillQ.answer}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => setShotRunning((r) => !r)}
                      className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs flex items-center gap-1.5"
                    >
                      {shotRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {shotRunning ? 'Pause' : 'Lancer 45s'}
                    </button>
                    <button
                      onClick={() => {
                        setShotRunning(false);
                        setShotClock(45);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                    >
                      Reset 45s
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </ReavaErrorBoundary>
      </main>

      <AISettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}

export default PitchApp;
