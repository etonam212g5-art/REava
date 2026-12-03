import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock, Layers, Calendar, Plus, Trash2, Volume2, X, Check, ArrowLeft, ChevronRight, FileText
} from 'lucide-react';
import { ReavaLogo, dbGet, dbSet } from '@reava/core';

type BuiltinToneId =
  | 'silent'
  | 'default'
  | 'after_the_rain'
  | 'alarm'
  | 'beep'
  | 'bell'
  | 'busy_marimba'
  | 'modulator'
  | 'pulse_signal'
  | 'rainy_day'
  | 'rise_slowly'
  | 'slowly_wind'
  | 'sunrise'
  | 'synth_arpeggio'
  | 'thad_wetland'
  | 'waltz_alarm'
  | 'waltz_piano'
  | 'warm_night';

interface CustomAudioTone {
  id: string;
  name: string;
  blobKey: string;
}

interface AlarmItem {
  id: string;
  time: string;
  label: string;
  days: number[];
  enabled: boolean;
  tone: string;
  snoozeMin: number;
  vibrate: boolean;
  deleteAfterRing: boolean;
  groupIds: string[];
}

interface AlarmGroup {
  id: string;
  name: string;
  tone: string;
  enabled: boolean;
}

type EventRecurrence = 'once' | 'monthly' | 'yearly';

interface EventAlarm {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  recurrence: EventRecurrence;
  cycleId?: string;
  notes: string;
  tone: string;
  enabled: boolean;
}

interface EventCycle {
  id: string;
  name: string;
  recurrence: 'monthly' | 'yearly';
  enabled: boolean;
}

const DEVICE_TONES: { id: BuiltinToneId; label: string }[] = [
  { id: 'silent', label: 'Silencieux' },
  { id: 'default', label: 'Par défaut (Rise Slowly)' },
  { id: 'after_the_rain', label: 'After The Rain' },
  { id: 'alarm', label: 'Alarm' },
  { id: 'beep', label: 'Beep' },
  { id: 'bell', label: 'Bell' },
  { id: 'busy_marimba', label: 'Busy Marimba' },
  { id: 'modulator', label: 'Modulator' },
  { id: 'pulse_signal', label: 'Pulse Signal' },
  { id: 'rainy_day', label: 'Rainy Day' },
  { id: 'rise_slowly', label: 'Rise Slowly' },
  { id: 'slowly_wind', label: 'Slowly Wind' },
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'synth_arpeggio', label: 'Synth Arpeggio' },
  { id: 'thad_wetland', label: 'Thad Wetland' },
  { id: 'waltz_alarm', label: 'Waltz Alarm' },
  { id: 'waltz_piano', label: 'Waltz Piano' },
  { id: 'warm_night', label: 'Warm Night' },
];

const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const STORAGE_KEY = 'reava_alarm_v6';

const INITIAL_GROUPS: AlarmGroup[] = [
  { id: 'grp-morning', name: 'Routine Matinale', tone: 'rise_slowly', enabled: true },
  { id: 'grp-focus', name: 'Journée Focus', tone: 'pulse_signal', enabled: false },
  { id: 'grp-sport', name: 'Sport & Hydratation', tone: 'busy_marimba', enabled: false },
  { id: 'grp-evening', name: 'Soirée & Repos', tone: 'warm_night', enabled: false },
  { id: 'grp-weekend', name: 'Week-end', tone: 'rainy_day', enabled: false },
];

