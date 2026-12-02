import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, AlignLeft, AlignCenter, AlignRight,
  List, ListOrdered, CheckSquare, Table as TableIcon, Undo2, Redo2, Download, Upload, Printer,
  Sparkles, FileText, Highlighter, Quote, Plus, Check
} from 'lucide-react';
import { dbGet, dbSet, callReavaAI } from '@reava/core';

const WORD_TEMPLATES: Record<string, { title: string; html: string }> = {
  proposal: {
    title: 'Proposition Stratégique REava',
    html: `<h1>Proposition Stratégique — Projet REava</h1>
<p><strong>Date :</strong> ${new Date().toLocaleDateString('fr-FR')} &nbsp;|&nbsp; <strong>Statut :</strong> Version Exécutive</p>
<h2>1. Synthèse Exécutive</h2>
<p>Ce document présente la feuille de route produit et commerciale visant à unifier la productivité bureautique, la prise de notes vidéo IA et l'engagement vidéo court sous une seule plateforme moderne.</p>
<h2>2. Objectifs Clés Q1–Q2</h2>
<ul>
  <li>Déployer une suite bureautique 100% web compatible <code>.docx</code>, <code>.xlsx</code> et <code>.pptx</code>.</li>
  <li>Automatiser les comptes-rendus de visioconférence grâce à l'IA et la transcription temps réel.</li>
  <li>Offrir une expérience mobile PWA fluide pour la capture de notes en déplacement.</li>
</ul>
<h2>3. Jalons & Responsables</h2>
<table>
  <tr><th>Phase</th><th>Livrable</th><th>Statut</th></tr>
  <tr><td>Phase 1</td><td>REava Office (Word, Excel, PowerPoint)</td><td>En cours</td></tr>
  <tr><td>Phase 2</td><td>REava Notes + Vidéo IA & Mobile PWA</td><td>Validé</td></tr>
  <tr><td>Phase 3</td><td>REavaTok & REava Pitch Investisseurs</td><td>Planifié</td></tr>
</table>
<blockquote>« L'excellence n'est pas un acte, mais une habitude intégrée dans chaque pixel du produit. »</blockquote>`,
  },
  memo: {
    title: 'Compte-Rendu de Direction',
    html: `<h1>Compte-Rendu de Réunion</h1>
<p><strong>Participants :</strong> Équipe Produit, Tech, Business</p>
<h2>Décisions Actées</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="true"><p>Architecture monorepo REava Hub + versions solo validée</p></li>
  <li data-type="taskItem" data-checked="false"><p>Préparer la démo investisseurs avec REava Pitch</p></li>
  <li data-type="taskItem" data-checked="false"><p>Publier la version mobile PWA de REava Notes</p></li>
</ul>`,
  },
  blank: {
    title: 'Document Sans Titre',
    html: '<h1>Nouveau Document</h1><p>Commencez à rédiger votre document ici...</p>',
  },
};

