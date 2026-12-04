import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock, Layers, Calendar, Plus, Trash2, Volume2, X, Check, ArrowLeft, ChevronRight, FileText
} from 'lucide-react';
import { ReavaLogo, dbGet, dbSet, initTelemetry, trackEvent } from '@reava/core';
import { T, DAY_LABELS, DAY_SHORT, MONTH_FULL, MONTH_SHORT, MONTH_DATE } from './i18n';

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

interface EventDateSlot {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
}

interface EventAlarm {
  id: string;
  title: string;
  date: string; // primary YYYY-MM-DD
  time: string; // primary HH:MM
  extraSlots?: EventDateSlot[];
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

interface NativeAlarmBridge {
  listAlarms?: () => string;
  play?: (titleOrDefault: string, maxPlays: number) => boolean;
  stop?: () => void;
  scheduleAlarm?: (reqCode: number, triggerAtMillis: number, title: string, tone: string, vibrate: boolean, snoozeMin?: number, notes?: string) => void;
  cancelAllAlarms?: () => void;
  showRingingNotification?: (timeStr: string, title: string, snoozeMin: number, notes: string) => void;
  dismissRingingNotification?: () => void;
  isNativeRinging?: () => boolean;
}

function getNativeBridge(): NativeAlarmBridge | null {
  const w = window as unknown as { ReavaAlarmAudio?: NativeAlarmBridge };
  return w.ReavaAlarmAudio || null;
}

const DEFAULT_DEVICE_TONES: { id: string; label: string }[] = [
  { id: 'silent', label: T.silent },
  { id: 'default', label: T.defaultTone },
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

const STORAGE_KEY = 'reava_alarm_v7';

const INITIAL_GROUPS: AlarmGroup[] = [
  { id: 'grp-morning', name: T.sampleGrpMorning, tone: 'rise_slowly', enabled: true },
  { id: 'grp-focus', name: T.sampleGrpFocus, tone: 'pulse_signal', enabled: false },
  { id: 'grp-sport', name: T.sampleGrpSport, tone: 'busy_marimba', enabled: false },
  { id: 'grp-evening', name: T.sampleGrpEvening, tone: 'warm_night', enabled: false },
  { id: 'grp-weekend', name: T.sampleGrpWeekend, tone: 'rainy_day', enabled: false },
];

const INITIAL_ALARMS: AlarmItem[] = [
  { id: 'a1', time: '06:00', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'default', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a2', time: '06:20', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'rise_slowly', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a3', time: '06:40', label: T.sampleDepart, days: [0, 1, 2, 3, 4], enabled: true, tone: 'sunrise', snoozeMin: 5, vibrate: true, deleteAfterRing: false, groupIds: ['grp-morning'] },
  { id: 'a4', time: '09:00', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'pulse_signal', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-focus'] },
  { id: 'a5', time: '11:30', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'busy_marimba', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-focus', 'grp-sport'] },
  { id: 'a6', time: '18:00', label: T.sampleSport, days: [0, 2, 4], enabled: false, tone: 'synth_arpeggio', snoozeMin: 5, vibrate: true, deleteAfterRing: false, groupIds: ['grp-sport'] },
  { id: 'a7', time: '22:00', label: T.sampleRest, days: [0, 1, 2, 3, 4, 5, 6], enabled: false, tone: 'warm_night', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-evening'] },
  { id: 'a8', time: '08:30', label: '', days: [5, 6], enabled: false, tone: 'rainy_day', snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: ['grp-weekend'] },
];

const INITIAL_CYCLES: EventCycle[] = [
  { id: 'cyc-monthly', name: T.cycleMonthlyName, recurrence: 'monthly', enabled: true },
  { id: 'cyc-yearly', name: T.cycleYearlyName, recurrence: 'yearly', enabled: true },
];

const INITIAL_EVENTS: EventAlarm[] = [
  {
    id: 'ev-1',
    title: T.sampleEv1Title,
    date: '2026-12-05',
    time: '09:00',
    recurrence: 'monthly',
    cycleId: 'cyc-monthly',
    notes: T.sampleEv1Note,
    tone: 'waltz_piano',
    enabled: true,
  },
  {
    id: 'ev-4',
    title: T.sampleEv4Title,
    date: '2026-12-24',
    time: '09:00',
    recurrence: 'yearly',
    cycleId: 'cyc-yearly',
    notes: T.sampleEv4Note,
    tone: 'bell',
    enabled: true,
  },
  {
    id: 'ev-2',
    title: T.sampleEv2Title,
    date: '2026-12-28',
    time: '18:00',
    recurrence: 'monthly',
    cycleId: 'cyc-monthly',
    notes: T.sampleEv2Note,
    tone: 'rainy_day',
    enabled: true,
  },
  {
    id: 'ev-3',
    title: T.sampleEv3Title,
    date: '2026-12-31',
    time: '10:00',
    recurrence: 'yearly',
    cycleId: 'cyc-yearly',
    notes: T.sampleEv3Note,
    tone: 'sunrise',
    enabled: true,
  },
];

// Shared lightweight UI sound effects (native TimePicker scroll tick + soft day circle tap)
let uiAudioCtx: AudioContext | null = null;
function getUiAudioCtx(): AudioContext | null {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!uiAudioCtx || uiAudioCtx.state === 'closed') uiAudioCtx = new Ctx();
  if (uiAudioCtx.state === 'suspended') uiAudioCtx.resume().catch(() => {});
  return uiAudioCtx;
}

function playWheelTick() {
  try {
    const ctx = getUiAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.016);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.02);
  } catch { /* ignore */ }
}

function playDayTap() {
  try {
    const ctx = getUiAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.024);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  } catch { /* ignore */ }
}

async function playToneOrCustomAudio(
  toneId: string,
  toneLabel: string,
  customTones: CustomAudioTone[],
  toneManifest: Record<string, string>,
  maxPlays?: number
): Promise<() => void> {
  if (toneId === 'silent') return () => {};

  // 1. Custom uploaded audio from IndexedDB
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

  // 2. Native Android RingtoneManager bridge (plays the EXACT 100% real system alarm file on the user's phone!)
  const bridge = getNativeBridge();
  if (bridge?.play) {
    const query = toneId === 'default' ? 'default' : toneLabel;
    try {
      const ok = bridge.play(query, maxPlays ?? 0);
      if (ok) {
        return () => {
          try { bridge.stop?.(); } catch { /* ignore */ }
        };
      }
    } catch { /* fall through to bundled real audio files */ }
  }

  // 3. Bundled real audio files in public/tones/ (downloaded official Infinix/Tecno/Android .ogg/.mp3)
  const manifestKey = toneId === 'default' ? 'rise_slowly' : toneId;
  const audioFile = toneManifest[manifestKey];
  if (audioFile) {
    const audio = new Audio(`./tones/${audioFile}`);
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
        }
      };
    }
    try {
      await audio.play();
      return () => {
        stopped = true;
        audio.onended = null;
        audio.pause();
      };
    } catch { /* fall through */ }
  }

  // 4. Last-resort minimal fallback
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let autoStop: ReturnType<typeof setTimeout> | null = null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  let count = 0;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearInterval(timer);
    if (autoStop) clearTimeout(autoStop);
    ctx.close().catch(() => {});
  };
  const burst = () => {
    if (stopped) return;
    count += 1;
    const now = ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.2);
      gain.gain.setValueAtTime(0.001, now + i * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.2 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.2 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.2);
      osc.stop(now + i * 0.2 + 0.35);
    });
    if (maxPlays && count >= maxPlays) {
      if (timer) clearInterval(timer);
      autoStop = setTimeout(cleanup, 1400);
    }
  };
  burst();
  if (!maxPlays || maxPlays > 1) timer = setInterval(burst, 1400);
  return cleanup;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return ((isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m)) % (24 * 60);
}

