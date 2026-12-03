import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock, Layers, Calendar, Plus, Trash2, Volume2, X, Check, Upload, FileText
} from 'lucide-react';
import { ReavaLogo, dbGet, dbSet } from '@reava/core';

type BuiltinToneId =
  | 'argon'
  | 'barium'
  | 'cesium'
  | 'hassium'
  | 'helium'
  | 'krypton'
  | 'neon'
  | 'osmium'
  | 'oxygen'
  | 'platinum'
  | 'morning_breeze'
  | 'fresh_morning'
  | 'gentle_chime'
  | 'sunrise';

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

const BUILTIN_TONES: { id: BuiltinToneId; label: string }[] = [
  { id: 'argon', label: 'Argon' },
  { id: 'barium', label: 'Barium' },
  { id: 'cesium', label: 'Cesium' },
  { id: 'hassium', label: 'Hassium' },
  { id: 'helium', label: 'Helium' },
  { id: 'krypton', label: 'Krypton' },
  { id: 'neon', label: 'Neon' },
  { id: 'osmium', label: 'Osmium' },
  { id: 'oxygen', label: 'Oxygen' },
  { id: 'platinum', label: 'Platinum' },
  { id: 'morning_breeze', label: 'Morning Breeze' },
  { id: 'fresh_morning', label: 'Fresh Morning' },
  { id: 'gentle_chime', label: 'Gentle Chime' },
  { id: 'sunrise', label: 'Sunrise' },
];

const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const STORAGE_KEY = 'reava_alarm_v5';

const INITIAL_GROUPS: AlarmGroup[] = [
  { id: 'grp-morning', name: 'Routine Matinale', tone: 'oxygen', enabled: true },
  { id: 'grp-focus', name: 'Journée Focus', tone: 'argon', enabled: false },
  { id: 'grp-sport', name: 'Sport & Hydratation', tone: 'fresh_morning', enabled: false },
  { id: 'grp-evening', name: 'Soirée & Repos', tone: 'gentle_chime', enabled: false },
  { id: 'grp-weekend', name: 'Week-end', tone: 'morning_breeze', enabled: false },
];

