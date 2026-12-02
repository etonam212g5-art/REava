import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import {
  Table2, Download, Upload, Plus, Bold, Italic, BarChart3, Calculator, Percent, Euro, Trash2
} from 'lucide-react';
import { dbGet, dbSet } from '@reava/core';

interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  bg?: string;
  color?: string;
  format?: 'general' | 'currency' | 'percent';
}

interface CellData {
  raw: string;
  style?: CellStyle;
}

interface Sheet {
  id: string;
  name: string;
  cells: Record<string, CellData>;
}

const COLS = Array.from({ length: 14 }, (_, i) => String.fromCharCode(65 + i));
const ROWS = 28;

function colToIdx(col: string): number {
  let res = 0;
  for (let i = 0; i < col.length; i++) {
    res = res * 26 + (col.charCodeAt(i) - 64);
  }
  return res - 1;
}

function idxToCol(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function expandRange(range: string): string[] {
  const m = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
  if (!m) return [];
  const c1 = colToIdx(m[1].toUpperCase());
  const r1 = parseInt(m[2], 10);
  const c2 = colToIdx(m[3].toUpperCase());
  const r2 = parseInt(m[4], 10);
  const out: string[] = [];
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
      out.push(`${idxToCol(c)}${r}`);
    }
  }
  return out;
}

function evaluateCell(
  ref: string,
  cells: Record<string, CellData>,
  visited = new Set<string>()
): string | number {
  if (visited.has(ref)) return '#CYCLE!';
  const cell = cells[ref];
  if (!cell || cell.raw === '') return '';
  const raw = cell.raw.trim();
  if (!raw.startsWith('=')) {
    const num = Number(raw);
    return !Number.isNaN(num) && raw !== '' ? num : raw;
  }

  visited.add(ref);
  const expr = raw.slice(1).trim();

  const getNum = (id: string): number => {
    const v = evaluateCell(id.toUpperCase(), cells, new Set(visited));
    if (v === '#CYCLE!') throw new Error('CYCLE');
    const n = Number(v);
    return Number.isNaN(n) ? 0 : n;
  };

  try {
    // Handle aggregate functions SUM, AVERAGE, MIN, MAX, COUNT
    const aggReplaced = expr.replace(
      /\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([^)]+)\)/gi,
      (_, fnName: string, argsStr: string) => {
        const parts = argsStr.split(',').map((s) => s.trim());
        const nums: number[] = [];
        for (const p of parts) {
          if (p.includes(':')) {
            for (const id of expandRange(p)) {
              const v = evaluateCell(id, cells, new Set(visited));
              if (v !== '' && !Number.isNaN(Number(v))) nums.push(Number(v));
            }
          } else if (/^[A-Z]+\d+$/i.test(p)) {
            const v = evaluateCell(p.toUpperCase(), cells, new Set(visited));
            if (v !== '' && !Number.isNaN(Number(v))) nums.push(Number(v));
          } else if (!Number.isNaN(Number(p))) {
            nums.push(Number(p));
          }
        }
        const fn = fnName.toUpperCase();
        if (fn === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (fn === 'AVERAGE' || fn === 'AVG') return String(nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);
        if (fn === 'MIN') return String(nums.length ? Math.min(...nums) : 0);
        if (fn === 'MAX') return String(nums.length ? Math.max(...nums) : 0);
        if (fn === 'COUNT') return String(nums.length);
        return '0';
      }
    );

    // Replace individual cell references
    const refReplaced = aggReplaced.replace(/\b([A-Z]+\d+)\b/gi, (_, id: string) => String(getNum(id)));

    // Safe math evaluation (only numbers, operators, parens)
    if (!/^[\d+\-*/().\s]+$/.test(refReplaced)) {
      return '#ERR!';
    }
    const result = Function(`"use strict"; return (${refReplaced});`)();
    if (typeof result === 'number' && Number.isFinite(result)) {
      return Math.round(result * 10000) / 10000;
    }
    return '#ERR!';
  } catch (err) {
    if (err instanceof Error && err.message === 'CYCLE') return '#CYCLE!';
    return '#ERR!';
  }
}

