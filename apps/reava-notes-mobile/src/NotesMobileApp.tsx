import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Video, Mic, MicOff, Sparkles, Plus, Search, CheckCircle2, Circle,
  ChevronLeft, PhoneCall, PhoneOff, Settings, Smartphone, Share2, Trash2
} from 'lucide-react';
import {
  ReavaLogo, AISettingsModal, ReavaErrorBoundary,
  dbGet, dbSet, analyzeMeetingTranscript
} from '@reava/core';

interface MobileNote {
  id: string;
  title: string;
  folder: 'Réunions IA' | 'Projets' | 'Idées' | 'Personnel';
  content: string;
  summary?: string;
  actionItems?: { owner: string; task: string; deadline: string; done?: boolean }[];
  tags: string[];
  source?: 'manual' | 'video-call' | 'voice-mobile';
  updatedAt: number;
}

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRec(): (new () => SpeechRec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const DEFAULT_MOBILE_NOTES: MobileNote[] = [
  {
    id: 'mob-1',
    title: 'Note Mobile Rapide — REava',
    folder: 'Idées',
    source: 'voice-mobile',
    tags: ['Mobile', 'REava-AI'],
    summary: 'Capture vocale instantanée sur téléphone synchronisée avec REava Notes Desktop & Hub.',
    actionItems: [
      { owner: 'Vous', task: 'Installer REava Notes sur l’écran d’accueil (PWA)', deadline: 'Aujourd’hui', done: false },
    ],
    content: 'Appuyez sur le bouton micro en bas pour dicter une note à une main, ou passez dans l’onglet Visio pour enregistrer une discussion avec synthèse IA.',
    updatedAt: Date.now(),
  },
];

export function NotesMobileApp({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<'notes' | 'voice' | 'call' | 'settings'>('notes');
  const [notes, setNotes] = useState<MobileNote[]>(DEFAULT_MOBILE_NOTES);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  // Voice Quick Capture
  const [listening, setListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState('');
  const recRef = useRef<SpeechRec | null>(null);

  // Mobile Video Call
  const [inCall, setInCall] = useState(false);
  const [callTranscript, setCallTranscript] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    (async () => {
      const saved = await dbGet<MobileNote[]>('notes', 'all_notes');
      if (saved?.length) setNotes(saved);
    })();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recRef.current?.stop();
    };
  }, []);

  const persist = (next: MobileNote[]) => {
    setNotes(next);
    void dbSet('notes', 'all_notes', next);
  };

  const openNote = notes.find((n) => n.id === openNoteId) || null;

  const toggleQuickVoice = () => {
    const SR = getSpeechRec();
    if (!SR) {
      alert('Dictée vocale directe non disponible sur ce navigateur — saisissez ou collez votre note ci-dessous.');
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'fr-FR';
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal) {
        setVoiceDraft((prev) => `${prev}${prev ? ' ' : ''}${last[0].transcript.trim()}`);
      }
    };
    rec.onend = () => setListening(false);
    rec.start();
    recRef.current = rec;
    setListening(true);
  };

  const saveVoiceAsAINote = async () => {
    if (!voiceDraft.trim() || aiBusy) return;
    setAiBusy(true);
    try {
      const res = await analyzeMeetingTranscript(voiceDraft);
      const n: MobileNote = {
        id: `mob-${Date.now()}`,
        title: res.title,
        folder: 'Réunions IA',
        source: 'voice-mobile',
        content: voiceDraft,
        summary: res.executiveSummary,
        actionItems: res.actionItems.map((a) => ({ ...a, done: false })),
        tags: res.tags,
        updatedAt: Date.now(),
      };
      persist([n, ...notes]);
      setVoiceDraft('');
      setOpenNoteId(n.id);
      setTab('notes');
    } finally {
      setAiBusy(false);
    }
  };

  const startMobileCall = async () => {
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      }
    } catch {
      // Audio/text fallback on devices without camera permission
    }
    setInCall(true);
  };

  const stopMobileCall = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setInCall(false);
  };

  const saveCallNotes = async () => {
    const text = callTranscript.trim() || 'Appel vidéo mobile REava Notes — suivi projet et prochaines étapes validées.';
    setAiBusy(true);
    try {
      const res = await analyzeMeetingTranscript(text);
      const n: MobileNote = {
        id: `mob-call-${Date.now()}`,
        title: res.title,
        folder: 'Réunions IA',
        source: 'video-call',
        content: text,
        summary: res.executiveSummary,
        actionItems: res.actionItems.map((a) => ({ ...a, done: false })),
        tags: [...res.tags, 'Mobile'],
        updatedAt: Date.now(),
      };
      persist([n, ...notes]);
      setCallTranscript('');
      stopMobileCall();
      setOpenNoteId(n.id);
      setTab('notes');
    } finally {
      setAiBusy(false);
    }
  };

  const filtered = notes.filter((n) => `${n.title} ${n.content}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className={`w-full h-full flex items-center justify-center ${embedded ? 'bg-slate-950/95 p-3' : 'bg-slate-950'}`}>
      {/* Phone Frame on desktop, full edge-to-edge 100dvh on real phones */}
      <div className="w-full h-full sm:max-w-[430px] sm:max-h-[860px] sm:rounded-[34px] sm:border-4 sm:border-slate-800 bg-slate-950 text-white flex flex-col overflow-hidden shadow-2xl relative">
        {/* Top Mobile Bar */}
        <header className="px-4 pt-safe pb-2.5 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 flex items-center justify-between shrink-0">
          {openNote ? (
            <button onClick={() => setOpenNoteId(null)} className="inline-flex items-center gap-1 text-sm font-bold text-cyan-400 min-h-[40px]">
              <ChevronLeft className="w-5 h-5" /> Notes
            </button>
          ) : (
            <ReavaLogo size={26} subtitle="Notes Mobile" />
          )}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              PWA
            </span>
            <button onClick={() => setAiOpen(true)} className="p-2 rounded-xl bg-slate-800 text-indigo-300 min-w-[40px] min-h-[40px] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Scrollable Mobile Content */}
        <main className="flex-1 overflow-y-auto p-4 pb-24">
          <ReavaErrorBoundary moduleName="REava Notes Mobile">
            {tab === 'notes' && !openNote && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher une note..."
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{filtered.length} notes synchronisées</span>
                  <button
                    onClick={() => {
                      const n: MobileNote = {
                        id: `mob-${Date.now()}`,
                        title: 'Nouvelle note téléphone',
                        folder: 'Projets',
                        content: '',
                        tags: ['Mobile'],
                        source: 'manual',
                        updatedAt: Date.now(),
                      };
                      persist([n, ...notes]);
                      setOpenNoteId(n.id);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" /> Nouvelle
                  </button>
                </div>

                <div className="space-y-2.5">
                  {filtered.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => setOpenNoteId(n.id)}
                      className="w-full text-left p-4 rounded-2xl bg-slate-900 border border-slate-800 active:scale-[0.99] transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-white truncate">{n.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 shrink-0">{n.folder}</span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2">{n.summary || n.content || 'Note vide'}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'notes' && openNote && (
              <div className="space-y-4">
                <input
                  value={openNote.title}
                  onChange={(e) => persist(notes.map((n) => (n.id === openNote.id ? { ...n, title: e.target.value, updatedAt: Date.now() } : n)))}
                  className="w-full text-lg font-extrabold bg-transparent text-white outline-none"
                />

                {openNote.summary && (
                  <div className="p-3.5 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-100">
                    <div className="font-bold text-indigo-300 mb-1 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Synthèse IA</div>
                    {openNote.summary}
                  </div>
                )}

                {openNote.actionItems && openNote.actionItems.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Actions</div>
                    {openNote.actionItems.map((a, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          const nextActions = openNote.actionItems!.map((it, i) => (i === idx ? { ...it, done: !it.done } : it));
                          persist(notes.map((n) => (n.id === openNote.id ? { ...n, actionItems: nextActions } : n)));
                        }}
                        className="w-full flex items-start gap-2 text-left py-1"
                      >
                        {a.done ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />}
                        <span className={`text-xs ${a.done ? 'line-through text-slate-500' : 'text-slate-200'}`}>{a.task}</span>
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  value={openNote.content}
                  onChange={(e) => persist(notes.map((n) => (n.id === openNote.id ? { ...n, content: e.target.value, updatedAt: Date.now() } : n)))}
                  rows={10}
                  className="w-full p-4 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-slate-100 leading-relaxed outline-none focus:border-indigo-500"
                />

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({ title: openNote.title, text: openNote.content }).catch(() => {});
                      } else {
                        navigator.clipboard?.writeText(`${openNote.title}\n\n${openNote.content}`);
                      }
                    }}
                    className="flex-1 py-3 rounded-2xl bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" /> Partager
                  </button>
                  {notes.length > 1 && (
                    <button
                      onClick={() => {
                        persist(notes.filter((n) => n.id !== openNote.id));
                        setOpenNoteId(null);
                      }}
                      className="px-4 py-3 rounded-2xl bg-rose-600/20 text-rose-400 text-xs font-bold"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === 'voice' && (
              <div className="flex flex-col items-center text-center space-y-5 pt-4">
                <h2 className="text-lg font-extrabold">Capture Vocale Automatique</h2>
                <p className="text-xs text-slate-400 max-w-xs">
                  Dictez vos idées ou réunions à une main. REava AI structure automatiquement le résumé et les actions.
                </p>
                <button
                  onClick={toggleQuickVoice}
                  className={`w-24 h-24 rounded-full flex items-center justify-center shadow-2xl transition ${
                    listening ? 'bg-rose-600 animate-pulse scale-105' : 'bg-gradient-to-br from-indigo-600 to-cyan-500'
                  }`}
                >
                  {listening ? <MicOff className="w-10 h-10 text-white" /> : <Mic className="w-10 h-10 text-white" />}
                </button>
                <span className="text-xs font-bold text-cyan-400">{listening ? 'Écoute en cours...' : 'Appuyez pour dicter'}</span>

                <textarea
                  value={voiceDraft}
                  onChange={(e) => setVoiceDraft(e.target.value)}
                  rows={6}
                  placeholder="Votre transcription vocale apparaît ici (ou tapez directement)..."
                  className="w-full p-4 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-white outline-none"
                />
                <button
                  onClick={saveVoiceAsAINote}
                  disabled={!voiceDraft.trim() || aiBusy}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-sm font-extrabold disabled:opacity-40"
                >
                  {aiBusy ? 'Structuration IA...' : 'Transformer en Note IA'}
                </button>
              </div>
            )}

            {tab === 'call' && (
              <div className="space-y-4">
                <div className="relative h-64 rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
                  <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                  {!inCall && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                      <Video className="w-10 h-10 text-cyan-400 mb-2" />
                      <p className="text-sm font-bold text-white">Appel Vidéo Mobile + Notes IA</p>
                      <p className="text-xs mt-1">Caméra frontale optimisée téléphone</p>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  {!inCall ? (
                    <button onClick={startMobileCall} className="flex-1 py-3.5 rounded-2xl bg-emerald-600 font-bold text-sm flex items-center justify-center gap-2">
                      <PhoneCall className="w-4 h-4" /> Démarrer Visio
                    </button>
                  ) : (
                    <button onClick={stopMobileCall} className="flex-1 py-3.5 rounded-2xl bg-rose-600 font-bold text-sm flex items-center justify-center gap-2">
                      <PhoneOff className="w-4 h-4" /> Terminer
                    </button>
                  )}
                </div>

                <textarea
                  value={callTranscript}
                  onChange={(e) => setCallTranscript(e.target.value)}
                  rows={4}
                  placeholder="Notes rapides ou points de la discussion vidéo..."
                  className="w-full p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-white outline-none"
                />
                <button
                  onClick={saveCallNotes}
                  disabled={aiBusy}
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-bold text-xs flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" /> {aiBusy ? 'Synthèse...' : 'Générer Compte-Rendu IA & Sauvegarder'}
                </button>
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Smartphone className="w-4 h-4 text-cyan-400" /> Installation Téléphone (PWA)
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Sur Android (Chrome) ou iOS (Safari), ouvrez le menu du navigateur et choisissez <strong>« Ajouter à l’écran d’accueil »</strong> pour utiliser REava Notes Mobile comme une application native hors-ligne.
                  </p>
                </div>
                <button
                  onClick={() => setAiOpen(true)}
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Settings className="w-4 h-4" /> Configurer l’API IA (Gemini / OpenAI / Claude)
                </button>
              </div>
            )}
          </ReavaErrorBoundary>
        </main>

        {/* Bottom Thumb-Zone Navigation (48px+ targets + safe-area + haptics) */}
        <nav className="absolute bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-2 pt-2 pb-safe flex items-center justify-around">
          {[
            { id: 'notes', label: 'Notes', icon: <BookOpen className="w-5 h-5" /> },
            { id: 'voice', label: 'Dicter', icon: <Mic className="w-5 h-5" /> },
            { id: 'call', label: 'Visio IA', icon: <Video className="w-5 h-5" /> },
            { id: 'settings', label: 'Mobile', icon: <Smartphone className="w-5 h-5" /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                navigator.vibrate?.(12);
                setTab(item.id as 'notes' | 'voice' | 'call' | 'settings');
                setOpenNoteId(null);
              }}
              className={`flex flex-col items-center justify-center min-w-[64px] min-h-[48px] rounded-2xl transition ${
                tab === item.id ? 'text-cyan-400 bg-cyan-500/10' : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-bold mt-0.5">{item.label}</span>
            </button>
          ))}
        </nav>

        <AISettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
      </div>
    </div>
  );
}

export default NotesMobileApp;
