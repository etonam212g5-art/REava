import React, { useEffect, useState } from 'react';
import {
  Presentation, Plus, Trash2, Play, Download, ChevronLeft, ChevronRight, X, Type, Square, Sparkles
} from 'lucide-react';
import { dbGet, dbSet } from '@reava/core';

interface SlideElement {
  id: string;
  kind: 'title' | 'body' | 'badge';
  text: string;
  x: number; // %
  y: number; // %
  w: number; // %
  fontSize: number;
  color: string;
  bg?: string;
}

interface Slide {
  id: string;
  theme: 'dark' | 'indigo' | 'light' | 'emerald';
  notes: string;
  elements: SlideElement[];
}

const THEMES: Record<Slide['theme'], { bg: string; pptxBg: string; label: string; text: string }> = {
  dark: { bg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', pptxBg: '0F172A', label: 'Executive Dark', text: '#f8fafc' },
  indigo: { bg: 'linear-gradient(135deg, #312e81 0%, #0284c7 100%)', pptxBg: '312E81', label: 'Indigo Tech', text: '#ffffff' },
  light: { bg: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)', pptxBg: 'F8FAFC', label: 'Clean Corporate', text: '#0f172a' },
  emerald: { bg: 'linear-gradient(135deg, #064e3b 0%, #0f766e 100%)', pptxBg: '064E3B', label: 'Emerald Growth', text: '#ffffff' },
};

const DEFAULT_SLIDES: Slide[] = [
  {
    id: 's1',
    theme: 'dark',
    notes: 'Commencer par la vision globale de REava : une seule plateforme unifiée pour travailler, collaborer et créer.',
    elements: [
      { id: 'e1', kind: 'badge', text: 'REAVA SUITE 2026', x: 8, y: 16, w: 30, fontSize: 13, color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
      { id: 'e2', kind: 'title', text: 'REava — L’Écosystème Tout-en-Un', x: 8, y: 30, w: 84, fontSize: 40, color: '#ffffff' },
      { id: 'e3', kind: 'body', text: 'REava Office • REava Notes IA • REavaTok • REava Pitch\nUne expérience fluide sur Desktop & Mobile.', x: 8, y: 58, w: 78, fontSize: 19, color: '#cbd5e1' },
    ],
  },
  {
    id: 's2',
    theme: 'indigo',
    notes: 'Expliquer la douleur client : fragmentation entre 6 outils coûteux et perte de contexte entre réunions et documents.',
    elements: [
      { id: 'e4', kind: 'title', text: 'Le Problème : La Fragmentation Digitale', x: 8, y: 12, w: 84, fontSize: 32, color: '#ffffff' },
      { id: 'e5', kind: 'body', text: '• Les équipes jonglent entre 6+ logiciels non connectés.\n• 45% des décisions de réunion ne sont jamais documentées.\n• Les fondateurs manquent d’un outil dédié pour préparer leurs Q&A investisseurs.', x: 8, y: 34, w: 84, fontSize: 20, color: '#e0f2fe' },
    ],
  },
  {
    id: 's3',
    theme: 'light',
    notes: 'Montrer l’architecture REava : chaque outil existe en version solo ET rassemblé dans le Hub REava.',
    elements: [
      { id: 'e6', kind: 'title', text: 'Notre Solution : 4 Piliers, 1 Bannière', x: 8, y: 12, w: 84, fontSize: 32, color: '#0f172a' },
      { id: 'e7', kind: 'body', text: '1. REava Office — Word, Excel avec formules & PowerPoint exportables.\n2. REava Notes — Carnet automatique + Visio WebRTC & Notes IA + Version Mobile.\n3. REavaTok — Plateforme vidéo verticale courte haute performance.\n4. REava Pitch — Carnet de pitch & Banque de questions investisseurs.', x: 8, y: 32, w: 84, fontSize: 18, color: '#334155' },
    ],
  },
];

export function PowerPointEditor() {
  const [deckTitle, setDeckTitle] = useState('REava_Executive_Deck');
  const [slides, setSlides] = useState<Slide[]>(DEFAULT_SLIDES);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>('e2');
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    (async () => {
      const saved = await dbGet<{ title: string; slides: Slide[] }>('office', 'pptx_current');
      if (saved?.slides?.length) {
        setDeckTitle(saved.title);
        setSlides(saved.slides);
      }
    })();
  }, []);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      if (e.key === 'ArrowRight' || e.key === ' ') setActiveIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setActiveIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, slides.length]);

  const persist = (next: Slide[], title = deckTitle) => {
    setSlides(next);
    void dbSet('office', 'pptx_current', { title, slides: next, updatedAt: Date.now() });
  };

  const slide = slides[activeIdx] || slides[0];
  const selectedEl = slide.elements.find((e) => e.id === selectedElId) || null;

  const updateSlide = (patch: Partial<Slide>) => {
    const next = slides.map((s, idx) => (idx === activeIdx ? { ...s, ...patch } : s));
    persist(next);
  };

  const updateEl = (id: string, patch: Partial<SlideElement>) => {
    const next = slides.map((s, idx) =>
      idx === activeIdx
        ? { ...s, elements: s.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)) }
        : s
    );
    persist(next);
  };

  const addSlide = () => {
    const newSlide: Slide = {
      id: `s-${Date.now()}`,
      theme: slide.theme,
      notes: '',
      elements: [
        { id: `el-${Date.now()}-1`, kind: 'title', text: 'Titre de la Diapositive', x: 8, y: 14, w: 84, fontSize: 32, color: THEMES[slide.theme].text },
        { id: `el-${Date.now()}-2`, kind: 'body', text: '• Point clé 1\n• Point clé 2\n• Point clé 3', x: 8, y: 36, w: 84, fontSize: 20, color: THEMES[slide.theme].text },
      ],
    };
    const next = [...slides, newSlide];
    persist(next);
    setActiveIdx(next.length - 1);
  };

  const handleExportPptx = async () => {
    const { default: PptxGenJS } = await import('pptxgenjs');
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    pptx.title = deckTitle;
    pptx.author = 'REava Office';

    for (const s of slides) {
      const pSlide = pptx.addSlide();
      pSlide.background = { color: THEMES[s.theme].pptxBg };
      if (s.notes) pSlide.addNotes(s.notes);
      for (const el of s.elements) {
        pSlide.addText(el.text, {
          x: `${el.x}%`,
          y: `${el.y}%`,
          w: `${el.w}%`,
          fontSize: Math.max(11, Math.round(el.fontSize * 0.72)),
          color: el.color.replace('#', ''),
          bold: el.kind === 'title' || el.kind === 'badge',
          valign: 'top',
        });
      }
    }
    await pptx.writeFile({ fileName: `${deckTitle}.pptx` });
  };

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-slate-950">
      {/* Top Ribbon */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400">
            <Presentation className="w-4 h-4" />
          </div>
          <input
            value={deckTitle}
            onChange={(e) => setDeckTitle(e.target.value)}
            className="font-bold text-sm bg-transparent text-slate-900 dark:text-white border-b border-transparent focus:border-orange-500 outline-none px-1"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={addSlide}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Plus className="w-3.5 h-3.5" /> Nouvelle Slide
          </button>
          <button
            onClick={() => {
              const id = `el-${Date.now()}`;
              updateSlide({
                elements: [
                  ...slide.elements,
                  { id, kind: 'body', text: 'Nouveau bloc de texte', x: 12, y: 68, w: 60, fontSize: 18, color: THEMES[slide.theme].text },
                ],
              });
              setSelectedElId(id);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Type className="w-3.5 h-3.5" /> + Texte
          </button>
          <button
            onClick={() => {
              const id = `el-${Date.now()}`;
              updateSlide({
                elements: [
                  ...slide.elements,
                  { id, kind: 'badge', text: 'KPI : +240% Croissance', x: 58, y: 74, w: 32, fontSize: 15, color: '#ffffff', bg: 'rgba(99,102,241,0.85)' },
                ],
              });
              setSelectedElId(id);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Square className="w-3.5 h-3.5" /> + Carte KPI
          </button>
          <button
            onClick={() => setPresenting(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm"
          >
            <Play className="w-3.5 h-3.5" /> Présenter
          </button>
          <button
            onClick={handleExportPptx}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-orange-600 hover:bg-orange-500 text-white shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Exporter .pptx
          </button>
        </div>
      </div>

      {/* Main Studio */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Slide Strip */}
        <div className="w-44 sm:w-52 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 overflow-y-auto space-y-2.5">
          {slides.map((s, idx) => (
            <div key={s.id} className="group relative">
              <button
                onClick={() => {
                  setActiveIdx(idx);
                  setSelectedElId(null);
                }}
                style={{ background: THEMES[s.theme].bg }}
                className={`w-full aspect-video rounded-lg p-2 text-left transition overflow-hidden border-2 ${
                  idx === activeIdx ? 'border-orange-500 shadow-md' : 'border-transparent hover:border-slate-400'
                }`}
              >
                <div className="text-[10px] font-bold opacity-70" style={{ color: THEMES[s.theme].text }}>
                  Slide {idx + 1}
                </div>
                <div className="text-[11px] font-bold truncate mt-1" style={{ color: THEMES[s.theme].text }}>
                  {s.elements.find((e) => e.kind === 'title')?.text || 'Sans titre'}
                </div>
              </button>
              {slides.length > 1 && (
                <button
                  onClick={() => {
                    const next = slides.filter((_, i) => i !== idx);
                    persist(next);
                    setActiveIdx(Math.max(0, activeIdx - 1));
                  }}
                  className="hidden group-hover:flex absolute top-1.5 right-1.5 p-1 rounded bg-black/60 text-white hover:bg-rose-600"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Center 16:9 Stage + Speaker Notes */}
        <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-y-auto items-center justify-between gap-4">
          <div
            style={{ background: THEMES[slide.theme].bg }}
            className="relative w-full max-w-[880px] aspect-video rounded-xl shadow-2xl overflow-hidden border border-slate-300/40 dark:border-slate-700"
          >
            {slide.elements.map((el) => (
              <div
                key={el.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElId(el.id);
                }}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.w}%`,
                  fontSize: `${el.fontSize}px`,
                  color: el.color,
                  backgroundColor: el.bg,
                }}
                className={`absolute rounded-lg p-2 transition cursor-text ${
                  selectedElId === el.id ? 'ring-2 ring-orange-400 ring-offset-2 ring-offset-transparent' : 'hover:ring-1 hover:ring-white/40'
                }`}
              >
                <textarea
                  value={el.text}
                  onChange={(e) => updateEl(el.id, { text: e.target.value })}
                  rows={el.kind === 'body' ? 4 : 1}
                  className={`w-full bg-transparent outline-none resize-none leading-snug ${
                    el.kind === 'title' ? 'font-extrabold tracking-tight' : el.kind === 'badge' ? 'font-bold uppercase tracking-wider' : 'font-normal'
                  }`}
                  style={{ color: el.color, fontSize: 'inherit' }}
                />
              </div>
            ))}
          </div>

          <div className="w-full max-w-[880px] bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Notes de l’orateur (Slide {activeIdx + 1})
            </label>
            <textarea
              value={slide.notes}
              onChange={(e) => updateSlide({ notes: e.target.value })}
              rows={2}
              placeholder="Ajoutez vos notes de présentation..."
              className="w-full mt-1 text-sm bg-transparent text-slate-800 dark:text-slate-200 outline-none resize-none"
            />
          </div>
        </div>

        {/* Right Inspector */}
        <div className="hidden xl:block w-64 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-4 space-y-5 overflow-y-auto">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-orange-500" /> Thème de la Slide
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(THEMES) as Slide['theme'][]).map((t) => (
                <button
                  key={t}
                  onClick={() => updateSlide({ theme: t })}
                  className={`p-2 rounded-lg text-xs font-semibold border text-left ${
                    slide.theme === t ? 'border-orange-500 ring-1 ring-orange-500' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="h-5 rounded mb-1" style={{ background: THEMES[t].bg }} />
                  <span className="text-slate-700 dark:text-slate-200">{THEMES[t].label}</span>
                </button>
              ))}
            </div>
          </div>

          {selectedEl && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Élément sélectionné</h4>
                <button
                  onClick={() => {
                    updateSlide({ elements: slide.elements.filter((e) => e.id !== selectedEl.id) });
                    setSelectedElId(null);
                  }}
                  className="text-xs text-rose-500 hover:underline"
                >
                  Supprimer
                </button>
              </div>
              <label className="block text-xs text-slate-500">
                Taille police ({selectedEl.fontSize}px)
                <input
                  type="range"
                  min={12}
                  max={56}
                  value={selectedEl.fontSize}
                  onChange={(e) => updateEl(selectedEl.id, { fontSize: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />
              </label>
              <label className="block text-xs text-slate-500">
                Position Y ({selectedEl.y}%)
                <input
                  type="range"
                  min={5}
                  max={82}
                  value={selectedEl.y}
                  onChange={(e) => updateEl(selectedEl.id, { y: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />
              </label>
              <label className="block text-xs text-slate-500">
                Couleur texte
                <input
                  type="color"
                  value={selectedEl.color}
                  onChange={(e) => updateEl(selectedEl.id, { color: e.target.value })}
                  className="block mt-1 w-full h-8 rounded cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Presenter Modal */}
      {presenting && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-4">
          <div
            style={{ background: THEMES[slide.theme].bg }}
            className="relative w-full max-w-6xl aspect-video rounded-xl overflow-hidden shadow-2xl"
          >
            {slide.elements.map((el) => (
              <div
                key={el.id}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.w}%`,
                  fontSize: `${el.fontSize * 1.15}px`,
                  color: el.color,
                  backgroundColor: el.bg,
                }}
                className="absolute p-2 whitespace-pre-wrap leading-snug"
              >
                <div className={el.kind === 'title' ? 'font-extrabold' : el.kind === 'badge' ? 'font-bold uppercase' : ''}>
                  {el.text}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-4 text-white">
            <button onClick={() => setActiveIdx((i) => Math.max(0, i - 1))} className="p-2 rounded-full bg-white/10 hover:bg-white/20">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">
              {activeIdx + 1} / {slides.length}
            </span>
            <button onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))} className="p-2 rounded-full bg-white/10 hover:bg-white/20">
              <ChevronRight className="w-5 h-5" />
            </button>
            <button onClick={() => setPresenting(false)} className="ml-4 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold flex items-center gap-1">
              <X className="w-4 h-4" /> Quitter (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