export function WordEditor() {
  const [docTitle, setDocTitle] = useState('Proposition Stratégique REava');
  const [ribbonTab, setRibbonTab] = useState<'fichier' | 'accueil' | 'insertion' | 'mise-en-page' | 'revision'>('accueil');
  const [savedNotice, setSavedNotice] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [zoom, setZoom] = useState(100);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: WORD_TEMPLATES.proposal.html,
    onUpdate: ({ editor: ed }) => {
      void dbSet('office', 'word_current', { title: docTitle, html: ed.getHTML(), updatedAt: Date.now() });
    },
  });

  useEffect(() => {
    (async () => {
      const saved = await dbGet<{ title: string; html: string }>('office', 'word_current');
      if (saved && editor) {
        setDocTitle(saved.title);
        editor.commands.setContent(saved.html);
      }
    })();
  }, [editor]);

  const handleSave = async () => {
    if (!editor) return;
    await dbSet('office', 'word_current', { title: docTitle, html: editor.getHTML(), updatedAt: Date.now() });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1400);
  };

  const handleImportDocx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    try {
      const mammoth = await import('mammoth');
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      setDocTitle(file.name.replace(/\.docx$/i, ''));
      editor.commands.setContent(result.value || '<p></p>');
      await handleSave();
    } catch (err) {
      alert('Impossible de lire ce fichier .docx : ' + String(err));
    }
    e.target.value = '';
  };

  const handleExportDocx = async () => {
    if (!editor) return;
    const [{ Document, Packer, Paragraph, TextRun, HeadingLevel }, { saveAs }] = await Promise.all([
      import('docx'),
      import('file-saver'),
    ]);
    const parser = new DOMParser();
    const dom = parser.parseFromString(editor.getHTML(), 'text/html');
    const paragraphs: InstanceType<typeof Paragraph>[] = [];

    dom.body.childNodes.forEach((node) => {
      const el = node as HTMLElement;
      const text = el.textContent?.trim() || '';
      if (!text) return;
      if (el.tagName === 'H1') {
        paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { after: 200 } }));
      } else if (el.tagName === 'H2') {
        paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { after: 150 } }));
      } else if (el.tagName === 'H3') {
        paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_3, spacing: { after: 120 } }));
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        el.querySelectorAll('li').forEach((li) => {
          paragraphs.push(new Paragraph({ text: `• ${li.textContent?.trim() || ''}`, spacing: { after: 80 } }));
        });
      } else {
        paragraphs.push(new Paragraph({ children: [new TextRun({ text, size: 22 })], spacing: { after: 140 } }));
      }
    });

    const doc = new Document({
      sections: [{ properties: {}, children: paragraphs.length ? paragraphs : [new Paragraph('')] }],
    });
    const blob = await Packer.toBlob(doc);
    saveAs(blob, `${docTitle.replace(/[^a-z0-9\-_ ]/gi, '_') || 'REava_Document'}.docx`);
  };

  const handleAIAssist = async () => {
    if (!editor || aiBusy) return;
    setAiBusy(true);
    try {
      const text = editor.getText();
      const response = await callReavaAI(
        'Tu es un assistant de rédaction professionnel intégré à REava Word. Ajoute un paragraphe exécutif structuré et percutant en français.',
        `Voici le document actuel "${docTitle}" :\n${text.slice(0, 2000)}\n\nRédige une conclusion stratégique professionnelle et 3 recommandations clés.`
      );
      editor.commands.focus('end');
      editor.commands.insertContent(`<h3>Recommandations</h3><p>${response.replace(/\n/g, '<br/>')}</p>`);
    } finally {
      setAiBusy(false);
    }
  };

  if (!editor) return null;

  const plainText = editor.getText();
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const charCount = plainText.length;

  const Btn = ({ active, onClick, title, children }: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition ${
        active
          ? 'bg-blue-600 text-white shadow-sm'
          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  );

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-slate-950">
      {/* Word Ribbon Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400">
              <FileText className="w-4 h-4" />
            </div>
            <input
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              onBlur={handleSave}
              className="font-bold text-sm sm:text-base bg-transparent text-slate-900 dark:text-white border-b border-transparent focus:border-blue-500 outline-none px-1 w-64 sm:w-72"
            />
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Sauvegardé
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              onChange={(e) => {
                const tpl = WORD_TEMPLATES[e.target.value];
                if (tpl) {
                  setDocTitle(tpl.title);
                  editor.commands.setContent(tpl.html);
                }
              }}
              defaultValue="proposal"
              className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="proposal">Modèle : Proposition</option>
              <option value="memo">Modèle : Compte-Rendu</option>
              <option value="blank">Document Vierge</option>
            </select>

            <input ref={fileInputRef} type="file" accept=".docx" className="hidden" onChange={handleImportDocx} />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Upload className="w-3.5 h-3.5" /> Importer .docx
            </button>
            <button
              onClick={handleExportDocx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Exporter .docx
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Printer className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              onClick={handleAIAssist}
              disabled={aiBusy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> {aiBusy ? 'Rédaction...' : 'Assistant IA'}
            </button>
          </div>
        </div>

        {/* Microsoft Office-Style Fluent Ribbon Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 text-xs">
          {(
            [
              { id: 'fichier', label: 'Fichier' },
              { id: 'accueil', label: 'Accueil' },
              { id: 'insertion', label: 'Insertion' },
              { id: 'mise-en-page', label: 'Mise en page' },
              { id: 'revision', label: 'Révision' },
            ] as const
          ).map((rt) => (
            <button
              key={rt.id}
              onClick={() => setRibbonTab(rt.id)}
              className={`px-3 py-1.5 font-semibold border-b-2 transition ${
                ribbonTab === rt.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>

        {/* Ribbon Content by Active Tab */}
        <div className="flex flex-wrap items-center gap-1 pt-1 min-h-[34px]">
          {ribbonTab === 'fichier' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button onClick={() => fileInputRef.current?.click()} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                Ouvrir (.docx)
              </button>
              <button onClick={handleExportDocx} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">
                Enregistrer sous (.docx)
              </button>
              <button onClick={() => window.print()} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                Imprimer / PDF
              </button>
              <button
                onClick={() => {
                  setDocTitle('Document sans titre');
                  editor.commands.setContent(WORD_TEMPLATES.blank.html);
                }}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Nouveau document
              </button>
            </div>
          )}

          {ribbonTab === 'accueil' && (
            <>
              <Btn onClick={() => editor.chain().focus().undo().run()} title="Annuler"><Undo2 className="w-4 h-4" /></Btn>
              <Btn onClick={() => editor.chain().focus().redo().run()} title="Rétablir"><Redo2 className="w-4 h-4" /></Btn>
              <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
              <Btn active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} title="Titre 1"><span className="text-xs font-bold px-1">H1</span></Btn>
              <Btn active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="Titre 2"><span className="text-xs font-bold px-1">H2</span></Btn>
              <Btn active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} title="Titre 3"><span className="text-xs font-bold px-1">H3</span></Btn>
              <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
              <Btn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} title="Gras"><Bold className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italique"><Italic className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Souligné"><UnderlineIcon className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} title="Barré"><Strikethrough className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight({ color: '#fef08a' }).run()} title="Surligner"><Highlighter className="w-4 h-4" /></Btn>
              <input type="color" title="Couleur du texte" onChange={(e) => editor.chain().focus().setColor(e.target.value).run()} className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
              <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
              <Btn active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} title="Aligner à gauche"><AlignLeft className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} title="Centrer"><AlignCenter className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()} title="Aligner à droite"><AlignRight className="w-4 h-4" /></Btn>
              <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
              <Btn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Liste à puces"><List className="w-4 h-4" /></Btn>
              <Btn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Liste numérotée"><ListOrdered className="w-4 h-4" /></Btn>
            </>
          )}

          {ribbonTab === 'insertion' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                <TableIcon className="w-3.5 h-3.5" /> Tableau 3x3
              </button>
              <button onClick={() => editor.chain().focus().addRowAfter().run()} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                <Plus className="w-3.5 h-3.5" /> Ligne de tableau
              </button>
              <button onClick={() => editor.chain().focus().toggleTaskList().run()} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                <CheckSquare className="w-3.5 h-3.5" /> Liste de tâches
              </button>
              <button onClick={() => editor.chain().focus().toggleBlockquote().run()} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                <Quote className="w-3.5 h-3.5" /> Citation
              </button>
            </div>
          )}

          {ribbonTab === 'mise-en-page' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-500">Zoom de page :</span>
              {[85, 100, 115, 125].map((z) => (
                <button
                  key={z}
                  onClick={() => setZoom(z)}
                  className={`px-2.5 py-1 rounded border ${zoom === z ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  {z}%
                </button>
              ))}
            </div>
          )}

          {ribbonTab === 'revision' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-600 dark:text-slate-300">Statistiques : <strong>{wordCount}</strong> mots, <strong>{charCount}</strong> caractères</span>
              <button onClick={handleAIAssist} disabled={aiBusy} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold disabled:opacity-50">
                <Sparkles className="w-3.5 h-3.5" /> {aiBusy ? 'Analyse...' : 'Suggérer une conclusion'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Document Page Canvas */}
      <div className="flex-1 overflow-y-auto py-6 px-4 flex justify-center">
        <div
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
          className="reava-doc-editor w-full max-w-[820px] min-h-[1000px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xl border border-slate-200/90 dark:border-slate-800 rounded-md px-8 sm:px-14 py-12"
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Status Bar */}
      <div className="no-print flex items-center justify-between px-4 py-1.5 text-xs bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span><strong>{wordCount}</strong> mots</span>
          <span><strong>{charCount}</strong> caractères</span>
          <span>Temps de lecture : ~{Math.max(1, Math.ceil(wordCount / 200))} min</span>
        </div>
        <div className="flex items-center gap-2">
          <span>Zoom</span>
          <input type="range" min={75} max={130} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24 accent-blue-600" />
          <span className="w-9 text-right">{zoom}%</span>
        </div>
      </div>
    </div>
  );
}
