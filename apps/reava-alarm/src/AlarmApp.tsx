import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock, Layers, Plus, Trash2, Volume2, X, Check, Upload, BellRing
} from 'lucide-react';
import { ReavaLogo, dbGet, dbSet } from '@reava/core';

type BuiltinToneId = 'doux' | 'carillon' | 'aube' | 'zen' | 'classique' | 'radar' | 'bip' | 'urgent';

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
  tone: string; // BuiltinToneId or CustomAudioTone.id
  snoozeMin: number;
  groupIds: string[];
}

interface AlarmGroup {
  id: string;
  name: string;
  tone: string;
  enabled: boolean;
}

const BUILTIN_TONES: { id: BuiltinToneId; label: string }[] = [
  { id: 'doux', label: 'Doux' },
  { id: 'carillon', label: 'Carillon' },
  { id: 'aube', label: 'Aube' },
  { id: 'zen', label: 'Zen' },
  { id: 'classique', label: 'Classique' },
  { id: 'radar', label: 'Radar' },
  { id: 'bip', label: 'Bip rapide' },
  { id: 'urgent', label: 'Urgent' },
];

const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const STORAGE_KEY = 'reava_alarm_clean_v4';

const INITIAL_GROUPS: AlarmGroup[] = [
  { id: 'grp-morning', name: 'Routine Matinale', tone: 'doux', enabled: true },
  { id: 'grp-focus', name: 'Journée Focus', tone: 'carillon', enabled: false },
];

const INITIAL_ALARMS: AlarmItem[] = [
  { id: 'a1', time: '06:00', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'doux', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a2', time: '06:20', label: '', days: [0, 1, 2, 3, 4], enabled: true, tone: 'doux', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a3', time: '06:40', label: 'Départ', days: [0, 1, 2, 3, 4], enabled: true, tone: 'doux', snoozeMin: 5, groupIds: ['grp-morning'] },
  { id: 'a4', time: '09:00', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'carillon', snoozeMin: 5, groupIds: ['grp-focus'] },
  { id: 'a5', time: '11:00', label: '', days: [0, 1, 2, 3, 4], enabled: false, tone: 'carillon', snoozeMin: 5, groupIds: ['grp-focus'] },
  { id: 'a6', time: '22:30', label: '', days: [], enabled: false, tone: 'zen', snoozeMin: 10, groupIds: [] },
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
    doux: { freqs: [392, 493.88, 587.33], type: 'sine', gap: 0.18 },
    carillon: { freqs: [523.25, 659.25, 783.99, 1046.5], type: 'sine', gap: 0.14 },
    aube: { freqs: [329.63, 392, 523.25, 659.25], type: 'triangle', gap: 0.2 },
    zen: { freqs: [261.63, 392, 523.25], type: 'sine', gap: 0.26 },
    classique: { freqs: [784, 784, 784], type: 'square', gap: 0.16 },
    radar: { freqs: [880, 987.77, 880], type: 'triangle', gap: 0.15 },
    bip: { freqs: [1200, 1200, 1200, 1200], type: 'sine', gap: 0.1 },
    urgent: { freqs: [1046.5, 880, 1046.5, 880], type: 'sawtooth', gap: 0.12 },
  };
  const pat = patterns[(toneId as BuiltinToneId)] || patterns.doux;

  const playBurst = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    pat.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pat.type;
      osc.frequency.setValueAtTime(f, now + idx * pat.gap);
      gain.gain.setValueAtTime(0.001, now + idx * pat.gap);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * pat.gap + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * pat.gap + pat.gap + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * pat.gap);
      osc.stop(now + idx * pat.gap + pat.gap + 0.1);
    });
  };

  playBurst();
  timer = setInterval(playBurst, 1600);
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

function getNextAlarmSummary(alarms: AlarmItem[], now: Date): string {
  const active = alarms.filter((a) => a.enabled);
  if (active.length === 0) return 'Aucune alarme active';
  const curMin = now.getHours() * 60 + now.getMinutes();
  let bestDelta = Infinity;
  let bestTime = '';
  for (const a of active) {
    const [h, m] = a.time.split(':').map(Number);
    let delta = h * 60 + m - curMin;
    if (delta <= 0) delta += 24 * 60;
    if (delta < bestDelta) {
      bestDelta = delta;
      bestTime = a.time;
    }
  }
  const hrs = Math.floor(bestDelta / 60);
  const mins = bestDelta % 60;
  return `Prochaine : ${bestTime} (dans ${hrs}h ${String(mins).padStart(2, '0')}m)`;
}