const INITIAL_ALARMS: AlarmItem[] = [
  { id: 'a1', time: '06:00', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'default', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a2', time: '06:20', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'rise_slowly', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a3', time: '06:40', label: 'Départ', days: [0, 1, 2, 3, 4], enabled: true, tone: 'sunrise', snoozeMin: 5, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a4', time: '09:00', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'pulse_signal', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-focus'] },
  { id: 'a5', time: '11:30', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'busy_marimba', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-focus', 'grp-sport'] },
  { id: 'a6', time: '18:00', label: 'Sport', days: [0, 2, 4], enabled: false, tone: 'synth_arpeggio', snoozeMin: 5, vibrate: true, deleteAfterRing: false, groupIds: ['grp-sport'] },
  { id: 'a7', time: '22:00', label: 'Repos', days: [0, 1, 2, 3, 4, 5, 6], enabled: false, tone: 'warm_night', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-evening'] },
  { id: 'a8', time: '08:30', label: '', days: [5, 6], enabled: false, tone: 'rainy_day', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-weekend'] },
];

const INITIAL_CYCLES: EventCycle[] = [
  { id: 'cyc-monthly', name: 'Échéances mensuelles', recurrence: 'monthly', enabled: true },
  { id: 'cyc-yearly', name: 'Dates annuelles', recurrence: 'yearly', enabled: true },
];

const INITIAL_EVENTS: EventAlarm[] = [
  {
    id: 'ev-1',
    title: 'Loyer & charges',
    date: '2026-12-05',
    time: '09:00',
    recurrence: 'monthly',
    cycleId: 'cyc-monthly',
    notes: 'Vérifier le virement mensuel et archiver la quittance.',
    tone: 'waltz_piano',
    enabled: true,
  },
  {
    id: 'ev-2',
    title: 'Bilan du mois',
    date: '2026-12-28',
    time: '18:00',
    recurrence: 'monthly',
    cycleId: 'cyc-monthly',
    notes: 'Faire le point budget, objectifs et planning du mois suivant.',
    tone: 'rainy_day',
    enabled: true,
  },
  {
    id: 'ev-3',
    title: 'Renouvellement annuel',
    date: '2026-12-31',
    time: '10:00',
    recurrence: 'yearly',
    cycleId: 'cyc-yearly',
    notes: 'Vérifier assurances, domaines et abonnements annuels.',
    tone: 'sunrise',
    enabled: true,
  },
];

interface TonePattern {
  freqs: number[];
  type: OscillatorType;
  gap: number;
  noteDur: number;
  cycleMs: number;
  gain: number;
}

const TONE_PATTERNS: Record<Exclude<BuiltinToneId, 'silent' | 'default'>, TonePattern> = {
  after_the_rain: { freqs: [523.25, 659.25, 783.99, 1046.5, 783.99], type: 'sine', gap: 0.2, noteDur: 0.32, cycleMs: 1450, gain: 0.14 },
  alarm: { freqs: [880, 880, 880, 880], type: 'square', gap: 0.16, noteDur: 0.1, cycleMs: 1100, gain: 0.08 },
  beep: { freqs: [1046.5, 1046.5], type: 'sine', gap: 0.18, noteDur: 0.12, cycleMs: 950, gain: 0.15 },
  bell: { freqs: [659.25, 1318.5, 987.77], type: 'triangle', gap: 0.28, noteDur: 0.45, cycleMs: 1450, gain: 0.15 },
  busy_marimba: { freqs: [523.25, 659.25, 783.99, 659.25, 880, 783.99], type: 'triangle', gap: 0.12, noteDur: 0.14, cycleMs: 1150, gain: 0.16 },
  modulator: { freqs: [440, 554.37, 659.25, 554.37, 440], type: 'sawtooth', gap: 0.15, noteDur: 0.18, cycleMs: 1200, gain: 0.07 },
  pulse_signal: { freqs: [587.33, 880, 587.33, 880], type: 'triangle', gap: 0.16, noteDur: 0.12, cycleMs: 1100, gain: 0.14 },
  rainy_day: { freqs: [440, 523.25, 659.25, 523.25, 392], type: 'sine', gap: 0.22, noteDur: 0.35, cycleMs: 1550, gain: 0.14 },
  rise_slowly: { freqs: [293.66, 369.99, 440, 587.33, 739.99], type: 'sine', gap: 0.22, noteDur: 0.38, cycleMs: 1600, gain: 0.14 },
  slowly_wind: { freqs: [329.63, 392, 493.88, 659.25], type: 'sine', gap: 0.28, noteDur: 0.45, cycleMs: 1650, gain: 0.13 },
  sunrise: { freqs: [392, 493.88, 587.33, 783.99, 987.77], type: 'triangle', gap: 0.19, noteDur: 0.3, cycleMs: 1450, gain: 0.14 },
  synth_arpeggio: { freqs: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25], type: 'sawtooth', gap: 0.11, noteDur: 0.12, cycleMs: 1100, gain: 0.07 },
  thad_wetland: { freqs: [349.23, 440, 523.25, 698.46, 523.25], type: 'sine', gap: 0.24, noteDur: 0.36, cycleMs: 1600, gain: 0.13 },
  waltz_alarm: { freqs: [523.25, 659.25, 659.25, 587.33, 783.99, 783.99], type: 'triangle', gap: 0.2, noteDur: 0.22, cycleMs: 1550, gain: 0.14 },
  waltz_piano: { freqs: [392, 493.88, 587.33, 440, 523.25, 659.25], type: 'sine', gap: 0.21, noteDur: 0.3, cycleMs: 1600, gain: 0.15 },
  warm_night: { freqs: [261.63, 329.63, 392, 493.88], type: 'sine', gap: 0.28, noteDur: 0.48, cycleMs: 1650, gain: 0.14 },
};

async function playToneOrCustomAudio(
  toneId: string,
  customTones: CustomAudioTone[],
  maxPlays?: number
): Promise<() => void> {
  if (toneId === 'silent') return () => {};

  const custom = customTones.find((c) => c.id === toneId);
  if (custom) {
    const blob = await dbGet<Blob>('kv', custom.blobKey);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      let playsLeft = maxPlays ?? Infinity;
      let stopped = false;

      if (!maxPlays) {
        audio.loop = true;
      } else {
        audio.onended = () => {
          if (stopped) return;
          playsLeft -= 1;
          if (playsLeft > 0) {
            audio.currentTime = 0;
            audio.play().catch(() => {});
          } else {
            URL.revokeObjectURL(url);
          }
        };
      }
      audio.play().catch(() => {});
      return () => {
        stopped = true;
        audio.onended = null;
        audio.pause();
        URL.revokeObjectURL(url);
      };
    }
  }

  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let autoStopTimer: ReturnType<typeof setTimeout> | null = null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};
  const ctx = new AudioCtx();

  const key = (toneId === 'default' ? 'rise_slowly' : toneId) as Exclude<BuiltinToneId, 'silent' | 'default'>;
  const pat = TONE_PATTERNS[key] || TONE_PATTERNS.rise_slowly;

  let playCount = 0;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearInterval(timer);
    if (autoStopTimer) clearTimeout(autoStopTimer);
    ctx.close().catch(() => {});
  };

  const playBurst = () => {
    if (stopped) return;
    playCount += 1;
    const now = ctx.currentTime;
    pat.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pat.type;
      const t0 = now + idx * pat.gap;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(pat.gain, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + pat.noteDur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + pat.noteDur + 0.04);
    });
    if (maxPlays && playCount >= maxPlays) {
      if (timer) clearInterval(timer);
      autoStopTimer = setTimeout(cleanup, pat.cycleMs);
    }
  };

  playBurst();
  if (!maxPlays || maxPlays > 1) {
    timer = setInterval(playBurst, pat.cycleMs);
  }
  return cleanup;
}

function addMinutesToTime(hhmm: string, addMin: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h * 60 + m + addMin) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function formatSuccinctSubtitle(days: number[], label?: string): string {
  let d = 'Une fois';
  if (days.length === 7) d = 'Tous les jours';
  else if (days.length === 5 && [0, 1, 2, 3, 4].every((x) => days.includes(x))) d = 'Lun - Ven';
  else if (days.length === 2 && days.includes(5) && days.includes(6)) d = 'Week-end';
  else if (days.length > 0) d = days.map((i) => DAY_SHORT[i]).join(', ');
  return label?.trim() ? `${d} · ${label.trim()}` : d;
}

function formatRepeatLabel(days: number[]): string {
  if (days.length === 0) return 'Une fois';
  if (days.length === 7) return 'Tous les jours';
  if (days.length === 5 && [0, 1, 2, 3, 4].every((x) => days.includes(x))) return 'Lun - Ven';
  if (days.length === 2 && days.includes(5) && days.includes(6)) return 'Week-end';
  return days.map((i) => DAY_SHORT[i]).join(', ');
}