const DEFAULT_SHEETS: Sheet[] = [
  {
    id: 'sheet-1',
    name: 'Prévisionnel SaaS',
    cells: {
      A1: { raw: 'Mois', style: { bold: true, bg: '#e0e7ff', color: '#1e1b4b' } },
      B1: { raw: 'Revenus (€)', style: { bold: true, bg: '#e0e7ff', color: '#1e1b4b' } },
      C1: { raw: 'Coûts (€)', style: { bold: true, bg: '#e0e7ff', color: '#1e1b4b' } },
      D1: { raw: 'Marge (€)', style: { bold: true, bg: '#e0e7ff', color: '#1e1b4b' } },
      E1: { raw: 'Marge %', style: { bold: true, bg: '#e0e7ff', color: '#1e1b4b' } },
      A2: { raw: 'Janvier' }, B2: { raw: '12500', style: { format: 'currency' } }, C2: { raw: '7200', style: { format: 'currency' } }, D2: { raw: '=B2-C2', style: { format: 'currency' } }, E2: { raw: '=D2/B2', style: { format: 'percent' } },
      A3: { raw: 'Février' }, B3: { raw: '16800', style: { format: 'currency' } }, C3: { raw: '8100', style: { format: 'currency' } }, D3: { raw: '=B3-C3', style: { format: 'currency' } }, E3: { raw: '=D3/B3', style: { format: 'percent' } },
      A4: { raw: 'Mars' }, B4: { raw: '22400', style: { format: 'currency' } }, C4: { raw: '9400', style: { format: 'currency' } }, D4: { raw: '=B4-C4', style: { format: 'currency' } }, E4: { raw: '=D4/B4', style: { format: 'percent' } },
      A5: { raw: 'Avril' }, B5: { raw: '29600', style: { format: 'currency' } }, C5: { raw: '11200', style: { format: 'currency' } }, D5: { raw: '=B5-C5', style: { format: 'currency' } }, E5: { raw: '=D5/B5', style: { format: 'percent' } },
      A6: { raw: 'Mai' }, B6: { raw: '38200', style: { format: 'currency' } }, C6: { raw: '13500', style: { format: 'currency' } }, D6: { raw: '=B6-C6', style: { format: 'currency' } }, E6: { raw: '=D6/B6', style: { format: 'percent' } },
      A7: { raw: 'Juin' }, B7: { raw: '47500', style: { format: 'currency' } }, C7: { raw: '15800', style: { format: 'currency' } }, D7: { raw: '=B7-C7', style: { format: 'currency' } }, E7: { raw: '=D7/B7', style: { format: 'percent' } },
      A8: { raw: 'TOTAL S1', style: { bold: true, bg: '#dcfce7', color: '#14532d' } },
      B8: { raw: '=SUM(B2:B7)', style: { bold: true, bg: '#dcfce7', color: '#14532d', format: 'currency' } },
      C8: { raw: '=SUM(C2:C7)', style: { bold: true, bg: '#dcfce7', color: '#14532d', format: 'currency' } },
      D8: { raw: '=SUM(D2:D7)', style: { bold: true, bg: '#dcfce7', color: '#14532d', format: 'currency' } },
      E8: { raw: '=AVERAGE(E2:E7)', style: { bold: true, bg: '#dcfce7', color: '#14532d', format: 'percent' } },
    },
  },
  {
    id: 'sheet-2',
    name: 'KPI Produits',
    cells: {
      A1: { raw: 'Produit REava', style: { bold: true, bg: '#e0f2fe', color: '#0c4a6e' } },
      B1: { raw: 'Utilisateurs', style: { bold: true, bg: '#e0f2fe', color: '#0c4a6e' } },
      C1: { raw: 'Rétention', style: { bold: true, bg: '#e0f2fe', color: '#0c4a6e' } },
      A2: { raw: 'REava Office' }, B2: { raw: '4200' }, C2: { raw: '0.88', style: { format: 'percent' } },
      A3: { raw: 'REava Notes' }, B3: { raw: '6850' }, C3: { raw: '0.92', style: { format: 'percent' } },
      A4: { raw: 'REavaTok' }, B4: { raw: '15400' }, C4: { raw: '0.79', style: { format: 'percent' } },
      A5: { raw: 'REava Pitch' }, B5: { raw: '2150' }, C5: { raw: '0.94', style: { format: 'percent' } },
      A6: { raw: 'Total', style: { bold: true } }, B6: { raw: '=SUM(B2:B5)', style: { bold: true } }, C6: { raw: '=AVERAGE(C2:C5)', style: { bold: true, format: 'percent' } },
    },
  },
];

