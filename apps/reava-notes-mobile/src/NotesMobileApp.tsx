import React, { useEffect, useRef, useState } from 'react';
import type Peer from 'peerjs';
import {
  BookOpen, Video, VideoOff, Mic, MicOff, Sparkles, Plus, Search, CheckCircle2, Circle,
  ChevronLeft, PhoneCall, PhoneOff, Settings, Smartphone, Share2, Trash2, Save, Check,
  Copy, Users, RefreshCw, Sun, Moon, Radio, ExternalLink
} from 'lucide-react';
import {
  ReavaLogo, AISettingsModal, ReavaErrorBoundary, useReavaTheme,
  dbGet, dbSet, analyzeMeetingTranscript
} from '@reava/core';

interface MobileNote {
  id: string;
  title: string;
  folder: 'Réunions' | 'Projets' | 'Idées' | 'Personnel';
  content: string;
  summary?: string;
  actionItems?: { owner: string; task: string; deadline: string; done?: boolean }[];
  tags: string[];
  source?: 'manual' | 'video-call' | 'voice-mobile';
  updatedAt: number;
}

interface RemoteParticipant {
  peerId: string;
  stream: MediaStream;
}

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRec(): (new () => SpeechRec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function RemoteVideoTile({ participant }: { participant: RemoteParticipant }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = participant.stream;
  }, [participant.stream]);
  return (
    <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 aspect-video">
      <video ref={ref} autoPlay playsInline className="w-full h-full object-cover" />
      <span className="absolute bottom-1.5 left-2 text-[10px] font-semibold px-2 py-0.5 rounded bg-black/60 text-white">
        {participant.peerId.slice(0, 10)}
      </span>
    </div>
  );
}

const DEFAULT_MOBILE_NOTES: MobileNote[] = [
  {
    id: 'mob-1',
    title: 'Note de démarrage',
    folder: 'Idées',
    source: 'voice-mobile',
    tags: ['Mobile'],
    summary: 'Utilisez les onglets en bas pour prendre des notes, dicter à la voix ou lancer une visioconférence multi-participants.',
    actionItems: [
      { owner: 'Vous', task: 'Tester la dictée vocale et la sauvegarde manuelle', deadline: 'Aujourd’hui', done: false },
    ],
    content: 'Toutes vos notes sont enregistrées localement sur votre téléphone. La synthèse IA s’affiche en bas de la note.',
    updatedAt: Date.now(),
  },
];