function formatEventDate(ev: EventAlarm): string {
  const parts = ev.date.split('-');
  if (parts.length !== 3) return ev.date;
  const day = parseInt(parts[2], 10);
  const month = parseInt(parts[1], 10);
  const months = ['jan.', 'fév.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const mLabel = months[Math.max(0, Math.min(11, month - 1))];
  if (ev.recurrence === 'monthly') return `Chaque ${day} du mois`;
  if (ev.recurrence === 'yearly') return `Chaque ${day} ${mLabel}`;
  return `${day} ${mLabel} ${parts[0]}`;
}

function getToneLabel(toneId: string, customTones: CustomAudioTone[]): string {
  const custom = customTones.find((c) => c.id === toneId);
  if (custom) return custom.name;
  return DEVICE_TONES.find((t) => t.id === toneId)?.label || 'Par défaut (Rise Slowly)';
}

/* Native-style 5-row vertical wheel column (matches screenshot 02_1000397478.jpg) */
function TimeWheelColumn({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
}) {
  const touchStartY = useRef<number | null>(null);
  const wrap = (n: number) => ((n % max) + max) % max;
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsets = [-2, -1, 0, 1, 2];

  return (
    <div
      className="flex flex-col items-center select-none w-24 py-2 touch-none"
      onWheel={(e) => {
        e.preventDefault();
        onChange(wrap(value + (e.deltaY > 0 ? 1 : -1)));
      }}
      onTouchStart={(e) => {
        touchStartY.current = e.touches[0].clientY;
      }}
      onTouchMove={(e) => {
        if (touchStartY.current === null) return;
        const dy = e.touches[0].clientY - touchStartY.current;
        if (Math.abs(dy) >= 24) {
          onChange(wrap(value + (dy < 0 ? 1 : -1)));
          touchStartY.current = e.touches[0].clientY;
        }
      }}
      onTouchEnd={() => {
        touchStartY.current = null;
      }}
    >
      {offsets.map((off) => {
        const num = wrap(value + off);
        const isCenter = off === 0;
        const isNear = Math.abs(off) === 1;
        return (
          <button
            type="button"
            key={off}
            onClick={() => onChange(num)}
            className={`w-full text-center reava-tabular transition leading-none ${
              isCenter
                ? 'text-[34px] font-normal text-[#1a1a1a] py-2.5'
                : isNear
                  ? 'text-[20px] font-normal text-[#9e9e9e] py-2'
                  : 'text-[17px] font-normal text-[#c2c2c2] py-1.5'
            }`}
          >
            {pad(num)}
          </button>
        );
      })}
    </div>
  );
}

export function AlarmApp() {
  const [tab, setTab] = useState<'alarms' | 'groups' | 'events'>('alarms');
  const [now, setNow] = useState(() => new Date());

  const loadState = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return null;
  };
  const savedInit = useRef(loadState()).current;

  const [alarms, setAlarms] = useState<AlarmItem[]>(savedInit?.alarms || INITIAL_ALARMS);
  const [groups, setGroups] = useState<AlarmGroup[]>(savedInit?.groups || INITIAL_GROUPS);
  const [cycles, setCycles] = useState<EventCycle[]>(savedInit?.cycles || INITIAL_CYCLES);
  const [events, setEvents] = useState<EventAlarm[]>(savedInit?.events || INITIAL_EVENTS);
  const [customTones, setCustomTones] = useState<CustomAudioTone[]>(savedInit?.customTones || []);

  // Ringing state
  const [ringing, setRinging] = useState<{ time: string; title: string; notes?: string; tone: string; snoozeMin: number; vibrate?: boolean } | null>(null);
  const stopToneRef = useRef<(() => void) | null>(null);
  const lastTriggeredRef = useRef<string>('');

  // Sound picker full-screen view (exact match to screenshots 01 & 03)
  const [soundPickerTarget, setSoundPickerTarget] = useState<'alarm' | 'group' | 'event' | null>(null);
  const previewStopRef = useRef<(() => void) | null>(null);

  // Create / Edit Individual Alarm full-screen (exact match to screenshot 02)
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [formHour, setFormHour] = useState(7);
  const [formMin, setFormMin] = useState(0);
  const [formLabel, setFormLabel] = useState('');
  const [formDays, setFormDays] = useState<number[]>([]);
  const [formTone, setFormTone] = useState<string>('default');
  const [formSnooze, setFormSnooze] = useState(10);
  const [formVibrate, setFormVibrate] = useState(true);
  const [formDeleteAfter, setFormDeleteAfter] = useState(false);
  const [subSheet, setSubSheet] = useState<'repeat' | 'label' | 'snooze' | null>(null);

  // Create / Edit Group full-screen
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [grpMode, setGrpMode] = useState<'select' | 'interval'>('select');
  const [grpName, setGrpName] = useState('');
  const [grpTone, setGrpTone] = useState<string>('default');
  const [selectedAlarmIds, setSelectedAlarmIds] = useState<string[]>([]);
  const [grpStart, setGrpStart] = useState('06:30');
  const [grpInterval, setGrpInterval] = useState(15);
  const [grpCount, setGrpCount] = useState(4);
  const [grpDays, setGrpDays] = useState<number[]>([0, 1, 2, 3, 4]);

  // Create / Edit Event Alarm full-screen
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('09:00');
  const [evRecurrence, setEvRecurrence] = useState<EventRecurrence>('once');
  const [evCycleId, setEvCycleId] = useState<string>('');
  const [evNotes, setEvNotes] = useState('');
  const [evTone, setEvTone] = useState<string>('default');

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ alarms, groups, cycles, events, customTones }));
    } catch { /* ignore */ }
  }, [alarms, groups, cycles, events, customTones]);

  // Stop sound preview when closing sound picker
  const closeSoundPicker = () => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    setSoundPickerTarget(null);
  };

  // Select a sound in the Sound Picker -> immediately stop previous preview, play 2 times, then auto-stop
  const handleSelectSound = async (toneId: string) => {
    previewStopRef.current?.();
    previewStopRef.current = null;

    if (soundPickerTarget === 'alarm') setFormTone(toneId);
    else if (soundPickerTarget === 'group') setGrpTone(toneId);
    else if (soundPickerTarget === 'event') setEvTone(toneId);

    if (toneId !== 'silent') {
      previewStopRef.current = await playToneOrCustomAudio(toneId, customTones, 2);
    }
  };

  // Live check for both daily alarms AND date-based events
  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNow(d);
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const dayIdx = (d.getDay() + 6) % 7;
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const key = `${ymd}-${hhmm}`;

      if (d.getSeconds() === 0 && lastTriggeredRef.current !== key) {
        const matchAlarm = alarms.find((a) => a.enabled && a.time === hhmm && (a.days.length === 0 || a.days.includes(dayIdx)));
        if (matchAlarm) {
          lastTriggeredRef.current = key;
          void triggerRing({
            time: matchAlarm.time,
            title: matchAlarm.label || 'Alarme',
            tone: matchAlarm.tone,
            snoozeMin: matchAlarm.snoozeMin,
            vibrate: matchAlarm.vibrate,
          });
          if (matchAlarm.deleteAfterRing) {
            setAlarms((prev) => prev.filter((a) => a.id !== matchAlarm.id));
          } else if (matchAlarm.days.length === 0) {
            setAlarms((prev) => prev.map((a) => (a.id === matchAlarm.id ? { ...a, enabled: false } : a)));
          }
          return;
        }
        const matchEv = events.find((ev) => {
          if (!ev.enabled || ev.time !== hhmm) return false;
          const [, em, ed] = ev.date.split('-').map(Number);
          if (ev.recurrence === 'once') return ev.date === ymd;
          if (ev.recurrence === 'monthly') return ed === d.getDate();
          if (ev.recurrence === 'yearly') return ed === d.getDate() && em === d.getMonth() + 1;
          return false;
        });
        if (matchEv) {
          lastTriggeredRef.current = key;
          void triggerRing({ time: matchEv.time, title: matchEv.title, notes: matchEv.notes, tone: matchEv.tone, snoozeMin: 10, vibrate: true });
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [alarms, events, customTones]);

  const triggerRing = async (payload: { time: string; title: string; notes?: string; tone: string; snoozeMin: number; vibrate?: boolean }) => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    stopToneRef.current?.();
    setRinging(payload);
    stopToneRef.current = await playToneOrCustomAudio(payload.tone, customTones);
    if (payload.vibrate !== false) {
      navigator.vibrate?.([300, 150, 300, 150, 300]);
    }
  };

  const stopRing = () => {
    stopToneRef.current?.();
    stopToneRef.current = null;
    setRinging(null);
  };

  const snoozeRing = () => {
    if (!ringing) return;
    const snoozedTime = addMinutesToTime(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      ringing.snoozeMin
    );
    setAlarms((prev) => [
      {
        id: `snooze-${Date.now()}`,
        time: snoozedTime,
        label: ringing.title,
        days: [],
        enabled: true,
        tone: ringing.tone,
        snoozeMin: ringing.snoozeMin,
        vibrate: ringing.vibrate !== false,
        deleteAfterRing: true,
        groupIds: [],
      },
      ...prev,
    ]);
    stopRing();
  };

  const handleUploadCustomAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `custom-${Date.now()}`;
    const blobKey = `alarm-audio-${id}`;
    await dbSet('kv', blobKey, file);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
    const nextList = [...customTones, { id, name: cleanName, blobKey }];
    setCustomTones(nextList);
    e.target.value = '';
    if (soundPickerTarget === 'alarm') setFormTone(id);
    else if (soundPickerTarget === 'group') setGrpTone(id);
    else if (soundPickerTarget === 'event') setEvTone(id);
    previewStopRef.current?.();
    previewStopRef.current = await playToneOrCustomAudio(id, nextList, 2);
  };

  // Alarm CRUD
  const openNewAlarm = () => {
    setEditingAlarmId(null);
    setFormHour(7);
    setFormMin(0);
    setFormLabel('');
    setFormDays([]);
    setFormTone('default');
    setFormSnooze(10);
    setFormVibrate(true);
    setFormDeleteAfter(false);
    setSubSheet(null);
    setAlarmModalOpen(true);
  };

  const openEditAlarm = (a: AlarmItem) => {
    const [h, m] = a.time.split(':').map(Number);
    setEditingAlarmId(a.id);
    setFormHour(isNaN(h) ? 7 : h);
    setFormMin(isNaN(m) ? 0 : m);
    setFormLabel(a.label);
    setFormDays(a.days);
    setFormTone(a.tone || 'default');
    setFormSnooze(a.snoozeMin || 10);
    setFormVibrate(a.vibrate !== false);
    setFormDeleteAfter(Boolean(a.deleteAfterRing));
    setSubSheet(null);
    setAlarmModalOpen(true);
  };

  const saveAlarm = () => {
    const formTime = `${String(formHour).padStart(2, '0')}:${String(formMin).padStart(2, '0')}`;
    if (editingAlarmId) {
      setAlarms((prev) =>
        prev
          .map((a) =>
            a.id === editingAlarmId
              ? {
                  ...a,
                  time: formTime,
                  label: formLabel.trim(),
                  days: formDays,
                  tone: formTone,
                  snoozeMin: formSnooze,
                  vibrate: formVibrate,
                  deleteAfterRing: formDeleteAfter,
                }
              : a
          )
          .sort((a, b) => a.time.localeCompare(b.time))
      );
    } else {
      setAlarms((prev) =>
        [
          ...prev,
          {
            id: `a-${Date.now()}`,
            time: formTime,
            label: formLabel.trim(),
            days: formDays,
            enabled: true,
            tone: formTone,
            snoozeMin: formSnooze,
            vibrate: formVibrate,
            deleteAfterRing: formDeleteAfter,
            groupIds: [],
          },
        ].sort((a, b) => a.time.localeCompare(b.time))
      );
    }
    setAlarmModalOpen(false);
  };

  // Group CRUD
  const openNewGroup = () => {
    setEditingGroupId(null);
    setGrpMode('select');
    setGrpName('');
    setGrpTone('default');
    setSelectedAlarmIds([]);
    setGrpStart('06:30');
    setGrpInterval(15);
    setGrpCount(4);
    setGrpDays([0, 1, 2, 3, 4]);
    setGroupModalOpen(true);
  };

  const openEditGroup = (g: AlarmGroup) => {
    setEditingGroupId(g.id);
    setGrpMode('select');
    setGrpName(g.name);
    setGrpTone(g.tone || 'default');
    setSelectedAlarmIds(alarms.filter((a) => a.groupIds.includes(g.id)).map((a) => a.id));
    setGroupModalOpen(true);
  };

  const saveGroup = () => {
    const id = editingGroupId || `grp-${Date.now()}`;
    const existing = groups.find((g) => g.id === id);
    const enabled = existing ? existing.enabled : true;
    const updatedGroup: AlarmGroup = { id, name: grpName.trim() || 'Groupe', tone: grpTone, enabled };

    setGroups((prev) => (editingGroupId ? prev.map((g) => (g.id === id ? updatedGroup : g)) : [updatedGroup, ...prev]));

    if (grpMode === 'select') {
      setAlarms((prev) =>
        prev.map((a) => {
          const shouldInclude = selectedAlarmIds.includes(a.id);
          const hasIt = a.groupIds.includes(id);
          let nextGroups = a.groupIds;
          if (shouldInclude && !hasIt) nextGroups = [...a.groupIds, id];
          if (!shouldInclude && hasIt) nextGroups = a.groupIds.filter((gid) => gid !== id);
          return { ...a, groupIds: nextGroups, tone: shouldInclude ? grpTone : a.tone, enabled: shouldInclude ? enabled : a.enabled };
        })
      );
    } else {
      const generated: AlarmItem[] = Array.from({ length: grpCount }, (_, idx) => ({
        id: `${id}-a${idx}-${Date.now()}`,
        time: addMinutesToTime(grpStart, idx * grpInterval),
        label: '',
        days: grpDays,
        enabled,
        tone: grpTone,
        snoozeMin: 10,
        vibrate: true,
        deleteAfterRing: false,
        groupIds: [id],
      }));
      setAlarms((prev) => [...prev, ...generated].sort((a, b) => a.time.localeCompare(b.time)));
    }
    setGroupModalOpen(false);
  };

  const toggleGroup = (groupId: string) => {
    const grp = groups.find((g) => g.id === groupId);
    if (!grp) return;
    const nextEnabled = !grp.enabled;
    setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, enabled: nextEnabled } : g)));
    setAlarms((prev) => prev.map((a) => (a.groupIds.includes(groupId) ? { ...a, enabled: nextEnabled } : a)));
  };

  // Event & Cycle CRUD
  const openNewEvent = () => {
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(new Date().toISOString().slice(0, 10));
    setEvTime('09:00');
    setEvRecurrence('once');
    setEvCycleId('');
    setEvNotes('');
    setEvTone('default');
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: EventAlarm) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvTime(ev.time);
    setEvRecurrence(ev.recurrence);
    setEvCycleId(ev.cycleId || '');
    setEvNotes(ev.notes);
    setEvTone(ev.tone || 'default');
    setEventModalOpen(true);
  };

  const saveEvent = () => {
    const resolvedCycle =
      evRecurrence === 'monthly'
        ? evCycleId || 'cyc-monthly'
        : evRecurrence === 'yearly'
          ? evCycleId || 'cyc-yearly'
          : undefined;

    if (editingEventId) {
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === editingEventId
            ? { ...ev, title: evTitle.trim() || 'Événement', date: evDate, time: evTime, recurrence: evRecurrence, cycleId: resolvedCycle, notes: evNotes.trim(), tone: evTone }
            : ev
        )
      );
    } else {
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          title: evTitle.trim() || 'Événement',
          date: evDate,
          time: evTime,
          recurrence: evRecurrence,
          cycleId: resolvedCycle,
          notes: evNotes.trim(),
          tone: evTone,
          enabled: true,
        },
        ...prev,
      ]);
    }
    setEventModalOpen(false);
  };

  const toggleCycle = (cycleId: string) => {
    const cyc = cycles.find((c) => c.id === cycleId);
    if (!cyc) return;
    const nextEnabled = !cyc.enabled;
    setCycles((prev) => prev.map((c) => (c.id === cycleId ? { ...c, enabled: nextEnabled } : c)));
    setEvents((prev) => prev.map((ev) => (ev.cycleId === cycleId ? { ...ev, enabled: nextEnabled } : ev)));
  };

  const activePickerTone =
    soundPickerTarget === 'alarm' ? formTone : soundPickerTarget === 'group' ? grpTone : evTone;

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#f2f2f2]">
      <div className="w-full h-full sm:max-w-[418px] sm:max-h-[835px] sm:rounded-[26px] sm:border sm:border-neutral-200 bg-white text-[#1a1a1a] flex flex-col overflow-hidden shadow-xl relative text-[97%]">
        {/* Compact REava Header ONLY */}
        <header className="px-5 pt-3.5 pb-2.5 bg-white border-b border-neutral-100 flex items-center justify-between shrink-0">
          <ReavaLogo size={24} subtitle="Alarme" />
          <button
            onClick={() => (tab === 'alarms' ? openNewAlarm() : tab === 'groups' ? openNewGroup() : openNewEvent())}
            aria-label="Ajouter"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a] transition"
          >
            <Plus className="w-5 h-5 stroke-[1.8]" />
          </button>
        </header>

        {/* Main Content */}
        <main className={`flex-1 overflow-y-auto px-5 bg-white ${tab === 'groups' ? 'pb-48' : 'pb-24'}`}>
          {tab === 'alarms' && (
            <div className="divide-y divide-neutral-100">
              {alarms.map((a) => (
                <div
                  key={a.id}
                  onClick={() => openEditAlarm(a)}
                  className="py-4 flex items-center justify-between gap-3 cursor-pointer active:bg-neutral-50 transition"
                >
                  <div className="min-w-0">
                    <div className={`text-[34px] font-light leading-none tracking-tight reava-tabular ${a.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                      {a.time}
                    </div>
                    <div className="text-[11.5px] text-[#a3a3a3] mt-1.5 truncate">
                      {formatSuccinctSubtitle(a.days, a.label)}
                    </div>
                  </div>

                  <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => setAlarms((prev) => prev.map((it) => (it.id === a.id ? { ...it, enabled: !it.enabled } : it)))}
                      aria-label="Activer ou désactiver"
                      className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                        a.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                      }`}
                    >
                      <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'groups' && (
            <div className="divide-y divide-neutral-100">
              {groups.map((grp) => {
                const grpAlarms = alarms.filter((a) => a.groupIds.includes(grp.id));
                return (
                  <div
                    key={grp.id}
                    onClick={() => openEditGroup(grp)}
                    className="py-4 space-y-2 cursor-pointer active:bg-neutral-50 transition"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className={`text-[17px] font-medium truncate ${grp.enabled ? 'text-[#1a1a1a]' : 'text-[#8e8e93]'}`}>
                          {grp.name}
                        </div>
                        <div className="text-[11.5px] text-[#9e9e9e] mt-0.5">
                          {grpAlarms.length} {grpAlarms.length > 1 ? 'alarmes' : 'alarme'}
                        </div>
                      </div>

                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => toggleGroup(grp.id)}
                          aria-label={`Activer ${grp.name}`}
                          className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                            grp.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                          }`}
                        >
                          <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                        </button>
                      </div>
                    </div>

                    {grpAlarms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {grpAlarms.map((ga) => (
                          <button
                            key={ga.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditAlarm(ga);
                            }}
                            className={`px-2 py-0.5 rounded-md text-[11.5px] reava-tabular border ${
                              ga.enabled
                                ? 'bg-[#f4fbf6] border-[#cdeed8] text-[#1a1a1a]'
                                : 'bg-neutral-50 border-neutral-200 text-[#9e9e9e]'
                            }`}
                          >
                            {ga.time}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'events' && (
            <div className="space-y-6 pt-3">
              {/* Cycles : +10% taille, écriture majestueuse pro (serif), toujours en surcharge (gras + noir) même désactivé ; toggles inchangés */}
              <div className="space-y-1.5">
                <div className="text-[12.5px] font-serif font-bold uppercase tracking-[0.12em] text-[#525252]">
                  Cycles
                </div>
                <div className="divide-y divide-neutral-100">
                  {cycles.map((cyc) => {
                    const cycEvents = events.filter((e) => e.cycleId === cyc.id);
                    return (
                      <div key={cyc.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[17px] font-serif font-bold tracking-[0.015em] text-[#1a1a1a] leading-snug">
                            {cyc.name}
                          </div>
                          <div className="text-[13px] font-serif font-semibold text-[#4a4a4a] mt-0.5">
                            {cyc.recurrence === 'monthly' ? 'Mensuel' : 'Annuel'} · {cycEvents.length} {cycEvents.length > 1 ? 'dates' : 'date'}
                          </div>
                        </div>
                        <button
                          onClick={() => toggleCycle(cyc.id)}
                          aria-label={`Activer ${cyc.name}`}
                          className={`shrink-0 w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                            cyc.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                          }`}
                        >
                          <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dates enregistrées : +8% taille, date alignée juste en bas du titre (pas décalée à gauche) ; toggles inchangés */}
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#9e9e9e]">
                  Dates enregistrées
                </div>
                <div className="divide-y divide-neutral-100">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => openEditEvent(ev)}
                      className="py-4 flex items-start justify-between gap-3 cursor-pointer active:bg-neutral-50 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className={`text-[26px] font-light leading-none pt-0.5 shrink-0 reava-tabular ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                          {ev.time}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className={`text-[15.5px] font-medium leading-snug truncate ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            {ev.title}
                          </div>
                          <div className="text-[12.5px] text-[#8e8e93] leading-snug">
                            {formatEventDate(ev)}
                          </div>
                          {ev.notes && (
                            <div className="flex items-start gap-1.5 text-[12.5px] text-[#737373] line-clamp-2 pt-0.5">
                              <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#a3a3a3]" />
                              <span>{ev.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 pt-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setEvents((prev) => prev.map((it) => (it.id === ev.id ? { ...it, enabled: !it.enabled } : it)))}
                          aria-label="Activer ou désactiver"
                          className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                            ev.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                          }`}
                        >
                          <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Soft Neutral 3-Tab Bottom Bar */}
        <nav className="absolute bottom-0 left-0 right-0 bg-[#f7f7f7] border-t border-neutral-200/80 px-4 py-1.5 pb-safe flex items-center justify-around">
          <button
            onClick={() => setTab('alarms')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'alarms' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <AlarmClock className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">Alarme</span>
          </button>
          <button
            onClick={() => setTab('groups')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'groups' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <Layers className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">Groupes</span>
          </button>
          <button
            onClick={() => setTab('events')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'events' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <Calendar className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">Événements</span>
          </button>
        </nav>

        {/* FULL-SCREEN 1: Native Edit Alarm (exact match to 02_1000397478.jpg) */}
        {alarmModalOpen && (
          <div className="absolute inset-0 z-30 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setAlarmModalOpen(false)}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
                >
                  <X className="w-5 h-5 stroke-[1.75]" />
                </button>
                <h2 className="text-[18px] font-medium text-[#1a1a1a]">
                  {editingAlarmId ? 'Modifier l’alarme' : 'Nouvelle alarme'}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveAlarm}
                aria-label="Enregistrer"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-10">
              {/* Vertical Wheel Time Picker */}
              <div className="flex items-center justify-center gap-8 py-4">
                <TimeWheelColumn value={formHour} max={24} onChange={setFormHour} />
                <TimeWheelColumn value={formMin} max={60} onChange={setFormMin} />
              </div>

              {/* Native Flat Rows */}
              <div className="mt-4 space-y-1">
                <button
                  type="button"
                  onClick={() => setSubSheet('repeat')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">Répéter</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                    {formatRepeatLabel(formDays)}
                    <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                  </span>
                </button>

                <div className="w-full py-4 flex items-center justify-between">
                  <span className="text-[16px] text-[#1a1a1a]">Supprimer après la sonnerie</span>
                  <button
                    type="button"
                    onClick={() => setFormDeleteAfter((v) => !v)}
                    aria-label="Supprimer après la sonnerie"
                    className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                      formDeleteAfter ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                    }`}
                  >
                    <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSoundPickerTarget('alarm')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">Sonnerie</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                    <span className="truncate">{getToneLabel(formTone, customTones)}</span>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubSheet('label')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">Libellé</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                    <span className="truncate">{formLabel.trim() || 'Aucun'}</span>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubSheet('snooze')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">Répétition</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                    {formSnooze} minutes
                    <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                  </span>
                </button>

                <div className="w-full py-4 flex items-center justify-between">
                  <span className="text-[16px] text-[#1a1a1a]">Vibrer lors de la sonnerie</span>
                  <button
                    type="button"
                    onClick={() => setFormVibrate((v) => !v)}
                    aria-label="Vibrer lors de la sonnerie"
                    className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                      formVibrate ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                    }`}
                  >
                    <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                  </button>
                </div>

                {editingAlarmId && (
                  <div className="pt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setAlarms((prev) => prev.filter((a) => a.id !== editingAlarmId));
                        setAlarmModalOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 text-[14px] text-rose-500 font-medium py-2 px-4 rounded-xl hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" /> Supprimer l’alarme
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Clean Bottom Sheets for Repeat / Label / Snooze */}
            {subSheet && (
              <div className="absolute inset-0 z-40 bg-black/30 flex items-end justify-center p-4" onClick={() => setSubSheet(null)}>
                <div onClick={(e) => e.stopPropagation()} className="w-full rounded-3xl bg-white p-5 space-y-4 shadow-2xl">
                  {subSheet === 'repeat' && (
                    <>
                      <h3 className="text-[16px] font-medium text-[#1a1a1a]">Répéter</h3>
                      <div className="flex justify-between gap-1">
                        {DAY_LABELS.map((lbl, idx) => (
                          <button
                            type="button"
                            key={idx}
                            onClick={() => setFormDays((prev) => (prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]))}
                            className={`w-10 h-10 rounded-full text-xs font-medium ${formDays.includes(idx) ? 'bg-[#1db954] text-white' : 'bg-neutral-100 text-neutral-600'}`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {[
                          { label: 'Une fois', val: [] as number[] },
                          { label: 'Lun - Ven', val: [0, 1, 2, 3, 4] },
                          { label: 'Tous les jours', val: [0, 1, 2, 3, 4, 5, 6] },
                        ].map((p) => (
                          <button
                            type="button"
                            key={p.label}
                            onClick={() => setFormDays(p.val)}
                            className="px-3 py-1.5 rounded-full bg-neutral-100 text-xs text-[#1a1a1a]"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => setSubSheet(null)} className="w-full py-3 rounded-2xl bg-[#1db954] text-white font-medium text-sm">
                        OK
                      </button>
                    </>
                  )}
                  {subSheet === 'label' && (
                    <>
                      <h3 className="text-[16px] font-medium text-[#1a1a1a]">Libellé</h3>
                      <input
                        autoFocus
                        value={formLabel}
                        onChange={(e) => setFormLabel(e.target.value)}
                        placeholder="Nom de l'alarme"
                        className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-sm outline-none"
                      />
                      <button type="button" onClick={() => setSubSheet(null)} className="w-full py-3 rounded-2xl bg-[#1db954] text-white font-medium text-sm">
                        OK
                      </button>
                    </>
                  )}
                  {subSheet === 'snooze' && (
                    <>
                      <h3 className="text-[16px] font-medium text-[#1a1a1a]">Répétition</h3>
                      <div className="divide-y divide-neutral-100">
                        {[5, 10, 15, 20, 30].map((m) => (
                          <button
                            type="button"
                            key={m}
                            onClick={() => {
                              setFormSnooze(m);
                              setSubSheet(null);
                            }}
                            className="w-full py-3.5 flex items-center justify-between text-left"
                          >
                            <span className="text-[15px] text-[#1a1a1a]">{m} minutes</span>
                            <span className={`w-5 h-5 rounded-full flex items-center justify-center ${formSnooze === m ? 'border-[5px] border-[#1db954]' : 'border border-[#c7c7cc]'}`} />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* FULL-SCREEN 2: Native Edit Group */}
        {groupModalOpen && (
          <div className="absolute inset-0 z-30 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
                >
                  <X className="w-5 h-5 stroke-[1.75]" />
                </button>
                <h2 className="text-[18px] font-medium text-[#1a1a1a]">
                  {editingGroupId ? 'Modifier le groupe' : 'Nouveau groupe'}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveGroup}
                aria-label="Enregistrer"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-10 space-y-4">
              <input
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder="Nom du groupe"
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-[15px] outline-none"
              />

              <button
                type="button"
                onClick={() => setSoundPickerTarget('group')}
                className="w-full py-3.5 flex items-center justify-between text-left border-b border-neutral-100"
              >
                <span className="text-[16px] text-[#1a1a1a]">Sonnerie du groupe</span>
                <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[50%]">
                  <span className="truncate">{getToneLabel(grpTone, customTones)}</span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 text-xs font-medium">
                <button type="button" onClick={() => setGrpMode('select')} className={`py-2 rounded-lg transition ${grpMode === 'select' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  Sélectionner
                </button>
                <button type="button" onClick={() => setGrpMode('interval')} className={`py-2 rounded-lg transition ${grpMode === 'interval' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  Par intervalle
                </button>
              </div>

              {grpMode === 'select' ? (
                <div className="divide-y divide-neutral-100">
                  {alarms.map((a) => {
                    const checked = selectedAlarmIds.includes(a.id);
                    return (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() => setSelectedAlarmIds((prev) => (checked ? prev.filter((x) => x !== a.id) : [...prev, a.id]))}
                        className="w-full py-3 flex items-center justify-between text-left"
                      >
                        <div>
                          <span className="text-[22px] font-light reava-tabular">{a.time}</span>
                          {a.label && <span className="ml-2 text-xs text-neutral-400">{a.label}</span>}
                        </div>
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center ${checked ? 'border-[5px] border-[#1db954]' : 'border border-[#c7c7cc]'}`} />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-neutral-500">Début</span>
                      <input type="time" value={grpStart} onChange={(e) => setGrpStart(e.target.value)} className="w-full px-2 py-2.5 rounded-xl bg-neutral-100 font-medium" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-neutral-500">Intervalle (m)</span>
                      <input type="number" min={5} max={180} value={grpInterval} onChange={(e) => setGrpInterval(Number(e.target.value))} className="w-full px-2 py-2.5 rounded-xl bg-neutral-100 font-medium" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-neutral-500">Nombre</span>
                      <input type="number" min={2} max={12} value={grpCount} onChange={(e) => setGrpCount(Number(e.target.value))} className="w-full px-2 py-2.5 rounded-xl bg-neutral-100 font-medium" />
                    </label>
                  </div>
                  <div className="flex justify-between gap-1">
                    {DAY_LABELS.map((lbl, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setGrpDays((prev) => (prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]))}
                        className={`w-9 h-9 rounded-full text-xs font-medium ${grpDays.includes(idx) ? 'bg-[#1db954] text-white' : 'bg-neutral-100 text-neutral-500'}`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {editingGroupId && (
                <div className="pt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setGroups((prev) => prev.filter((g) => g.id !== editingGroupId));
                      setAlarms((prev) => prev.map((a) => ({ ...a, groupIds: a.groupIds.filter((gid) => gid !== editingGroupId) })));
                      setGroupModalOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 text-[14px] text-rose-500 font-medium py-2 px-4 rounded-xl hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" /> Supprimer le groupe
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FULL-SCREEN 3: Native Edit Event with Notes */}
        {eventModalOpen && (
          <div className="absolute inset-0 z-30 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
                >
                  <X className="w-5 h-5 stroke-[1.75]" />
                </button>
                <h2 className="text-[18px] font-medium text-[#1a1a1a]">
                  {editingEventId ? 'Modifier l’événement' : 'Nouvel événement'}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveEvent}
                aria-label="Enregistrer"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-10 space-y-4">
              <input
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Titre (ex: Loyer, Anniversaire...)"
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-[15px] outline-none"
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-neutral-500">Date</span>
                  <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-neutral-100 font-medium" />
                </label>
                <label className="space-y-1">
                  <span className="text-neutral-500">Heure</span>
                  <input type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-neutral-100 font-medium" />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 text-xs font-medium">
                {(
                  [
                    { id: 'once', label: 'Une fois' },
                    { id: 'monthly', label: 'Chaque mois' },
                    { id: 'yearly', label: 'Chaque année' },
                  ] as const
                ).map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => setEvRecurrence(opt.id)}
                    className={`py-2 rounded-lg transition ${evRecurrence === opt.id ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setSoundPickerTarget('event')}
                className="w-full py-3.5 flex items-center justify-between text-left border-b border-neutral-100"
              >
                <span className="text-[16px] text-[#1a1a1a]">Sonnerie</span>
                <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                  <span className="truncate">{getToneLabel(evTone, customTones)}</span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                </span>
              </button>

              <div className="space-y-1.5">
                <span className="text-xs text-neutral-500">Notes sur ce jour et cette heure</span>
                <textarea
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  rows={4}
                  placeholder="Ajoutez vos notes..."
                  className="w-full p-3.5 rounded-xl bg-neutral-100 text-[13.5px] outline-none resize-none"
                />
              </div>

              {editingEventId && (
                <div className="pt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setEvents((prev) => prev.filter((ev) => ev.id !== editingEventId));
                      setEventModalOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 text-[14px] text-rose-500 font-medium py-2 px-4 rounded-xl hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" /> Supprimer l’événement
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FULL-SCREEN 4: Native Alarm Sound Picker (exact match to 03_1000397477.jpg & 01_1000397484.jpg) */}
        {soundPickerTarget && (
          <div className="absolute inset-0 z-40 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={closeSoundPicker}
                aria-label="Retour"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <ArrowLeft className="w-5 h-5 stroke-[1.8]" />
              </button>
              <h2 className="text-[18px] font-medium text-[#1a1a1a]">Sonnerie</h2>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-12">
              {/* Your sounds */}
              <div className="pt-2 pb-2 text-[13px] text-[#9e9e9e]">Vos sons</div>
              <div>
                {customTones.map((c) => {
                  const selected = activePickerTone === c.id;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => void handleSelectSound(c.id)}
                      className="w-full py-4 flex items-center justify-between gap-3 text-left active:bg-neutral-50 transition"
                    >
                      <span className="text-[16px] text-[#1a1a1a] truncate">{c.name}</span>
                      <span
                        className={`w-[21px] h-[21px] rounded-full shrink-0 transition ${
                          selected ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'
                        }`}
                      />
                    </button>
                  );
                })}

                <label className="cursor-pointer w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition">
                  <span className="text-[16px] text-[#1a1a1a]">Ajouter</span>
                  <Plus className="w-5 h-5 text-[#1a1a1a] stroke-[1.8]" />
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e)} />
                </label>
              </div>

              {/* Device sounds */}
              <div className="pt-5 pb-2 text-[13px] text-[#9e9e9e]">Sons de l’appareil</div>
              <div>
                {DEVICE_TONES.map((t) => {
                  const selected = activePickerTone === t.id;
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => void handleSelectSound(t.id)}
                      className="w-full py-4 flex items-center justify-between gap-3 text-left active:bg-neutral-50 transition"
                    >
                      <span className="text-[16px] text-[#1a1a1a]">{t.label}</span>
                      <span
                        className={`w-[21px] h-[21px] rounded-full shrink-0 transition ${
                          selected ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Calm Fullscreen Ringing Overlay (displays Notes for Event Alarms!) */}
        {ringing && (
          <div className="fixed inset-0 z-50 bg-white text-[#1a1a1a] flex flex-col items-center justify-between p-8 py-16">
            <div className="text-center space-y-2 max-w-xs">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#1db954]/15 flex items-center justify-center animate-pulse">
                <Volume2 className="w-8 h-8 text-[#1db954]" />
              </div>
              <div className="text-6xl font-light pt-6 reava-tabular">{ringing.time}</div>
              <div className="text-base font-medium text-neutral-700">{ringing.title}</div>
              {ringing.notes && (
                <p className="text-xs text-neutral-500 pt-2 leading-relaxed">{ringing.notes}</p>
              )}
            </div>

            <div className="w-full max-w-xs space-y-3">
              <button onClick={snoozeRing} className="w-full py-4 rounded-2xl bg-neutral-100 font-medium text-sm text-[#1a1a1a]">
                Répéter ({ringing.snoozeMin} min)
              </button>
              <button onClick={stopRing} className="w-full py-4 rounded-2xl bg-[#1db954] text-white font-semibold text-base">
                Arrêter
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
