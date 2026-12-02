export type AIProvider = 'local' | 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

const STORAGE_KEY = 'reava_ai_config_v1';

export function getAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as AIConfig;
    }
  } catch {
    // ignore
  }
  const env = (import.meta as unknown as { env?: Record<string, string> }).env || {};
  return {
    provider: (env.VITE_REAVA_AI_PROVIDER as AIProvider) || 'local',
    apiKey: env.VITE_REAVA_AI_API_KEY || '',
    model: env.VITE_REAVA_AI_MODEL || 'gemini-2.0-flash',
    baseUrl: env.VITE_REAVA_AI_BASE_URL || 'http://localhost:11434/v1',
  };
}

export function saveAIConfig(cfg: AIConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    window.dispatchEvent(new CustomEvent('reava:ai-config-changed', { detail: cfg }));
  } catch {
    // ignore
  }
}

export interface MeetingAnalysis {
  title: string;
  executiveSummary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: { owner: string; task: string; deadline: string }[];
  tags: string[];
  sentiment: 'Positif' | 'Constructif' | 'Urgent' | 'Neutre';
}

function localAnalyzeMeeting(transcript: string): MeetingAnalysis {
  const lines = transcript
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences = transcript
    .replace(/\n+/g, '. ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  const actionRegex = /(doit|faut|envoyer|préparer|créer|valider|lancer|appeler|todo|action|assign|will|need to|schedule|follow up|finish|build|deploy)/i;
  const decisionRegex = /(décid|validé|approuvé|choisi|on part sur|agreed|decided|confirmed|approved|budget|deadline|lancement)/i;

  const decisions = lines
    .filter((l) => decisionRegex.test(l))
    .slice(0, 4)
    .map((l) => l.replace(/^[^:]{1,24}:\s*/, ''));

  const actionLines = lines.filter((l) => actionRegex.test(l)).slice(0, 5);
  const actionItems = actionLines.map((l, idx) => {
    const speakerMatch = l.match(/^([^:]{1,24}):\s*(.*)$/);
    return {
      owner: speakerMatch ? speakerMatch[1].trim() : `Participant ${(idx % 2) + 1}`,
      task: speakerMatch ? speakerMatch[2].trim() : l,
      deadline: idx === 0 ? 'Sous 48h' : idx === 1 ? 'Cette semaine' : 'Prochain point',
    };
  });

  if (decisions.length === 0) {
    decisions.push(
      sentences[0]
        ? `Alignement sur le sujet principal : ${sentences[0].slice(0, 120)}`
        : 'Poursuite du plan d’action validée par l’équipe.'
    );
  }

  if (actionItems.length === 0) {
    actionItems.push(
      {
        owner: 'Équipe Produit',
        task: 'Consolider les notes et partager le compte-rendu aux parties prenantes',
        deadline: 'Demain 10h',
      },
      {
        owner: 'Lead Tech',
        task: 'Vérifier les prochaines étapes techniques et chiffrer le planning',
        deadline: 'Vendredi',
      }
    );
  }

  const keyPoints = sentences.slice(0, 4).map((s) => s.replace(/^[^:]{1,24}:\s*/, ''));
  if (keyPoints.length === 0) {
    keyPoints.push('Discussion enregistrée dans REava Notes.');
  }

  const words = transcript.toLowerCase();
  const tags: string[] = ['Synthese'];
  if (/budget|prix|euro|revenu|mrr|arr|finance|levée/i.test(words)) tags.push('Finance');
  if (/produit|feature|design|ux|app|mobile|roadmap/i.test(words)) tags.push('Produit');
  if (/client|vente|marketing|croissance|growth|pitch/i.test(words)) tags.push('Business');
  if (/api|tech|serveur|code|ia|webrtc|sécurité/i.test(words)) tags.push('Tech');
  if (tags.length === 1) tags.push('Reunion');

  const summary =
    sentences.length >= 2
      ? `${sentences[0]} ${sentences[sentences.length - 1]}`
      : transcript.slice(0, 260) || 'Synthèse prête.';

  return {
    title: `Compte-rendu du ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
    executiveSummary: summary,
    keyPoints,
    decisions,
    actionItems,
    tags,
    sentiment: /urgent|risque|bloqué|problème/i.test(words) ? 'Urgent' : 'Constructif',
  };
}

export async function callReavaAI(systemPrompt: string, userPrompt: string): Promise<string> {
  const cfg = getAIConfig();
  if (cfg.provider === 'local' || !cfg.apiKey?.trim()) {
    return localFallbackCompletion(systemPrompt, userPrompt);
  }

  try {
    if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    } else if (cfg.provider === 'openai' || cfg.provider === 'custom') {
      const base = (cfg.provider === 'custom' && cfg.baseUrl ? cfg.baseUrl : 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.4,
        }),
      });
      if (!res.ok) throw new Error(`OpenAI/Custom HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) return text;
    } else if (cfg.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: cfg.model || 'claude-3-5-sonnet-latest',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.content?.[0]?.text;
      if (text) return text;
    }
  } catch (err) {
    console.warn('[REava AI] External API fallback to local engine:', err);
  }

  return localFallbackCompletion(systemPrompt, userPrompt);
}