const INITIAL_ALARMS: AlarmItem[] = [
  { id: 'a1', time: '06:00', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'oxygen', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a2', time: '06:20', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'oxygen', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a3', time: '06:40', label: 'Départ', days: [0, 1, 2, 3, 4], enabled: true, tone: 'argon', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a4', time: '09:00', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'argon', snoozeMin: 5, groupIds: ['grp-focus'] },
  { id: 'a5', time: '11:30', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'fresh_morning', snoozeMin: 5, groupIds: ['grp-focus', 'grp-sport'] },
  { id: 'a6', time: '18:00', label: 'Sport', days: [0, 2, 4], enabled: false, tone: 'fresh_morning', snoozeMin: 5, groupIds: ['grp-sport'] },
  { id: 'a7', time: '22:00', label: 'Repos', days: [0, 1, 2, 3, 4, 5, 6], enabled: false, tone: 'gentle_chime', snoozeMin: 10, groupIds: ['grp-evening'] },
  { id: 'a8', time: '08:30', label: '', days: [5, 6], enabled: false, tone: 'morning_breeze', snoozeMin: 10, groupIds: ['grp-weekend'] },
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
    tone: 'argon',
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
    tone: 'helium',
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

async function playToneOrCustomAudio(toneId: string, customTones: CustomAudioTone[]): Promise<() => void> {
  const custom = customTones.find((c) => c.id === toneId);
  if (custom) {
    const blob = await dbGet<Blob>('kv', custom.blobKey);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = true;
      audio.play().catch(() => {});
      return () => {
        audio.pause();
        URL.revokeObjectURL(url);
      };
    }
  }

  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};
  const ctx = new AudioCtx();

  const patterns: Record<BuiltinToneId, { freqs: number[]; type: OscillatorType; gap: number }> = {
    argon: { freqs: [523.25, 659.25, 783.99, 659.25], type: 'sine', gap: 0.15 },
    barium: { freqs: [440, 554.37, 659.25], type: 'triangle', gap: 0.17 },
    cesium: { freqs: [587.33, 739.99, 880], type: 'sine', gap: 0.14 },
    hassium: { freqs: [392, 523.25, 659.25, 783.99], type: 'triangle', gap: 0.16 },
    helium: { freqs: [659.25, 783.99, 1046.5], type: 'sine', gap: 0.13 },
    krypton: { freqs: [493.88, 587.33, 739.99], type: 'sine', gap: 0.16 },
    neon: { freqs: [783.99, 987.77, 1174.66], type: 'triangle', gap: 0.12 },
    osmium: { freqs: [329.63, 440, 523.25], type: 'sine', gap: 0.2 },
    oxygen: { freqs: [392, 493.88, 587.33, 783.99], type: 'sine', gap: 0.18 },
    platinum: { freqs: [523.25, 659.25, 987.77], type: 'triangle', gap: 0.16 },
    morning_breeze: { freqs: [349.23, 440, 523.25, 659.25], type: 'sine', gap: 0.22 },
    fresh_morning: { freqs: [440, 523.25, 659.25, 880], type: 'sine', gap: 0.16 },
    gentle_chime: { freqs: [523.25, 783.99, 659.25], type: 'sine', gap: 0.24 },
    sunrise: { freqs: [293.66, 369.99, 440, 587.33], type: 'triangle', gap: 0.2 },
  };
  const pat = patterns[(toneId as BuiltinToneId)] || patterns.oxygen;

  const playBurst = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    pat.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pat.type;
      osc.frequency.setValueAtTime(f, now + idx * pat.gap);
      gain.gain.setValueAtTime(0.001, now + idx * pat.gap);
      gain.gain.exponentialRampToValueAtTime(0.15, now + idx * pat.gap + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * pat.gap + pat.gap + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * pat.gap);
      osc.stop(now + idx * pat.gap + pat.gap + 0.1);
    });
  };

  playBurst();
  timer = setInterval(playBurst, 1650);
  return () => {
    stopped = true;
    if (timer) clearInterval(timer);
    ctx.close().catch(() => {});
  };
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
  const [ringing, setRinging] = useState<{ time: string; title: string; notes?: string; tone: string; snoozeMin: number } | null>(null);
  const stopToneRef = useRef<(() => void) | null>(null);
  const lastTriggeredRef = useRef<string>('');

  // Create / Edit Individual Alarm Modal
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [formTime, setFormTime] = useState('07:00');
  const [formLabel, setFormLabel] = useState('');
  const [formDays, setFormDays] = useState<number[]>([]);
  const [formTone, setFormTone] = useState<string>('oxygen');
  const [formSnooze, setFormSnooze] = useState(5);

  // Create / Edit Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [grpMode, setGrpMode] = useState<'select' | 'interval'>('select');
  const [grpName, setGrpName] = useState('');
  const [grpTone, setGrpTone] = useState<string>('oxygen');
  const [selectedAlarmIds, setSelectedAlarmIds] = useState<string[]>([]);
  const [grpStart, setGrpStart] = useState('06:30');
  const [grpInterval, setGrpInterval] = useState(15);
  const [grpCount, setGrpCount] = useState(4);
  const [grpDays, setGrpDays] = useState<number[]>([0, 1, 2, 3, 4]);

  // Create / Edit Event Alarm Modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('09:00');
  const [evRecurrence, setEvRecurrence] = useState<EventRecurrence>('once');
  const [evCycleId, setEvCycleId] = useState<string>('');
  const [evNotes, setEvNotes] = useState('');
  const [evTone, setEvTone] = useState<string>('argon');

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ alarms, groups, cycles, events, customTones }));
    } catch { /* ignore */ }
  }, [alarms, groups, cycles, events, customTones]);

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
          void triggerRing({ time: matchAlarm.time, title: matchAlarm.label || 'Alarme', tone: matchAlarm.tone, snoozeMin: matchAlarm.snoozeMin });
          return;
        }
        const matchEv = events.find((ev) => {
          if (!ev.enabled || ev.time !== hhmm) return false;
          const [ey, em, ed] = ev.date.split('-').map(Number);
          if (ev.recurrence === 'once') return ev.date === ymd;
          if (ev.recurrence === 'monthly') return ed === d.getDate();
          if (ev.recurrence === 'yearly') return ed === d.getDate() && em === d.getMonth() + 1;
          return false;
        });
        if (matchEv) {
          lastTriggeredRef.current = key;
          void triggerRing({ time: matchEv.time, title: matchEv.title, notes: matchEv.notes, tone: matchEv.tone, snoozeMin: 10 });
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [alarms, events, customTones]);

  const triggerRing = async (payload: { time: string; title: string; notes?: string; tone: string; snoozeMin: number }) => {
    stopToneRef.current?.();
    setRinging(payload);
    stopToneRef.current = await playToneOrCustomAudio(payload.tone, customTones);
    navigator.vibrate?.([300, 150, 300, 150, 300]);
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
      { id: `snooze-${Date.now()}`, time: snoozedTime, label: ringing.title, days: [], enabled: true, tone: ringing.tone, snoozeMin: ringing.snoozeMin, groupIds: [] },
      ...prev,
    ]);
    stopRing();
  };

  const handleUploadCustomAudio = async (e: React.ChangeEvent<HTMLInputElement>, target: 'alarm' | 'group' | 'event') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `custom-${Date.now()}`;
    const blobKey = `alarm-audio-${id}`;
    await dbSet('kv', blobKey, file);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 28);
    setCustomTones((prev) => [...prev, { id, name: cleanName, blobKey }]);
    if (target === 'alarm') setFormTone(id);
    else if (target === 'group') setGrpTone(id);
    else setEvTone(id);
    e.target.value = '';
  };

  // Alarm CRUD
  const openNewAlarm = () => {
    setEditingAlarmId(null);
    setFormTime('07:00');
    setFormLabel('');
    setFormDays([]);
    setFormTone('oxygen');
    setFormSnooze(5);
    setAlarmModalOpen(true);
  };

  const openEditAlarm = (a: AlarmItem) => {
    setEditingAlarmId(a.id);
    setFormTime(a.time);
    setFormLabel(a.label);
    setFormDays(a.days);
    setFormTone(a.tone);
    setFormSnooze(a.snoozeMin);
    setAlarmModalOpen(true);
  };

  const saveAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAlarmId) {
      setAlarms((prev) =>
        prev
          .map((a) =>
            a.id === editingAlarmId
              ? { ...a, time: formTime, label: formLabel.trim(), days: formDays, tone: formTone, snoozeMin: formSnooze }
              : a
          )
          .sort((a, b) => a.time.localeCompare(b.time))
      );
    } else {
      setAlarms((prev) =>
        [
          ...prev,
          { id: `a-${Date.now()}`, time: formTime, label: formLabel.trim(), days: formDays, enabled: true, tone: formTone, snoozeMin: formSnooze, groupIds: [] },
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
    setGrpTone('oxygen');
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
    setGrpTone(g.tone || 'oxygen');
    setSelectedAlarmIds(alarms.filter((a) => a.groupIds.includes(g.id)).map((a) => a.id));
    setGroupModalOpen(true);
  };

  const saveGroup = (e: React.FormEvent) => {
    e.preventDefault();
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
        snoozeMin: 5,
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
    setEvTone('argon');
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
    setEvTone(ev.tone);
    setEventModalOpen(true);
  };

  const saveEvent = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#f2f2f2]">
      {/* Subtle 3% scale-down & tighter proportions matching native Alarm app */}
      <div className="w-full h-full sm:max-w-[418px] sm:max-h-[835px] sm:rounded-[26px] sm:border sm:border-neutral-200 bg-white text-[#1a1a1a] flex flex-col overflow-hidden shadow-xl relative text-[97%]">
        {/* Compact REava Header ONLY (clock banner & green next-alarm pill removed so alarms extend to top) */}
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
            <div className="space-y-5 pt-3">
              {/* Cycles (Mensuel / Annuel) activables en 1 clic */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9e9e]">Cycles</div>
                <div className="divide-y divide-neutral-100">
                  {cycles.map((cyc) => {
                    const cycEvents = events.filter((e) => e.cycleId === cyc.id);
                    return (
                      <div key={cyc.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className={`text-[15px] font-medium ${cyc.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            {cyc.name}
                          </div>
                          <div className="text-[11.5px] text-[#9e9e9e]">
                            {cyc.recurrence === 'monthly' ? 'Mensuel' : 'Annuel'} · {cycEvents.length} {cycEvents.length > 1 ? 'dates' : 'date'}
                          </div>
                        </div>
                        <button
                          onClick={() => toggleCycle(cyc.id)}
                          aria-label={`Activer ${cyc.name}`}
                          className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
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

              {/* Individual Date Events with Notes */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9e9e]">Dates enregistrées</div>
                <div className="divide-y divide-neutral-100">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => openEditEvent(ev)}
                      className="py-3.5 flex items-start justify-between gap-3 cursor-pointer active:bg-neutral-50 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-baseline gap-2">
                          <span className={`text-[24px] font-light leading-none reava-tabular ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            {ev.time}
                          </span>
                          <span className={`text-[14px] font-medium truncate ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            {ev.title}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#9e9e9e]">{formatEventDate(ev)}</div>
                        {ev.notes && (
                          <div className="flex items-start gap-1 text-[11.5px] text-[#737373] line-clamp-2 pt-0.5">
                            <FileText className="w-3 h-3 shrink-0 mt-0.5 text-[#a3a3a3]" />
                            <span>{ev.notes}</span>
                          </div>
                        )}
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

        {/* Modal 1: Create / Edit Individual Alarm */}
        {alarmModalOpen && (
          <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setAlarmModalOpen(false)}>
            <form onSubmit={saveAlarm} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white text-[#1a1a1a] p-5 space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-base">{editingAlarmId ? 'Modifier' : 'Nouvelle alarme'}</h3>
                <button type="button" onClick={() => setAlarmModalOpen(false)} className="p-1 text-neutral-400"><X className="w-5 h-5" /></button>
              </div>
              <input type="time" value={formTime} onChange={(e) => setFormTime(e.target.value)} className="w-full text-center text-4xl font-light py-3 rounded-2xl bg-neutral-100 outline-none" />
              <input value={formLabel} onChange={(e) => setFormLabel(e.target.value)} placeholder="Nom (optionnel)" className="w-full px-4 py-2.5 rounded-xl bg-neutral-100 text-sm outline-none" />
              <div className="flex justify-between gap-1">
                {DAY_LABELS.map((lbl, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => setFormDays((prev) => (prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]))}
                    className={`w-9 h-9 rounded-full text-xs font-medium ${formDays.includes(idx) ? 'bg-[#1db954] text-white' : 'bg-neutral-100 text-neutral-500'}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select value={formTone} onChange={(e) => setFormTone(e.target.value)} className="px-3 py-2.5 rounded-xl bg-neutral-100 font-medium">
                  <optgroup label="Sonneries Android">
                    {BUILTIN_TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </optgroup>
                  {customTones.length > 0 && (
                    <optgroup label="Mes audios">
                      {customTones.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </optgroup>
                  )}
                </select>
                <select value={formSnooze} onChange={(e) => setFormSnooze(Number(e.target.value))} className="px-3 py-2.5 rounded-xl bg-neutral-100 font-medium">
                  <option value={5}>Répéter 5 min</option>
                  <option value={10}>Répéter 10 min</option>
                  <option value={15}>Répéter 15 min</option>
                </select>
              </div>
              <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium flex items-center justify-center gap-1.5 text-neutral-700">
                <Upload className="w-3.5 h-3.5 text-[#1db954]" /> Ajouter un audio (MP3 / WAV)
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e, 'alarm')} />
              </label>
              <div className="flex gap-2">
                {editingAlarmId && (
                  <button
                    type="button"
                    onClick={() => {
                      setAlarms((prev) => prev.filter((a) => a.id !== editingAlarmId));
                      setAlarmModalOpen(false);
                    }}
                    className="px-4 py-3 rounded-2xl bg-neutral-100 text-rose-600"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void triggerRing({ time: formTime, title: formLabel || 'Test', tone: formTone, snoozeMin: formSnooze })}
                  className="px-4 py-3 rounded-2xl bg-neutral-100 text-[#1a1a1a] text-xs font-medium"
                >
                  Son
                </button>
                <button type="submit" className="flex-1 py-3 rounded-2xl bg-[#1db954] text-white font-semibold text-sm flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4" /> Enregistrer
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal 2: Create / Edit Group */}
        {groupModalOpen && (
          <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setGroupModalOpen(false)}>
            <form onSubmit={saveGroup} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white text-[#1a1a1a] p-5 space-y-3 shadow-2xl max-h-[88vh] flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-base">{editingGroupId ? 'Modifier le groupe' : 'Nouveau groupe'}</h3>
                <button type="button" onClick={() => setGroupModalOpen(false)} className="p-1 text-neutral-400"><X className="w-5 h-5" /></button>
              </div>
              <input value={grpName} onChange={(e) => setGrpName(e.target.value)} placeholder="Nom du groupe" className="w-full px-4 py-2.5 rounded-xl bg-neutral-100 text-sm outline-none" />
              <div className="flex gap-2 items-center text-xs">
                <select value={grpTone} onChange={(e) => setGrpTone(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-neutral-100 font-medium">
                  <optgroup label="Sonneries Android">
                    {BUILTIN_TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </optgroup>
                  {customTones.length > 0 && (
                    <optgroup label="Mes audios">
                      {customTones.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </optgroup>
                  )}
                </select>
                <label className="cursor-pointer px-3 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 font-medium inline-flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#1db954]" /> Audio
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e, 'group')} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 text-xs font-medium">
                <button type="button" onClick={() => setGrpMode('select')} className={`py-1.5 rounded-lg transition ${grpMode === 'select' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  Sélectionner
                </button>
                <button type="button" onClick={() => setGrpMode('interval')} className={`py-1.5 rounded-lg transition ${grpMode === 'interval' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  Par intervalle
                </button>
              </div>
              {grpMode === 'select' ? (
                <div className="flex-1 overflow-y-auto max-h-44 divide-y divide-neutral-100 border border-neutral-100 rounded-2xl px-3">
                  {alarms.map((a) => {
                    const checked = selectedAlarmIds.includes(a.id);
                    return (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() => setSelectedAlarmIds((prev) => (checked ? prev.filter((x) => x !== a.id) : [...prev, a.id]))}
                        className="w-full py-2.5 flex items-center justify-between text-left"
                      >
                        <div>
                          <span className="text-lg font-light reava-tabular">{a.time}</span>
                          {a.label && <span className="ml-2 text-xs text-neutral-400">{a.label}</span>}
                        </div>
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center border ${checked ? 'bg-[#1db954] border-[#1db954] text-white' : 'border-neutral-300'}`}>
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-neutral-500">Début</span>
                      <input type="time" value={grpStart} onChange={(e) => setGrpStart(e.target.value)} className="w-full px-2 py-2 rounded-xl bg-neutral-100 font-medium" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-neutral-500">Intervalle (m)</span>
                      <input type="number" min={5} max={180} value={grpInterval} onChange={(e) => setGrpInterval(Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-neutral-100 font-medium" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-neutral-500">Nombre</span>
                      <input type="number" min={2} max={12} value={grpCount} onChange={(e) => setGrpCount(Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-neutral-100 font-medium" />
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
              <div className="flex gap-2 pt-1">
                {editingGroupId && (
                  <button
                    type="button"
                    onClick={() => {
                      setGroups((prev) => prev.filter((g) => g.id !== editingGroupId));
                      setAlarms((prev) => prev.map((a) => ({ ...a, groupIds: a.groupIds.filter((gid) => gid !== editingGroupId) })));
                      setGroupModalOpen(false);
                    }}
                    className="px-4 py-3 rounded-2xl bg-neutral-100 text-rose-600"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button type="submit" className="flex-1 py-3 rounded-2xl bg-[#1db954] text-white font-semibold text-sm">
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal 3: Create / Edit Date Event with Notes & Annual/Monthly Cycle */}
        {eventModalOpen && (
          <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setEventModalOpen(false)}>
            <form onSubmit={saveEvent} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white text-[#1a1a1a] p-5 space-y-3 shadow-2xl max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-base">{editingEventId ? 'Modifier l’événement' : 'Nouvel événement'}</h3>
                <button type="button" onClick={() => setEventModalOpen(false)} className="p-1 text-neutral-400"><X className="w-5 h-5" /></button>
              </div>

              <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Titre (ex: Anniversaire, Loyer...)" className="w-full px-4 py-2.5 rounded-xl bg-neutral-100 text-sm outline-none" />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-neutral-500">Date</span>
                  <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-neutral-100 font-medium" />
                </label>
                <label className="space-y-1">
                  <span className="text-neutral-500">Heure</span>
                  <input type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-neutral-100 font-medium" />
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
                    className={`py-1.5 rounded-lg transition ${evRecurrence === opt.id ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 items-center text-xs">
                <select value={evTone} onChange={(e) => setEvTone(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-neutral-100 font-medium">
                  <optgroup label="Sonneries Android">
                    {BUILTIN_TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </optgroup>
                  {customTones.length > 0 && (
                    <optgroup label="Mes audios">
                      {customTones.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </optgroup>
                  )}
                </select>
                <label className="cursor-pointer px-3 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 font-medium inline-flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#1db954]" /> Audio
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e, 'event')} />
                </label>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-neutral-500">Notes sur ce jour et cette heure</span>
                <textarea
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  rows={3}
                  placeholder="Ajoutez vos notes..."
                  className="w-full p-3 rounded-xl bg-neutral-100 text-xs outline-none resize-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                {editingEventId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEvents((prev) => prev.filter((ev) => ev.id !== editingEventId));
                      setEventModalOpen(false);
                    }}
                    className="px-4 py-3 rounded-2xl bg-neutral-100 text-rose-600"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void triggerRing({ time: evTime, title: evTitle || 'Événement', notes: evNotes, tone: evTone, snoozeMin: 10 })}
                  className="px-4 py-3 rounded-2xl bg-neutral-100 text-[#1a1a1a] text-xs font-medium"
                >
                  Son
                </button>
                <button type="submit" className="flex-1 py-3 rounded-2xl bg-[#1db954] text-white font-semibold text-sm flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4" /> Enregistrer
                </button>
              </div>
            </form>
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