export function NotesMobileApp({ embedded = false }: { embedded?: boolean }) {
  const { dark, toggle: toggleTheme } = useReavaTheme();
  const [tab, setTab] = useState<'notes' | 'voice' | 'call' | 'settings'>('notes');
  const [notes, setNotes] = useState<MobileNote[]>(DEFAULT_MOBILE_NOTES);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [savedToast, setSavedToast] = useState('');

  // Voice Quick Capture (SpeechRecognition + MediaRecorder audio fallback)
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceTitle, setVoiceTitle] = useState('');
  const [voiceDraft, setVoiceDraft] = useState('');
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const keepListeningRef = useRef(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Multi-Participant Video Call (PeerJS P2P + SFU 10+ mode)
  const [callMode, setCallMode] = useState<'p2p' | 'sfu'>('p2p');
  const [inCall, setInCall] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [myPeerId, setMyPeerId] = useState('');
  const [remotePeerInput, setRemotePeerInput] = useState('');
  const [sfuRoomName, setSfuRoomName] = useState(() => `REava-${Math.floor(1000 + Math.random() * 9000)}`);
  const [sfuActive, setSfuActive] = useState(false);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [callStatus, setCallStatus] = useState('Prêt');
  const [callTranscript, setCallTranscript] = useState('');
  const [callTranscribing, setCallTranscribing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const callSpeechRef = useRef<SpeechRec | null>(null);
  const keepCallSpeechRef = useRef(false);

  const notify = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(''), 2000);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    const sfu = params.get('sfu');
    if (sfu) {
      setSfuRoomName(sfu);
      setCallMode('sfu');
      setTab('call');
    } else if (room) {
      setRemotePeerInput(room);
      setCallMode('p2p');
      setTab('call');
      setCallStatus(`Salle détectée : ${room.slice(0, 12)}`);
    }

    (async () => {
      const saved = await dbGet<MobileNote[]>('notes', 'all_notes');
      if (saved?.length) setNotes(saved);
    })();
    return () => {
      keepListeningRef.current = false;
      keepCallSpeechRef.current = false;
      recRef.current?.stop();
      callSpeechRef.current?.stop();
      stopMobileCall();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, []);

  const persist = (next: MobileNote[]) => {
    setNotes(next);
    void dbSet('notes', 'all_notes', next);
  };

  const openNote = notes.find((n) => n.id === openNoteId) || null;

  const isSecure = typeof window !== 'undefined' && (window.isSecureContext || window.location.hostname === 'localhost');

  // --- Voice Dictation (Continuous, non-overwriting) ---
  const toggleQuickVoice = () => {
    navigator.vibrate?.(12);
    if (!isSecure) {
      notify('Le micro exige HTTPS ou l’APK Android');
      return;
    }
    const SR = getSpeechRec();
    if (!SR) {
      notify('Dictée non supportée ici : utilisez Enregistrer Audio');
      return;
    }
    if (listening) {
      keepListeningRef.current = false;
      recRef.current?.stop();
      setListening(false);
      setInterimText('');
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'fr-FR';
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        if (!ev.results[i].isFinal) interim += ev.results[i][0].transcript;
      }
      setInterimText(interim.trim());
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal) {
        const spoken = last[0].transcript.trim();
        if (spoken) {
          setVoiceDraft((prev) => `${prev}${prev ? '\n' : ''}${spoken}`);
          setInterimText('');
        }
      }
    };
    rec.onerror = () => {
      keepListeningRef.current = false;
      setListening(false);
      setInterimText('');
    };
    rec.onend = () => {
      if (keepListeningRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // ignore
        }
      }
      setListening(false);
      setInterimText('');
    };
    keepListeningRef.current = true;
    rec.start();
    recRef.current = rec;
    setListening(true);
  };

  const toggleAudioMemo = async () => {
    navigator.vibrate?.(12);
    if (recordingAudio) {
      mediaRecRef.current?.stop();
      setRecordingAudio(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('Microphone bloqué (ouvrez en HTTPS ou via APK)');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mime || 'audio/webm' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        notify('Mémo audio enregistré');
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecordingAudio(true);
    } catch {
      notify('Autorisation micro refusée');
    }
  };

  const saveVoiceNote = async (withAI: boolean) => {
    if (!voiceDraft.trim() || aiBusy) return;
    setAiBusy(true);
    try {
      let summary: string | undefined;
      let actionItems: MobileNote['actionItems'];
      let title = voiceTitle.trim() || `Note vocale du ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
      let tags = ['Mobile', 'Vocal'];

      if (withAI) {
        const res = await analyzeMeetingTranscript(voiceDraft);
        title = voiceTitle.trim() || res.title;
        summary = res.executiveSummary;
        actionItems = res.actionItems.map((a) => ({ ...a, done: false }));
        tags = res.tags;
      }

      const n: MobileNote = {
        id: `mob-${Date.now()}`,
        title,
        folder: withAI ? 'Réunions' : 'Idées',
        source: 'voice-mobile',
        content: voiceDraft,
        summary,
        actionItems,
        tags,
        updatedAt: Date.now(),
      };
      persist([n, ...notes]);
      setVoiceTitle('');
      setVoiceDraft('');
      setOpenNoteId(n.id);
      setTab('notes');
      notify('Note enregistrée');
    } finally {
      setAiBusy(false);
    }
  };

  // --- Multi-Participant Video Call ---
  const stopMobileCall = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    keepCallSpeechRef.current = false;
    callSpeechRef.current?.stop();
    setCallTranscribing(false);
    setRemoteParticipants([]);
    setInCall(false);
    setSfuActive(false);
    setCallStatus('Appel terminé');
  };

  const addRemoteParticipant = (peerId: string, stream: MediaStream) => {
    setRemoteParticipants((prev) => {
      if (prev.some((p) => p.peerId === peerId)) return prev;
      return [...prev, { peerId, stream }];
    });
  };

  const startMobileCall = async (facing: 'user' | 'environment' = facingMode) => {
    navigator.vibrate?.(15);
    if (callMode === 'sfu') {
      setSfuActive(true);
      setInCall(true);
      setCallStatus(`Grande salle active : ${sfuRoomName}`);
      return;
    }

    setCallStatus('Connexion caméra et micro...');
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } else {
        setCallStatus('Caméra indisponible (HTTPS ou APK requis)');
      }
    } catch {
      setCallStatus('Caméra refusée : mode audio / transcription actif');
    }

    try {
      const { default: PeerCtor } = await import('peerjs');
      const peer = new PeerCtor();
      peerRef.current = peer;
      peer.on('open', (id) => {
        setMyPeerId(id);
        setCallStatus('En ligne : partagez le lien');
      });
      peer.on('call', (incoming) => {
        incoming.answer(localStreamOrEmpty());
        incoming.on('stream', (rStream) => {
          addRemoteParticipant(incoming.peer, rStream);
          setCallStatus('Participants connectés');
        });
      });
      peer.on('error', () => {
        setCallStatus('Salle locale prête');
      });
    } catch {
      setCallStatus('Salle locale prête');
    }
    setInCall(true);
  };

  const localStreamOrEmpty = () => streamRef.current || new MediaStream();

  const joinRemotePeer = () => {
    if (!peerRef.current || !remotePeerInput.trim()) {
      notify('Démarrez l’appel puis collez l’ID');
      return;
    }
    const target = remotePeerInput.trim();
    const call = peerRef.current.call(target, localStreamOrEmpty());
    call?.on('stream', (rStream) => {
      addRemoteParticipant(target, rStream);
      setCallStatus(`Connecté (${remoteParticipants.length + 2} participants)`);
    });
    setRemotePeerInput('');
  };

  const switchCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (inCall && callMode === 'p2p' && navigator.mediaDevices?.getUserMedia) {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacing }, audio: true });
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch {
        notify('Changement de caméra indisponible');
      }
    }
  };

  const toggleCallSpeech = () => {
    if (!isSecure) {
      notify('La transcription exige HTTPS ou APK');
      return;
    }
    const SR = getSpeechRec();
    if (!SR) {
      notify('Transcription vocale non supportée sur ce navigateur');
      return;
    }
    if (callTranscribing) {
      keepCallSpeechRef.current = false;
      callSpeechRef.current?.stop();
      setCallTranscribing(false);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'fr-FR';
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal) {
        const txt = last[0].transcript.trim();
        if (txt) {
          const ts = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          setCallTranscript((prev) => `${prev}${prev ? '\n' : ''}[${ts}] ${txt}`);
        }
      }
    };
    rec.onend = () => {
      if (keepCallSpeechRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // ignore
        }
      }
      setCallTranscribing(false);
    };
    keepCallSpeechRef.current = true;
    rec.start();
    callSpeechRef.current = rec;
    setCallTranscribing(true);
  };

  const copyCallInviteLink = () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = callMode === 'sfu'
      ? `${base}?sfu=${encodeURIComponent(sfuRoomName)}`
      : `${base}?room=${encodeURIComponent(myPeerId)}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    notify('Lien d’invitation copié');
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const saveCallNotes = async () => {
    const text = callTranscript.trim();
    if (!text) {
      notify('Ajoutez ou transcrivez du texte avant de sauvegarder');
      return;
    }
    setAiBusy(true);
    try {
      const res = await analyzeMeetingTranscript(text);
      const n: MobileNote = {
        id: `mob-call-${Date.now()}`,
        title: res.title,
        folder: 'Réunions',
        source: 'video-call',
        content: text,
        summary: res.executiveSummary,
        actionItems: res.actionItems.map((a) => ({ ...a, done: false })),
        tags: [...res.tags, 'Visio'],
        updatedAt: Date.now(),
      };
      persist([n, ...notes]);
      setCallTranscript('');
      stopMobileCall();
      setOpenNoteId(n.id);
      setTab('notes');
      notify('Compte-rendu enregistré');
    } finally {
      setAiBusy(false);
    }
  };

  const filtered = notes.filter((n) => `${n.title} ${n.content}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className={`w-full h-full flex items-center justify-center ${embedded ? 'bg-slate-200 dark:bg-slate-950 p-3' : 'bg-slate-100 dark:bg-slate-950'}`}>
      <div className="w-full h-full sm:max-w-[430px] sm:max-h-[860px] sm:rounded-[32px] sm:border-4 sm:border-slate-300 dark:sm:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden shadow-2xl relative">
        {/* Top Mobile Bar */}
        <header className="px-4 pt-safe pb-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          {openNote ? (
            <button onClick={() => setOpenNoteId(null)} className="inline-flex items-center gap-1 text-sm font-bold text-indigo-600 dark:text-cyan-400 min-h-[40px]">
              <ChevronLeft className="w-5 h-5" /> Notes
            </button>
          ) : (
            <ReavaLogo size={26} subtitle="Mobile" />
          )}
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleTheme}
              aria-label="Changer le thème clair ou sombre"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
            <button
              onClick={() => setAiOpen(true)}
              aria-label="Paramètres API"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Secure context warning banner if opened over non-HTTPS LAN IP */}
        {!isSecure && (tab === 'voice' || tab === 'call') && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
            Connexion HTTP détectée : le navigateur bloque caméra et micro. Utilisez l’URL HTTPS ou l’APK Android.
          </div>
        )}

        {/* Main Scrollable Content */}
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
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{filtered.length} notes</span>
                  <button
                    onClick={() => {
                      const n: MobileNote = {
                        id: `mob-${Date.now()}`,
                        title: 'Nouvelle note',
                        folder: 'Projets',
                        content: '',
                        tags: ['Mobile'],
                        source: 'manual',
                        updatedAt: Date.now(),
                      };
                      persist([n, ...notes]);
                      setOpenNoteId(n.id);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" /> Nouvelle
                  </button>
                </div>

                <div className="space-y-2.5">
                  {filtered.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => setOpenNoteId(n.id)}
                      className="w-full text-left p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 active:scale-[0.99] transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{n.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 shrink-0">{n.folder}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{n.content || n.summary || 'Note vide'}</p>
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
                  className="w-full text-lg font-extrabold bg-transparent text-slate-900 dark:text-white outline-none"
                />

                {/* Main Note Editor FIRST */}
                <textarea
                  value={openNote.content}
                  onChange={(e) => persist(notes.map((n) => (n.id === openNote.id ? { ...n, content: e.target.value, updatedAt: Date.now() } : n)))}
                  rows={10}
                  placeholder="Rédigez vos notes ici..."
                  className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 leading-relaxed outline-none focus:border-indigo-500"
                />

                {/* Explicit Save + AI Summary + Share + Delete Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      persist([...notes]);
                      notify('Note sauvegardée');
                    }}
                    className="py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" /> Sauvegarder
                  </button>
                  <button
                    onClick={async () => {
                      if (aiBusy) return;
                      setAiBusy(true);
                      try {
                        const res = await analyzeMeetingTranscript(`${openNote.title}\n${openNote.content}`);
                        persist(
                          notes.map((n) =>
                            n.id === openNote.id
                              ? { ...n, summary: res.executiveSummary, actionItems: res.actionItems.map((a) => ({ ...a, done: false })) }
                              : n
                          )
                        );
                        notify('Synthèse IA mise à jour');
                      } finally {
                        setAiBusy(false);
                      }
                    }}
                    disabled={aiBusy}
                    className="py-3 rounded-2xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" /> {aiBusy ? 'Analyse...' : 'Résumer IA'}
                  </button>
                </div>

                {/* AI Summary & Action Items AT THE BOTTOM */}
                {openNote.summary && (
                  <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-xs text-slate-800 dark:text-indigo-100">
                    <div className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">Synthèse IA</div>
                    {openNote.summary}
                  </div>
                )}

                {openNote.actionItems && openNote.actionItems.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Actions à suivre</div>
                    {openNote.actionItems.map((a, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          const nextActions = openNote.actionItems!.map((it, i) => (i === idx ? { ...it, done: !it.done } : it));
                          persist(notes.map((n) => (n.id === openNote.id ? { ...n, actionItems: nextActions } : n)));
                        }}
                        className="w-full flex items-start gap-2 text-left py-1"
                      >
                        {a.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />}
                        <span className={`text-xs ${a.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>{a.task}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({ title: openNote.title, text: openNote.content }).catch(() => {});
                      } else {
                        navigator.clipboard?.writeText(`${openNote.title}\n\n${openNote.content}`);
                        notify('Copié dans le presse-papiers');
                      }
                    }}
                    className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" /> Partager
                  </button>
                  {notes.length > 1 && (
                    <button
                      onClick={() => {
                        persist(notes.filter((n) => n.id !== openNote.id));
                        setOpenNoteId(null);
                        notify('Note supprimée');
                      }}
                      className="px-4 py-3 rounded-2xl bg-rose-100 dark:bg-rose-600/20 text-rose-600 dark:text-rose-400 text-xs font-bold"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === 'voice' && (
              <div className="flex flex-col items-center text-center space-y-4 pt-2">
                <h2 className="text-base font-extrabold">Dictée vocale et mémo audio</h2>

                <div className="flex items-center gap-4">
                  <button
                    onClick={toggleQuickVoice}
                    className={`w-20 h-20 rounded-full flex items-center justify-center shadow-xl transition text-white ${
                      listening ? 'bg-rose-600 animate-pulse scale-105' : 'bg-indigo-600'
                    }`}
                  >
                    {listening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                  </button>
                  <button
                    onClick={toggleAudioMemo}
                    className={`px-4 py-3 rounded-2xl text-xs font-bold border ${
                      recordingAudio
                        ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    {recordingAudio ? 'Arrêter Audio' : 'Enregistrer Audio'}
                  </button>
                </div>

                <span className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                  {listening ? (interimText || 'Écoute continue active (tout reste conservé)...') : 'Appuyez sur le micro pour dicter'}
                </span>

                {audioUrl && <audio controls src={audioUrl} className="w-full" />}

                <input
                  value={voiceTitle}
                  onChange={(e) => setVoiceTitle(e.target.value)}
                  placeholder="Titre de la note (optionnel)"
                  className="w-full px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none"
                />

                <textarea
                  value={voiceDraft}
                  onChange={(e) => setVoiceDraft(e.target.value)}
                  rows={6}
                  placeholder="Toutes vos phrases dictées s’accumulent ici sans disparaître..."
                  className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none"
                />

                <div className="w-full grid grid-cols-2 gap-2">
                  <button
                    onClick={() => saveVoiceNote(false)}
                    disabled={!voiceDraft.trim() || aiBusy}
                    className="py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" /> Enregistrer
                  </button>
                  <button
                    onClick={() => saveVoiceNote(true)}
                    disabled={!voiceDraft.trim() || aiBusy}
                    className="py-3 rounded-2xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" /> {aiBusy ? 'Analyse...' : 'Sauver + IA'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'call' && (
              <div className="space-y-3">
                {/* Mode Selector: P2P (2-4) vs SFU Grande Salle (10+) */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold">
                  <button
                    onClick={() => {
                      stopMobileCall();
                      setCallMode('p2p');
                    }}
                    className={`py-2 rounded-xl transition ${callMode === 'p2p' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Direct (2-4 pers.)
                  </button>
                  <button
                    onClick={() => {
                      stopMobileCall();
                      setCallMode('sfu');
                    }}
                    className={`py-2 rounded-xl transition ${callMode === 'sfu' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Grande Salle (10+)
                  </button>
                </div>

                {/* Status Bar */}
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold truncate">
                    <Radio className={`w-3.5 h-3.5 ${inCall ? 'text-emerald-500 animate-pulse' : 'text-slate-400'}`} />
                    {callStatus}
                  </span>
                  {(myPeerId || callMode === 'sfu') && (
                    <button
                      onClick={copyCallInviteLink}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold shrink-0"
                    >
                      {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      Lien
                    </button>
                  )}
                </div>

                {/* Video Stage */}
                {callMode === 'sfu' ? (
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      <input
                        value={sfuRoomName}
                        onChange={(e) => setSfuRoomName(e.target.value.replace(/[^a-zA-Z0-9-_]/g, ''))}
                        placeholder="Nom de la salle..."
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <a
                        href={`https://meet.ffmuc.net/${encodeURIComponent(sfuRoomName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold inline-flex items-center gap-1"
                      >
                        Plein écran <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    {sfuActive ? (
                      <iframe
                        title="REava Grande Salle Vidéo"
                        src={`https://meet.ffmuc.net/${encodeURIComponent(sfuRoomName)}#config.prejoinPageEnabled=false`}
                        allow="camera; microphone; fullscreen; display-capture; autoplay"
                        className="w-full h-72 rounded-2xl border border-slate-300 dark:border-slate-700 bg-black"
                      />
                    ) : (
                      <div className="h-52 rounded-2xl bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center">
                        <Users className="w-9 h-9 text-cyan-400 mb-2" />
                        <p className="text-sm font-bold">Salle vidéo WebRTC SFU (10+ participants)</p>
                        <p className="text-xs text-slate-400 mt-1">Appuyez sur Démarrer pour rejoindre la salle {sfuRoomName}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className={`grid gap-2 ${remoteParticipants.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <div className="relative h-52 rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center">
                        <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                        {!inCall && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                            <Video className="w-9 h-9 text-cyan-400 mb-2" />
                            <p className="text-sm font-bold text-white">Appel vidéo direct (PeerJS)</p>
                            <p className="text-xs mt-1">Démarrez puis partagez le lien</p>
                          </div>
                        )}
                        <span className="absolute bottom-1.5 left-2 text-[10px] px-2 py-0.5 rounded bg-black/60 text-white">Vous</span>
                      </div>
                      {remoteParticipants.map((p) => (
                        <RemoteVideoTile key={p.peerId} participant={p} />
                      ))}
                    </div>

                    {inCall && (
                      <div className="flex gap-1.5">
                        <input
                          value={remotePeerInput}
                          onChange={(e) => setRemotePeerInput(e.target.value)}
                          placeholder="ID du participant à inviter..."
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs outline-none"
                        />
                        <button onClick={joinRemotePeer} className="px-3 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold">
                          Rejoindre
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Call Controls */}
                <div className="flex items-center gap-2">
                  {!inCall ? (
                    <button onClick={() => startMobileCall()} className="flex-1 py-3 rounded-2xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1.5">
                      <PhoneCall className="w-4 h-4" /> Démarrer
                    </button>
                  ) : (
                    <button onClick={stopMobileCall} className="flex-1 py-3 rounded-2xl bg-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5">
                      <PhoneOff className="w-4 h-4" /> Terminer
                    </button>
                  )}
                  {callMode === 'p2p' && (
                    <>
                      <button
                        onClick={() => {
                          const t = streamRef.current?.getAudioTracks()[0];
                          if (t) t.enabled = !micOn;
                          setMicOn((v) => !v);
                        }}
                        className={`p-3 rounded-2xl ${micOn ? 'bg-slate-200 dark:bg-slate-800' : 'bg-rose-600 text-white'}`}
                        aria-label="Micro"
                      >
                        {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => {
                          const t = streamRef.current?.getVideoTracks()[0];
                          if (t) t.enabled = !camOn;
                          setCamOn((v) => !v);
                        }}
                        className={`p-3 rounded-2xl ${camOn ? 'bg-slate-200 dark:bg-slate-800' : 'bg-rose-600 text-white'}`}
                        aria-label="Caméra"
                      >
                        {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                      </button>
                      <button onClick={switchCamera} className="p-3 rounded-2xl bg-slate-200 dark:bg-slate-800" aria-label="Changer de caméra">
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>

                {/* Live AI Transcription & Save Drawer */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Transcription et notes de réunion</span>
                    <button
                      onClick={toggleCallSpeech}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                        callTranscribing ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    >
                      <Mic className="w-3 h-3" /> {callTranscribing ? 'Stop' : 'Transcrire'}
                    </button>
                  </div>
                  <textarea
                    value={callTranscript}
                    onChange={(e) => setCallTranscript(e.target.value)}
                    rows={4}
                    placeholder="Transcription live ou notes manuelles de la discussion..."
                    className="w-full p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs outline-none"
                  />
                  <button
                    onClick={saveCallNotes}
                    disabled={aiBusy}
                    className="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" /> {aiBusy ? 'Synthèse en cours...' : 'Enregistrer et Résumer avec IA'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">Apparence</div>
                    <div className="text-xs text-slate-500">{dark ? 'Mode sombre actif' : 'Mode clair actif'}</div>
                  </div>
                  <button
                    onClick={toggleTheme}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    Passer en {dark ? 'Clair' : 'Sombre'}
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Smartphone className="w-4 h-4 text-indigo-500" /> Application Android (APK) et HTTPS
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Pour que la caméra, le microphone et la dictée vocale fonctionnent sur téléphone, ouvrez REava via son URL HTTPS ou installez le fichier REava-Notes.apk compilé depuis GitHub Actions.
                  </p>
                </div>

                <button
                  onClick={() => setAiOpen(true)}
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Settings className="w-4 h-4" /> Paramètres API (Gemini / OpenAI / Claude)
                </button>
              </div>
            )}
          </ReavaErrorBoundary>
        </main>

        {/* Floating Confirmation Toast */}
        {savedToast && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-xl">
            {savedToast}
          </div>
        )}

        {/* Bottom Thumb-Zone Navigation */}
        <nav className="absolute bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 pt-2 pb-safe flex items-center justify-around">
          {[
            { id: 'notes', label: 'Notes', icon: <BookOpen className="w-5 h-5" /> },
            { id: 'voice', label: 'Dicter', icon: <Mic className="w-5 h-5" /> },
            { id: 'call', label: 'Visio', icon: <Video className="w-5 h-5" /> },
            { id: 'settings', label: 'Réglages', icon: <Settings className="w-5 h-5" /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                navigator.vibrate?.(12);
                setTab(item.id as 'notes' | 'voice' | 'call' | 'settings');
                setOpenNoteId(null);
              }}
              className={`flex flex-col items-center justify-center min-w-[64px] min-h-[48px] rounded-2xl transition ${
                tab === item.id ? 'text-indigo-600 dark:text-cyan-400 bg-indigo-50 dark:bg-cyan-500/10' : 'text-slate-500 dark:text-slate-400'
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
