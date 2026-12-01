export type QACategory =
  | 'Marché & Vision'
  | 'Traction & Unit Economics'
  | 'Produit & Moat'
  | 'Go-To-Market'
  | 'Finances & Levée'
  | 'Équipe & Risques';

export interface InvestorQuestion {
  id: string;
  category: QACategory;
  stage: 'Pre-Seed' | 'Seed' | 'Series A';
  difficulty: 'Essentielle' | 'Piège VC' | 'Comité Final';
  question: string;
  followUpProbe: string;
  answer: string;
  aiFeedback?: string;
}

export interface PitchSection {
  id: string;
  title: string;
  prompt: string;
  notes: string;
}

export const INITIAL_QUESTIONS: InvestorQuestion[] = [
  {
    id: 'q1',
    category: 'Marché & Vision',
    stage: 'Pre-Seed',
    difficulty: 'Essentielle',
    question: 'Pourquoi maintenant ? Quel changement technologique ou réglementaire rend votre solution incontournable aujourd’hui ?',
    followUpProbe: 'Si ce problème existe depuis 10 ans, pourquoi personne n’a réussi à le résoudre avant vous ?',
    answer: 'La convergence entre l’IA générative multimodale, le WebRTC natif et la fatigue des abonnements SaaS fragmentés crée une fenêtre unique pour une suite unifiée comme REava.',
  },
  {
    id: 'q2',
    category: 'Marché & Vision',
    stage: 'Seed',
    difficulty: 'Essentielle',
    question: 'Quelle est la taille réelle de votre marché (TAM / SAM / SOM) calculée bottom-up ?',
    followUpProbe: 'Combien de clients payants devez-vous signer pour atteindre 10 M€ d’ARR ?',
    answer: '',
  },
  {
    id: 'q3',
    category: 'Traction & Unit Economics',
    stage: 'Seed',
    difficulty: 'Piège VC',
    question: 'Quels sont votre CAC, votre LTV, votre payback period et votre rétention nette (NRR) ?',
    followUpProbe: 'Comment votre CAC évolue-t-il lorsque vous sortez de votre réseau fondateur ?',
    answer: '',
  },
  {
    id: 'q4',
    category: 'Traction & Unit Economics',
    stage: 'Pre-Seed',
    difficulty: 'Essentielle',
    question: 'Quelle est la preuve la plus forte que vos utilisateurs ne pourraient plus se passer de votre produit ?',
    followUpProbe: 'Combien de clients paient déjà ou ont signé une LOI engagée ?',
    answer: '',
  },
  {
    id: 'q5',
    category: 'Produit & Moat',
    stage: 'Seed',
    difficulty: 'Piège VC',
    question: 'Qu’est-ce qui empêche Microsoft, Google ou OpenAI de lancer cette fonctionnalité demain et de vous écraser ?',
    followUpProbe: 'Votre avantage est-il technologique, distribution, données propriétaires ou effets de réseau ?',
    answer: '',
  },
  {
    id: 'q6',
    category: 'Produit & Moat',
    stage: 'Pre-Seed',
    difficulty: 'Essentielle',
    question: 'En quoi votre produit est-il 10x meilleur (pas juste 20% meilleur) que l’alternative actuelle ?',
    followUpProbe: 'Quel est le coût de changement (switching cost) pour un client existant ?',
    answer: '',
  },
  {
    id: 'q7',
    category: 'Go-To-Market',
    stage: 'Seed',
    difficulty: 'Essentielle',
    question: 'Quel est votre canal d’acquisition principal aujourd’hui et comment passez-vous de 10 à 1 000 clients ?',
    followUpProbe: 'Quelle est la durée moyenne de votre cycle de vente ?',
    answer: '',
  },
  {
    id: 'q8',
    category: 'Go-To-Market',
    stage: 'Series A',
    difficulty: 'Comité Final',
    question: 'Comment justifiez-vous votre pricing et votre stratégie d’expansion (upsell / cross-sell) ?',
    followUpProbe: 'Avez-vous déjà testé de doubler vos prix ? Que s’est-il passé ?',
    answer: '',
  },
  {
    id: 'q9',
    category: 'Finances & Levée',
    stage: 'Seed',
    difficulty: 'Essentielle',
    question: 'Combien levez-vous, quelle est votre runway cible et quels jalons exacts atteindrez-vous avant la prochaine levée ?',
    followUpProbe: 'Que faites-vous si vous ne levez que 50% du montant visé ?',
    answer: '',
  },
  {
    id: 'q10',
    category: 'Finances & Levée',
    stage: 'Series A',
    difficulty: 'Piège VC',
    question: 'Quelle est votre marge brute réelle en incluant les coûts d’inférence IA, d’hébergement et de support ?',
    followUpProbe: 'Comment cette marge évolue-t-elle à 100 000 utilisateurs actifs ?',
    answer: '',
  },
  {
    id: 'q11',
    category: 'Équipe & Risques',
    stage: 'Pre-Seed',
    difficulty: 'Essentielle',
    question: 'Pourquoi VOUS ? Quel est votre avantage injuste (unfair advantage) pour gagner ce marché ?',
    followUpProbe: 'Quel est le prochain recrutement critique qui manque encore dans l’équipe ?',
    answer: '',
  },
  {
    id: 'q12',
    category: 'Équipe & Risques',
    stage: 'Seed',
    difficulty: 'Comité Final',
    question: 'Quelle est la raison n°1 pour laquelle cette entreprise pourrait échouer dans les 18 prochains mois ?',
    followUpProbe: 'Quel plan de mitigation concret avez-vous déjà mis en place ?',
    answer: '',
  },
];