export function AlarmApp() {
  const [tab, setTab] = useState<'alarms' | 'groups'>('alarms');
  const [now, setNow] = useState(() => new Date());
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw).alarms || INITIAL_ALARMS;
    } catch { /* ignore */ }
    return INITIAL_ALARMS;
  });
  const [groups, setGroups] = useState<AlarmGroup[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw).groups || INITIAL_GROUPS;
    } catch { /* ignore */ }
    return INITIAL_GROUPS;
  });
  const [customTones, setCustomTones] = useState<CustomAudioTone[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw).customTones || [];
    } catch { /* ignore */ }
    return [];
  });

  // Ringing state
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const stopToneRef = useRef<(() => void) | null>(null);
  const lastTriggeredRef = useRef<string>('');

  // Create / Edit Individual Alarm Modal
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [formTime, setFormTime] = useState('07:00');
  const [formLabel, setFormLabel] = useState('');
  const [formDays, setFormDays] = useState<number[]>([]);
  const [formTone, setFormTone] = useState<string>('doux');
  const [formSnooze, setFormSnooze] = useState(5);

  // Create / Edit Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [grpMode, setGrpMode] = useState<'select' | 'interval'>('select');
  const [grpName, setGrpName] = useState('');
  const [grpTone, setGrpTone] = useState<string>('doux');
  const [selectedAlarmIds, setSelectedAlarmIds] = useState<string[]>([]);
  const [grpStart, setGrpStart] = useState('06:30');
  const [grpInterval, setGrpInterval] = useState(15);
  const [grpCount, setGrpCount] = useState(4);
  const [grpDays, setGrpDays] = useState<number[]>([0, 1, 2, 3, 4]);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ alarms, groups, customTones }));
    } catch { /* ignore */ }
  }, [alarms, groups, customTones]);

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNow(d);
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const dayIdx = (d.getDay() + 6) % 7;
      const key = `${d.toDateString()}-${hhmm}`;
      if (d.getSeconds() === 0 && lastTriggeredRef.current !== key) {
        const match = alarms.find((a) => a.enabled && a.time === hhmm && (a.days.length === 0 || a.days.includes(dayIdx)));
        if (match) {
          lastTriggeredRef.current = key;
          void triggerRing(match);
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [alarms, customTones]);

  const triggerRing = async (alarm: AlarmItem) => {
    stopToneRef.current?.();
    setRingingAlarm(alarm);
    stopToneRef.current = await playToneOrCustomAudio(alarm.tone, customTones);
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  };

  const stopRing = () => {
    stopToneRef.current?.();
    stopToneRef.current = null;
    setRingingAlarm(null);
  };

  const snoozeRing = () => {
    if (!ringingAlarm) return;
    const snoozedTime = addMinutesToTime(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      ringingAlarm.snoozeMin
    );
    setAlarms((prev) => [
      { ...ringingAlarm, id: `snooze-${Date.now()}`, time: snoozedTime, label: 'Répétition', enabled: true, groupIds: [] },
      ...prev,
    ]);
    stopRing();
  };

  const handleUploadCustomAudio = async (e: React.ChangeEvent<HTMLInputElement>, target: 'alarm' | 'group') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `custom-${Date.now()}`;
    const blobKey = `alarm-audio-${id}`;
    await dbSet('kv', blobKey, file);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 28);
    const entry: CustomAudioTone = { id, name: cleanName, blobKey };
    setCustomTones((prev) => [...prev, entry]);
    if (target === 'alarm') setFormTone(id);
    else setGrpTone(id);
    e.target.value = '';
  };

  const openNewAlarm = () => {
    setEditingAlarmId(null);
    setFormTime('07:00');
    setFormLabel('');
    setFormDays([]);
    setFormTone('doux');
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
      const item: AlarmItem = {
        id: `a-${Date.now()}`,
        time: formTime,
        label: formLabel.trim(),
        days: formDays,
        enabled: true,
        tone: formTone,
        snoozeMin: formSnooze,
        groupIds: [],
      };
      setAlarms((prev) => [...prev, item].sort((a, b) => a.time.localeCompare(b.time)));
    }
    setAlarmModalOpen(false);
  };

  const openNewGroup = () => {
    setEditingGroupId(null);
    setGrpMode('select');
    setGrpName('');
    setGrpTone('doux');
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
    setGrpTone(g.tone || 'doux');
    setSelectedAlarmIds(alarms.filter((a) => a.groupIds.includes(g.id)).map((a) => a.id));
    setGroupModalOpen(true);
  };

  const saveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const id = editingGroupId || `grp-${Date.now()}`;
    const existing = groups.find((g) => g.id === id);
    const enabled = existing ? existing.enabled : true;
    const updatedGroup: AlarmGroup = {
      id,
      name: grpName.trim() || 'Groupe',
      tone: grpTone,
      enabled,
    };

    setGroups((prev) =>
      editingGroupId ? prev.map((g) => (g.id === id ? updatedGroup : g)) : [updatedGroup, ...prev]
    );

    if (grpMode === 'select') {
      setAlarms((prev) =>
        prev.map((a) => {
          const shouldInclude = selectedAlarmIds.includes(a.id);
          const hasIt = a.groupIds.includes(id);
          let nextGroups = a.groupIds;
          if (shouldInclude && !hasIt) nextGroups = [...a.groupIds, id];
          if (!shouldInclude && hasIt) nextGroups = a.groupIds.filter((gid) => gid !== id);
          return {
            ...a,
            groupIds: nextGroups,
            tone: shouldInclude ? grpTone : a.tone,
            enabled: shouldInclude ? enabled : a.enabled,
          };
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

  const deleteGroup = (id: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== id));
    setAlarms((prev) => prev.map((a) => ({ ...a, groupIds: a.groupIds.filter((gid) => gid !== id) })));
    setGroupModalOpen(false);
  };

  const toggleGroup = (groupId: string) => {
    const grp = groups.find((g) => g.id === groupId);
    if (!grp) return;
    const nextEnabled = !grp.enabled;
    setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, enabled: nextEnabled } : g)));
    setAlarms((prev) =>
      prev.map((a) => (a.groupIds.includes(groupId) ? { ...a, enabled: nextEnabled } : a))
    );
  };

  const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#f2f2f2]">
      <div className="w-full h-full sm:max-w-[430px] sm:max-h-[860px] sm:rounded-[28px] sm:border sm:border-neutral-200 bg-white text-[#1a1a1a] flex flex-col overflow-hidden shadow-xl relative">
        {/* REava Header + Calm Clock Band */}
        <header className="px-5 pt-4 pb-3 bg-white border-b border-neutral-100 flex items-center justify-between shrink-0">
          <ReavaLogo size={26} subtitle="Alarme" />
          <button
            onClick={() => (tab === 'alarms' ? openNewAlarm() : openNewGroup())}
            aria-label="Ajouter"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-[#1a1a1a] transition"
          >
            <Plus className="w-6 h-6 stroke-[1.8]" />
          </button>
        </header>

        <div className="px-6 py-4 bg-[#fafafa] border-b border-neutral-100 text-center space-y-1 shrink-0">
          <div className="text-[42px] font-light leading-none tracking-tight text-[#1a1a1a] reava-tabular">{timeStr}</div>
          <div className="text-[12px] capitalize text-[#8e8e93]">{dateStr}</div>
          <div className="pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#f0faf3] text-[#1db954] text-[11px] font-medium">
              <BellRing className="w-3 h-3" />
              {getNextAlarmSummary(alarms, now)}
            </span>
          </div>
        </div>

        {/* Pure-White Calm List (intact) */}
        <main className="flex-1 overflow-y-auto px-6 pb-24 divide-y divide-neutral-100 bg-white">
          {tab === 'alarms' ? (
            alarms.map((a) => (
              <div
                key={a.id}
                onClick={() => openEditAlarm(a)}
                className="py-5 flex items-center justify-between gap-4 cursor-pointer active:bg-neutral-50 transition"
              >
                <div className="min-w-0">
                  <div className={`text-[36px] font-light leading-none tracking-tight reava-tabular ${a.enabled ? 'text-[#1a1a1a]' : 'text-[#9e9e9e]'}`}>
                    {a.time}
                  </div>
                  <div className="text-[12px] text-[#a3a3a3] mt-1.5 truncate">
                    {formatSuccinctSubtitle(a.days, a.label)}
                  </div>
                </div>

                <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setAlarms((prev) => prev.map((it) => (it.id === a.id ? { ...it, enabled: !it.enabled } : it)))}
                    aria-label="Activer ou désactiver"
                    className={`w-[46px] h-[26px] rounded-full p-[3px] transition flex items-center ${
                      a.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="divide-y divide-neutral-100">
              {groups.map((grp) => {
                const grpAlarms = alarms.filter((a) => a.groupIds.includes(grp.id));
                return (
                  <div
                    key={grp.id}
                    onClick={() => openEditGroup(grp)}
                    className="py-5 space-y-2.5 cursor-pointer active:bg-neutral-50 transition"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className={`text-[18px] font-medium truncate ${grp.enabled ? 'text-[#1a1a1a]' : 'text-[#8e8e93]'}`}>
                          {grp.name}
                        </div>
                        <div className="text-[12px] text-[#9e9e9e] mt-0.5">
                          {grpAlarms.length} {grpAlarms.length > 1 ? 'alarmes' : 'alarme'}
                        </div>
                      </div>

                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => toggleGroup(grp.id)}
                          aria-label={`Activer ${grp.name}`}
                          className={`w-[46px] h-[26px] rounded-full p-[3px] transition flex items-center ${
                            grp.enabled ? 'bg-[#1db954] justify-end' : 'bg-[#c7c7cc] justify-start'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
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
                            className={`px-2.5 py-1 rounded-md text-[12px] reava-tabular border ${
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
        </main>

        {/* Soft Neutral Bottom Bar */}
        <nav className="absolute bottom-0 left-0 right-0 bg-[#f7f7f7] border-t border-neutral-200/80 px-6 py-2 pb-safe flex items-center justify-around">
          <button
            onClick={() => setTab('alarms')}
            className={`flex flex-col items-center justify-center min-w-[88px] min-h-[46px] transition ${
              tab === 'alarms' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <AlarmClock className="w-5 h-5" />
            <span className="text-[11px] font-medium mt-0.5">Alarme</span>
          </button>
          <button
            onClick={() => setTab('groups')}
            className={`flex flex-col items-center justify-center min-w-[88px] min-h-[46px] transition ${
              tab === 'groups' ? 'text-[#1db954]' : 'text-[#9e9e9e]'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[11px] font-medium mt-0.5">Groupes</span>
          </button>
        </nav>

        {/* Create / Edit Individual Alarm Modal */}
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
                  <optgroup label="Sons intégrés">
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
                  onClick={() => void triggerRing({ id: 'test', time: formTime, label: formLabel || 'Test', days: formDays, enabled: true, tone: formTone, snoozeMin: formSnooze, groupIds: [] })}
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

        {/* Create / Edit Group Modal: Select existing alarms OR Generate by interval + Group Audio */}
        {groupModalOpen && (
          <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setGroupModalOpen(false)}>
            <form onSubmit={saveGroup} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white text-[#1a1a1a] p-5 space-y-3 shadow-2xl max-h-[88vh] flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-base">{editingGroupId ? 'Modifier le groupe' : 'Nouveau groupe'}</h3>
                <button type="button" onClick={() => setGroupModalOpen(false)} className="p-1 text-neutral-400"><X className="w-5 h-5" /></button>
              </div>

              <input value={grpName} onChange={(e) => setGrpName(e.target.value)} placeholder="Nom du groupe" className="w-full px-4 py-2.5 rounded-xl bg-neutral-100 text-sm outline-none" />

              {/* Group Sound Selector + Custom Audio Upload */}
              <div className="flex gap-2 items-center text-xs">
                <select value={grpTone} onChange={(e) => setGrpTone(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-neutral-100 font-medium">
                  <optgroup label="Sons intégrés">
                    {BUILTIN_TONES.map((t) => <option key={t.id} value={t.id}>Son : {t.label}</option>)}
                  </optgroup>
                  {customTones.length > 0 && (
                    <optgroup label="Mes audios">
                      {customTones.map((c) => <option key={c.id} value={c.id}>Audio : {c.name}</option>)}
                    </optgroup>
                  )}
                </select>
                <label className="cursor-pointer px-3 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 font-medium inline-flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#1db954]" /> Audio
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleUploadCustomAudio(e, 'group')} />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setGrpMode('select')}
                  className={`py-1.5 rounded-lg transition ${grpMode === 'select' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}
                >
                  Sélectionner
                </button>
                <button
                  type="button"
                  onClick={() => setGrpMode('interval')}
                  className={`py-1.5 rounded-lg transition ${grpMode === 'interval' ? 'bg-white text-[#1a1a1a] shadow-sm' : 'text-neutral-500'}`}
                >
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
                        onClick={() =>
                          setSelectedAlarmIds((prev) => (checked ? prev.filter((x) => x !== a.id) : [...prev, a.id]))
                        }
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
                    onClick={() => deleteGroup(editingGroupId)}
                    className="px-4 py-3 rounded-2xl bg-neutral-100 text-rose-600"
                    aria-label="Supprimer le groupe"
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

        {/* Calm Fullscreen Ringing Overlay */}
        {ringingAlarm && (
          <div className="fixed inset-0 z-50 bg-white text-[#1a1a1a] flex flex-col items-center justify-between p-8 py-16">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#1db954]/15 flex items-center justify-center animate-pulse">
                <Volume2 className="w-8 h-8 text-[#1db954]" />
              </div>
              <div className="text-6xl font-light pt-6 reava-tabular">{ringingAlarm.time}</div>
              {ringingAlarm.label && <div className="text-base text-neutral-500">{ringingAlarm.label}</div>}
            </div>

            <div className="w-full max-w-xs space-y-3">
              <button onClick={snoozeRing} className="w-full py-4 rounded-2xl bg-neutral-100 font-medium text-sm text-[#1a1a1a]">
                Répéter ({ringingAlarm.snoozeMin} min)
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
