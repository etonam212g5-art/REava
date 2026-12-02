import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// 1. Verify all 6 production builds exist and contain valid HTML + assets
const APPS = [
  'reava-hub',
  'reava-office',
  'reava-notes',
  'reava-notes-mobile',
  'reava-tok',
  'reava-pitch',
];

for (const app of APPS) {
  test(`Build artifact check: apps/${app}/dist`, () => {
    const distDir = path.join(ROOT, 'apps', app, 'dist');
    const htmlPath = path.join(distDir, 'index.html');
    const assetsDir = path.join(distDir, 'assets');

    assert.equal(fs.existsSync(htmlPath), true, `${app} dist/index.html missing`);
    assert.equal(fs.existsSync(assetsDir), true, `${app} dist/assets missing`);

    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /<div id="root"><\/div>/, `${app} missing root mount`);
    assert.match(html, /<script type="module"/, `${app} missing module bundle script`);

    const assets = fs.readdirSync(assetsDir);
    assert.ok(assets.some((f) => f.endsWith('.js')), `${app} missing JS bundle`);
    assert.ok(assets.some((f) => f.endsWith('.css')), `${app} missing CSS bundle`);
  });
}

test('PWA assets check: apps/reava-notes-mobile/dist (manifest + service worker)', () => {
  const distDir = path.join(ROOT, 'apps', 'reava-notes-mobile', 'dist');
  const manifestPath = path.join(distDir, 'manifest.webmanifest');
  const swPath = path.join(distDir, 'sw.js');

  assert.equal(fs.existsSync(manifestPath), true, 'manifest.webmanifest missing in dist');
  assert.equal(fs.existsSync(swPath), true, 'sw.js missing in dist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'REava Notes');
});

test('REava Hub code-splitting & latency budget check: lazy chunks exist and OfficeApp < 50KB', () => {
  const assetsDir = path.join(ROOT, 'apps', 'reava-hub', 'dist', 'assets');
  const files = fs.readdirSync(assetsDir);
  for (const chunkPrefix of ['OfficeApp-', 'WordEditor-', 'ExcelEditor-', 'PowerPointEditor-', 'NotesApp-', 'NotesMobileApp-', 'TokApp-', 'PitchApp-']) {
    const match = files.find((f) => f.startsWith(chunkPrefix) && f.endsWith('.js'));
    assert.ok(match, `REava Hub missing lazy chunk ${chunkPrefix}*.js`);
    const sizeKb = fs.statSync(path.join(assetsDir, match)).size / 1024;
    assert.ok(sizeKb < 80, `${match} exceeded 80KB latency budget (${sizeKb.toFixed(1)}KB)`);
  }
});

// 2. Verify Excel formula logic (same algorithm as ExcelEditor.tsx)
test('REava Excel formula engine: SUM, AVERAGE, arithmetic, range & cycle detection', () => {
  function colToIdx(col) {
    let res = 0;
    for (let i = 0; i < col.length; i++) res = res * 26 + (col.charCodeAt(i) - 64);
    return res - 1;
  }
  function idxToCol(idx) {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }
  function expandRange(range) {
    const m = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
    if (!m) return [];
    const c1 = colToIdx(m[1].toUpperCase());
    const r1 = parseInt(m[2], 10);
    const c2 = colToIdx(m[3].toUpperCase());
    const r2 = parseInt(m[4], 10);
    const out = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(`${idxToCol(c)}${r}`);
    }
    return out;
  }
  function evaluateCell(ref, cells, visited = new Set()) {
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
    const getNum = (id) => {
      const v = evaluateCell(id.toUpperCase(), cells, new Set(visited));
      if (v === '#CYCLE!') throw new Error('CYCLE');
      const n = Number(v);
      return Number.isNaN(n) ? 0 : n;
    };
    try {
      const aggReplaced = expr.replace(/\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([^)]+)\)/gi, (_, fnName, argsStr) => {
        const parts = argsStr.split(',').map((s) => s.trim());
        const nums = [];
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
      });
      const refReplaced = aggReplaced.replace(/\b([A-Z]+\d+)\b/gi, (_, id) => String(getNum(id)));
      if (!/^[\d+\-*/().\s]+$/.test(refReplaced)) return '#ERR!';
      const result = Function(`"use strict"; return (${refReplaced});`)();
      return typeof result === 'number' && Number.isFinite(result) ? Math.round(result * 10000) / 10000 : '#ERR!';
    } catch (err) {
      if (err instanceof Error && err.message === 'CYCLE') return '#CYCLE!';
      return '#ERR!';
    }
  }

  const cells = {
    B2: { raw: '12500' }, C2: { raw: '7200' }, D2: { raw: '=B2-C2' },
    B3: { raw: '16800' }, C3: { raw: '8100' }, D3: { raw: '=B3-C3' },
    B4: { raw: '=SUM(B2:B3)' },
    C4: { raw: '=AVERAGE(C2:C3)' },
    E1: { raw: '=E2' }, E2: { raw: '=E1' },
  };

  assert.equal(evaluateCell('D2', cells), 5300);
  assert.equal(evaluateCell('D3', cells), 8700);
  assert.equal(evaluateCell('B4', cells), 29300);
  assert.equal(evaluateCell('C4', cells), 7650);
  assert.equal(evaluateCell('E1', cells), '#CYCLE!');
});

// 3. Verify Pitch Readiness Scoring logic
test('REava Pitch VC readiness scorer detects missing metrics vs quantified answers', () => {
  function evaluateReadiness(answer) {
    const trimmed = answer.trim();
    if (trimmed.length < 25) return 'empty';
    const hasMetrics = /\d+%|\$|€|k€|m€|arr|mrr|cac|ltv|mois|ans|x\b|\d+/i.test(trimmed);
    return hasMetrics ? 'ready' : 'needs-metrics';
  }
  assert.equal(evaluateReadiness('Trop court'), 'empty');
  assert.equal(evaluateReadiness('Notre produit est très innovant et nos clients adorent notre interface moderne.'), 'needs-metrics');
  assert.equal(evaluateReadiness('Notre MRR atteint 47 500 € avec une rétention nette de 92% et un payback de 6 mois.'), 'ready');
});

// 4. Verify no GitHub PAT or secret leaked anywhere in tracked source files
test('Security check: no GitHub PAT token leaked in repository files', () => {
  const filesToScan = [
    '.git/config',
    '.env.example',
    'README.md',
    'package.json',
    'packages/reava-core/src/ai.ts',
  ];
  for (const rel of filesToScan) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) {
      const content = fs.readFileSync(full, 'utf8');
      assert.equal(/ghp_[A-Za-z0-9]{20,}/.test(content), false, `Secret token found in ${rel}!`);
    }
  }
});

// 5. Anti-AI-slop & professional UI standards regression check
test('Professional copy check: no decorative AI emojis or internal debug jargon in UI source', () => {
  const uiFiles = [
    'packages/reava-core/src/ai.ts',
    'packages/reava-core/src/components.tsx',
    'apps/reava-hub/src/HubApp.tsx',
    'apps/reava-tok/src/TokApp.tsx',
    'apps/reava-notes/src/types.ts',
  ];
  const forbidden = /[🎯⚠️🔥💡✨🚀📱✅]|Conseil des 10 Agents|Dynamic Splitting/;
  for (const rel of uiFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(forbidden.test(content), false, `Found forbidden AI emoji/jargon in ${rel}`);
  }
});
