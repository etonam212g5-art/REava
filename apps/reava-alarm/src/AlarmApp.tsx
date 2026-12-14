import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock, Layers, Calendar, Plus, Trash2, Volume2, X, Check, ArrowLeft, ChevronLeft, ChevronRight, FileText
} from 'lucide-react';
import { ReavaLogo, dbGet, dbSet, initTelemetry, trackEvent } from '@reava/core';
import { T, IS_12H, DAY_LABELS, DAY_SHORT, MONTH_FULL, MONTH_SHORT, MONTH_DATE, formatDisplayTime, formatInlineTime, LangPref, getStoredLangPref } from './i18n';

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

type AlarmSourceType = 'alarm' | 'group' | 'event';

interface NativeAlarmBridge {
  listAlarms?: () => string;
  hasCustomTone?: (toneId: string) => boolean;
  saveCustomToneChunk?: (toneId: string, base64Chunk: string, append: boolean) => boolean;
  saveCustomTone?: (toneId: string, base64Data: string) => boolean;
  play?: (titleOrDefault: string, maxPlays: number) => boolean;
  stop?: () => void;
  scheduleAlarm?: (
    reqCode: number,
    triggerAtMillis: number,
    title: string,
    tone: string,
    vibrate: boolean,
    snoozeMin?: number,
    notes?: string,
    sourceType?: AlarmSourceType
  ) => void;
  cancelAllAlarms?: () => void;
  showRingingNotification?: (timeStr: string, title: string, snoozeMin: number, notes: string, sourceType?: AlarmSourceType) => void;
  dismissRingingNotification?: () => void;
  isNativeRinging?: () => boolean;
  openOverlaySettings?: () => void;
  setSystemBarTheme?: (dark: boolean) => void;
  requestNotificationsPermission?: () => void;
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

let gearNoiseBuffer: AudioBuffer | null = null;
function playWheelTick() {
  try {
    const ctx = getUiAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Short crisp mechanical gear-tooth noise impulse (5ms bandpass click)
    if (!gearNoiseBuffer || gearNoiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.006));
      gearNoiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = gearNoiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.2);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    const noise = ctx.createBufferSource();
    noise.buffer = gearNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2700, now);
    filter.Q.setValueAtTime(3.2, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.006);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 2. Subtle metallic/ratchet tooth resonance (7ms)
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.exponentialRampToValueAtTime(820, now + 0.007);
    oGain.gain.setValueAtTime(0.045, now);
    oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.008);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.009);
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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function saveCustomToneToNative(bridge: NativeAlarmBridge | null, toneId: string, blob: Blob): Promise<boolean> {
  if (!bridge || (!bridge.saveCustomToneChunk && !bridge.saveCustomTone)) return false;
  if (blob.size <= 0 || blob.size > 12 * 1024 * 1024) return false;
  try {
    if (bridge.hasCustomTone?.(toneId)) return true;
    const CHUNK_BYTES = 180 * 1024; // 180 KB raw (~240 KB base64) — never hits Android WebView JNI/OOM limit!
    if (bridge.saveCustomToneChunk) {
      let offset = 0;
      let isFirst = true;
      while (offset < blob.size) {
        const slice = blob.slice(offset, Math.min(blob.size, offset + CHUNK_BYTES));
        const b64 = await blobToBase64(slice);
        if (!b64) return false;
        const ok = bridge.saveCustomToneChunk(toneId, b64, !isFirst);
        if (!ok) return false;
        isFirst = false;
        offset += CHUNK_BYTES;
      }
      return true;
    }
    if (blob.size <= 512 * 1024 && bridge.saveCustomTone) {
      const b64 = await blobToBase64(blob);
      return Boolean(b64 && bridge.saveCustomTone(toneId, b64));
    }
  } catch { /* ignore */ }
  return false;
}

