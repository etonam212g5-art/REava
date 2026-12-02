import React, { useEffect, useRef, useState } from 'react';
import type Peer from 'peerjs';
import {
  BookOpen, Video, VideoOff, Mic, MicOff, Sparkles, Plus, Search, CheckCircle2, Circle,
  ChevronLeft, PhoneCall, PhoneOff, Settings, Smartphone, Share2, Trash2, Save, Check,
  Copy, Users, RefreshCw, Sun, Moon, Radio, ExternalLink, Volume2, Mail, Send, MessageCircle
} from 'lucide-react';
import {
  ReavaLogo, AISettingsModal, ReavaErrorBoundary, useReavaTheme,
  dbGet, dbSet, analyzeMeetingTranscript, transcribeAudioBlob, playCallStartChime, playCallEndChime
} from '@reava/core';

interface MobileNote {
  id: string;
  title: string;
  folder: 'Réunions' | 'Projets' | 'Idées' | 'Personnel';
  content: string;
  summary?: string;
  actionItems?: { owner: string; task: string; deadline: string; done?: boolean }[];
  tags: string[];
  audioBlobKey?: string;
  source?: 'manual' | 'video-call' | 'voice-mobile';
  updatedAt: number;
}

interface RemoteParticipant {
  peerId: string;
  stream: MediaStream;
}

type SpeechEvent = {
  resultIndex?: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechEvent) => void) | null;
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

function SavedAudioPlayer({ blobKey }: { blobKey: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let created: string | null = null;
    (async () => {
      const blob = await dbGet<Blob>('notes', blobKey);
      if (blob) {
        created = URL.createObjectURL(blob);
        setUrl(created);
      }
    })();
    return () => {
      if (created) URL.revokeObjectURL(created);
    };
  }, [blobKey]);

  if (!url) return null;
  return (
    <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-cyan-400">
        <Volume2 className="w-4 h-4" /> Enregistrement audio sauvegardé
      </div>
      <audio controls src={url} className="w-full" />
    </div>
  );
}

function openNativeShare(title: string, text: string, url?: string): boolean {
  const fullText = url ? `${text}\n${url}` : text;
  const androidBridge = (window as unknown as { ReavaAndroid?: { share?: (t: string, body: string) => void } }).ReavaAndroid;
  if (androidBridge?.share) {
    androidBridge.share(title, fullText);
    return true;
  }
  if (navigator.share) {
    navigator.share({ title, text, ...(url ? { url } : {}) }).catch(() => {});
    return true;
  }
  return false;
}