function addMinutesToTime(hhmm: string, addMin: number): string {
  const total = ((timeToMinutes(hhmm) + addMin) % (24 * 60) + (24 * 60)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function computeEndTime(start: string, intervalMin: number, count: number): string {
  return addMinutesToTime(start, Math.max(0, count - 1) * Math.max(1, intervalMin));
}

function computeCountFromEnd(start: string, end: string, intervalMin: number): number {
  let diff = timeToMinutes(end) - timeToMinutes(start);
  if (diff < 0) diff += 24 * 60;
  return Math.max(2, Math.min(24, Math.floor(diff / Math.max(1, intervalMin)) + 1));
}

function formatSuccinctSubtitle(days: number[], label?: string): string {
  let d: string = T.once;
  if (days.length === 7) d = T.everyDay;
  else if (days.length === 5 && [0, 1, 2, 3, 4].every((x) => days.includes(x))) d = T.weekdays;
  else if (days.length === 2 && days.includes(5) && days.includes(6)) d = T.weekend;
  else if (days.length > 0) d = days.map((i) => DAY_SHORT[i]).join(', ');
  return label?.trim() ? `${d} · ${label.trim()}` : d;
}

function formatRepeatLabel(days: number[]): string {
  if (days.length === 0) return T.once;
  if (days.length === 7) return T.everyDay;
  if (days.length === 5 && [0, 1, 2, 3, 4].every((x) => days.includes(x))) return T.weekdays;
  if (days.length === 2 && days.includes(5) && days.includes(6)) return T.weekend;
  return days.map((i) => DAY_SHORT[i]).join(', ');
}

function formatRecurrenceLabel(r: EventRecurrence): string {
  if (r === 'monthly') return T.monthly;
  if (r === 'yearly') return T.yearly;
  return T.once;
}

function getNextEventMeta(ev: EventAlarm, refNow: Date): {
  nextDate: Date;
  dayNum: number;
  monthShort: string;
  monthHeader: string;
  imminentLabel: string | null;
} {
  const parts = ev.date.split('-').map(Number);
  const ey = parts[0] || refNow.getFullYear();
  const em = (parts[1] || (refNow.getMonth() + 1)) - 1;
  const ed = parts[2] || refNow.getDate();
  const [hh, mm] = (ev.time || '09:00').split(':').map(Number);
  const todayStart = new Date(refNow.getFullYear(), refNow.getMonth(), refNow.getDate());

  let next = new Date(ey, em, ed, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm);
  if (ev.recurrence === 'monthly') {
    const c0 = new Date(refNow.getFullYear(), refNow.getMonth(), ed, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm);
    const c0Day = new Date(c0.getFullYear(), c0.getMonth(), c0.getDate());
    next = c0Day >= todayStart ? c0 : new Date(refNow.getFullYear(), refNow.getMonth() + 1, ed, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm);
  } else if (ev.recurrence === 'yearly') {
    const c0 = new Date(refNow.getFullYear(), em, ed, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm);
    const c0Day = new Date(c0.getFullYear(), c0.getMonth(), c0.getDate());
    next = c0Day >= todayStart ? c0 : new Date(refNow.getFullYear() + 1, em, ed, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm);
  }

  const nextStart = new Date(next.getFullYear(), next.getMonth(), next.getDate());
  const diffDays = Math.round((nextStart.getTime() - todayStart.getTime()) / 86400000);
  const imminentLabel = diffDays === 0 ? T.today : diffDays === 1 ? T.tomorrow : null;
  const mIdx = next.getMonth();
  return {
    nextDate: next,
    dayNum: next.getDate(),
    monthShort: MONTH_SHORT[mIdx] || MONTH_SHORT[11],
    monthHeader: MONTH_FULL[mIdx] || MONTH_FULL[11],
    imminentLabel,
  };
}

function formatEventDate(dateStr: string, recurrence: EventRecurrence): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = parseInt(parts[2], 10);
  const month = parseInt(parts[1], 10);
  const mLabel = MONTH_DATE[Math.max(0, Math.min(11, month - 1))];
  if (recurrence === 'monthly') return T.everyDayOfMonth(day);
  if (recurrence === 'yearly') return T.everyYearDate(day, mLabel);
  return `${day} ${mLabel} ${parts[0]}`;
}

/* Native-style 5-row vertical wheel column with subtle scroll tick sound in both directions */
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

  const stepTo = (next: number) => {
    const w = wrap(next);
    if (w !== value) {
      playWheelTick();
      onChange(w);
    }
  };

  return (
    <div
      className="flex flex-col items-center select-none w-24 py-2 touch-none"
      onWheel={(e) => {
        e.preventDefault();
        stepTo(value + (e.deltaY > 0 ? 1 : -1));
      }}
      onTouchStart={(e) => {
        touchStartY.current = e.touches[0].clientY;
      }}
      onTouchMove={(e) => {
        if (touchStartY.current === null) return;
        const dy = e.touches[0].clientY - touchStartY.current;
        if (Math.abs(dy) >= 24) {
          stepTo(value + (dy < 0 ? 1 : -1));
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
            onClick={() => stepTo(num)}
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
  const [toneManifest, setToneManifest] = useState<Record<string, string>>({});
  const [deviceTones, setDeviceTones] = useState<{ id: string; label: string }[]>(DEFAULT_DEVICE_TONES);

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

  // Sound picker full-screen view
  const [soundPickerTarget, setSoundPickerTarget] = useState<'alarm' | 'group' | 'event' | null>(null);
  const previewStopRef = useRef<(() => void) | null>(null);

  // Create / Edit Individual Alarm full-screen (can also be launched from Group "Sélectionner"!)
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [alarmOpenedFromGroup, setAlarmOpenedFromGroup] = useState(false);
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
  const [grpDraftAlarms, setGrpDraftAlarms] = useState<AlarmItem[]>([]);
  const [grpStart, setGrpStart] = useState('06:30');
  const [grpInterval, setGrpInterval] = useState(15);
  const [grpCount, setGrpCount] = useState(4);
  const [grpEnd, setGrpEnd] = useState('07:15');
  const [grpDays, setGrpDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [grpIntervalSheetOpen, setGrpIntervalSheetOpen] = useState(false);

  // Create / Edit Event Alarm full-screen + Note preview card
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [notePreviewEvent, setNotePreviewEvent] = useState<EventAlarm | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evSlots, setEvSlots] = useState<EventDateSlot[]>([{ date: new Date().toISOString().slice(0, 10), time: '09:00' }]);
  const [evRecurrence, setEvRecurrence] = useState<EventRecurrence>('once');
  const [evCycleId, setEvCycleId] = useState<string>('');
  const [evNotes, setEvNotes] = useState('');
  const [evTone, setEvTone] = useState<string>('default');
  const [evOccurrenceSheetOpen, setEvOccurrenceSheetOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    initTelemetry('reava-alarm', '1.7');

    // Load bundled real audio manifest
    fetch('./tones/manifest.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((m) => {
        if (m && typeof m === 'object') setToneManifest(m as Record<string, string>);
      })
      .catch(() => {});

    // Merge real native Android alarm list if running inside REava-Alarme.apk
    const bridge = getNativeBridge();
    if (bridge?.listAlarms) {
      try {
        const parsed = JSON.parse(bridge.listAlarms()) as { title: string }[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>(['silent', 'default']);
          const nativeList: { id: string; label: string }[] = [
            { id: 'silent', label: T.silent },
            { id: 'default', label: T.defaultTone },
          ];
          parsed.forEach((item) => {
            const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
            if (slug && !seen.has(slug)) {
              seen.add(slug);
              nativeList.push({ id: slug, label: item.title });
            }
          });
          setDeviceTones(nativeList);
        }
      } catch { /* keep default list */ }
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ alarms, groups, cycles, events, customTones }));
    } catch { /* ignore */ }
  }, [alarms, groups, cycles, events, customTones]);

  const getToneLabel = (toneId: string): string => {
    const custom = customTones.find((c) => c.id === toneId);
    if (custom) return custom.name;
    return deviceTones.find((t) => t.id === toneId)?.label || DEFAULT_DEVICE_TONES.find((t) => t.id === toneId)?.label || T.defaultTone;
  };

  const closeSoundPicker = () => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    setSoundPickerTarget(null);
  };

  const handleSelectSound = async (toneId: string) => {
    previewStopRef.current?.();
    previewStopRef.current = null;

    if (soundPickerTarget === 'alarm') setFormTone(toneId);
    else if (soundPickerTarget === 'group') setGrpTone(toneId);
    else if (soundPickerTarget === 'event') setEvTone(toneId);

    if (toneId !== 'silent') {
      previewStopRef.current = await playToneOrCustomAudio(toneId, getToneLabel(toneId), customTones, toneManifest, 2);
    }
  };

  // Sync upcoming alarms + events to native Android AlarmManager (works even when screen is locked!)
  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge?.scheduleAlarm || !bridge?.cancelAllAlarms) return;
    try {
      bridge.cancelAllAlarms();
      const nowDate = new Date();
      let code = 1001;

      // Schedule next occurrence for each enabled daily alarm
      alarms.forEach((a) => {
        if (!a.enabled) return;
        const [hh, mm] = a.time.split(':').map(Number);
        if (isNaN(hh) || isNaN(mm)) return;
        for (let addDay = 0; addDay <= 7; addDay++) {
          const cand = new Date(nowDate);
          cand.setDate(nowDate.getDate() + addDay);
          cand.setHours(hh, mm, 0, 0);
          if (cand.getTime() <= nowDate.getTime() + 1000) continue;
          const dayIdx = (cand.getDay() + 6) % 7;
          if (a.days.length === 0 || a.days.includes(dayIdx)) {
            bridge.scheduleAlarm?.(code++, cand.getTime(), a.label || T.alarmFallbackTitle, getToneLabel(a.tone), a.vibrate !== false, a.snoozeMin || 10, '');
            break;
          }
        }
      });

      // Schedule next occurrence for each enabled event alarm
      events.forEach((ev) => {
        if (!ev.enabled) return;
        const slots: EventDateSlot[] = [{ date: ev.date, time: ev.time }, ...(ev.extraSlots || [])];
        slots.forEach((slot) => {
          const [ey, em, ed] = slot.date.split('-').map(Number);
          const [hh, mm] = slot.time.split(':').map(Number);
          if (isNaN(ey) || isNaN(em) || isNaN(ed) || isNaN(hh) || isNaN(mm)) return;
          let target: Date | null = null;
          if (ev.recurrence === 'once') {
            const d = new Date(ey, em - 1, ed, hh, mm, 0, 0);
            if (d.getTime() > nowDate.getTime() + 1000) target = d;
          } else if (ev.recurrence === 'monthly') {
            const d0 = new Date(nowDate.getFullYear(), nowDate.getMonth(), ed, hh, mm, 0, 0);
            target = d0.getTime() > nowDate.getTime() + 1000 ? d0 : new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, ed, hh, mm, 0, 0);
          } else if (ev.recurrence === 'yearly') {
            const d0 = new Date(nowDate.getFullYear(), em - 1, ed, hh, mm, 0, 0);
            target = d0.getTime() > nowDate.getTime() + 1000 ? d0 : new Date(nowDate.getFullYear() + 1, em - 1, ed, hh, mm, 0, 0);
          }
          if (target) {
            bridge.scheduleAlarm?.(code++, target.getTime(), ev.title, getToneLabel(ev.tone), true, 10, ev.notes || '');
          }
        });
      });
    } catch { /* ignore */ }
  }, [alarms, events, deviceTones, customTones]);

  // Live trigger check (500ms interval, NEVER depends on getSeconds() === 0 so alarms NEVER skip!)
  useEffect(() => {
    const checkNow = () => {
      const d = new Date();
      setNow(d);
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const dayIdx = (d.getDay() + 6) % 7;
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const key = `${ymd}-${hhmm}`;

      if (lastTriggeredRef.current !== key) {
        const matchAlarm = alarms.find((a) => a.enabled && a.time === hhmm && (a.days.length === 0 || a.days.includes(dayIdx)));
        if (matchAlarm) {
          lastTriggeredRef.current = key;
          void triggerRing({
            time: matchAlarm.time,
            title: matchAlarm.label || T.alarmFallbackTitle,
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
          if (!ev.enabled) return false;
          const allSlots: EventDateSlot[] = [{ date: ev.date, time: ev.time }, ...(ev.extraSlots || [])];
          return allSlots.some((slot) => {
            if (slot.time !== hhmm) return false;
            const [, em, ed] = slot.date.split('-').map(Number);
            if (ev.recurrence === 'once') return slot.date === ymd;
            if (ev.recurrence === 'monthly') return ed === d.getDate();
            if (ev.recurrence === 'yearly') return ed === d.getDate() && em === d.getMonth() + 1;
            return false;
          });
        });
        if (matchEv) {
          lastTriggeredRef.current = key;
          void triggerRing({ time: hhmm, title: matchEv.title, notes: matchEv.notes, tone: matchEv.tone, snoozeMin: 10, vibrate: true });
        }
      }
    };
    const id = setInterval(checkNow, 500);
    return () => clearInterval(id);
  }, [alarms, events, customTones, toneManifest, deviceTones]);

  const triggerRing = async (payload: { time: string; title: string; notes?: string; tone: string; snoozeMin: number; vibrate?: boolean }) => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    stopToneRef.current?.();
    setRinging(payload);
    const bridge = getNativeBridge();
    try {
      bridge?.showRingingNotification?.(payload.time, payload.title, payload.snoozeMin, payload.notes || '');
    } catch { /* ignore */ }
    // Avoid playing double audio if native AlarmReceiver is already ringing on Android
    const alreadyNative = bridge?.isNativeRinging?.() === true;
    if (!alreadyNative) {
      stopToneRef.current = await playToneOrCustomAudio(payload.tone, getToneLabel(payload.tone), customTones, toneManifest);
      if (payload.vibrate !== false) {
        navigator.vibrate?.([300, 150, 300, 150, 300]);
      }
    }
  };

  const stopRing = () => {
    stopToneRef.current?.();
    stopToneRef.current = null;
    try {
      const bridge = getNativeBridge();
      bridge?.stop?.();
      bridge?.dismissRingingNotification?.();
    } catch { /* ignore */ }
    setRinging(null);
  };

  // Expose native Android back-button & notification-stop hooks on window
  const backHandlerRef = useRef<() => boolean>(() => false);
  backHandlerRef.current = () => {
    if (ringing) return true;
    if (soundPickerTarget) {
      closeSoundPicker();
      return true;
    }
    if (subSheet) {
      setSubSheet(null);
      return true;
    }
    if (alarmModalOpen) {
      setAlarmModalOpen(false);
      setAlarmOpenedFromGroup(false);
      return true;
    }
    if (grpIntervalSheetOpen) {
      setGrpIntervalSheetOpen(false);
      return true;
    }
    if (groupModalOpen) {
      setGroupModalOpen(false);
      return true;
    }
    if (evOccurrenceSheetOpen) {
      setEvOccurrenceSheetOpen(false);
      return true;
    }
    if (eventModalOpen) {
      setEventModalOpen(false);
      return true;
    }
    if (notePreviewEvent) {
      setNotePreviewEvent(null);
      return true;
    }
    if (tab !== 'alarms') {
      setTab('alarms');
      return true;
    }
    return false;
  };

  useEffect(() => {
    const w = window as unknown as {
      __reavaHandleBack?: () => boolean;
      __reavaSyncStop?: () => void;
    };
    w.__reavaHandleBack = () => backHandlerRef.current();
    w.__reavaSyncStop = () => {
      stopToneRef.current?.();
      stopToneRef.current = null;
      setRinging(null);
    };
    return () => {
      delete w.__reavaHandleBack;
      delete w.__reavaSyncStop;
    };
  }, []);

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
    previewStopRef.current = await playToneOrCustomAudio(id, cleanName, nextList, toneManifest, 2);
  };

  // Alarm CRUD
  const openNewAlarm = (fromGroup = false) => {
    setAlarmOpenedFromGroup(fromGroup);
    setEditingAlarmId(null);
    setFormHour(7);
    setFormMin(0);
    setFormLabel('');
    setFormDays([]);
    setFormTone(fromGroup ? grpTone : 'default');
    setFormSnooze(10);
    setFormVibrate(true);
    setFormDeleteAfter(false);
    setSubSheet(null);
    setAlarmModalOpen(true);
  };

  const openEditAlarm = (a: AlarmItem, fromGroup = false) => {
    const [h, m] = a.time.split(':').map(Number);
    setAlarmOpenedFromGroup(fromGroup);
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
    if (alarmOpenedFromGroup) {
      if (editingAlarmId) {
        setGrpDraftAlarms((prev) =>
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
        const newDraft: AlarmItem = {
          id: `ga-${Date.now()}`,
          time: formTime,
          label: formLabel.trim(),
          days: formDays,
          enabled: true,
          tone: formTone,
          snoozeMin: formSnooze,
          vibrate: formVibrate,
          deleteAfterRing: formDeleteAfter,
          groupIds: editingGroupId ? [editingGroupId] : [],
        };
        setGrpDraftAlarms((prev) => [...prev, newDraft].sort((a, b) => a.time.localeCompare(b.time)));
      }
      setAlarmModalOpen(false);
      setAlarmOpenedFromGroup(false);
      return;
    }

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
      const newId = `a-${Date.now()}`;
      setAlarms((prev) =>
        [
          ...prev,
          {
            id: newId,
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
      trackEvent('reava-alarm', '1.7', 'alarm_created');
    }
    setAlarmModalOpen(false);
    setAlarmOpenedFromGroup(false);
  };

  // Group CRUD
  const makeFreshGroupExamples = (tone: string): AlarmItem[] => {
    const ts = Date.now();
    return [
      { id: `ex-${ts}-1`, time: '07:00', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone, snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: [] },
      { id: `ex-${ts}-2`, time: '07:30', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone, snoozeMin: 10, vibrate: true, deleteAfterRing: false, groupIds: [] },
    ];
  };

  const openNewGroup = () => {
    setEditingGroupId(null);
    setGrpMode('select');
    setGrpName('');
    setGrpTone('default');
    setGrpDraftAlarms(makeFreshGroupExamples('default'));
    setGrpStart('06:30');
    setGrpInterval(15);
    setGrpCount(4);
    setGrpEnd(computeEndTime('06:30', 15, 4));
    setGrpDays([0, 1, 2, 3, 4]);
    setGrpIntervalSheetOpen(false);
    setGroupModalOpen(true);
  };

  const openEditGroup = (g: AlarmGroup) => {
    setEditingGroupId(g.id);
    setGrpMode('select');
    setGrpName(g.name);
    setGrpTone(g.tone || 'default');
    const existingGrpAlarms = alarms.filter((a) => a.groupIds.includes(g.id));
    setGrpDraftAlarms(
      existingGrpAlarms.length > 0
        ? existingGrpAlarms.map((a) => ({ ...a }))
        : makeFreshGroupExamples(g.tone || 'default')
    );
    setGrpStart('06:30');
    setGrpInterval(15);
    setGrpCount(4);
    setGrpEnd(computeEndTime('06:30', 15, 4));
    setGrpDays([0, 1, 2, 3, 4]);
    setGrpIntervalSheetOpen(false);
    setGroupModalOpen(true);
  };

  const handleGrpStartChange = (nextStart: string) => {
    setGrpStart(nextStart);
    setGrpEnd(computeEndTime(nextStart, grpInterval, grpCount));
  };

  const handleGrpIntervalChange = (nextInterval: number) => {
    setGrpInterval(nextInterval);
    setGrpEnd(computeEndTime(grpStart, nextInterval, grpCount));
  };

  const handleGrpCountChange = (nextCount: number) => {
    const safe = Math.max(2, Math.min(24, nextCount || 2));
    setGrpCount(safe);
    setGrpEnd(computeEndTime(grpStart, grpInterval, safe));
  };

  const handleGrpEndChange = (nextEnd: string) => {
    setGrpEnd(nextEnd);
    setGrpCount(computeCountFromEnd(grpStart, nextEnd, grpInterval));
  };

  const saveGroup = () => {
    const id = editingGroupId || `grp-${Date.now()}`;
    const existing = groups.find((g) => g.id === id);
    const enabled = existing ? existing.enabled : true;
    const updatedGroup: AlarmGroup = { id, name: grpName.trim() || T.groupDefaultName, tone: grpTone, enabled };

    setGroups((prev) => (editingGroupId ? prev.map((g) => (g.id === id ? updatedGroup : g)) : [updatedGroup, ...prev]));
    if (!editingGroupId) trackEvent('reava-alarm', '1.7', 'group_created', { mode: grpMode });

    if (grpMode === 'select') {
      const draftIds = new Set(grpDraftAlarms.map((d) => d.id));
      setAlarms((prev) => {
        // Keep alarms not exclusively belonging to this group, detach removed ones
        const kept = prev
          .filter((a) => !(a.groupIds.includes(id) && !draftIds.has(a.id)))
          .map((a) => {
            const match = grpDraftAlarms.find((d) => d.id === a.id);
            if (!match) return a;
            const nextGroups = a.groupIds.includes(id) ? a.groupIds : [...a.groupIds, id];
            return { ...match, groupIds: nextGroups, enabled: match.enabled };
          });
        const existingIds = new Set(kept.map((a) => a.id));
        const newlyAdded = grpDraftAlarms
          .filter((d) => !existingIds.has(d.id))
          .map((d) => ({ ...d, groupIds: [id], enabled: d.enabled }));
        return [...kept, ...newlyAdded].sort((a, b) => a.time.localeCompare(b.time));
      });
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
    setEvSlots([{ date: new Date().toISOString().slice(0, 10), time: '09:00' }]);
    setEvRecurrence('once');
    setEvCycleId('');
    setEvNotes('');
    setEvTone('default');
    setEvOccurrenceSheetOpen(false);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: EventAlarm) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvSlots([{ date: ev.date, time: ev.time }, ...(ev.extraSlots || [])]);
    setEvRecurrence(ev.recurrence);
    setEvCycleId(ev.cycleId || '');
    setEvNotes(ev.notes);
    setEvTone(ev.tone || 'default');
    setEvOccurrenceSheetOpen(false);
    setEventModalOpen(true);
  };

  const saveEvent = () => {
    const primary = evSlots[0] || { date: new Date().toISOString().slice(0, 10), time: '09:00' };
    const extraSlots = evSlots.slice(1);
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
            ? {
                ...ev,
                title: evTitle.trim() || T.eventDefaultTitle,
                date: primary.date,
                time: primary.time,
                extraSlots: extraSlots.length > 0 ? extraSlots : undefined,
                recurrence: evRecurrence,
                cycleId: resolvedCycle,
                notes: evNotes.trim(),
                tone: evTone,
              }
            : ev
        )
      );
    } else {
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          title: evTitle.trim() || T.eventDefaultTitle,
          date: primary.date,
          time: primary.time,
          extraSlots: extraSlots.length > 0 ? extraSlots : undefined,
          recurrence: evRecurrence,
          cycleId: resolvedCycle,
          notes: evNotes.trim(),
          tone: evTone,
          enabled: true,
        },
        ...prev,
      ]);
    }
    if (!editingEventId) trackEvent('reava-alarm', '1.7', 'event_created', { recurrence: evRecurrence });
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

  // Silky native-grade elastic overscroll (rubber-band spring at top & bottom of main list)
  const mainRef = useRef<HTMLElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [pullOffset, setPullOffset] = useState(0);
  const [isReleasing, setIsReleasing] = useState(false);

  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartYRef.current = e.touches[0].clientY;
    setIsReleasing(false);
  };

  const handleMainTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const el = mainRef.current;
    if (!el || touchStartYRef.current === null) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    const atTop = el.scrollTop <= 1;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    if ((atTop && dy > 0) || (atBottom && dy < 0)) {
      const damped = Math.sign(dy) * Math.min(68, (Math.abs(dy) * 0.44) / (1 + Math.abs(dy) / 240));
      setPullOffset(damped);
    } else if (pullOffset !== 0) {
      setPullOffset(0);
    }
  };

  const handleMainTouchEnd = () => {
    touchStartYRef.current = null;
    if (pullOffset !== 0) {
      setIsReleasing(true);
      setPullOffset(0);
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center bg-white sm:bg-[#f2f2f2]">
      <div className="w-full h-full sm:max-w-[418px] sm:max-h-[835px] sm:rounded-[26px] sm:border sm:border-neutral-200 bg-white text-[#1a1a1a] flex flex-col overflow-hidden sm:shadow-xl relative text-[97%]">
        {/* Ultra-clean REava Header (+ moved to thumb-friendly white floating circle at bottom-right) */}
        <header className="px-5 pt-3.5 pb-2.5 bg-white border-b border-neutral-100 flex items-center justify-between shrink-0">
          <ReavaLogo size={24} subtitle={T.appSubtitle} />
        </header>

        {/* Main Content with silky elastic overscroll */}
        <main
          ref={mainRef}
          onTouchStart={handleMainTouchStart}
          onTouchMove={handleMainTouchMove}
          onTouchEnd={handleMainTouchEnd}
          onTouchCancel={handleMainTouchEnd}
          className={`flex-1 overflow-y-auto px-5 bg-white ${tab === 'groups' ? 'pb-48' : 'pb-32'}`}
        >
          <div
            style={{
              transform: `translateY(${pullOffset}px)`,
              transition: isReleasing ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
              willChange: 'transform',
            }}
          >
          {tab === 'alarms' && (
            <div className="divide-y divide-neutral-100">
              {alarms.map((a) => (
                <div
                  key={a.id}
                  onClick={() => openEditAlarm(a, false)}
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
                    className="py-4 space-y-2.5 cursor-pointer active:bg-neutral-50 transition"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className={`text-[17px] font-medium truncate ${grp.enabled ? 'text-[#1a1a1a]' : 'text-[#8e8e93]'}`}>
                          {grp.name}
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
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {grpAlarms.map((ga) => (
                          <button
                            key={ga.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditAlarm(ga, false);
                            }}
                            className={`px-2.5 py-0.5 rounded-md text-[12px] reava-tabular border ${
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

          {tab === 'events' && (() => {
            const enriched = events
              .map((ev) => ({ ev, meta: getNextEventMeta(ev, now) }))
              .sort((a, b) => a.meta.nextDate.getTime() - b.meta.nextDate.getTime());

            const groupedByMonth: { month: string; items: typeof enriched }[] = [];
            enriched.forEach((entry) => {
              const last = groupedByMonth[groupedByMonth.length - 1];
              if (last && last.month === entry.meta.monthHeader) {
                last.items.push(entry);
              } else {
                groupedByMonth.push({ month: entry.meta.monthHeader, items: [entry] });
              }
            });

            return (
              <div className="space-y-5 pt-3">
                {/* Compact 1-row serif CYCLES pills (always bold & dark) */}
                <div className="space-y-2 pb-3 border-b border-neutral-100">
                  <div className="text-[11.5px] font-serif font-bold uppercase tracking-[0.12em] text-[#525252]">
                    {T.cycles}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {cycles.map((cyc) => (
                      <div
                        key={cyc.id}
                        className="px-3.5 py-2.5 rounded-full border border-neutral-200 bg-[#fafafa] flex items-center justify-between gap-2"
                      >
                        <span className="text-[14.5px] font-serif font-bold text-[#1a1a1a] truncate">
                          {cyc.recurrence === 'monthly' ? T.cycleMonthlyShort : T.cycleYearlyShort}
                        </span>
                        <button
                          onClick={() => toggleCycle(cyc.id)}
                          aria-label={T.toggle}
                          className={`shrink-0 w-[40px] h-[23px] rounded-full p-[2.5px] transition flex items-center ${
                            cyc.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                          }`}
                        >
                          <span className="w-[18px] h-[18px] rounded-full bg-white shadow-sm" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Synthesized Events grouped by month: calm neutral date tile + 2 crisp lines + tap tile/note to preview note */}
                <div className="space-y-5">
                  {groupedByMonth.map((sec) => (
                    <div key={sec.month} className="space-y-1">
                      <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#9e9e9e] pb-1">
                        {sec.month}
                      </div>
                      <div className="divide-y divide-neutral-100">
                        {sec.items.map(({ ev, meta }) => (
                          <div
                            key={ev.id}
                            onClick={() => openEditEvent(ev)}
                            className="py-3.5 flex items-center justify-between gap-3 cursor-pointer active:bg-neutral-50 transition"
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              {/* Calm neutral calendar date tile (tap to preview note card!) */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setNotePreviewEvent(ev);
                                }}
                                aria-label="Voir les détails et la note"
                                className="w-[48px] h-[48px] rounded-[13px] bg-[#f3f4f3] hover:bg-[#eaeeec] shrink-0 flex flex-col items-center justify-center transition"
                              >
                                <span className={`text-[19px] font-semibold leading-none reava-tabular ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                                  {meta.dayNum}
                                </span>
                                <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#7a7a7a] mt-1">
                                  {meta.monthShort}
                                </span>
                              </button>

                              {/* 2 crisp lines */}
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`text-[15.5px] font-medium leading-snug truncate ${ev.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                                    {ev.title}
                                  </span>
                                  {meta.imminentLabel && (
                                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#eefaf2] text-[#15803d] text-[10.5px] font-semibold">
                                      {meta.imminentLabel}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[12.5px] text-[#8e8e93] reava-tabular">
                                  <span>{ev.time} · {formatRecurrenceLabel(ev.recurrence)}</span>
                                  {ev.notes && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setNotePreviewEvent(ev);
                                      }}
                                      aria-label="Lire la note"
                                      className="p-0.5 text-[#9e9e9e] hover:text-[#1db954] transition"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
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
                  ))}
                </div>
              </div>
            );
          })()}
          </div>
        </main>

        {/* Pure-white circular floating "+" button at bottom-right (all 3 tabs, thumb zone, calm without extra green) */}
        <button
          type="button"
          onClick={() => (tab === 'alarms' ? openNewAlarm(false) : tab === 'groups' ? openNewGroup() : openNewEvent())}
          aria-label="Ajouter"
          className="absolute right-5 bottom-[74px] z-20 w-[52px] h-[52px] rounded-full bg-white border border-neutral-200/90 text-[#1a1a1a] shadow-[0_8px_24px_rgba(0,0,0,0.12)] flex items-center justify-center active:scale-95 transition"
        >
          <Plus className="w-6 h-6 stroke-[1.9]" />
        </button>

        {/* Centered Note Preview Card (opens on single tap on date tile e.g. 5 DÉC or note icon) */}
        {notePreviewEvent && (
          <div
            className="absolute inset-0 z-40 bg-black/30 flex items-center justify-center p-6"
            onClick={() => setNotePreviewEvent(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[330px] rounded-[26px] bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#9e9e9e]">
                    {formatEventDate(notePreviewEvent.date, notePreviewEvent.recurrence)} · {notePreviewEvent.time}
                  </div>
                  <h3 className="text-[18px] font-semibold text-[#1a1a1a] mt-1">
                    {notePreviewEvent.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNotePreviewEvent(null)}
                  aria-label="Fermer"
                  className="p-1 text-[#9e9e9e] hover:text-[#1a1a1a]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#f7f8f7] p-4 text-[13.5px] text-[#3a3a3a] leading-relaxed min-h-[72px]">
                {notePreviewEvent.notes?.trim()
                  ? notePreviewEvent.notes
                  : T.noNoteSaved}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = notePreviewEvent;
                    setNotePreviewEvent(null);
                    openEditEvent(target);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-100 text-[#1a1a1a] text-[13.5px] font-medium"
                >
                  {T.edit}
                </button>
                <button
                  type="button"
                  onClick={() => setNotePreviewEvent(null)}
                  className="flex-1 py-2.5 rounded-xl bg-[#1a1a1a] text-white text-[13.5px] font-medium"
                >
                  {T.close}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Soft Neutral 3-Tab Bottom Bar */}
        <nav className="absolute bottom-0 left-0 right-0 bg-[#f7f7f7] border-t border-neutral-200/80 px-4 py-1.5 pb-safe flex items-center justify-around">
          <button
            onClick={() => setTab('alarms')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'alarms' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <AlarmClock className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">{T.tabAlarms}</span>
          </button>
          <button
            onClick={() => setTab('groups')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'groups' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <Layers className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">{T.tabGroups}</span>
          </button>
          <button
            onClick={() => setTab('events')}
            className={`flex flex-col items-center justify-center min-w-[76px] min-h-[44px] transition ${
              tab === 'events' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <Calendar className="w-[19px] h-[19px]" />
            <span className="text-[10.5px] font-medium mt-0.5">{T.tabEvents}</span>
          </button>
        </nav>

        {/* FULL-SCREEN 2: Native Edit Group (z-30 so Alarm Editor can open above it at z-35!) */}
        {groupModalOpen && (
          <div className="absolute inset-0 z-30 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0 bg-white">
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
                  {editingGroupId ? T.editGroup : T.newGroup}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveGroup}
                aria-label={T.save}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            {/* 1.5–2 cm breathing space at top (pt-14) + generous bottom padding so Jours never clip */}
            <div className="flex-1 overflow-y-auto px-5 pt-14 pb-20 space-y-5">
              <input
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder={T.groupNamePlaceholder}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-[15px] outline-none"
              />

              <button
                type="button"
                onClick={() => setSoundPickerTarget('group')}
                className="w-full py-3.5 flex items-center justify-between text-left"
              >
                <span className="text-[16px] text-[#1a1a1a]">{T.groupRingtone}</span>
                <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[50%]">
                  <span className="truncate">{getToneLabel(grpTone)}</span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 text-xs font-medium">
                <button type="button" onClick={() => setGrpMode('select')} className={`py-2 rounded-lg transition ${grpMode === 'select' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  {T.modeSelect}
                </button>
                <button type="button" onClick={() => setGrpMode('interval')} className={`py-2 rounded-lg transition ${grpMode === 'interval' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}>
                  {T.modeInterval}
                </button>
              </div>

              {grpMode === 'select' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#9e9e9e]">{T.groupTimes}</span>
                    <button
                      type="button"
                      onClick={() => openNewAlarm(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1db954] px-2.5 py-1.5 rounded-lg hover:bg-[#f4fbf6]"
                    >
                      <Plus className="w-3.5 h-3.5" /> {T.addAlarm}
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100">
                    {grpDraftAlarms.map((a) => (
                      <div
                        key={a.id}
                        onClick={() => openEditAlarm(a, true)}
                        className="w-full py-3.5 flex items-center justify-between gap-3 cursor-pointer active:bg-neutral-50 transition"
                      >
                        <div className="min-w-0">
                          <div className={`text-[28px] font-light leading-none tracking-tight reava-tabular ${a.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            {a.time}
                          </div>
                          <div className="text-[11.5px] text-[#a3a3a3] mt-1.5 truncate">
                            {formatSuccinctSubtitle(a.days, a.label)}
                          </div>
                        </div>

                        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() =>
                              setGrpDraftAlarms((prev) =>
                                prev.map((it) => (it.id === a.id ? { ...it, enabled: !it.enabled } : it))
                              )
                            }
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
                </div>
              ) : (
                <div className="space-y-6 pt-1">
                  {/* Heure de début */}
                  <div className="flex items-center justify-between py-1">
                    <span className="text-[16px] text-[#1a1a1a]">{T.startTime}</span>
                    <input
                      type="time"
                      value={grpStart}
                      onChange={(e) => handleGrpStartChange(e.target.value)}
                      className="px-3.5 py-2 rounded-xl bg-neutral-100 text-[15px] font-medium reava-tabular outline-none"
                    />
                  </div>

                  {/* Intervalle (native rounded minute picker sheet) */}
                  <button
                    type="button"
                    onClick={() => setGrpIntervalSheetOpen(true)}
                    className="w-full py-2 flex items-center justify-between text-left"
                  >
                    <span className="text-[16px] text-[#1a1a1a]">{T.interval}</span>
                    <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                      {grpInterval} {T.minutes}
                      <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                    </span>
                  </button>

                  {/* Nombre de fois <-> Heure de fin (calcul automatique bidirectionnel) */}
                  <div className="grid grid-cols-2 gap-4">
                    <label className="space-y-1.5">
                      <span className="text-[13px] text-[#8e8e93]">{T.count}</span>
                      <input
                        type="number"
                        min={2}
                        max={24}
                        value={grpCount}
                        onChange={(e) => handleGrpCountChange(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 text-[15px] font-medium reava-tabular outline-none"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[13px] text-[#8e8e93]">{T.endTime}</span>
                      <input
                        type="time"
                        value={grpEnd}
                        onChange={(e) => handleGrpEndChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 text-[15px] font-medium reava-tabular outline-none"
                      />
                    </label>
                  </div>

                  {/* Jours avec son léger */}
                  <div className="space-y-2.5 pt-1">
                    <span className="text-[13px] text-[#8e8e93]">{T.days}</span>
                    <div className="flex justify-between gap-1">
                      {DAY_LABELS.map((lbl, idx) => (
                        <button
                          type="button"
                          key={idx}
                          onClick={() => {
                            playDayTap();
                            setGrpDays((prev) => (prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]));
                          }}
                          className={`w-10 h-10 rounded-full text-xs font-medium transition ${grpDays.includes(idx) ? 'bg-[#1db954] text-white' : 'bg-neutral-100 text-neutral-500'}`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Diluted pale-red Delete footer strip at the very bottom */}
            {editingGroupId && (
              <button
                type="button"
                onClick={() => {
                  setGroups((prev) => prev.filter((g) => g.id !== editingGroupId));
                  setAlarms((prev) => prev.map((a) => ({ ...a, groupIds: a.groupIds.filter((gid) => gid !== editingGroupId) })));
                  setGroupModalOpen(false);
                }}
                className="w-full py-4 bg-[#fdf2f2] border-t border-[#f7e2e2] text-[#c76a6a] text-[15px] font-medium flex items-center justify-center gap-2 shrink-0 active:bg-[#fbe7e7] transition"
              >
                <Trash2 className="w-4 h-4" /> {T.delete}
              </button>
            )}

            {/* Rounded Interval Picker Sheet */}
            {grpIntervalSheetOpen && (
              <div className="absolute inset-0 z-40 bg-black/30 flex items-end justify-center p-4" onClick={() => setGrpIntervalSheetOpen(false)}>
                <div onClick={(e) => e.stopPropagation()} className="w-full rounded-[26px] bg-white overflow-hidden shadow-2xl">
                  <div className="px-6 pt-5 pb-2">
                    <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.interval}</h3>
                  </div>
                  <div className="px-6 max-h-[55vh] overflow-y-auto">
                    {[5, 10, 15, 20, 25, 30, 45, 60].map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => {
                          handleGrpIntervalChange(m);
                          setGrpIntervalSheetOpen(false);
                        }}
                        className="w-full py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[15.5px] text-[#1a1a1a]">{m} {T.minutes}</span>
                        <span className={`w-[21px] h-[21px] rounded-full ${grpInterval === m ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'}`} />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setGrpIntervalSheetOpen(false)}
                    className="w-full py-4 border-t border-neutral-100 text-center text-[15px] font-medium text-[#1a1a1a] active:bg-neutral-50"
                  >
                    {T.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* FULL-SCREEN 1: Native Edit Alarm (z-[45] so it ALWAYS opens cleanly above Group editor!) */}
        {alarmModalOpen && (
          <div className="absolute inset-0 z-[45] bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setAlarmModalOpen(false);
                    setAlarmOpenedFromGroup(false);
                  }}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
                >
                  <X className="w-5 h-5 stroke-[1.75]" />
                </button>
                <h2 className="text-[18px] font-medium text-[#1a1a1a]">
                  {editingAlarmId ? T.editAlarm : T.newAlarm}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveAlarm}
                aria-label={T.save}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-8">
              {/* Vertical Wheel Time Picker with tick sound */}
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
                  <span className="text-[16px] text-[#1a1a1a]">{T.repeat}</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                    {formatRepeatLabel(formDays)}
                    <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                  </span>
                </button>

                <div className="w-full py-4 flex items-center justify-between">
                  <span className="text-[16px] text-[#1a1a1a]">{T.deleteAfterRing}</span>
                  <button
                    type="button"
                    onClick={() => setFormDeleteAfter((v) => !v)}
                    aria-label={T.deleteAfterRing}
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
                  <span className="text-[16px] text-[#1a1a1a]">{T.ringtone}</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                    <span className="truncate">{getToneLabel(formTone)}</span>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubSheet('label')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">{T.label}</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                    <span className="truncate">{formLabel.trim() || T.none}</span>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubSheet('snooze')}
                  className="w-full py-4 flex items-center justify-between text-left active:bg-neutral-50 transition"
                >
                  <span className="text-[16px] text-[#1a1a1a]">{T.snooze}</span>
                  <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                    {formSnooze} {T.minutes}
                    <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                  </span>
                </button>

                <div className="w-full py-4 flex items-center justify-between">
                  <span className="text-[16px] text-[#1a1a1a]">{T.vibrateOnRing}</span>
                  <button
                    type="button"
                    onClick={() => setFormVibrate((v) => !v)}
                    aria-label={T.vibrateOnRing}
                    className={`w-[44px] h-[25px] rounded-full p-[3px] transition flex items-center ${
                      formVibrate ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                    }`}
                  >
                    <span className="w-[19px] h-[19px] rounded-full bg-white shadow-sm" />
                  </button>
                </div>
              </div>
            </div>

            {/* Diluted pale-red Delete footer strip at the very bottom */}
            {editingAlarmId && (
              <button
                type="button"
                onClick={() => {
                  if (alarmOpenedFromGroup) {
                    setGrpDraftAlarms((prev) => prev.filter((a) => a.id !== editingAlarmId));
                  } else {
                    setAlarms((prev) => prev.filter((a) => a.id !== editingAlarmId));
                  }
                  setAlarmModalOpen(false);
                  setAlarmOpenedFromGroup(false);
                }}
                className="w-full py-4 bg-[#fdf2f2] border-t border-[#f7e2e2] text-[#c76a6a] text-[15px] font-medium flex items-center justify-center gap-2 shrink-0 active:bg-[#fbe7e7] transition"
              >
                <Trash2 className="w-4 h-4" /> {T.delete}
              </button>
            )}

            {/* Rounded Bottom Sheets */}
            {subSheet && (
              <div className="absolute inset-0 z-40 bg-black/30 flex items-end justify-center p-4" onClick={() => setSubSheet(null)}>
                <div onClick={(e) => e.stopPropagation()} className="w-full rounded-[26px] bg-white overflow-hidden shadow-2xl">
                  {subSheet === 'repeat' && (
                    <div className="p-5 space-y-4">
                      <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.repeat}</h3>
                      <div className="flex justify-between gap-1">
                        {DAY_LABELS.map((lbl, idx) => (
                          <button
                            type="button"
                            key={idx}
                            onClick={() => {
                              playDayTap();
                              setFormDays((prev) => (prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]));
                            }}
                            className={`w-10 h-10 rounded-full text-xs font-medium ${formDays.includes(idx) ? 'bg-[#1db954] text-white' : 'bg-neutral-100 text-neutral-600'}`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {[
                          { label: T.once, val: [] as number[] },
                          { label: T.weekdays, val: [0, 1, 2, 3, 4] },
                          { label: T.everyDay, val: [0, 1, 2, 3, 4, 5, 6] },
                        ].map((p) => (
                          <button
                            type="button"
                            key={p.label}
                            onClick={() => {
                              playDayTap();
                              setFormDays(p.val);
                            }}
                            className="px-3 py-1.5 rounded-full bg-neutral-100 text-xs text-[#1a1a1a]"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => setSubSheet(null)} className="w-full py-3 rounded-2xl bg-[#1db954] text-white font-medium text-sm">
                        {T.ok}
                      </button>
                    </div>
                  )}
                  {subSheet === 'label' && (
                    <div className="p-5 space-y-4">
                      <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.label}</h3>
                      <input
                        autoFocus
                        value={formLabel}
                        onChange={(e) => setFormLabel(e.target.value)}
                        placeholder={T.labelPlaceholder}
                        className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-sm outline-none"
                      />
                      <button type="button" onClick={() => setSubSheet(null)} className="w-full py-3 rounded-2xl bg-[#1db954] text-white font-medium text-sm">
                        {T.ok}
                      </button>
                    </div>
                  )}
                  {subSheet === 'snooze' && (
                    <>
                      <div className="px-6 pt-5 pb-2">
                        <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.snooze}</h3>
                      </div>
                      <div className="px-6">
                        {[5, 10, 15, 20, 25, 30].map((m) => (
                          <button
                            type="button"
                            key={m}
                            onClick={() => {
                              setFormSnooze(m);
                              setSubSheet(null);
                            }}
                            className="w-full py-3.5 flex items-center justify-between text-left"
                          >
                            <span className="text-[15.5px] text-[#1a1a1a]">{m} {T.minutes}</span>
                            <span className={`w-[21px] h-[21px] rounded-full ${formSnooze === m ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'}`} />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubSheet(null)}
                        className="w-full py-4 border-t border-neutral-100 text-center text-[15px] font-medium text-[#1a1a1a] active:bg-neutral-50"
                      >
                        {T.cancel}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* FULL-SCREEN 3: Native Edit Event with 1.5–2cm top space, Multi Date/Time (+), Occurrence row -> Rounded Sheet, Pale-Red Delete Bar */}
        {eventModalOpen && (
          <div className="absolute inset-0 z-30 bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center justify-between shrink-0 bg-white">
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
                  {editingEventId ? T.editEvent : T.newEvent}
                </h2>
              </div>
              <button
                type="button"
                onClick={saveEvent}
                aria-label={T.save}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <Check className="w-5 h-5 stroke-[1.9]" />
              </button>
            </header>

            {/* 1.5–2 cm breathing space at top (pt-14) */}
            <div className="flex-1 overflow-y-auto px-5 pt-14 pb-8 space-y-5">
              <input
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder={T.eventTitlePlaceholder}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 text-[15px] outline-none"
              />

              {/* Dates et heures multiples avec bouton + */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[#8e8e93]">{T.datesAndTimes}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEvSlots((prev) => [
                        ...prev,
                        { date: prev[prev.length - 1]?.date || new Date().toISOString().slice(0, 10), time: '09:00' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1db954] px-2.5 py-1.5 rounded-lg hover:bg-[#f4fbf6]"
                  >
                    <Plus className="w-3.5 h-3.5" /> {T.add}
                  </button>
                </div>

                {evSlots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="date"
                      value={slot.date}
                      onChange={(e) =>
                        setEvSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, date: e.target.value } : s)))
                      }
                      className="flex-1 px-3 py-2.5 rounded-xl bg-neutral-100 text-xs font-medium outline-none"
                    />
                    <input
                      type="time"
                      value={slot.time}
                      onChange={(e) =>
                        setEvSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, time: e.target.value } : s)))
                      }
                      className="w-28 px-3 py-2.5 rounded-xl bg-neutral-100 text-xs font-medium reava-tabular outline-none"
                    />
                    {evSlots.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEvSlots((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={T.remove}
                        className="p-2 text-[#9e9e9e] hover:text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Occurrence row */}
              <button
                type="button"
                onClick={() => setEvOccurrenceSheetOpen(true)}
                className="w-full py-3.5 flex items-center justify-between text-left active:bg-neutral-50 transition"
              >
                <span className="text-[16px] text-[#1a1a1a]">{T.occurrence}</span>
                <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e]">
                  {formatRecurrenceLabel(evRecurrence)}
                  <ChevronRight className="w-4 h-4 text-[#c2c2c2]" />
                </span>
              </button>

              {/* Sonnerie */}
              <button
                type="button"
                onClick={() => setSoundPickerTarget('event')}
                className="w-full py-3.5 flex items-center justify-between text-left active:bg-neutral-50 transition"
              >
                <span className="text-[16px] text-[#1a1a1a]">{T.ringtone}</span>
                <span className="flex items-center gap-1 text-[14px] text-[#9e9e9e] max-w-[55%]">
                  <span className="truncate">{getToneLabel(evTone)}</span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[#c2c2c2]" />
                </span>
              </button>

              <div className="space-y-1.5 pt-1">
                <span className="text-xs text-neutral-500">{T.notesLabel}</span>
                <textarea
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  rows={4}
                  placeholder={T.notesPlaceholder}
                  className="w-full p-3.5 rounded-xl bg-neutral-100 text-[13.5px] outline-none resize-none"
                />
              </div>
            </div>

            {/* Diluted pale-red Delete footer strip at the very bottom */}
            {editingEventId && (
              <button
                type="button"
                onClick={() => {
                  setEvents((prev) => prev.filter((ev) => ev.id !== editingEventId));
                  setEventModalOpen(false);
                }}
                className="w-full py-4 bg-[#fdf2f2] border-t border-[#f7e2e2] text-[#c76a6a] text-[15px] font-medium flex items-center justify-center gap-2 shrink-0 active:bg-[#fbe7e7] transition"
              >
                <Trash2 className="w-4 h-4" /> {T.delete}
              </button>
            )}

            {/* Rounded Occurrence Picker Sheet */}
            {evOccurrenceSheetOpen && (
              <div className="absolute inset-0 z-40 bg-black/30 flex items-end justify-center p-4" onClick={() => setEvOccurrenceSheetOpen(false)}>
                <div onClick={(e) => e.stopPropagation()} className="w-full rounded-[26px] bg-white overflow-hidden shadow-2xl">
                  <div className="px-6 pt-5 pb-2">
                    <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.occurrence}</h3>
                  </div>
                  <div className="px-6">
                    {(
                      [
                        { id: 'once', label: T.once },
                        { id: 'monthly', label: T.monthly },
                        { id: 'yearly', label: T.yearly },
                      ] as const
                    ).map((opt) => (
                      <button
                        type="button"
                        key={opt.id}
                        onClick={() => {
                          setEvRecurrence(opt.id);
                          setEvOccurrenceSheetOpen(false);
                        }}
                        className="w-full py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[15.5px] text-[#1a1a1a]">{opt.label}</span>
                        <span className={`w-[21px] h-[21px] rounded-full ${evRecurrence === opt.id ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'}`} />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEvOccurrenceSheetOpen(false)}
                    className="w-full py-4 border-t border-neutral-100 text-center text-[15px] font-medium text-[#1a1a1a] active:bg-neutral-50"
                  >
                    {T.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* FULL-SCREEN 4: Native Alarm Sound Picker (z-[55] above Alarm, Group, Event editors!) */}
        {soundPickerTarget && (
          <div className="absolute inset-0 z-[55] bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center gap-4 shrink-0 bg-white">
              <button
                type="button"
                onClick={closeSoundPicker}
                aria-label={T.back}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <ArrowLeft className="w-5 h-5 stroke-[1.8]" />
              </button>
              <h2 className="text-[18px] font-medium text-[#1a1a1a]">{T.ringtone}</h2>
            </header>

            <div className="flex-1 overflow-y-auto px-5 pb-12">
              <div className="pt-2 pb-2 text-[13px] text-[#9e9e9e]">{T.yourSounds}</div>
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
                  <span className="text-[16px] text-[#1a1a1a]">{T.add}</span>
                  <Plus className="w-5 h-5 text-[#1a1a1a] stroke-[1.8]" />
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e)} />
                </label>
              </div>

              <div className="pt-5 pb-2 text-[13px] text-[#9e9e9e]">{T.deviceSounds}</div>
              <div>
                {deviceTones.map((t) => {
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

        {/* Calm Fullscreen Ringing Overlay */}
        {ringing && (
          <div className="fixed inset-0 z-[60] bg-white text-[#1a1a1a] flex flex-col items-center justify-between p-8 py-16">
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
                {T.snoozeAction(ringing.snoozeMin)}
              </button>
              <button onClick={stopRing} className="w-full py-4 rounded-2xl bg-[#1db954] text-white font-semibold text-base">
                {T.stopAction}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