export const INITIAL_SECTIONS: PitchSection[] = [
  { id: 'p1', title: '1. Problème', prompt: 'Quelle douleur urgente et coûteuse résolvez-vous ?', notes: 'Les équipes perdent plus de 6h/semaine à basculer entre bureautique, prise de notes, visioconférence et outils de présentation déconnectés.' },
  { id: 'p2', title: '2. Solution', prompt: 'Votre promesse en 1 phrase claire + démonstration clé.', notes: 'REava réunit REava Office, REava Notes (avec appel vidéo IA + mobile PWA), REavaTok et REava Pitch dans une plateforme unifiée.' },
  { id: 'p3', title: '3. Marché (TAM/SAM/SOM)', prompt: 'Chiffres bottom-up et segment d’entrée (beachhead).', notes: 'Marché mondial de la productivité cloud & IA > 120 Md$. Cible initiale : startups, PME tech et créateurs francophones & internationaux.' },
  { id: 'p4', title: '4. Business Model', prompt: 'Pricing, récurrence (SaaS), marges.', notes: 'Freemium Solo + Abonnement REava Pro (19 €/mois/utilisateur) + Entreprise.' },
  { id: 'p5', title: '5. Traction & Preuves', prompt: 'Utilisateurs, revenus, croissance MoM, partenaires.', notes: 'Prototype complet opérationnel (5 apps + Hub unifié + PWA mobile) prêt pour les pilotes B2B.' },
  { id: 'p6', title: '6. Concurrence & Moat', prompt: 'Pourquoi vous gagnez face aux géants.', notes: 'Unification native sans friction, architecture locale/BYOK souveraine et module Pitch VC unique sur le marché.' },
  { id: 'p7', title: '7. Équipe', prompt: 'Fondateurs, expériences clés, complémentarité.', notes: 'Équipe orientée exécution rapide, IA appliquée et design produit de haute précision.' },
  { id: 'p8', title: '8. Levée (Ask) & Jalons', prompt: 'Montant, runway (18 mois), objectifs chiffrés.', notes: 'Allocation : 50% Produit & IA, 30% Go-To-Market, 20% Infrastructure & Opérations.' },
];
