import React, { useEffect, useRef, useState } from 'react';
import type Peer from 'peerjs';
import {
  BookOpen, Video, VideoOff, Mic, MicOff, MonitorUp, PhoneCall, PhoneOff, Sparkles, Plus,
  Search, Pin, Trash2, CheckCircle2, Circle, Download, Copy, Check, Wand2, Radio, Settings
} from 'lucide-react';
import {
  ReavaLogo, ThemeToggle, AISettingsModal, ReavaErrorBoundary,
  dbGet, dbSet, analyzeMeetingTranscript, playCallStartChime, type MeetingAnalysis
} from '@reava/core';
import { INITIAL_NOTES, type ReavaNote } from './types';

interface TranscriptLine {
  id: string;
  speaker: string;
  text: string;
  time: string;
}

const DEMO_SCRIPT: { speaker: string; text: string }[] = [
  { speaker: 'Sarah (CEO)', text: 'Bonjour à tous, objectif aujourd’hui : valider le lancement officiel de REava et notre démonstration investisseurs.' },
  { speaker: 'Marc (CTO)', text: 'REava Office exporte désormais en .docx, .xlsx et .pptx natifs, et REava Notes synchronise tout dans IndexedDB.' },
  { speaker: 'Sarah (CEO)', text: 'Excellent. On a décidé de lancer la version mobile PWA de REava Notes en priorité pour les fondateurs en déplacement.' },
  { speaker: 'Lina (Growth)', text: 'Il faut préparer 5 vidéos courtes de démonstration sur REavaTok et envoyer le deck investisseurs avant vendredi.' },
  { speaker: 'Marc (CTO)', text: 'Validé. Je dois finaliser la configuration API IA multi-fournisseurs d’ici demain 18h.' },
];

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function NotesApp({ embedded = false }: { embedded?: boolean }) {
  const [mode, setMode] = useState<'notebook' | 'video'>('notebook');
  const [notes, setNotes] = useState<ReavaNote[]>(INITIAL_NOTES);
  const [activeId, setActiveId] = useState<string>(INITIAL_NOTES[0].id);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('Tous');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  // Voice Dictation in Notebook (use ref to prevent stale closures erasing previous text)
  const [dictating, setDictating] = useState(false);
  const [interimVoice, setInterimVoice] = useState('');
  const activeIdRef = useRef<string>(activeId);
  const dictationRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const keepDictatingRef = useRef(false);

  // Video Call + AI Discussion state
  const [inCall, setInCall] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [myPeerId, setMyPeerId] = useState('');
  const [remotePeerId, setRemotePeerId] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [callStatus, setCallStatus] = useState('Prêt à démarrer');
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [manualLine, setManualLine] = useState('');
  const [liveSpeech, setLiveSpeech] = useState(false);
  const [speechLang, setSpeechLang] = useState<'fr-FR' | 'en-US'>('fr-FR');
  const [analysis, setAnalysis] = useState<MeetingAnalysis | null>(null);
  const [demoRunning, setDemoRunning] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const callSpeechRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setRemotePeerId(roomParam);
      setMode('video');
      setCallStatus(`Invitation détectée pour la salle ${roomParam.slice(0, 12)}`);
    }
    (async () => {
      const saved = await dbGet<ReavaNote[]>('notes', 'all_notes');
      if (saved?.length) {
        setNotes(saved);
        setActiveId(saved[0].id);
      }
      const savedTranscript = await dbGet<TranscriptLine[]>('notes', 'last_call_transcript');
      if (savedTranscript?.length) {
        setTranscript(savedTranscript);
      }
    })();
    return () => {
      keepDictatingRef.current = false;
      dictationRef.current?.stop();
      stopMedia();
    };
  }, []);

  useEffect(() => {
    if (transcript.length > 0) {
      void dbSet('notes', 'last_call_transcript', transcript);
    }
  }, [transcript]);

  const persistNotes = (next: ReavaNote[]) => {
    setNotes(next);
    void dbSet('notes', 'all_notes', next);
  };

  const activeNote = notes.find((n) => n.id === activeId) || notes[0];

  const updateNote = (id: string, patch: Partial<ReavaNote>) => {
    const next = notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n));
    persistNotes(next);
  };

  const createNote = () => {
    const n: ReavaNote = {
      id: `note-${Date.now()}`,
      title: 'Nouvelle Note Automatique',
      folder: 'Projets',
      content: '',
      tags: ['Brouillon'],
      source: 'manual',
      updatedAt: Date.now(),
    };
    persistNotes([n, ...notes]);
    setActiveId(n.id);
    setMode('notebook');
  };

  const handleAutoAnalyzeNote = async () => {
    if (!activeNote || aiBusy) return;
    setAiBusy(true);
    try {
      const res = await analyzeMeetingTranscript(`${activeNote.title}\n${activeNote.content}`);
      updateNote(activeNote.id, {
        summary: res.executiveSummary,
        actionItems: res.actionItems.map((a) => ({ ...a, done: false })),
        tags: Array.from(new Set([...activeNote.tags, ...res.tags])),
      });
    } finally {
      setAiBusy(false);
    }
  };

  const toggleDictation = () => {
    const SR = getSpeechRecognition();
    if (!SR) {
      alert('La dictée vocale nécessite Chrome ou Edge.');
      return;
    }
    if (dictating) {
      keepDictatingRef.current = false;
      dictationRef.current?.stop();
      setDictating(false);
      setInterimVoice('');
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = speechLang;
    rec.onresult = (ev) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalChunk = res[0].transcript.trim();
        } else {
          interimChunk += res[0].transcript;
        }
      }
      setInterimVoice(interimChunk.trim());
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal) {
        const spoken = last[0].transcript.trim();
        if (spoken) {
          const targetId = activeIdRef.current;
          setNotes((prev) => {
            const next = prev.map((n) =>
              n.id === targetId
                ? { ...n, content: `${n.content}${n.content ? '\n' : ''}${spoken}`, updatedAt: Date.now() }
                : n
            );
            void dbSet('notes', 'all_notes', next);
            return next;
          });
          setInterimVoice('');
        }
      } else if (finalChunk) {
        // already handled on final event
      }
    };
    rec.onerror = () => {
      keepDictatingRef.current = false;
      setDictating(false);
      setInterimVoice('');
    };
    rec.onend = () => {
      if (keepDictatingRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // fall through
        }
      }
      setDictating(false);
      setInterimVoice('');
    };
    keepDictatingRef.current = true;
    rec.start();
    dictationRef.current = rec;
    setDictating(true);
  };

  // --- Video Call & WebRTC ---
  const stopMedia = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    callSpeechRef.current?.stop();
    peerRef.current?.destroy();
    peerRef.current = null;
    setInCall(false);
    setLiveSpeech(false);
    setScreenSharing(false);
    setCallStatus('Appel terminé');
  };

  const startCall = async () => {
    playCallStartChime();
    setCallStatus('Initialisation caméra et WebRTC...');
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      }
    } catch {
      setCallStatus('Caméra indisponible — Mode Audio/Transcription actif');
    }

    try {
      const { default: PeerCtor } = await import('peerjs');
      const peer = new PeerCtor();
      peerRef.current = peer;
      peer.on('open', (id) => {
        setMyPeerId(id);
        setCallStatus('En ligne — Partagez votre ID de salle');
      });
      peer.on('call', (incoming) => {
        incoming.answer(localStreamRef.current || undefined);
        incoming.on('stream', (remoteStream) => {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
          setCallStatus('Connecté au participant distant');
        });
      });
      peer.on('error', () => {
        setCallStatus('Salle locale active (WebRTC prêt)');
      });
    } catch {
      setCallStatus('Salle locale active');
    }

    setInCall(true);
  };

  const connectRemotePeer = () => {
    if (!peerRef.current || !remotePeerId.trim()) return;
    setCallStatus(`Appel vers ${remotePeerId.trim()}...`);
    const call = peerRef.current.call(remotePeerId.trim(), localStreamRef.current || new MediaStream());
    call?.on('stream', (remoteStream) => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
      setCallStatus('Participant connecté !');
    });
  };

  const toggleCam = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) track.enabled = !camOn;
    setCamOn((v) => !v);
  };

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) track.enabled = !micOn;
    setMicOn((v) => !v);
  };

  const toggleScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      alert('Le partage d’écran n’est pas supporté sur cet appareil.');
      return;
    }
    if (screenSharing) {
      setScreenSharing(false);
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (localVideoRef.current) localVideoRef.current.srcObject = screen;
      setScreenSharing(true);
      screen.getVideoTracks()[0].onended = () => {
        setScreenSharing(false);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      };
    } catch {
      // user cancelled
    }
  };

  const toggleCallTranscription = () => {
    const SR = getSpeechRecognition();
    if (!SR) {
      alert('Transcription vocale non supportée sur ce navigateur. Utilisez la saisie ou la simulation de discussion.');
      return;
    }
    if (liveSpeech) {
      callSpeechRef.current?.stop();
      setLiveSpeech(false);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = speechLang;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal) {
        const text = last[0].transcript.trim();
        if (text) {
          setTranscript((prev) => [
            ...prev,
            { id: `t-${Date.now()}`, speaker: 'Vous', text, time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) },
          ]);
        }
      }
    };
    rec.onend = () => setLiveSpeech(false);
    rec.start();
    callSpeechRef.current = rec;
    setLiveSpeech(true);
  };

  const runDemoDiscussion = () => {
    if (demoRunning) return;
    setDemoRunning(true);
    setTranscript([]);
    DEMO_SCRIPT.forEach((line, idx) => {
      setTimeout(() => {
        setTranscript((prev) => [
          ...prev,
          {
            id: `demo-${Date.now()}-${idx}`,
            speaker: line.speaker,
            text: line.text,
            time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          },
        ]);
        if (idx === DEMO_SCRIPT.length - 1) setDemoRunning(false);
      }, idx * 850);
    });
  };

  const generateCallAINotes = async () => {
    if (transcript.length === 0 || aiBusy) return;
    setAiBusy(true);
    try {
      const raw = transcript.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      const res = await analyzeMeetingTranscript(raw);
      setAnalysis(res);
    } finally {
      setAiBusy(false);
    }
  };

  const saveAnalysisToNotebook = () => {
    if (!analysis) return;
    const rawTranscript = transcript.map((t) => `[${t.time}] **${t.speaker}** : ${t.text}`).join('\n');
    const newNote: ReavaNote = {
      id: `note-call-${Date.now()}`,
      title: analysis.title,
      folder: 'Réunions',
      source: 'video-call',
      summary: analysis.executiveSummary,
      actionItems: analysis.actionItems.map((a) => ({ ...a, done: false })),
      tags: analysis.tags,
      content: `## Résumé Exécutif\n${analysis.executiveSummary}\n\n## Points Clés\n${analysis.keyPoints.map((p) => `• ${p}`).join('\n')}\n\n## Décisions\n${analysis.decisions.map((d) => `✓ ${d}`).join('\n')}\n\n## Transcription Complète\n${rawTranscript}`,
      updatedAt: Date.now(),
    };
    persistNotes([newNote, ...notes]);
    setActiveId(newNote.id);
    setMode('notebook');
  };

  const filteredNotes = notes
    .filter((n) => folderFilter === 'Tous' || n.folder === folderFilter)
    .filter((n) => `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 gap-3">
        <div className="flex items-center gap-4">
          {!embedded && <ReavaLogo size={28} subtitle="Notes" />}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setMode('notebook')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mode === 'notebook' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BookOpen className="w-4 h-4" /> Carnet Automatique
            </button>
            <button
              onClick={() => setMode('video')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mode === 'video' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Video className="w-4 h-4" /> Appel Vidéo & Notes IA
              {inCall && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={speechLang}
            onChange={(e) => setSpeechLang(e.target.value as 'fr-FR' | 'en-US')}
            className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="fr-FR">FR</option>
            <option value="en-US">EN</option>
          </select>
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
          >
            <Settings className="w-3.5 h-3.5" /> API IA
          </button>
          {!embedded && <ThemeToggle />}
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        <ReavaErrorBoundary moduleName="REava Notes">
          {mode === 'notebook' ? (
            <div className="flex h-full overflow-hidden">
              {/* Left Sidebar */}
              <aside className="w-72 sm:w-80 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
                <div className="p-3 space-y-2 border-b border-slate-200 dark:border-slate-800">
                  <button
                    onClick={createNote}
                    className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> Nouvelle Note Automatique
                  </button>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Rechercher notes, tags..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {['Tous', 'Réunions', 'Projets', 'Idées'].map((f) => (
                      <button
                        key={f}
                        onClick={() => setFolderFilter(f)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          folderFilter === f
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {filteredNotes.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => setActiveId(n.id)}
                      className={`w-full text-left p-3 rounded-xl border transition ${
                        activeNote?.id === n.id
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{n.title}</span>
                        {n.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                        {n.summary || n.content || 'Note vide'}
                      </p>
                      <div className="flex items-center gap-1 mt-2 flex-wrap">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {n.folder}
                        </span>
                        {n.source === 'video-call' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-semibold">
                            Visio IA
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </aside>

              {/* Right Note Editor */}
              {activeNote && (
                <section className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <input
                      value={activeNote.title}
                      onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                      className="flex-1 min-w-[200px] font-extrabold text-lg bg-transparent text-slate-900 dark:text-white outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={toggleDictation}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          dictating ? 'bg-rose-600 text-white animate-pulse' : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Mic className="w-3.5 h-3.5" /> {dictating ? 'Écoute...' : 'Dicter'}
                      </button>
                      <button
                        onClick={handleAutoAnalyzeNote}
                        disabled={aiBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> {aiBusy ? 'Analyse...' : 'Auto-Synthèse IA'}
                      </button>
                      <button
                        onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-500"
                        title="Épingler"
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          const blob = new Blob([`# ${activeNote.title}\n\n${activeNote.content}`], { type: 'text/markdown' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${activeNote.title.replace(/[^a-z0-9]/gi, '_')}.md`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                        title="Exporter .md"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {notes.length > 1 && (
                        <button
                          onClick={() => {
                            const next = notes.filter((n) => n.id !== activeNote.id);
                            persistNotes(next);
                            setActiveId(next[0].id);
                          }}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-4xl">
                    {dictating && (
                      <div className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Dictée active (toutes les phrases sont conservées et sauvegardées automatiquement)
                        </span>
                        {interimVoice && <span className="italic truncate max-w-xs">{interimVoice}</span>}
                      </div>
                    )}

                    <textarea
                      value={activeNote.content}
                      onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                      placeholder="Saisissez vos notes ou activez la dictée vocale continue..."
                      className="w-full min-h-[380px] p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                    />

                    {activeNote.summary && (
                      <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1">
                          <Sparkles className="w-3.5 h-3.5" /> Synthèse IA
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{activeNote.summary}</p>
                      </div>
                    )}

                    {activeNote.actionItems && activeNote.actionItems.length > 0 && (
                      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Actions à suivre</div>
                        {activeNote.actionItems.map((item, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              const nextActions = activeNote.actionItems!.map((a, i) => (i === idx ? { ...a, done: !a.done } : a));
                              updateNote(activeNote.id, { actionItems: nextActions });
                            }}
                            className="w-full flex items-start gap-2.5 text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                          >
                            {item.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div className="flex-1 text-sm">
                              <span className={item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                                {item.task}
                              </span>
                              <span className="ml-2 text-xs font-semibold text-indigo-500">@{item.owner}</span>
                              <span className="ml-2 text-xs text-slate-400">({item.deadline})</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* VIDEO CALL + AI DISCUSSION NOTES */
            <div className="h-full grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              {/* Video Stage */}
              <div className="lg:col-span-7 flex flex-col bg-slate-950 text-white p-4 gap-3 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <Radio className={`w-4 h-4 ${inCall ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                    <span className="font-semibold">{callStatus}</span>
                  </div>
                  {myPeerId && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => {
                          const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(myPeerId)}`;
                          navigator.clipboard?.writeText(inviteUrl);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 text-xs bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1 rounded-lg font-semibold text-white"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedLink ? 'Copié' : 'Lien'}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`Rejoignez mon appel vidéo REava : ${window.location.origin}${window.location.pathname}?room=${myPeerId}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs bg-emerald-600 hover:bg-emerald-500 px-2 py-1 rounded-lg font-semibold text-white"
                      >
                        WhatsApp
                      </a>
                      <a
                        href={`https://t.me/share/url?url=${encodeURIComponent(`${window.location.origin}${window.location.pathname}?room=${myPeerId}`)}&text=${encodeURIComponent('Appel vidéo REava')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs bg-sky-500 hover:bg-sky-400 px-2 py-1 rounded-lg font-semibold text-white"
                      >
                        Telegram
                      </a>
                      <a
                        href={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent('Invitation appel vidéo REava')}&body=${encodeURIComponent(`Rejoignez mon appel vidéo REava : ${window.location.origin}${window.location.pathname}?room=${myPeerId}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs bg-rose-600 hover:bg-rose-500 px-2 py-1 rounded-lg font-semibold text-white"
                      >
                        Gmail
                      </a>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 min-h-[260px]">
                  <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
                    <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                    {!inCall && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                        <Video className="w-10 h-10 mb-2 text-cyan-400" />
                        <p className="text-sm font-semibold text-white">Votre Caméra (WebRTC)</p>
                        <p className="text-xs mt-1">Cliquez sur « Démarrer l’appel » pour activer la visio</p>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 text-[11px] font-semibold px-2 py-0.5 rounded bg-black/60">Vous</span>
                  </div>

                  <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
                    <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                    <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-slate-500 p-4 text-center">
                      <span className="text-xs">Participant distant (PeerJS WebRTC)</span>
                    </div>
                  </div>
                </div>

                {/* Connect to Peer + Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-3">
                  <div className="flex items-center gap-2">
                    {!inCall ? (
                      <button
                        onClick={startCall}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold"
                      >
                        <PhoneCall className="w-4 h-4" /> Démarrer l’appel
                      </button>
                    ) : (
                      <button
                        onClick={stopMedia}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold"
                      >
                        <PhoneOff className="w-4 h-4" /> Raccrocher
                      </button>
                    )}
                    <button onClick={toggleMic} className={`p-2.5 rounded-xl ${micOn ? 'bg-slate-800 hover:bg-slate-700' : 'bg-rose-600'}`}>
                      {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                    </button>
                    <button onClick={toggleCam} className={`p-2.5 rounded-xl ${camOn ? 'bg-slate-800 hover:bg-slate-700' : 'bg-rose-600'}`}>
                      {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={toggleScreenShare}
                      className={`p-2.5 rounded-xl ${screenSharing ? 'bg-cyan-600' : 'bg-slate-800 hover:bg-slate-700'}`}
                      title="Partager l’écran"
                    >
                      <MonitorUp className="w-4 h-4" />
                    </button>
                  </div>

                  {inCall && (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={remotePeerId}
                        onChange={(e) => setRemotePeerId(e.target.value)}
                        placeholder="ID salle distant..."
                        className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white outline-none w-36"
                      />
                      <button onClick={connectRemotePeer} className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold">
                        Rejoindre
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Live Transcript & AI Meeting Notes Panel */}
              <div className="lg:col-span-5 flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-cyan-500" /> Transcription & Notes IA
                    </h3>
                    <p className="text-[11px] text-slate-500">Capture automatique + synthèse API</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={toggleCallTranscription}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                        liveSpeech ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" /> {liveSpeech ? 'Stop' : 'Transcrire'}
                    </button>
                    <button
                      onClick={runDemoDiscussion}
                      disabled={demoRunning}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                    >
                      {demoRunning ? 'Simulation...' : 'Démo Live'}
                    </button>
                  </div>
                </div>

                {/* Transcript feed */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {transcript.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      Cliquez sur <strong>Transcrire</strong> (micro) ou <strong>Démo Live</strong> pour générer une discussion et tester les notes IA.
                    </div>
                  ) : (
                    transcript.map((t) => (
                      <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{t.speaker}</span>
                          <span className="text-slate-400">{t.time}</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">{t.text}</p>
                      </div>
                    ))
                  )}

                  {analysis && (
                    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-cyan-500/10 border border-indigo-500/30 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-300">{analysis.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-bold">
                          {analysis.sentiment}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200">{analysis.executiveSummary}</p>
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 uppercase">Décisions</div>
                        <ul className="text-xs text-slate-700 dark:text-slate-200 list-disc pl-4 mt-0.5 space-y-0.5">
                          {analysis.decisions.map((d, i) => <li key={i}>{d}</li>)}
                        </ul>
                      </div>
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 uppercase">Plan d’action</div>
                        <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1 mt-0.5">
                          {analysis.actionItems.map((a, i) => (
                            <li key={i}>• <strong>{a.owner}</strong> : {a.task} <em>({a.deadline})</em></li>
                          ))}
                        </ul>
                      </div>
                      <button
                        onClick={saveAnalysisToNotebook}
                        className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Enregistrer dans le Carnet Automatique
                      </button>
                    </div>
                  )}
                </div>

                {/* Add manual line + Generate AI button */}
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!manualLine.trim()) return;
                      setTranscript((p) => [
                        ...p,
                        { id: `m-${Date.now()}`, speaker: 'Participant', text: manualLine.trim(), time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) },
                      ]);
                      setManualLine('');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      value={manualLine}
                      onChange={(e) => setManualLine(e.target.value)}
                      placeholder="Ajouter une phrase à la discussion..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    />
                    <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold">+</button>
                  </form>
                  <button
                    onClick={generateCallAINotes}
                    disabled={transcript.length === 0 || aiBusy}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Wand2 className="w-4 h-4" /> {aiBusy ? 'Génération IA en cours...' : 'Générer les Notes de Discussion IA'}
                  </button>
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

export default NotesApp;