const DEFAULT_MOBILE_NOTES: MobileNote[] = [
  {
    id: 'mob-1',
    title: 'Note de démarrage',
    folder: 'Idées',
    source: 'voice-mobile',
    tags: ['Mobile'],
    summary: 'Utilisez les onglets en bas pour prendre des notes, enregistrer/transcrire des audios ou lancer une visioconférence multi-participants.',
    actionItems: [
      { owner: 'Vous', task: 'Tester l’enregistrement audio et la visioconférence', deadline: 'Aujourd’hui', done: false },
    ],
    content: 'Toutes vos notes et audios sont enregistrés localement sur votre téléphone. La synthèse IA s’affiche en bas de la note.',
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

  // Voice & Audio Recording state
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceTitle, setVoiceTitle] = useState('');
  const [voiceDraft, setVoiceDraft] = useState('');
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState('');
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
  const [callStatus, setCallStatus] = useState('');
  const [callTranscript, setCallTranscript] = useState('');
  const [callLiveSummary, setCallLiveSummary] = useState('');
  const [callTranscribing, setCallTranscribing] = useState(false);
  const [callAudioBlob, setCallAudioBlob] = useState<Blob | null>(null);
  const [shareModalData, setShareModalData] = useState<{ title: string; text: string; url?: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const callSpeechRef = useRef<SpeechRec | null>(null);
  const keepCallSpeechRef = useRef(false);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callAudioChunksRef = useRef<Blob[]>([]);
  const liveCallNoteIdRef = useRef<string | null>(null);

  const notify = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(''), 2400);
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

  // Helper: sync live call RAW transcript + AI summary continuously into the active Call Note
  const syncLiveCallNote = async (rawText: string, extraAudioBlob?: Blob | null) => {
    const noteId = liveCallNoteIdRef.current;
    if (!noteId) return;
    let audioBlobKey: string | undefined;
    if (extraAudioBlob) {
      audioBlobKey = `audio-${noteId}`;
      await dbSet('notes', audioBlobKey, extraAudioBlob);
    }

    let summaryText = callLiveSummary;
    let actionItems: MobileNote['actionItems'];
    if (rawText.trim().length > 20) {
      const analysis = await analyzeMeetingTranscript(rawText);
      summaryText = analysis.executiveSummary;
      actionItems = analysis.actionItems.map((a) => ({ ...a, done: false }));
      setCallLiveSummary(summaryText);
    }

    setNotes((prev) => {
      const exists = prev.some((n) => n.id === noteId);
      const updatedNote: MobileNote = {
        id: noteId,
        title: `Appel vidéo du ${new Date().toLocaleDateString('fr-FR')} ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
        folder: 'Réunions',
        source: 'video-call',
        content: rawText,
        summary: summaryText || undefined,
        actionItems,
        tags: ['Visio', 'Auto'],
        ...(audioBlobKey ? { audioBlobKey } : {}),
        updatedAt: Date.now(),
      };
      const next = exists
        ? prev.map((n) => (n.id === noteId ? { ...n, ...updatedNote, title: n.title } : n))
        : [updatedNote, ...prev];
      void dbSet('notes', 'all_notes', next);
      return next;
    });
  };

  // --- Voice Dictation (ev.resultIndex fix for Android Chrome) ---
  const startSpeechEngine = (
    onFinal: (text: string) => void,
    onInterim: (text: string) => void,
    keepRef: React.MutableRefObject<boolean>,
    onStopped: () => void,
    onErr?: (code: string) => void
  ): SpeechRec | null => {
    const SR = getSpeechRec();
    if (!SR) {
      onErr?.('unsupported');
      return null;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'fr-FR';
    rec.onresult = (ev) => {
      let interim = '';
      const startIdx = ev.resultIndex ?? 0;
      for (let i = startIdx; i < ev.results.length; i++) {
        const res = ev.results[i];
        const txt = res[0]?.transcript?.trim() || '';
        if (!txt) continue;
        if (res.isFinal) {
          onFinal(txt);
        } else {
          interim += `${txt} `;
        }
      }
      onInterim(interim.trim());
    };
    rec.onerror = (e) => {
      onErr?.(e.error || 'error');
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        keepRef.current = false;
        onStopped();
      }
    };
    rec.onend = () => {
      if (keepRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // fall through
        }
      }
      onStopped();
    };
    try {
      keepRef.current = true;
      rec.start();
      return rec;
    } catch {
      onErr?.('start-failed');
      return null;
    }
  };

  const toggleQuickVoice = () => {
    navigator.vibrate?.(12);
    if (!isSecure) {
      notify('Le micro exige HTTPS ou l’APK Android');
      return;
    }
    if (listening) {
      keepListeningRef.current = false;
      recRef.current?.stop();
      setListening(false);
      setInterimText('');
      return;
    }
    setVoiceStatusMsg('');
    const rec = startSpeechEngine(
      (spoken) => {
        setVoiceDraft((prev) => `${prev}${prev ? '\n' : ''}${spoken}`);
        setInterimText('');
      },
      (interim) => setInterimText(interim),
      keepListeningRef,
      () => {
        setListening(false);
        setInterimText('');
      },
      (code) => {
        if (code === 'unsupported' || code === 'service-not-allowed') {
          setVoiceStatusMsg('Reconnaissance navigateur indisponible sur cet appareil : utilisez Enregistrer Audio puis Transcrire (IA).');
        }
      }
    );
    if (rec) {
      recRef.current = rec;
      setListening(true);
    }
  };

  const toggleAudioMemo = async () => {
    navigator.vibrate?.(12);
    if (recordingAudio) {
      mediaRecRef.current?.stop();
      setRecordingAudio(false);
      if (listening) {
        keepListeningRef.current = false;
        recRef.current?.stop();
        setListening(false);
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('Microphone bloqué (ouvrez en HTTPS ou via APK)');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: mime || 'audio/webm' });
        setAudioBlob(blob);
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        notify('Audio enregistré : vous pouvez le transcrire et le sauvegarder');

        // Auto-transcribe immediately if Gemini/OpenAI API key is configured
        setTranscribingAudio(true);
        const tr = await transcribeAudioBlob(blob, 'fr');
        setTranscribingAudio(false);
        if (tr.text) {
          setVoiceDraft((prev) => `${prev}${prev ? '\n' : ''}${tr.text}`);
          setVoiceStatusMsg(`Audio transcrit automatiquement (${tr.provider})`);
        } else if (tr.error) {
          setVoiceStatusMsg(tr.error);
        }
      };
      rec.start(1000);
      mediaRecRef.current = rec;
      setRecordingAudio(true);
      setVoiceStatusMsg('Enregistrement audio en cours...');

      // Also run live browser SpeechRecognition in parallel if supported
      if (!listening) {
        const sp = startSpeechEngine(
          (spoken) => setVoiceDraft((prev) => `${prev}${prev ? '\n' : ''}${spoken}`),
          (interim) => setInterimText(interim),
          keepListeningRef,
          () => setListening(false)
        );
        if (sp) {
          recRef.current = sp;
          setListening(true);
        }
      }
    } catch {
      notify('Autorisation micro refusée');
    }
  };

  const handleManualTranscribeAudio = async () => {
    if (!audioBlob || transcribingAudio) return;
    setTranscribingAudio(true);
    setVoiceStatusMsg('Transcription de l’audio en cours...');
    const tr = await transcribeAudioBlob(audioBlob, 'fr');
    setTranscribingAudio(false);
    if (tr.text) {
      setVoiceDraft((prev) => `${prev}${prev ? '\n' : ''}${tr.text}`);
      setVoiceStatusMsg(`Transcrit avec succès (${tr.provider})`);
      notify('Audio transcrit');
    } else {
      setVoiceStatusMsg(tr.error || 'Impossible de transcrire : configurez une clé Gemini ou OpenAI dans Réglages.');
      notify('Clé API Gemini ou OpenAI requise pour transcrire');
    }
  };

  const saveVoiceOrAudioNote = async (withAI: boolean) => {
    if (!voiceDraft.trim() && !audioBlob) {
      notify('Dictez du texte ou enregistrez un audio d’abord');
      return;
    }
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const noteId = `mob-${Date.now()}`;
      let audioBlobKey: string | undefined;
      if (audioBlob) {
        audioBlobKey = `audio-${noteId}`;
        await dbSet('notes', audioBlobKey, audioBlob);
      }

      const contentText = voiceDraft.trim();
      let title = voiceTitle.trim() || (audioBlob ? `Audio du ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : `Note vocale ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`);
      let summary: string | undefined;
      let actionItems: MobileNote['actionItems'];
      let tags = audioBlob ? ['Audio', 'Mobile'] : ['Vocal', 'Mobile'];

      if (withAI && voiceDraft.trim()) {
        const res = await analyzeMeetingTranscript(voiceDraft);
        if (!voiceTitle.trim()) title = res.title;
        summary = res.executiveSummary;
        actionItems = res.actionItems.map((a) => ({ ...a, done: false }));
        tags = Array.from(new Set([...tags, ...res.tags]));
      }

      const n: MobileNote = {
        id: noteId,
        title,
        folder: withAI ? 'Réunions' : 'Idées',
        source: 'voice-mobile',
        content: contentText,
        summary,
        actionItems,
        tags,
        audioBlobKey,
        updatedAt: Date.now(),
      };
      persist([n, ...notes]);
      setVoiceTitle('');
      setVoiceDraft('');
      setAudioBlob(null);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      setVoiceStatusMsg('');
      setOpenNoteId(n.id);
      setTab('notes');
      notify('Audio et note sauvegardés');
    } finally {
      setAiBusy(false);
    }
  };

  // --- Multi-Participant Video Call (Start sound + Auto-transcription + Continuous RAW + Summary below) ---
  const stopMobileCall = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    keepCallSpeechRef.current = false;
    callSpeechRef.current?.stop();
    if (callRecorderRef.current && callRecorderRef.current.state !== 'inactive') {
      callRecorderRef.current.stop();
    }
    setCallTranscribing(false);
    setRemoteParticipants([]);
    setInCall(false);
    setSfuActive(false);
    setCallStatus('Appel terminé');
    setTimeout(() => {
      setCallStatus((curr) => (curr === 'Appel terminé' ? '' : curr));
    }, 3000);
  };

  const addRemoteParticipant = (peerId: string, stream: MediaStream) => {
    setRemoteParticipants((prev) => {
      if (prev.some((p) => p.peerId === peerId)) return prev;
      return [...prev, { peerId, stream }];
    });
  };

  const toggleCallTranscription = () => {
    navigator.vibrate?.(10);
    if (callTranscribing) {
      keepCallSpeechRef.current = false;
      callSpeechRef.current?.stop();
      if (callRecorderRef.current && callRecorderRef.current.state !== 'inactive') {
        callRecorderRef.current.stop();
      }
      setCallTranscribing(false);
      return;
    }

    // 1. Live SpeechRecognition (single continuous session, no noisy Android restart loop)
    const SR = getSpeechRec();
    if (SR) {
      try {
        const rec = new SR();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'fr-FR';
        rec.onresult = (ev) => {
          const startIdx = ev.resultIndex ?? 0;
          for (let i = startIdx; i < ev.results.length; i++) {
            const res = ev.results[i];
            if (res.isFinal) {
              const spoken = res[0]?.transcript?.trim();
              if (spoken) {
                setCallTranscript((prev) => {
                  const next = `${prev}${prev ? '\n' : ''}${spoken}`;
                  void syncLiveCallNote(next);
                  return next;
                });
              }
            }
          }
        };
        rec.onend = () => {
          // Do not auto-restart to avoid Android repeated mic beep
        };
        rec.start();
        callSpeechRef.current = rec;
      } catch {
        // fallback to audio chunk transcription below
      }
    }

    // 2. Parallel silent extraction from call audio stream (15s rolling chunks -> Gemini/Whisper)
    const mediaStream = streamRef.current;
    if (mediaStream && mediaStream.getAudioTracks().length > 0 && typeof MediaRecorder !== 'undefined') {
      try {
        const audioOnly = new MediaStream(mediaStream.getAudioTracks());
        const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
        const rec = new MediaRecorder(audioOnly, mime ? { mimeType: mime } : undefined);
        callAudioChunksRef.current = [];
        let lastChunkCount = 0;
        rec.ondataavailable = async (e) => {
          if (e.data.size > 0) {
            callAudioChunksRef.current.push(e.data);
            if (callAudioChunksRef.current.length - lastChunkCount >= 3) {
              const sliceBlob = new Blob(callAudioChunksRef.current.slice(lastChunkCount), { type: mime || 'audio/webm' });
              lastChunkCount = callAudioChunksRef.current.length;
              const tr = await transcribeAudioBlob(sliceBlob, 'fr');
              if (tr.text) {
                setCallTranscript((prev) => {
                  const next = `${prev}${prev ? '\n' : ''}${tr.text}`;
                  void syncLiveCallNote(next);
                  return next;
                });
              }
            }
          }
        };
        rec.onstop = async () => {
          const blob = new Blob(callAudioChunksRef.current, { type: mime || 'audio/webm' });
          if (blob.size > 500) {
            setCallAudioBlob(blob);
            const remaining = callAudioChunksRef.current.slice(lastChunkCount);
            if (remaining.length > 0) {
              const tailBlob = new Blob(remaining, { type: mime || 'audio/webm' });
              const tr = await transcribeAudioBlob(tailBlob, 'fr');
              if (tr.text) {
                setCallTranscript((prev) => {
                  const next = prev ? `${prev}\n${tr.text}` : tr.text;
                  void syncLiveCallNote(next, blob);
                  return next;
                });
                return;
              }
            }
            void syncLiveCallNote(callTranscript, blob);
          }
        };
        rec.start(5000);
        callRecorderRef.current = rec;
      } catch {
        // ignore
      }
    }

    setCallTranscribing(true);
  };

  const startMobileCall = async (facing: 'user' | 'environment' = facingMode) => {
    navigator.vibrate?.(15);
    playCallStartChime();

    const newNoteId = `mob-call-${Date.now()}`;
    liveCallNoteIdRef.current = newNoteId;
    setCallTranscript('');
    setCallLiveSummary('');
    setCallAudioBlob(null);

    if (callMode === 'sfu') {
      setSfuActive(true);
      setInCall(true);
      setCallStatus('Appel en cours');
      return;
    }

    setCallStatus('Appel en cours');
    let localStream: MediaStream | null = null;
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
        streamRef.current = localStream;
        if (videoRef.current) videoRef.current.srcObject = localStream;
      }
    } catch {
      // audio/text fallback
    }

    try {
      const { default: PeerCtor } = await import('peerjs');
      const peer = new PeerCtor();
      peerRef.current = peer;
      peer.on('open', (id) => {
        setMyPeerId(id);
        setCallStatus('Appel en cours');
      });
      peer.on('call', (incoming) => {
        incoming.answer(streamRef.current || new MediaStream());
        incoming.on('stream', (rStream) => {
          addRemoteParticipant(incoming.peer, rStream);
        });
      });
    } catch {
      // ignore
    }
    setInCall(true);
  };

  const joinRemotePeer = () => {
    if (!peerRef.current || !remotePeerInput.trim()) {
      notify('Démarrez l’appel puis collez l’ID');
      return;
    }
    const target = remotePeerInput.trim();
    const call = peerRef.current.call(target, streamRef.current || new MediaStream());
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

  const getCallInviteUrl = () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return callMode === 'sfu'
      ? `${base}?sfu=${encodeURIComponent(sfuRoomName)}`
      : `${base}?room=${encodeURIComponent(myPeerId || sfuRoomName)}`;
  };

  const triggerUniversalShare = (title: string, text: string, url?: string) => {
    const openedNative = openNativeShare(title, text, url);
    if (!openedNative) {
      setShareModalData({ title, text, url });
    }
  };

  const finalizeCallNote = async () => {
    playCallEndChime();
    setAiBusy(true);
    try {
      if (callTranscript.trim() || callAudioBlob) {
        await syncLiveCallNote(callTranscript, callAudioBlob);
      }
      const id = liveCallNoteIdRef.current;
      stopMobileCall();
      if (id && (callTranscript.trim() || callAudioBlob)) {
        setOpenNoteId(id);
        setTab('notes');
      }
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
                        <div className="flex items-center gap-1 shrink-0">
                          {n.audioBlobKey && <Volume2 className="w-3.5 h-3.5 text-indigo-500" />}
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">{n.folder}</span>
                        </div>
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

                {openNote.audioBlobKey && <SavedAudioPlayer blobKey={openNote.audioBlobKey} />}

                {/* RAW Note Content FIRST */}
                <textarea
                  value={openNote.content}
                  onChange={(e) => persist(notes.map((n) => (n.id === openNote.id ? { ...n, content: e.target.value, updatedAt: Date.now() } : n)))}
                  rows={10}
                  placeholder="Rédigez vos notes ici..."
                  className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 leading-relaxed outline-none focus:border-indigo-500"
                />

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

                {/* AI Summary & Action Items BELOW */}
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
                    onClick={() => triggerUniversalShare(openNote.title, openNote.content)}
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
              <div className="flex flex-col items-center text-center space-y-3.5 pt-1">
                <h2 className="text-base font-extrabold">Dictée vocale et enregistreur audio</h2>

                <div className="flex items-center gap-4">
                  <button
                    onClick={toggleQuickVoice}
                    className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition text-white ${
                      listening ? 'bg-rose-600 animate-pulse' : 'bg-indigo-600'
                    }`}
                    aria-label="Dictée vocale directe"
                  >
                    {listening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
                  </button>
                  <button
                    onClick={toggleAudioMemo}
                    className={`px-4 py-3.5 rounded-2xl text-xs font-bold border transition ${
                      recordingAudio
                        ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    {recordingAudio ? 'Arrêter l’enregistrement' : 'Enregistrer Audio'}
                  </button>
                </div>

                {interimText && (
                  <p className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">{interimText}</p>
                )}

                {voiceStatusMsg && (
                  <div className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 text-left">
                    {voiceStatusMsg}
                  </div>
                )}

                {audioUrl && (
                  <div className="w-full p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-left">
                    <audio controls src={audioUrl} className="w-full" />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={handleManualTranscribeAudio}
                        disabled={transcribingAudio}
                        className="py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"
                      >
                        {transcribingAudio ? 'Transcription...' : 'Transcrire Audio (IA)'}
                      </button>
                      <button
                        onClick={() => saveVoiceOrAudioNote(false)}
                        disabled={aiBusy}
                        className="py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                      >
                        Sauver Audio en Note
                      </button>
                    </div>
                  </div>
                )}

                <input
                  value={voiceTitle}
                  onChange={(e) => setVoiceTitle(e.target.value)}
                  placeholder="Nommer la note ou l’audio..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none"
                />

                <textarea
                  value={voiceDraft}
                  onChange={(e) => setVoiceDraft(e.target.value)}
                  rows={5}
                  placeholder="Transcription texte (dictée directe ou audio transcrit par IA)..."
                  className="w-full p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none"
                />

                <div className="w-full grid grid-cols-2 gap-2">
                  <button
                    onClick={() => saveVoiceOrAudioNote(false)}
                    disabled={(!voiceDraft.trim() && !audioBlob) || aiBusy}
                    className="py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" /> Enregistrer Note
                  </button>
                  <button
                    onClick={() => saveVoiceOrAudioNote(true)}
                    disabled={(!voiceDraft.trim() && !audioBlob) || aiBusy}
                    className="py-3 rounded-2xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" /> {aiBusy ? 'Analyse...' : 'Sauver + Résumé IA'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'call' && (
              <div className="space-y-3">
                {/* Mode Selector */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold">
                  <button
                    onClick={() => {
                      stopMobileCall();
                      setCallMode('p2p');
                    }}
                    className={`py-2 rounded-xl transition ${callMode === 'p2p' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Direct
                  </button>
                  <button
                    onClick={() => {
                      stopMobileCall();
                      setCallMode('sfu');
                    }}
                    className={`py-2 rounded-xl transition ${callMode === 'sfu' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Grande Salle
                  </button>
                </div>

                {/* Minimal Status Bar + Small Blue Square Share Button */}
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs min-h-[42px]">
                  <span className="flex items-center gap-1.5 font-semibold truncate">
                    {callStatus && (
                      <>
                        <Radio className={`w-3.5 h-3.5 ${inCall ? 'text-emerald-500 animate-pulse' : 'text-slate-400'}`} />
                        {callStatus}
                      </>
                    )}
                  </span>
                  <button
                    onClick={() => triggerUniversalShare('Appel vidéo REava', 'Rejoignez mon appel vidéo REava', getCallInviteUrl())}
                    aria-label="Partager le lien"
                    className="w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 transition"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Video Stage */}
                {callMode === 'sfu' ? (
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      <input
                        value={sfuRoomName}
                        onChange={(e) => setSfuRoomName(e.target.value.replace(/[^a-zA-Z0-9-_]/g, ''))}
                        placeholder="Nom de la salle"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <a
                        href={`https://meet.ffmuc.net/${encodeURIComponent(sfuRoomName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold inline-flex items-center gap-1"
                      >
                        Ouvrir <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    {sfuActive ? (
                      <iframe
                        title="REava Grande Salle"
                        src={`https://meet.ffmuc.net/${encodeURIComponent(sfuRoomName)}#config.prejoinPageEnabled=false`}
                        allow="camera; microphone; fullscreen; display-capture; autoplay"
                        className="w-full h-64 rounded-2xl border border-slate-300 dark:border-slate-700 bg-black"
                      />
                    ) : (
                      <div className="h-44 rounded-2xl bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center">
                        <Users className="w-8 h-8 text-cyan-400 mb-2" />
                        <p className="text-sm font-bold">Grande Salle</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className={`grid gap-2 ${remoteParticipants.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <div className="relative h-48 rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center">
                        <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                        {!inCall && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                            <Video className="w-8 h-8 text-cyan-400 mb-2" />
                            <p className="text-sm font-bold text-white">Appel vidéo</p>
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
                          placeholder="ID du participant"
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
                    <button onClick={finalizeCallNote} disabled={aiBusy} className="flex-1 py-3 rounded-2xl bg-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5">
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

                {/* Transcription + Subtle Small Square Mic Button + Summary BELOW */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-600 dark:text-slate-300">Transcription</span>
                    <button
                      onClick={toggleCallTranscription}
                      aria-label="Démarrer ou arrêter la transcription"
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                        callTranscribing
                          ? 'bg-amber-300/30 text-amber-500 animate-pulse'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {callTranscribing ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                  </div>
                  <textarea
                    value={callTranscript}
                    onChange={(e) => {
                      setCallTranscript(e.target.value);
                      if (liveCallNoteIdRef.current) void syncLiveCallNote(e.target.value);
                    }}
                    rows={4}
                    placeholder=""
                    className="w-full p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs outline-none"
                  />

                  {callLiveSummary && (
                    <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-xs">
                      <div className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">Résumé</div>
                      <p className="text-slate-800 dark:text-indigo-100">{callLiveSummary}</p>
                    </div>
                  )}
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
                  <button onClick={toggleTheme} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                    Passer en {dark ? 'Clair' : 'Sombre'}
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Smartphone className="w-4 h-4 text-indigo-500" /> Transcription Audio IA (Gemini / Whisper)
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Pour transcrire automatiquement tous vos audios enregistrés et vos appels vidéo sur n’importe quel téléphone Android (y compris dans l’APK), ajoutez votre clé gratuite Google Gemini (aistudio.google.com) ou OpenAI ci-dessous.
                  </p>
                </div>

                <button
                  onClick={() => setAiOpen(true)}
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Settings className="w-4 h-4" /> Configurer API (Gemini / OpenAI / Claude)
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
            { id: 'voice', label: 'Audio', icon: <Mic className="w-5 h-5" /> },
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

        {/* Fallback Share Sheet for Desktop browsers without native share */}
        {shareModalData && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4" onClick={() => setShareModalData(null)}>
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 shadow-2xl">
              <div className="font-bold text-sm text-center">Partager via</div>
              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${shareModalData.text}${shareModalData.url ? `\n${shareModalData.url}` : ''}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setShareModalData(null)}
                  className="py-2.5 rounded-xl bg-emerald-600 text-white text-center"
                >
                  WhatsApp
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(shareModalData.url || '')}&text=${encodeURIComponent(shareModalData.text)}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setShareModalData(null)}
                  className="py-2.5 rounded-xl bg-sky-500 text-white text-center"
                >
                  Telegram
                </a>
                <a
                  href={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(shareModalData.title)}&body=${encodeURIComponent(`${shareModalData.text}${shareModalData.url ? `\n${shareModalData.url}` : ''}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setShareModalData(null)}
                  className="py-2.5 rounded-xl bg-rose-600 text-white text-center"
                >
                  Gmail
                </a>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(shareModalData.url || shareModalData.text);
                    notify('Copié');
                    setShareModalData(null);
                  }}
                  className="py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-center"
                >
                  Copier
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default NotesMobileApp;
