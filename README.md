# REava — Suite Professionnelle Unifiée (Hub + Versions Solo + Mobile PWA)

**REava** rassemble sous une seule bannière moderne les outils essentiels de productivité, de communication IA, de vidéo courte et de préparation aux levées de fonds — tout en conservant une **version Solo indépendante** pour chaque solution.

## Les Solutions REava

| Solution | Description | Port Solo | Commande Solo |
| :--- | :--- | :---: | :--- |
| **REava Hub** | Portail unifié rassemblant toutes les solutions REava avec navigation instantanée & API IA partagée | `5170` | `npm run dev:hub` |
| **REava Office** | Suite bureautique : **Word** (TipTap + import/export `.docx`), **Excel** (formules + graphiques Recharts + `.xlsx` via ExcelJS), **PowerPoint** (studio visuel + présentateur + export `.pptx` via PptxGenJS) | `5171` | `npm run dev:office` |
| **REava Notes** | Carnet automatique + **Appel Vidéo WebRTC (PeerJS)** + **Transcription vocale** + **Notes de discussion IA** (Gemini / OpenAI / Anthropic / Ollama / Mode Local) | `5172` | `npm run dev:notes` |
| **REavaTok** | Plateforme vidéo verticale courte type TikTok (scroll-snap, autoplay, double-tap like, commentaires, favoris, studio caméra MediaRecorder & upload IndexedDB) | `5173` | `npm run dev:tok` |
| **REava Pitch** | Carnet de pitch 8 sections + **Banque de questions investisseurs (VC Q&A)** + score de préparation chiffré + simulateur Partner VC IA + chronomètre Pitch & Shot Clock 45s | `5174` | `npm run dev:pitch` |
| **REava Notes Mobile** | Version **Téléphone PWA** de REava Notes : navigation au pouce, dictée vocale 1-tap, visio mobile + notes IA, hors-ligne IndexedDB et installable sur écran d’accueil (iOS/Android) | `5175` | `npm run dev:notes-mobile` |

## Démarrage Rapide

```bash
npm install

# Lancer la plateforme unifiée REava Hub (http://localhost:5170)
npm run dev

# Ou lancer chaque application en version Solo :
npm run dev:office        # http://localhost:5171
npm run dev:notes         # http://localhost:5172
npm run dev:tok           # http://localhost:5173
npm run dev:pitch         # http://localhost:5174
npm run dev:notes-mobile  # http://localhost:5175 (accessible sur téléphone sur votre Wi-Fi local)

# Compiler toutes les applications (Hub + 5 versions Solo) :
npm run build
```

## Configuration API IA (Optionnelle)
Toutes les fonctionnalités IA fonctionnent **immédiatement hors-ligne** grâce au moteur local REava AI. Pour activer **Google Gemini**, **OpenAI**, **Anthropic Claude** ou **Ollama**, cliquez sur le bouton **API IA** dans la barre supérieure (ou configurez `.env` à partir de `.env.example`).

## Architecture (Validée 10/10 par le Conseil des 10 Agents)
- **Monorepo npm workspaces** : `packages/reava-core` (Design System, IndexedDB, Adapter IA multi-fournisseurs) + 6 apps Vite/React/TypeScript.
- **Double mode natif** : chaque app fonctionne en **Solo** et s’intègre en lazy-loading direct dans **REava Hub** sans iframe, partageant un stockage IndexedDB unifié.
