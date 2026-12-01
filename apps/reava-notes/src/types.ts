export interface ReavaNote {
  id: string;
  title: string;
  folder: 'Réunions IA' | 'Projets' | 'Idées' | 'Personnel';
  content: string;
  summary?: string;
  actionItems?: { owner: string; task: string; deadline: string; done?: boolean }[];
  tags: string[];
  pinned?: boolean;
  source?: 'manual' | 'video-call' | 'voice-mobile';
  updatedAt: number;
}

export const INITIAL_NOTES: ReavaNote[] = [
  {
    id: 'note-welcome',
    title: 'Compte-rendu IA — Lancement Suite REava',
    folder: 'Réunions IA',
    source: 'video-call',
    pinned: true,
    tags: ['REava-AI', 'Produit', 'Prioritaire'],
    summary:
      'Validation de la feuille de route REava : regroupement de REava Office, REava Notes (avec appel vidéo & IA), REavaTok et REava Pitch sous un Hub unifié tout en conservant chaque application en version solo.',
    actionItems: [
      { owner: 'Lead Produit', task: 'Finaliser la version mobile PWA de REava Notes', deadline: 'Cette semaine', done: false },
      { owner: 'Équipe Tech', task: 'Connecter les clés API IA (Gemini / OpenAI / Anthropic)', deadline: 'Demain', done: true },
      { owner: 'Fondateur', task: 'Préparer les 20 questions clés VC dans REava Pitch', deadline: 'Vendredi', done: false },
    ],
    content: `## Synthèse de la Discussion Vidéo\n\nL'équipe s'est alignée sur l'architecture complète de **REava** :\n- Chaque module fonctionne en mode **Solo** et dans le **REava Hub**.\n- Les notes sont synchronisées automatiquement dans le navigateur (IndexedDB).\n- L'API IA reste entièrement configurable (Gemini, OpenAI, Anthropic, Ollama ou mode local gratuit).\n\n### Prochaines étapes\n1. Tester l'appel vidéo WebRTC avec transcription live.\n2. Déployer la version téléphone PWA de REava Notes.`,
    updatedAt: Date.now() - 3600_000,
  },
  {
    id: 'note-ideas',
    title: 'Idées Produit & Différenciation Marché',
    folder: 'Idées',
    source: 'manual',
    tags: ['Stratégie', 'Innovation'],
    content: `• Intégrer la prise de notes automatique directement pendant les appels vidéo.\n• Exporter les tableaux financiers REava Excel directement vers les slides REava PowerPoint.\n• Transformer les meilleures vidéos de REavaTok en démos produit pour le pitch.`,
    updatedAt: Date.now() - 7200_000,
  },
];