function localFallbackCompletion(systemPrompt: string, userPrompt: string): string {
  const combined = `${systemPrompt} ${userPrompt}`.toLowerCase();
  if (combined.includes('investisseur') || combined.includes('pitch') || combined.includes('vc')) {
    const hasNumbers = /\d+%|\$|€|k€|m€|arr|mrr|cac|ltv/i.test(userPrompt);
    return [
      'Évaluation du comité (analyse locale)',
      '',
      hasNumbers
        ? 'Point fort : votre réponse contient des éléments chiffrés vérifiables.'
        : 'Point à renforcer : ajoutez des indicateurs mesurables (CAC, LTV, MRR, taux de rétention ou taille de marché).',
      '',
      'Questions de relance probables :',
      '1. Quelle est votre hypothèse la plus risquée sur les 12 prochains mois et comment la validez-vous ?',
      '2. Quels sont vos leviers de défense face à un acteur établi ?',
      '3. Quel retour mesurable génère chaque euro investi sur le trimestre ?',
      '',
      'Configurez un fournisseur dans Paramètres API pour une évaluation par modèle externe.',
    ].join('\n');
  }

  return [
    'Synthèse',
    '',
    `Points clés : ${userPrompt.slice(0, 220)}${userPrompt.length > 220 ? '...' : ''}`,
    'Prochaine étape : valider les priorités, assigner un responsable et fixer une échéance.',
  ].join('\n');
}

export async function analyzeMeetingTranscript(transcript: string): Promise<MeetingAnalysis> {
  const cfg = getAIConfig();
  if (cfg.provider === 'local' || !cfg.apiKey?.trim()) {
    return localAnalyzeMeeting(transcript);
  }

  const sys = `Tu es REava AI, assistant expert en prise de notes de réunion. Réponds UNIQUEMENT en JSON valide respectant exactement ce schéma:
{"title":string,"executiveSummary":string,"keyPoints":string[],"decisions":string[],"actionItems":[{"owner":string,"task":string,"deadline":string}],"tags":string[],"sentiment":"Positif"|"Constructif"|"Urgent"|"Neutre"}`;

  try {
    const raw = await callReavaAI(sys, `Analyse cette transcription de discussion vidéo :\n\n${transcript}`);
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as MeetingAnalysis;
      if (parsed.executiveSummary && Array.isArray(parsed.actionItems)) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return localAnalyzeMeeting(transcript);
}

export function playCallStartChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.24);
    });
    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export function playCallEndChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [659.25, 440.0];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.27);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // ignore
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudioBlob(blob: Blob, lang = 'fr'): Promise<{ text: string; provider: string; error?: string }> {
  const cfg = getAIConfig();
  const mimeType = blob.type || 'audio/webm';

  if (cfg.provider === 'gemini' && cfg.apiKey?.trim()) {
    try {
      const base64 = await blobToBase64(blob);
      const model = cfg.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: `Transcris fidèlement cet enregistrement audio en ${lang === 'en' ? 'anglais' : 'français'}. Renvoie uniquement le texte transcrit, sans commentaire.` },
                { inlineData: { mimeType: mimeType.split(';')[0], data: base64 } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return { text, provider: 'gemini' };
    } catch (err) {
      return { text: '', provider: 'gemini', error: `Erreur Gemini : ${String(err)}` };
    }
  }

  if ((cfg.provider === 'openai' || cfg.provider === 'custom') && cfg.apiKey?.trim()) {
    try {
      const base = (cfg.provider === 'custom' && cfg.baseUrl ? cfg.baseUrl : 'https://api.openai.com/v1').replace(/\/$/, '');
      const form = new FormData();
      form.append('file', blob, mimeType.includes('mp4') ? 'audio.mp4' : 'audio.webm');
      form.append('model', 'whisper-1');
      form.append('language', lang);
      const res = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfg.apiKey.trim()}` },
        body: form,
      });
      if (!res.ok) throw new Error(`Whisper HTTP ${res.status}`);
      const data = await res.json();
      if (data?.text) return { text: String(data.text).trim(), provider: 'whisper' };
    } catch (err) {
      return { text: '', provider: 'whisper', error: `Erreur Whisper : ${String(err)}` };
    }
  }

  return {
    text: '',
    provider: 'local',
    error: 'Pour transcrire un fichier audio enregistré, configurez une clé gratuite Google Gemini (aistudio.google.com) ou OpenAI dans Paramètres API.',
  };
}