async function playToneOrCustomAudio(
  toneId: string,
  toneLabel: string,
  customTones: CustomAudioTone[],
  toneManifest: Record<string, string>,
  maxPlays?: number
): Promise<() => void> {
  if (toneId === 'silent') return () => {};

  const bridge = getNativeBridge();

  // 1. Custom uploaded audio (prefer native Android file so AlarmReceiver & foreground never overlap!)
  const custom = customTones.find((c) => c.id === toneId);
  if (custom) {
    if (bridge?.play) {
      try {
        const ok = bridge.play(`custom:${custom.id}`, maxPlays ?? 0);
        if (ok) {
          return () => {
            try { bridge.stop?.(); } catch { /* ignore */ }
          };
        }
      } catch { /* fall back to IndexedDB WebView audio */ }
    }
    const blob = await dbGet<Blob>('kv', custom.blobKey);
    if (blob) {
      // Stop any native ringtone before WebView audio starts so 2 sounds NEVER overlap
      try { bridge?.stop?.(); } catch { /* ignore */ }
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

/* Soft left-swipe row revealing a muted red delete action right next to the alarm toggle */
function SwipeableAlarmRow({
  isOpen,
  onOpenChange,
  onClick,
  onDelete,
  children,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onClick: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const ACTION_W = 76;
  const [dragX, setDragX] = useState<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);
  const didSwipeRef = useRef(false);

  const offset = dragX !== null ? dragX : isOpen ? -ACTION_W : 0;

  return (
    <div className="relative overflow-hidden">
      {/* Soft muted red delete zone revealed right next to the alarm toggle */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-[#DC5A52] active:bg-[#C94B43] transition-opacity"
        style={{
          width: `${ACTION_W}px`,
          opacity: offset < -4 ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenChange(false);
            onDelete();
          }}
          aria-label="Supprimer l'alarme"
          className="w-full h-full flex items-center justify-center text-white"
        >
          <Trash2 className="w-[21px] h-[21px]" strokeWidth={2} />
        </button>
      </div>

      {/* Sliding alarm row foreground */}
      <div
        className="relative bg-white dark:bg-[#101211]"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragX !== null ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
        onTouchStart={(e) => {
          startXRef.current = e.touches[0].clientX;
          startYRef.current = e.touches[0].clientY;
          lockedAxisRef.current = null;
          didSwipeRef.current = false;
        }}
        onTouchMove={(e) => {
          if (startXRef.current === null || startYRef.current === null) return;
          const dx = e.touches[0].clientX - startXRef.current;
          const dy = e.touches[0].clientY - startYRef.current;
          if (lockedAxisRef.current === null) {
            if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
              lockedAxisRef.current = 'x';
            } else if (Math.abs(dy) > 8) {
              lockedAxisRef.current = 'y';
            }
          }
          if (lockedAxisRef.current === 'x') {
            didSwipeRef.current = true;
            const base = isOpen ? -ACTION_W : 0;
            let next = base + dx;
            if (next > 0) {
              // Subtle elastic bounce on the opposite side (~1/3 of left travel) then springs back to 0
              next = Math.min(26, next * 0.35);
            }
            if (next < -ACTION_W) {
              next = -ACTION_W + (next + ACTION_W) * 0.25;
            }
            setDragX(next);
          }
        }}
        onTouchEnd={() => {
          if (lockedAxisRef.current === 'x' && dragX !== null) {
            const shouldOpen = dragX <= -(ACTION_W * 0.45);
            onOpenChange(shouldOpen);
          }
          setDragX(null);
          startXRef.current = null;
          startYRef.current = null;
          lockedAxisRef.current = null;
        }}
        onClick={() => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          if (isOpen) {
            onOpenChange(false);
            return;
          }
          onClick();
        }}
      >
        {children}
      </div>
    </div>
  );
}

/* Native-grade mechanical wheel column with inertia/momentum physics & realistic gear-tooth click */
function TimeWheelColumn({
  value,
  max,
  onChange,
  labels,
  wrapMode = true,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
  labels?: string[];
  wrapMode?: boolean;
}) {
  const valRef = useRef(value);
  valRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const lastYRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const accumPxRef = useRef<number>(0);
  const velocityRef = useRef<number>(0); // px per ms
  const rafRef = useRef<number | null>(null);

  const STEP_PX = 24;
  const clampOrWrap = (n: number) => (wrapMode ? ((n % max) + max) % max : Math.max(0, Math.min(max - 1, n)));
  const formatItem = (n: number) => (labels ? labels[n] ?? '' : String(n).padStart(2, '0'));

  const stopInertia = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => stopInertia(), []);

  const stepBy = (deltaSteps: number) => {
    if (deltaSteps === 0) return;
    const next = clampOrWrap(valRef.current + deltaSteps);
    if (next !== valRef.current) {
      valRef.current = next;
      playWheelTick();
      onChangeRef.current(next);
    }
  };

  const startInertia = (initialVelPxPerMs: number) => {
    stopInertia();
    // Strong realistic physical flywheel momentum that slows down smoothly with gear clicks on every step
    const maxVel = 3.8;
    let vel = Math.max(-maxVel, Math.min(maxVel, initialVelPxPerMs));
    if (Math.abs(vel) < 0.12) return;
    let prevTs = performance.now();
    let carry = 0;

    const tick = (ts: number) => {
      const dt = Math.min(34, Math.max(4, ts - prevTs));
      prevTs = ts;
      carry += vel * dt;
      while (Math.abs(carry) >= STEP_PX) {
        const dir = carry < 0 ? 1 : -1;
        stepBy(dir);
        carry -= Math.sign(carry) * STEP_PX;
      }
      vel *= Math.pow(0.955, dt / 16);
      if (Math.abs(vel) > 0.035) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const offsets = max <= 2 ? [-1, 0, 1] : [-2, -1, 0, 1, 2];

  return (
    <div
      className="flex flex-col items-center justify-center select-none w-20 py-2 touch-none"
      onWheel={(e) => {
        e.preventDefault();
        stopInertia();
        stepBy(e.deltaY > 0 ? 1 : -1);
      }}
      onTouchStart={(e) => {
        stopInertia();
        lastYRef.current = e.touches[0].clientY;
        lastTimeRef.current = performance.now();
        accumPxRef.current = 0;
        velocityRef.current = 0;
      }}
      onTouchMove={(e) => {
        if (lastYRef.current === null) return;
        const y = e.touches[0].clientY;
        const nowTs = performance.now();
        const dy = y - lastYRef.current;
        const dt = Math.max(1, nowTs - lastTimeRef.current);
        if (Math.abs(dy) > 0.5) {
          const instVel = dy / dt;
          velocityRef.current = velocityRef.current * 0.3 + instVel * 0.7;
        }
        accumPxRef.current += dy;
        while (Math.abs(accumPxRef.current) >= STEP_PX) {
          const dir = accumPxRef.current < 0 ? 1 : -1;
          stepBy(dir);
          accumPxRef.current -= Math.sign(accumPxRef.current) * STEP_PX;
        }
        lastYRef.current = y;
        lastTimeRef.current = nowTs;
      }}
      onTouchEnd={() => {
        lastYRef.current = null;
        if (wrapMode && Math.abs(velocityRef.current) > 0.12) {
          startInertia(velocityRef.current * 1.15);
        }
      }}
    >
      {offsets.map((off) => {
        const raw = value + off;
        const valid = wrapMode || (raw >= 0 && raw < max);
        const num = valid ? clampOrWrap(raw) : -1;
        const isCenter = off === 0;
        const isNear = Math.abs(off) === 1;
        return (
          <button
            type="button"
            key={off}
            disabled={!valid}
            onClick={() => {
              stopInertia();
              if (valid && off !== 0) stepBy(off);
            }}
            className={`w-full text-center reava-tabular transition leading-none ${
              !valid
                ? 'opacity-0 pointer-events-none py-2 text-[20px]'
                : isCenter
                  ? 'text-[34px] font-normal text-[#1a1a1a] py-2.5'
                  : isNear
                    ? 'text-[20px] font-normal text-[#9e9e9e] py-2'
                    : 'text-[17px] font-normal text-[#c2c2c2] py-1.5'
            }`}
          >
            {valid ? formatItem(num) : '00'}
          </button>
        );
      })}
    </div>
  );
}

/* Autonomous Kinetic Ringing Canvas: 2 alternating styles per tab ('horloge' intact REava-Lab dial with fluid 60-dot wave, or 'orbs' luminous spheres) */
function KineticClockCanvas({
  theme,
  ringStyle,
  hhmm,
  meridiem,
}: {
  theme: AlarmSourceType;
  ringStyle: 'horloge' | 'orbs';
  hhmm: string;
  meridiem?: 'AM' | 'PM';
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    const orbs = [
      { ax: 0.28, ay: 0.22, fx: 0.37, fy: 0.51, px: 0.2, py: 1.1, r: 92, alpha: 0.22 },
      { ax: 0.34, ay: 0.28, fx: 0.29, fy: 0.43, px: 2.1, py: 0.4, r: 120, alpha: 0.16 },
      { ax: 0.24, ay: 0.32, fx: 0.53, fy: 0.31, px: 4.0, py: 2.6, r: 74, alpha: 0.24 },
      { ax: 0.36, ay: 0.20, fx: 0.41, fy: 0.27, px: 1.4, py: 3.9, r: 56, alpha: 0.26 },
      { ax: 0.20, ay: 0.26, fx: 0.61, fy: 0.47, px: 5.2, py: 1.7, r: 44, alpha: 0.20 },
    ];

    const render = (nowTs: number) => {
      const t = (nowTs - start) / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 360;
      const h = canvas.clientHeight || 640;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isDark = theme === 'event';
      const isEmerald = theme === 'group';
      const bg = isDark ? '#081811' : isEmerald ? '#f1fbf5' : '#ffffff';
      const fg = isDark ? '#f3f6f4' : '#141715';
      const muted = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(20,23,21,0.14)';
      const accent = isDark || isEmerald ? '#10b981' : '#1db954';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = ringStyle === 'horloge' ? h * 0.37 : h * 0.42;

      if (ringStyle === 'horloge') {
        const dNow = new Date();
        const sec = dNow.getSeconds() + dNow.getMilliseconds() / 1000;
        const min = dNow.getMinutes() + sec / 60;
        const hr = (dNow.getHours() % 12) + min / 60;
        const R = Math.min(w, h) * 0.33;

        // 1. Subtle concentric orbital halo
        const grad = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 1.28);
        grad.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.20)' : 'rgba(29, 185, 84, 0.12)');
        grad.addColorStop(1, 'rgba(29, 185, 84, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.28, 0, Math.PI * 2);
        ctx.fill();

        // 2. Minute ring + progress arc
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.78, -Math.PI / 2, -Math.PI / 2 + (min / 60) * Math.PI * 2);
        ctx.stroke();

        // 3. Hour arc
        ctx.strokeStyle = fg;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.62, -Math.PI / 2, -Math.PI / 2 + (hr / 12) * Math.PI * 2);
        ctx.stroke();

        // 4. 60-dot ring with fluid autonomous rhythmic wave (NO scattered particles outside!)
        const beat = 0.75 + 0.35 * Math.sin(t * 3.1) * Math.sin(t * 1.35);
        for (let i = 0; i < 60; i++) {
          const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
          const wave =
            (Math.sin(ang * 3 + t * 2.4) * R * 0.065 +
              Math.cos(ang * 2 - t * 1.7) * R * 0.045) *
            beat;
          const tang = Math.sin(ang * 4 + t * 1.9) * R * 0.022;
          const px = cx + Math.cos(ang) * (R + wave) - Math.sin(ang) * tang;
          const py = cy + Math.sin(ang) * (R + wave) + Math.cos(ang) * tang;

          const isCurrent = Math.floor(sec) === i;
          const isPast = i <= sec;
          const pr = isCurrent ? 6.5 : i % 5 === 0 ? 4.2 : 2.3;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = isCurrent
            ? accent
            : isPast
              ? isDark
                ? 'rgba(34,211,102,0.75)'
                : 'rgba(29,185,84,0.75)'
              : muted;
          ctx.fill();
        }

        // 5. Crisp digital centerpiece inside the intact dial
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `300 ${Math.round(R * 0.42)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
        ctx.fillText(hhmm, cx, cy - R * 0.05);
        ctx.fillStyle = accent;
        ctx.font = `600 ${Math.round(R * 0.13)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
        const subLine = meridiem ? `${meridiem} · ${String(Math.floor(sec)).padStart(2, '0')} s` : `${String(Math.floor(sec)).padStart(2, '0')} s`;
        ctx.fillText(subLine, cx, cy + R * 0.22);
      } else {
        const pulse = 1 + 0.045 * Math.sin(t * 2.2);
        const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, Math.min(w, h) * 0.52 * pulse);
        if (isDark) {
          halo.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
          halo.addColorStop(1, 'rgba(8, 24, 17, 0)');
        } else if (isEmerald) {
          halo.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
          halo.addColorStop(1, 'rgba(241, 251, 245, 0)');
        } else {
          halo.addColorStop(0, 'rgba(29, 185, 84, 0.12)');
          halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        }
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);

        orbs.forEach((o, idx) => {
          const ox = cx + Math.sin(t * o.fx + o.px) * w * o.ax + Math.cos(t * 0.19 + idx) * 18;
          const oy = cy + Math.cos(t * o.fy + o.py) * h * o.ay + Math.sin(t * 0.23 + idx) * 16;
          const rr = o.r * (0.94 + 0.08 * Math.sin(t * 1.4 + idx));
          const g = ctx.createRadialGradient(ox, oy, rr * 0.08, ox, oy, rr);
          if (isDark) {
            g.addColorStop(0, idx % 2 === 0 ? `rgba(52, 211, 153, ${o.alpha + 0.12})` : `rgba(16, 185, 129, ${o.alpha + 0.1})`);
            g.addColorStop(1, 'rgba(8, 24, 17, 0)');
          } else if (isEmerald) {
            g.addColorStop(0, idx % 2 === 0 ? `rgba(16, 185, 129, ${o.alpha + 0.14})` : `rgba(5, 150, 105, ${o.alpha + 0.08})`);
            g.addColorStop(1, 'rgba(241, 251, 245, 0)');
          } else {
            g.addColorStop(0, idx % 2 === 0 ? `rgba(29, 185, 84, ${o.alpha})` : `rgba(180, 195, 188, ${o.alpha + 0.06})`);
            g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ox, oy, rr, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [theme, ringStyle, hhmm, meridiem]);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

export function AlarmApp() {
  const [tab, setTab] = useState<'alarms' | 'groups' | 'events'>('alarms');
  const [now, setNow] = useState(() => new Date());
  const [toneManifest, setToneManifest] = useState<Record<string, string>>({});
  const [deviceTones, setDeviceTones] = useState<{ id: string; label: string; kind?: 'alarm' | 'ringtone' }[]>(DEFAULT_DEVICE_TONES);

  // v2.1 Splash Screen (1.7s ONLY on first launch, then smooth fade; notifications requested after entering app)
  const [splashPhase, setSplashPhase] = useState<'show' | 'fade' | 'gone'>(() => {
    try {
      return localStorage.getItem('reava_alarm_splash_seen') === '1' ? 'gone' : 'show';
    } catch {
      return 'show';
    }
  });
  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'auto'>(() => {
    try {
      const v = localStorage.getItem('reava_alarm_theme');
      if (v === 'light' || v === 'dark' || v === 'auto') return v;
    } catch { /* ignore */ }
    return 'light';
  });
  const [langPref, setLangPref] = useState<LangPref>(() => getStoredLangPref());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [langSheetOpen, setLangSheetOpen] = useState(false);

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
  const [ringing, setRinging] = useState<{
    time: string;
    title: string;
    notes?: string;
    tone: string;
    snoozeMin: number;
    vibrate?: boolean;
    sourceType: AlarmSourceType;
    ringStyle: 'horloge' | 'orbs';
  } | null>(null);
  const stopToneRef = useRef<(() => void) | null>(null);
  const lastTriggeredRef = useRef<string>('');

  // Sound picker full-screen view
  const [soundPickerTarget, setSoundPickerTarget] = useState<'alarm' | 'group' | 'event' | null>(null);
  const previewStopRef = useRef<(() => void) | null>(null);

  // Create / Edit Individual Alarm full-screen (can also be launched from Group "Sélectionner"!)
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [alarmOpenedFromGroup, setAlarmOpenedFromGroup] = useState(false);
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [swipedAlarmId, setSwipedAlarmId] = useState<string | null>(null);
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
    if (splashPhase === 'gone') {
      const tNotif = setTimeout(() => {
        try {
          getNativeBridge()?.requestNotificationsPermission?.();
        } catch { /* ignore */ }
      }, 400);
      return () => clearTimeout(tNotif);
    }
    try {
      localStorage.setItem('reava_alarm_splash_seen', '1');
    } catch { /* ignore */ }
    const t1 = setTimeout(() => setSplashPhase('fade'), 1700);
    const t2 = setTimeout(() => setSplashPhase('gone'), 2050);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [splashPhase === 'gone']);

  useEffect(() => {
    try {
      localStorage.setItem('reava_alarm_theme', themeMode);
    } catch { /* ignore */ }
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = themeMode === 'dark' || (themeMode === 'auto' && Boolean(mq?.matches));
      document.documentElement.classList.toggle('reava-dark', dark);
      document.documentElement.classList.toggle('dark', dark);
      try {
        getNativeBridge()?.setSystemBarTheme?.(dark);
      } catch { /* ignore */ }
    };
    apply();
    if (themeMode === 'auto' && mq?.addEventListener) {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [themeMode]);

  useEffect(() => {
    initTelemetry('reava-alarm', '2.2');

    // Load bundled real audio manifest
    fetch('./tones/manifest.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((m) => {
        if (m && typeof m === 'object') setToneManifest(m as Record<string, string>);
      })
      .catch(() => {});

    // Merge real native Android alarm + ringtone list if running inside REava-Alarme.apk
    const bridge = getNativeBridge();
    if (bridge?.listAlarms) {
      try {
        const parsed = JSON.parse(bridge.listAlarms()) as { title: string; kind?: 'alarm' | 'ringtone' }[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>(['silent', 'default']);
          const nativeList: { id: string; label: string; kind?: 'alarm' | 'ringtone' }[] = [
            { id: 'silent', label: T.silent, kind: 'alarm' },
            { id: 'default', label: T.defaultTone, kind: 'alarm' },
          ];
          parsed.forEach((item) => {
            const kind: 'alarm' | 'ringtone' = item.kind === 'ringtone' ? 'ringtone' : 'alarm';
            const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
            const key = `${kind}_${slug}`;
            if (slug && !seen.has(slug) && !seen.has(key)) {
              seen.add(slug);
              seen.add(key);
              nativeList.push({ id: slug, label: item.title, kind });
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

  const getEffectiveAlarmTone = (a: AlarmItem): string => {
    if (a.groupIds && a.groupIds.length > 0) {
      const grp = groups.find((g) => a.groupIds.includes(g.id) && g.enabled) || groups.find((g) => a.groupIds.includes(g.id));
      if (grp && grp.tone) return grp.tone;
    }
    return a.tone;
  };

  const getNativeToneParam = (toneId: string): string => {
    const custom = customTones.find((c) => c.id === toneId);
    if (custom) return `custom:${custom.id}`;
    return getToneLabel(toneId);
  };

  // Sync any existing IndexedDB custom audio tones into native Android filesDir safely in 180 KB chunks
  useEffect(() => {
    const bridge = getNativeBridge();
    if ((!bridge?.saveCustomToneChunk && !bridge?.saveCustomTone) || customTones.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const c of customTones) {
        if (cancelled) return;
        try {
          if (bridge.hasCustomTone?.(c.id)) continue;
          const blob = await dbGet<Blob>('kv', c.blobKey);
          if (blob && !cancelled) {
            await saveCustomToneToNative(bridge, c.id, blob);
          }
        } catch { /* ignore */ }
      }
    })();
    return () => { cancelled = true; };
  }, [customTones]);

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
            const src: AlarmSourceType = a.groupIds.length > 0 ? 'group' : 'alarm';
            bridge.scheduleAlarm?.(code++, cand.getTime(), a.label || T.alarmFallbackTitle, getNativeToneParam(getEffectiveAlarmTone(a)), a.vibrate !== false, a.snoozeMin || 10, '', src);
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
            bridge.scheduleAlarm?.(code++, target.getTime(), ev.title, getNativeToneParam(ev.tone), true, 10, ev.notes || '', 'event');
          }
        });
      });
    } catch { /* ignore */ }
  }, [alarms, groups, events, deviceTones, customTones]);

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
            tone: getEffectiveAlarmTone(matchAlarm),
            snoozeMin: matchAlarm.snoozeMin,
            vibrate: matchAlarm.vibrate,
            sourceType: matchAlarm.groupIds.length > 0 ? 'group' : 'alarm',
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
          void triggerRing({ time: hhmm, title: matchEv.title, notes: matchEv.notes, tone: matchEv.tone, snoozeMin: 10, vibrate: true, sourceType: 'event' });
        }
      }
    };
    const id = setInterval(checkNow, 500);
    return () => clearInterval(id);
  }, [alarms, groups, events, customTones, toneManifest, deviceTones]);

  const triggerRing = async (payload: { time: string; title: string; notes?: string; tone: string; snoozeMin: number; vibrate?: boolean; sourceType: AlarmSourceType }) => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    stopToneRef.current?.();
    let altCount = 0;
    try {
      altCount = parseInt(localStorage.getItem('reava_ring_alt') || '0', 10) || 0;
      localStorage.setItem('reava_ring_alt', String(altCount + 1));
    } catch { /* ignore */ }
    const ringStyle: 'horloge' | 'orbs' = altCount % 2 === 0 ? 'horloge' : 'orbs';
    setRinging({ ...payload, ringStyle });
    const bridge = getNativeBridge();
    // Always show notification with direct Stop/Snooze even when REava is open in foreground
    try {
      bridge?.showRingingNotification?.(
        formatInlineTime(payload.time),
        payload.title,
        payload.snoozeMin,
        payload.notes || '',
        payload.sourceType || 'alarm'
      );
    } catch { /* ignore */ }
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
    if (privacyOpen) {
      setPrivacyOpen(false);
      return true;
    }
    if (langSheetOpen) {
      setLangSheetOpen(false);
      return true;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return true;
    }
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
    try {
      await saveCustomToneToNative(getNativeBridge(), id, file);
    } catch { /* ignore */ }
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
    const nowDt = new Date();
    setAlarmOpenedFromGroup(fromGroup);
    setEditingAlarmId(null);
    setFormHour(nowDt.getHours());
    setFormMin(nowDt.getMinutes());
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
      trackEvent('reava-alarm', '2.2', 'alarm_created');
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
    if (!editingGroupId) trackEvent('reava-alarm', '2.2', 'group_created', { mode: grpMode });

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
            return { ...match, tone: grpTone, groupIds: nextGroups, enabled: match.enabled };
          });
        const existingIds = new Set(kept.map((a) => a.id));
        const newlyAdded = grpDraftAlarms
          .filter((d) => !existingIds.has(d.id))
          .map((d) => ({ ...d, tone: grpTone, groupIds: [id], enabled: d.enabled }));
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
    if (!editingEventId) trackEvent('reava-alarm', '2.2', 'event_created', { recurrence: evRecurrence });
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
        {/* Ultra-clean REava Header (tap REava logo to open subtle v2.0 Settings) */}
        <header className="px-5 pt-3.5 pb-2.5 bg-white border-b border-neutral-100 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={T.settingsTitle}
            className="text-left active:opacity-70 transition"
          >
            <ReavaLogo size={24} subtitle={T.appSubtitle} />
          </button>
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
                <SwipeableAlarmRow
                  key={a.id}
                  isOpen={swipedAlarmId === a.id}
                  onOpenChange={(open) => setSwipedAlarmId(open ? a.id : null)}
                  onClick={() => openEditAlarm(a, false)}
                  onDelete={() => setAlarms((prev) => prev.filter((it) => it.id !== a.id))}
                >
                  <div className="py-4 flex items-center justify-between gap-3 cursor-pointer active:bg-neutral-50 transition">
                    <div className="min-w-0">
                      {(() => {
                        const ft = formatDisplayTime(a.time);
                        return (
                          <div className={`flex items-baseline gap-1.5 leading-none tracking-tight reava-tabular ${a.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                            <span className="text-[34px] font-light">{ft.main}</span>
                            {ft.meridiem && <span className="text-[14px] font-medium tracking-wide">{ft.meridiem}</span>}
                          </div>
                        );
                      })()}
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
                </SwipeableAlarmRow>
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
                            {formatInlineTime(ga.time)}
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
                                  <span>{formatInlineTime(ev.time)} · {formatRecurrenceLabel(ev.recurrence)}</span>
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
                    {formatEventDate(notePreviewEvent.date, notePreviewEvent.recurrence)} · {formatInlineTime(notePreviewEvent.time)}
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

            {/* Title moved ~1 cm higher (pt-5) + generous bottom padding so Jours never clip */}
            <div className="flex-1 overflow-y-auto px-5 pt-5 pb-20 space-y-5">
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
                          {(() => {
                            const ft = formatDisplayTime(a.time);
                            return (
                              <div className={`flex items-baseline gap-1 leading-none tracking-tight reava-tabular ${a.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                                <span className="text-[28px] font-light">{ft.main}</span>
                                {ft.meridiem && <span className="text-[12px] font-medium">{ft.meridiem}</span>}
                              </div>
                            );
                          })()}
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
              {/* Vertical Mechanical Wheel Time Picker (12h + AM/PM in English, 24h in French) */}
              <div className="flex items-center justify-center gap-4 py-4">
                {IS_12H ? (
                  <>
                    <TimeWheelColumn
                      value={formHour % 12 === 0 ? 11 : (formHour % 12) - 1}
                      max={12}
                      labels={['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']}
                      onChange={(idx12) => {
                        const isPm = formHour >= 12;
                        const h12 = idx12 + 1;
                        const next24 = isPm ? (h12 === 12 ? 12 : h12 + 12) : (h12 === 12 ? 0 : h12);
                        setFormHour(next24);
                      }}
                    />
                    <TimeWheelColumn value={formMin} max={60} onChange={setFormMin} />
                    <TimeWheelColumn
                      value={formHour >= 12 ? 1 : 0}
                      max={2}
                      labels={['AM', 'PM']}
                      wrapMode={false}
                      onChange={(mer) => {
                        const base = formHour % 12;
                        setFormHour(mer === 1 ? base + 12 : base);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <TimeWheelColumn value={formHour} max={24} onChange={setFormHour} />
                    <TimeWheelColumn value={formMin} max={60} onChange={setFormMin} />
                  </>
                )}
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

            {/* Title moved ~1 cm higher (pt-5) */}
            <div className="flex-1 overflow-y-auto px-5 pt-5 pb-8 space-y-5">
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
                {deviceTones
                  .filter((t) => t.kind !== 'ringtone')
                  .map((t) => {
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

              {deviceTones.some((t) => t.kind === 'ringtone') && (
                <>
                  <div className="pt-5 pb-2 text-[13px] text-[#9e9e9e]">{T.phoneRingtones}</div>
                  <div>
                    {deviceTones
                      .filter((t) => t.kind === 'ringtone')
                      .map((t) => {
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
                </>
              )}
            </div>
          </div>
        )}

        {/* 2 Alternating Ringing Styles per Tab (Horloge Vivante intacte without scattered particles / Luminous Orbs) */}
        {ringing && (() => {
          const isDark = ringing.sourceType === 'event';
          const isEmerald = ringing.sourceType === 'group';
          const isHorloge = ringing.ringStyle === 'horloge';
          const ft = formatDisplayTime(ringing.time);
          return (
            <div
              className={`fixed inset-0 z-[60] flex flex-col items-center justify-between overflow-hidden ${
                isDark ? 'bg-[#081811] text-[#f3f6f4]' : isEmerald ? 'bg-[#f1fbf5] text-[#141715]' : 'bg-white text-[#1a1a1a]'
              }`}
            >
              <KineticClockCanvas theme={ringing.sourceType} ringStyle={ringing.ringStyle} hhmm={ft.main} meridiem={ft.meridiem} />

              <div className="relative z-10 pt-12 text-center">
                <span className={`text-[12.5px] font-medium tracking-[0.18em] uppercase ${isDark ? 'text-emerald-300/80' : isEmerald ? 'text-emerald-800/70' : 'text-[#8e8e93]'}`}>
                  REava · {T.appSubtitle}
                </span>
              </div>

              <div className={`relative z-10 text-center space-y-2 max-w-xs px-6 ${isHorloge ? 'mt-auto mb-6' : ''}`}>
                {!isHorloge && (
                  <div className="flex items-baseline justify-center gap-2 reava-tabular leading-none">
                    <span className="text-[68px] font-light tracking-tight">{ft.main}</span>
                    {ft.meridiem && (
                      <span className={`text-[22px] font-medium ${isDark ? 'text-emerald-300' : 'text-[#1db954]'}`}>
                        {ft.meridiem}
                      </span>
                    )}
                  </div>
                )}
                <div className={`text-[19px] font-medium pt-1 ${isDark ? 'text-emerald-100' : isEmerald ? 'text-emerald-950' : 'text-neutral-700'}`}>
                  {ringing.title}
                </div>
                {ringing.notes && (
                  <p className={`text-[13.5px] pt-2 leading-relaxed ${isDark ? 'text-emerald-200/75' : isEmerald ? 'text-emerald-900/70' : 'text-neutral-500'}`}>
                    {ringing.notes}
                  </p>
                )}
              </div>

              {/* Dedicated bottom Stop space */}
              <div
                className={`relative z-10 w-full px-6 pt-6 pb-10 rounded-t-[30px] backdrop-blur-md border-t ${
                  isDark
                    ? 'bg-[#0b2218]/85 border-emerald-500/20'
                    : isEmerald
                      ? 'bg-white/75 border-emerald-200/80'
                      : 'bg-white/85 border-neutral-200/80'
                }`}
              >
                <div className="w-full max-w-xs mx-auto space-y-3">
                  <button
                    onClick={snoozeRing}
                    className={`w-full py-3.5 rounded-2xl font-medium text-sm transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-white/10 text-emerald-100'
                        : isEmerald
                          ? 'bg-emerald-900/10 text-emerald-950'
                          : 'bg-neutral-100 text-[#1a1a1a]'
                    }`}
                  >
                    {T.snoozeAction(ringing.snoozeMin)}
                  </button>
                  <button
                    onClick={stopRing}
                    className="w-full py-4 rounded-2xl bg-[#1db954] text-white font-semibold text-base shadow-[0_8px_24px_rgba(29,185,84,0.32)] transition active:scale-[0.98]"
                  >
                    {T.stopAction}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* FULL-SCREEN 5: REava v2.0 Settings (Option B révisée — tap REava logo in header) */}
        {settingsOpen && (
          <div className="absolute inset-0 z-[50] bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 flex items-center gap-3 shrink-0 bg-white">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label={T.back}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <ChevronLeft className="w-6 h-6 stroke-[1.9]" />
              </button>
              <h2 className="text-[19px] font-semibold text-[#1a1a1a]">{T.settingsTitle}</h2>
            </header>

            <div className="flex-1 overflow-y-auto pb-10">
              {/* APPARENCE (rounded preview cards kept!) */}
              <div className="px-5 pt-4 pb-6">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#9e9e9e] pb-3">
                  {T.appearanceSection}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'light', label: T.themeLight },
                      { id: 'dark', label: T.themeDark },
                      { id: 'auto', label: T.themeAuto },
                    ] as const
                  ).map((item) => {
                    const active = themeMode === item.id;
                    return (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setThemeMode(item.id)}
                        className={`rounded-[18px] p-2.5 bg-[#fafafa] transition flex flex-col items-center gap-2 ${
                          active ? 'border-[2.5px] border-[#1db954]' : 'border border-neutral-200'
                        }`}
                      >
                        <div
                          className={`w-full h-[64px] rounded-[11px] border border-neutral-200 overflow-hidden relative flex flex-col justify-center px-2.5 ${
                            item.id === 'dark'
                              ? 'reava-keep-dark-preview'
                              : 'reava-keep-light-preview'
                          }`}
                        >
                          {item.id === 'auto' && (
                            <div className="absolute inset-y-0 right-0 w-1/2 reava-keep-dark-preview pointer-events-none" />
                          )}
                          <span className="relative z-10 text-[13px] font-semibold reava-tabular text-left leading-none">
                            06:40
                          </span>
                          <span className="relative z-10 mt-1.5 w-6 h-2.5 rounded-full bg-[#1db954]" />
                        </div>
                        <span className={`text-[13px] font-medium ${active ? 'text-[#1db954]' : 'text-[#1a1a1a]'}`}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SYSTÈME (full edge-to-edge straight rectangular rows, NO ">" arrows, NO subtitles except À propos) */}
              <div className="pt-2">
                <div className="px-5 pb-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#9e9e9e]">
                  {T.systemSection}
                </div>
                <div className="border-y border-neutral-200 divide-y divide-neutral-200">
                  <button
                    type="button"
                    onClick={() => setLangSheetOpen(true)}
                    className="w-full px-5 py-4 bg-white active:bg-neutral-50 flex items-center justify-between text-left transition"
                  >
                    <span className="text-[15.5px] text-[#1a1a1a]">{T.languageLabel}</span>
                    <span className="text-[13.5px] text-[#9e9e9e]">
                      {langPref === 'auto' ? T.langAuto : langPref === 'fr' ? T.langFr : T.langEn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrivacyOpen(true)}
                    className="w-full px-5 py-4 bg-white active:bg-neutral-50 flex items-center justify-between text-left transition"
                  >
                    <span className="text-[15.5px] text-[#1a1a1a]">{T.privacyPolicy}</span>
                  </button>

                  <div className="w-full px-5 py-4 bg-white text-left">
                    <div className="text-[15.5px] text-[#1a1a1a]">{T.aboutLabel}</div>
                    <div className="text-[12px] text-[#9e9e9e] mt-0.5">{T.aboutSub}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Language Picker Rounded Sheet */}
            {langSheetOpen && (
              <div className="absolute inset-0 z-[56] bg-black/35 flex items-end justify-center p-4" onClick={() => setLangSheetOpen(false)}>
                <div onClick={(e) => e.stopPropagation()} className="w-full rounded-[26px] bg-white overflow-hidden shadow-2xl">
                  <div className="px-6 pt-5 pb-2">
                    <h3 className="text-[17px] font-semibold text-[#1a1a1a]">{T.languageLabel}</h3>
                  </div>
                  <div className="px-6">
                    {(
                      [
                        { id: 'auto', label: T.langAuto },
                        { id: 'fr', label: T.langFr },
                        { id: 'en', label: T.langEn },
                      ] as const
                    ).map((opt) => (
                      <button
                        type="button"
                        key={opt.id}
                        onClick={() => {
                          setLangPref(opt.id);
                          try {
                            localStorage.setItem('reava_alarm_lang', opt.id);
                          } catch { /* ignore */ }
                          setLangSheetOpen(false);
                          window.location.reload();
                        }}
                        className="w-full py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[15.5px] text-[#1a1a1a]">{opt.label}</span>
                        <span className={`w-[21px] h-[21px] rounded-full ${langPref === opt.id ? 'border-[5.5px] border-[#1db954] bg-white' : 'border-[1.5px] border-[#c7c7cc] bg-white'}`} />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLangSheetOpen(false)}
                    className="w-full py-4 border-t border-neutral-100 text-center text-[15px] font-medium text-[#1a1a1a] active:bg-neutral-50"
                  >
                    {T.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* FULL-SCREEN 6: Structured 1-Screen Privacy Policy (Back returns to Settings) */}
        {privacyOpen && (
          <div className="absolute inset-0 z-[58] bg-white text-[#1a1a1a] flex flex-col">
            <header className="px-4 py-3.5 border-b border-neutral-100 flex items-center gap-3 shrink-0 bg-white">
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                aria-label={T.back}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a]"
              >
                <ChevronLeft className="w-6 h-6 stroke-[1.9]" />
              </button>
              <h2 className="text-[17.5px] font-semibold text-[#1a1a1a]">{T.privacyPolicy}</h2>
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {T.privacyBlocks.map((b) => (
                <div key={b.h} className="space-y-1.5">
                  <h3 className="text-[14px] font-semibold text-[#15803d]">{b.h}</h3>
                  <p className="text-[13px] text-[#525252] leading-relaxed">{b.p}</p>
                </div>
              ))}
            </div>

            <footer className="py-4 border-t border-neutral-100 text-center text-[12px] text-[#9e9e9e] shrink-0">
              {T.privacyFooter}
            </footer>
          </div>
        )}

        {/* Smooth 0.7s Brand Launch Splash Screen (large centered REava logo fading smoothly into alarms) */}
        {splashPhase !== 'gone' && (
          <div
            className={`absolute inset-0 z-[80] bg-white flex flex-col items-center justify-center transition-opacity duration-300 pointer-events-none ${
              splashPhase === 'fade' ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <div className="scale-[1.45]">
              <ReavaLogo size={36} subtitle={T.appSubtitle} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