function formatDisplay(val: string | number, format?: CellStyle['format']): string {
  if (val === '' || typeof val === 'string') return String(val);
  if (format === 'currency') return `${val.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
  if (format === 'percent') return `${(val * 100).toFixed(1)} %`;
  return val.toLocaleString('fr-FR', { maximumFractionDigits: 4 });
}

export function ExcelEditor() {
  const [workbookName, setWorkbookName] = useState('REava_Modele_Financier');
  const [sheets, setSheets] = useState<Sheet[]>(DEFAULT_SHEETS);
  const [activeSheetId, setActiveSheetId] = useState('sheet-1');
  const [selectedCell, setSelectedCell] = useState('B8');
  const [showChart, setShowChart] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const saved = await dbGet<{ name: string; sheets: Sheet[] }>('office', 'excel_current');
      if (saved?.sheets?.length) {
        setWorkbookName(saved.name);
        setSheets(saved.sheets);
        setActiveSheetId(saved.sheets[0].id);
      }
    })();
  }, []);

  const persist = (nextSheets: Sheet[], nextName = workbookName) => {
    setSheets(nextSheets);
    void dbSet('office', 'excel_current', { name: nextName, sheets: nextSheets, updatedAt: Date.now() });
  };

  const activeSheet = sheets.find((s) => s.id === activeSheetId) || sheets[0];
  const currentCell = activeSheet.cells[selectedCell] || { raw: '' };

  const evaluatedMap = useMemo(() => {
    const map: Record<string, string | number> = {};
    for (const ref of Object.keys(activeSheet.cells)) {
      map[ref] = evaluateCell(ref, activeSheet.cells);
    }
    return map;
  }, [activeSheet.cells]);

  const updateCell = (ref: string, raw: string) => {
    const next = sheets.map((s) =>
      s.id === activeSheet.id
        ? { ...s, cells: { ...s.cells, [ref]: { ...s.cells[ref], raw } } }
        : s
    );
    persist(next);
  };

  const updateStyle = (patch: Partial<CellStyle>) => {
    const next = sheets.map((s) => {
      if (s.id !== activeSheet.id) return s;
      const existing = s.cells[selectedCell] || { raw: '' };
      return {
        ...s,
        cells: {
          ...s.cells,
          [selectedCell]: { ...existing, style: { ...existing.style, ...patch } },
        },
      };
    });
    persist(next);
  };

  const chartData = useMemo(() => {
    const rows: Record<string, string | number>[] = [];
    for (let r = 2; r <= 12; r++) {
      const label = String(evaluateCell(`A${r}`, activeSheet.cells) || '');
      if (!label || /total/i.test(label)) continue;
      const b = evaluateCell(`B${r}`, activeSheet.cells);
      const c = evaluateCell(`C${r}`, activeSheet.cells);
      const d = evaluateCell(`D${r}`, activeSheet.cells);
      if (typeof b === 'number' || typeof c === 'number') {
        rows.push({
          name: label,
          [String(evaluateCell('B1', activeSheet.cells) || 'Col B')]: typeof b === 'number' ? b : 0,
          [String(evaluateCell('C1', activeSheet.cells) || 'Col C')]: typeof c === 'number' ? c : 0,
          ...(typeof d === 'number' ? { [String(evaluateCell('D1', activeSheet.cells) || 'Col D')]: d } : {}),
        });
      }
    }
    return rows;
  }, [activeSheet]);

  const chartKeys = chartData.length ? Object.keys(chartData[0]).filter((k) => k !== 'name') : [];

  const handleExportXlsx = async () => {
    const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
      import('exceljs'),
      import('file-saver'),
    ]);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'REava Office';
    for (const s of sheets) {
      const ws = wb.addWorksheet(s.name);
      for (const [ref, cellData] of Object.entries(s.cells)) {
        const wsCell = ws.getCell(ref);
        if (cellData.raw.startsWith('=')) {
          const val = evaluateCell(ref, s.cells);
          wsCell.value = { formula: cellData.raw.slice(1), result: typeof val === 'number' ? val : undefined };
        } else {
          const n = Number(cellData.raw);
          wsCell.value = !Number.isNaN(n) && cellData.raw !== '' ? n : cellData.raw;
        }
        if (cellData.style?.bold || cellData.style?.italic) {
          wsCell.font = { bold: !!cellData.style.bold, italic: !!cellData.style.italic };
        }
        if (cellData.style?.bg) {
          wsCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + cellData.style.bg.replace('#', '') } };
        }
      }
    }
    const buf = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${workbookName}.xlsx`);
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const imported: Sheet[] = [];
      wb.eachSheet((ws, idx) => {
        const cells: Record<string, CellData> = {};
        ws.eachRow((row, r) => {
          row.eachCell((cell, c) => {
            if (r <= ROWS && c <= COLS.length) {
              const ref = `${idxToCol(c - 1)}${r}`;
              const val = cell.value as { formula?: string; result?: unknown } | string | number | null;
              let raw = '';
              if (val && typeof val === 'object' && 'formula' in val && val.formula) {
                raw = `=${val.formula}`;
              } else if (val !== null && val !== undefined) {
                raw = String(val);
              }
              cells[ref] = { raw };
            }
          });
        });
        imported.push({ id: `imp-${idx}`, name: ws.name, cells });
      });
      if (imported.length) {
        const base = file.name.replace(/\.xlsx$/i, '');
        setWorkbookName(base);
        persist(imported, base);
        setActiveSheetId(imported[0].id);
      }
    } catch (err) {
      alert('Erreur lors de l’import .xlsx : ' + String(err));
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      {/* Excel Ribbon */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400">
              <Table2 className="w-4 h-4" />
            </div>
            <input
              value={workbookName}
              onChange={(e) => setWorkbookName(e.target.value)}
              className="font-bold text-sm bg-transparent text-slate-900 dark:text-white border-b border-transparent focus:border-emerald-500 outline-none px-1"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => updateStyle({ bold: !currentCell.style?.bold })}
              className={`p-1.5 rounded-md border text-xs ${currentCell.style?.bold ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              title="Gras"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => updateStyle({ italic: !currentCell.style?.italic })}
              className={`p-1.5 rounded-md border text-xs ${currentCell.style?.italic ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              title="Italique"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => updateStyle({ format: currentCell.style?.format === 'currency' ? 'general' : 'currency' })}
              className={`p-1.5 rounded-md border text-xs ${currentCell.style?.format === 'currency' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              title="Format Euro (€)"
            >
              <Euro className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => updateStyle({ format: currentCell.style?.format === 'percent' ? 'general' : 'percent' })}
              className={`p-1.5 rounded-md border text-xs ${currentCell.style?.format === 'percent' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              title="Format Pourcentage (%)"
            >
              <Percent className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => updateCell(selectedCell, '')}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500"
              title="Effacer la cellule"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

            <button
              onClick={() => setShowChart((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${
                showChart ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Graphique
            </button>

            <input ref={fileInputRef} type="file" accept=".xlsx" className="hidden" onChange={handleImportXlsx} />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Upload className="w-3.5 h-3.5" /> Importer .xlsx
            </button>
            <button
              onClick={handleExportXlsx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Exporter .xlsx
            </button>
          </div>
        </div>

        {/* Formula Bar */}
        <div className="flex items-center gap-2 pt-1">
          <div className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[52px] text-center">
            {selectedCell}
          </div>
          <Calculator className="w-4 h-4 text-emerald-600 shrink-0" />
          <input
            value={currentCell.raw}
            onChange={(e) => updateCell(selectedCell, e.target.value)}
            placeholder="Valeur ou formule (=SUM(B2:B7), =AVERAGE(E2:E7), =B2-C2)..."
            className="flex-1 px-3 py-1 text-sm font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
      </div>

      {/* Main Grid + Live Chart */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 min-h-[260px] min-w-0 overflow-auto">
          <table className="border-collapse w-max min-w-full text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
              <tr>
                <th className="w-10 border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-800 text-slate-500 font-semibold" />
                {COLS.map((c) => (
                  <th key={c} className="min-w-[105px] px-2 py-1.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: ROWS }, (_, rIdx) => {
                const r = rIdx + 1;
                return (
                  <tr key={r}>
                    <td className="sticky left-0 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-slate-500 font-semibold select-none">
                      {r}
                    </td>
                    {COLS.map((c) => {
                      const ref = `${c}${r}`;
                      const cell = activeSheet.cells[ref];
                      const isSel = selectedCell === ref;
                      const val = cell ? (evaluatedMap[ref] ?? '') : '';
                      const display = formatDisplay(val, cell?.style?.format);
                      return (
                        <td
                          key={ref}
                          onClick={() => setSelectedCell(ref)}
                          style={{
                            backgroundColor: cell?.style?.bg,
                            color: cell?.style?.color,
                          }}
                          className={`border border-slate-200 dark:border-slate-800 p-0 cursor-cell ${
                            isSel ? 'ring-2 ring-inset ring-emerald-500 z-10 relative' : 'bg-white dark:bg-slate-950'
                          }`}
                        >
                          {isSel ? (
                            <input
                              autoFocus
                              value={cell?.raw || ''}
                              onChange={(e) => updateCell(ref, e.target.value)}
                              className="w-full h-full px-2 py-1.5 bg-transparent text-slate-900 dark:text-white outline-none font-mono text-xs"
                            />
                          ) : (
                            <div
                              className={`px-2 py-1.5 truncate ${cell?.style?.bold ? 'font-bold' : ''} ${cell?.style?.italic ? 'italic' : ''} ${
                                typeof val === 'number' ? 'text-right font-mono' : 'text-left'
                              }`}
                            >
                              {display}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {showChart && chartData.length > 0 && (
          <div className="w-full lg:w-[360px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col overflow-y-auto">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white mb-1">Visualisation Live — {activeSheet.name}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Synchronisé automatiquement avec vos formules</p>
            <div className="w-full h-[260px] shrink-0">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {chartKeys.map((k, idx) => (
                    <Bar key={k} dataKey={k} fill={['#6366f1', '#10b981', '#0ea5e9'][idx % 3]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Sheet Tabs */}
      <div className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        {sheets.map((s) => (
          <button
            key={s.id}
            onClick={() => setActiveSheetId(s.id)}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
              s.id === activeSheet.id
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {s.name}
          </button>
        ))}
        <button
          onClick={() => {
            const id = `sheet-${Date.now()}`;
            const next = [...sheets, { id, name: `Feuille ${sheets.length + 1}`, cells: {} }];
            persist(next);
            setActiveSheetId(id);
          }}
          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Ajouter une feuille"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
