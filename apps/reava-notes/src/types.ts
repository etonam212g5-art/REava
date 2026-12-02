export interface ReavaNote {
  id: string;
  title: string;
  folder: 'Réunions' | 'Projets' | 'Idées' | 'Personnel';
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
    title: 'Point hebdomadaire produit',
    folder: 'Réunions',
    source: 'video-call',
    pinned: true,
    tags: ['Produit', 'Prioritaire'],
    summary:
      'Alignement sur le calendrier de livraison : finalisation de la version mobile PWA, connexion des fournisseurs API externes et préparation des supports investisseurs.',
    actionItems: [
      { owner: 'Produit', task: 'Valider les parcours mobile sur smartphone', deadline: 'Cette semaine', done: false },
      { owner: 'Technique', task: 'Configurer les clés API en production', deadline: 'Demain', done: true },
      { owner: 'Direction', task: 'Finaliser le dossier questions investisseurs', deadline: 'Vendredi', done: false },
    ],
    content: `Ordre du jour\n1. Avancement des modules bureautiques et export de fichiers.\n2. Validation de la prise de notes vocale continue.\n3. Préparation des invitations par lien pour les appels vidéo.\n\nNotes de séance\nL'équipe conserve l'ensemble des notes brutes dans l'éditeur principal et génère une synthèse structurée en bas de page en fin de réunion.`,
    updatedAt: Date.now() - 3600_000,
  },
  {
    id: 'note-ideas',
    title: 'Notes de travail',
    folder: 'Idées',
    source: 'manual',
    tags: ['Stratégie'],
    content: `- Relier les tableaux financiers aux présentations trimestrielles.\n- Standardiser les comptes-rendus d'appels clients.\n- Archiver les enregistrements vocaux par dossier.`,
    updatedAt: Date.now() - 7200_000,
  },
];
