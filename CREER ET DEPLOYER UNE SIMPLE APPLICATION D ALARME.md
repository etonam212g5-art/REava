# CREER ET DEPLOYER UNE SIMPLE APPLICATION D ALARME

**Projet** : REava Alarme (Android APK + Web PWA)  
**Dépôt GitHub** : `https://github.com/etonam212g5-art/REava`  
**Page publique de téléchargement** : `https://etonam212g5-art.github.io/REava/alarme/`  
**Dernière version documentée** : `v2.2`

---

## 1. Vision et philosophie produit

L'objectif de départ était de créer une application d'alarme Android simple, calme, fiable et immédiatement utile, sans publicité, sans compte obligatoire et sans surcharge visuelle.

**Principes directeurs conservés du début à la fin :**
- **Palette calme et lisible** : fond blanc pur (`#FFFFFF`), surfaces gris doux (`#F7F7F7`), vert calme unique (`#1DB954`) réservé aux éléments actifs.
- **3 onglets clairs, rien de superflu** : `Alarme` (alarmes classiques), `Groupes` (routines d'alarmes groupées ou par intervalle), `Événements` (dates importantes ponctuelles, mensuelles ou annuelles avec notes).
- **Légèreté maximale** : APK compact (~3,7 Mo) grâce à l'utilisation des vraies sonneries système du téléphone au lieu d'embarquer des dizaines de Mo d'audio.
- **Déploiement gratuit et reproductible** : compilation Android automatisée dans le cloud via GitHub Actions, distribution directe par GitHub Releases et page de partage sur GitHub Pages.

---

## 2. Architecture technique retenue

| Couche | Choix technique | Pourquoi ce choix |
| :--- | :--- | :--- |
| Interface utilisateur | React + TypeScript + Tailwind CSS (Vite) | Développement rapide, design cohérent sur mobile et navigateur, bundle léger (~290 Ko). |
| Empaquetage Android | Capacitor 6 (`@capacitor/android`) | Permet d'empaqueter l'interface web dans un vrai APK Android tout en ajoutant du code natif Java là où Android l'exige. |
| Code natif Android | `MainActivity.java`, `ReavaAlarmReceiver.java`, `AlarmRingActivity.java` | Indispensable pour l'audio système (`RingtoneManager`), le volume matériel (`STREAM_ALARM`), les alarmes écran éteint (`AlarmManager.setAlarmClock`), les notifications d'alarme, l'écran plein écran verrouillé et le bouton Retour. |
| Compilation CI/CD | GitHub Actions (`build-alarm-apk.yml`) | Compile l'APK Android proprement sur Ubuntu (Java 21 + Node 22 + Gradle) sans avoir besoin d'installer Android Studio sur le PC local. |
| Hébergement & Diffusion | GitHub Releases + GitHub Pages (`deploy-pages.yml`) | 100 % gratuit, lien court et stable (`/REava/alarme/`), téléchargement APK direct en 1 clic. |
| Télémétrie & Supervision | PostHog EU Cloud + Supabase PostgreSQL + Hub local PC | Mesure anonyme des lancements, créations d'alarmes et versions actives, sans ralentir l'application et à coût zéro. |

---

## 3. Journal complet des étapes, changements et améliorations (`v1.0` à `v1.7`)

### Étape 1 : Prototype et structure 3 onglets (`v1.0` à `v1.2`)
- **Ce qui a été fait** :
  - Création du monorepo `REava` (`apps/reava-alarm` + `packages/reava-core`).
  - Mise en place des 3 onglets : `Alarme`, `Groupes` (mode sélection ou génération par intervalle avec calcul bidirectionnel nombre de fois / heure de fin) et `Événements` (dates uniques, mensuelles, annuelles + notes).
  - Sélecteur d'heure vertical à molette (`TimeWheelColumn`) avec léger clic sonore au défilement.
  - Stockage local persistant (`localStorage` + IndexedDB pour les sons personnalisés importés par l'utilisateur).
- **Pourquoi** : Valider rapidement les vrais usages quotidiens (se réveiller avec plusieurs rappels, activer toute une routine d'un seul geste, ne plus oublier un loyer ou une date annuelle).
- **Amélioration obtenue** : Une base fonctionnelle complète et rapide à tester sur téléphone.

---

### Étape 2 : Sonneries réelles du téléphone et allègement de l'APK (`v1.2.5` à `v1.3`)
- **Problème constaté** : Les sons synthétisés par Web Audio sonnaient artificiels, et embarquer tous les fichiers `.ogg` alourdissait inutilement l'APK.
- **Changements effectués** :
  - Création du pont natif `ReavaAlarmAudio` (`MainActivity.java`) relié à `RingtoneManager.TYPE_ALARM` d'Android pour lister et jouer les vraies sonneries déjà présentes sur le téléphone.
  - Conservation de 16 sonneries `.ogg` uniquement pour l'aperçu web, automatiquement retirées du dossier `dist/tones/` lors du build APK dans `build-alarm-apk.yml`.
  - Aperçu limité à 2 lectures (`maxPlays = 2`) lors du choix d'une sonnerie, et boucle infinie lors d'une vraie alarme.
- **Amélioration obtenue** : Sonneries 100 % natives et authentiques, et taille d'APK réduite à **3,69 Mo**.

---

### Étape 3 : Barre de statut blanche, z-index des fenêtres et finition native (`v1.3` à `v1.3.2`)
- **Problèmes constatés** :
  - Bande grise disgracieuse tout en haut de l'écran (barre de statut Android).
  - Bug de classe Tailwind `z-35` (inexistante dans Tailwind v3) qui empêchait l'éditeur d'alarme de passer proprement au-dessus de l'éditeur de groupe.
- **Changements effectués** :
  - Configuration de `WindowCompat` + `setAppearanceLightStatusBars(true)` dans `MainActivity.java` et `styles.xml` (`#FFFFFF` + icônes sombres).
  - Correction explicite des couches (`z-[45]`, `z-[55]`, `z-[60]`).
- **Amélioration obtenue** : Rendu bord à bord blanc pur digne d'une application système, et ouverture sans bug des éditeurs imbriqués.

---

### Étape 4 : Correction du volume matériel sur Android (`v1.4.1`)
- **Problème constaté** : Les boutons Volume +/- du téléphone réglaient le volume Média au lieu du volume Alarme, et la sonnerie pouvait paraître trop faible.
- **Changements effectués** :
  - Ajout de `setVolumeControlStream(AudioManager.STREAM_ALARM)` dans `onCreate` et `onResume`.
  - Configuration de `AudioAttributes.USAGE_ALARM` et `mp.setVolume(1.0f, 1.0f)` sur le `MediaPlayer`.
- **Amélioration obtenue** : Les touches physiques du téléphone contrôlent directement le volume d'alarme, avec un niveau sonore fiable.

---

### Étape 5 : Fiabilité absolue des alarmes écran éteint (`v1.5`)
- **Problèmes constatés** :
  - La vérification JavaScript vérifiait `getSeconds() === 0`, ce qui pouvait rater la minute exacte si le navigateur ou le téléphone était occupé.
  - Lorsque l'écran était verrouillé ou l'application fermée, le minuteur web ne suffisait pas.
- **Changements effectués** :
  - Suppression de la condition `getSeconds() === 0` au profit d'une vérification toutes les `500 ms` avec clé de déduplication `YYYY-MM-DD-HH:MM`.
  - Ajout du moteur natif Android `AlarmManager.setAlarmClock` + `ReavaAlarmReceiver.java` synchronisé automatiquement à chaque modification d'alarme ou d'événement.
- **Amélioration obtenue** : Les alarmes sonnent à la seconde exacte, même quand le téléphone est verrouillé ou l'application fermée.

---

### Étape 6 : Défilement élastique fluide et page publique de partage (`v1.5.1`)
- **Problème constaté** : L'arrêt sec en haut et en bas des listes donnait une sensation rigide, moins agréable que les applications alarmes natives.
- **Changements effectués** :
  - Activation de `OVER_SCROLL_ALWAYS` sur la WebView + physique de rebond élastique amorti (`cubic-bezier 380 ms`) sur le conteneur principal `<main>`, avec barre de défilement verticale masquée.
  - Création de la page publique minimaliste (`apps/reava-alarm/download/index.html`) déployée sur GitHub Pages avec bouton de téléchargement 1-clic et QR code.
  - Mise en place de la télémétrie gratuite (PostHog EU + Supabase) et du Hub de supervision local sur PC (`donnees-supervision/`).
- **Amélioration obtenue** : Sensation tactile fluide et naturelle, et lien unique prêt à être partagé sur WhatsApp ou en statut.

---

### Étape 7 : Refonte visuelle des onglets et ergonomie au pouce (`v1.6`)
- **Problèmes constatés après retours et analyse visuelle** :
  - Le bouton `+` tout en haut de l'écran était difficile à atteindre d'une seule main.
  - L'onglet `Groupes` affichait un sous-titre redondant (`3 alarmes`) alors que les pastilles horaires étaient déjà visibles.
  - L'onglet `Événements` affichait trop de texte en bas de chaque ligne (notes complètes + formules redondantes) et devenait chargé.
- **Changements effectués** :
  - **Tous les onglets** : retrait du `+` en haut et ajout d'un bouton `+` circulaire **blanc pur** flottant en bas à droite (zone du pouce, sans excès de vert).
  - **Onglet `Groupes`** : suppression du compteur d'alarmes tout en conservant un espace blanc aéré entre le titre du groupe et les horaires.
  - **Onglet `Événements`** :
    - Bande `CYCLES` compacte sur 1 ligne en typographie serif sombre (`Mensuel` / `Annuel`).
    - Classement chronologique par mois (`DÉCEMBRE`, `JANVIER`...).
    - Tuiles calendrier gris clair uniformes (`5 DÉC`, `28 DÉC`...) pour tous les événements, sans bloc vert agressif ; seule une pastille verte douce `Demain` ou `Aujourd'hui` s'affiche à côté du titre.
    - 2 lignes synthétiques propres par événement + petite icône note discrète.
    - **Carte centrée d'aperçu de la note** : un simple toucher sur la date (ex. `5 DÉC`) ou sur l'icône note ouvre la note complète au milieu de l'écran avec boutons `Modifier` et `Fermer`.
- **Amélioration obtenue** : Interface nettement plus aérée, lisible en un coup d'œil et confortable à une main.

---

### Étape 8 : Écran d'arrêt plein écran, notification directe, bouton Retour et langue système (`v1.7`)
- **Problèmes réels découverts en test terrain** :
  1. Quand une alarme sonnait en arrière-plan ou écran verrouillé, il manquait une vraie page plein écran pour l'arrêter facilement.
  2. L'alarme n'apparaissait pas dans la barre de notifications Android avec un bouton direct `Arrêter`.
  3. Appuyer sur le bouton **Retour** du téléphone depuis un écran d'édition fermait directement l'application au lieu de revenir à l'écran précédent (comme la croix `X`).
  4. L'application était uniquement en français, sans s'adapter aux téléphones configurés en anglais.
- **Changements effectués** :
  - **Écran natif plein écran d'arrêt (`AlarmRingActivity.java`)** : s'affiche instantanément par-dessus l'écran verrouillé (`showWhenLocked`, `turnScreenOn`, `USE_FULL_SCREEN_INTENT`), dans le design blanc/vert REava, avec l'heure en grand, le titre, les notes éventuelles, un bouton `Répéter` et un gros bouton `Arrêter`.
  - **Notification d'alarme Android (`ReavaAlarmReceiver.java`)** : canal haute priorité `CATEGORY_ALARM`, notification persistante pendant la sonnerie avec boutons directs **Arrêter** et **Répéter** utilisables directement depuis le tiroir de notifications, plus demande propre de permission `POST_NOTIFICATIONS` sur Android 13+.
  - **Navigation Retour Android classique (`MainActivity.java` + `window.__reavaHandleBack`)** : le bouton Retour ferme d'abord les sous-fenêtres ouvertes (sélecteur de sonnerie, feuilles d'options, éditeur d'alarme/groupe/événement, carte d'aperçu de note), puis revient à l'onglet `Alarme` si on est sur `Groupes` ou `Événements`, et ne quitte l'application que depuis l'écran principal.
  - **Prise en compte automatique de la langue du téléphone (`i18n.ts` + `Locale.getDefault()`)** : détection automatique Français (`fr`) / Anglais (`en`, fallback international) pour toute l'interface, les dates, les cycles, l'écran de sonnerie et la notification Android.
  - **Événement annuel du 24 décembre** : ajout par défaut du rappel annuel `13e mois & Noël` le 24 décembre à 09:00 avec sa note dédiée.
- **Amélioration obtenue** : Une application d'alarme complète, fiable en conditions réelles, naturelle à naviguer et prête pour une diffusion internationale.

---

### Étape 9 : Horloge cinétique vivante (3 thèmes), roue dentée à inertie, AM/PM anglais et autorisations dès l'ouverture (`v1.8`)
- **Problèmes constatés après test de la v1.7** :
  1. En anglais, les horaires s'affichaient encore en 24h sans `AM` / `PM`.
  2. La molette d'heure/minute manquait d'inertie mécanique (vitesse contrôlée au lancer du doigt) et son clic sonore ne ressemblait pas assez à une vraie roue dentée.
  3. L'écran d'arrêt était trop basique, et Android demandait l'autorisation d'affichage au mauvais moment (avec parfois 1 à 2 minutes de délai en veille profonde).
- **Changements effectués** :
  - **Format 12h AM/PM en anglais** : affichage `AM`/`PM` sur toutes les listes, puces, événements, notifications et écran de sonnerie, plus molette 3 colonnes (`01..12` / `00..59` / `AM-PM`) quand le téléphone est en anglais (24h conservé en français).
  - **Roue mécanique à inertie + vrai clic de roue dentée** : physique d'inertie fluide plafonnée (`requestAnimationFrame` + frottement progressif) et clic mécanique court (impulsion filtrée 5 ms + résonance de cran) à chaque dent franchie.
  - **Horloge cinétique vivante autonome (`KineticClockView` 60 FPS)** : sphères lumineuses en mouvement organique fluide et autonome (sans besoin de souris) avec espace d'arrêt dédié en bas, et 3 thèmes automatiques selon l'origine de l'alarme :
    - Onglet 1 (`Alarme`) : **Blanc pur**
    - Onglet 2 (`Groupes`) : **Émeraude**
    - Onglet 3 (`Événements`) : **Sombre & Émeraude**
  - **Autorisations demandées dès la première ouverture + WakeLock exact** : demande propre d'affichage par-dessus les autres applications (`SYSTEM_ALERT_WINDOW` / `USE_FULL_SCREEN_INTENT`) dès le premier lancement (comme les notifications) et acquisition immédiate d'un `WakeLock` dans `ReavaAlarmReceiver` pour éliminer les délais de réveil en veille.
- **Amélioration obtenue** : Expérience tactile et visuelle signature, zéro délai au déclenchement et respect complet des conventions horaires françaises et anglaises.

---

### Étape 10 : Horloge Vivante intacte (sans particules éparpillées) + 2 styles alternés par onglet (`v1.9`)
- **Ajustement demandé après validation visuelle** :
  - Conserver l'image intacte de l'**Horloge Vivante** de `REava-Lab` (anneau de 60 points gravitationnels, arcs heures/minutes, halo central et heure digitale) sans aucune particule éparpillée autour.
  - Animer l'anneau de 60 points avec une onde fluide rythmique et organique (sans demander la permission Microphone).
  - Garder aussi le style **Sphères lumineuses** de la v1.8 afin d'offrir **2 écrans d'alarme qui alternent automatiquement par onglet**, chacun dans sa palette dédiée (**Blanc** pour `Alarme`, **Émeraude** pour `Groupes`, **Sombre & Émeraude** pour `Événements`).
- **Amélioration obtenue** : 6 combinaisons vivantes et calmes (3 couleurs × 2 styles) sans aucun menu de réglage supplémentaire.

---

### Étape 11 : Écran de lancement REava, Paramètres discrets, Mode Sombre, Politique de confidentialité & Sonneries téléphone (`v2.0`)
- **Retours utilisateurs intégrés** :
  - Demande d'un vrai mode sombre pour la nuit, d'un accès aux sonneries d'appel (`TYPE_RINGTONE`) sur Tecno/Android, d'un écran de lancement soigné et d'une politique de confidentialité claire, sans alourdir l'écran principal ni afficher de popup intimidante au premier lancement.
- **Changements effectués** :
  - **Écran de lancement (Splash ~0,7 s)** : logo `REava Alarme` grand et centré qui s'estompe en fondu doux vers la liste d'alarmes (zéro clic en plus).
  - **Accès Paramètres discret en cliquant sur le logo `REava`** (Option B révisée) : chevron `<` sans corps, section `APPARENCE` arrondie (`Clair` par défaut / `Sombre` / `Auto` avec synchronisation native de la barre de statut Android), et section `SYSTÈME` en lignes rectangulaires bord à bord (`Langue` Automatique/FR/EN, `Afficher par-dessus les applis` ouvrant directement les paramètres Android puis revenant sur Paramètres REava, `Politique de confidentialité` sur 1 écran structuré, et `À propos` : `Version 2.0 · © REava Alarme`).
  - **Sonneries `TYPE_RINGTONE` ajoutées** : le sélecteur affiche désormais `Sons d'alarme` et `Sonneries du téléphone` sans alourdir l'APK (`0 Mo` en plus).
  - **Suppression de la popup forcée `Display over other apps` au premier lancement** : l'option reste disponible volontairement dans `Paramètres`.
- **Amélioration obtenue** : Une version majeure `v2.0` aboutie, rassurante, personnalisable (Clair/Sombre/Auto + Langue + toutes les sonneries du téléphone) tout en restant ultra-rapide et minimaliste.

---

### Étape 12 : Finitions finales d'expérience utilisateur (`v2.1`)
- **Ajustements constatés au test de la v2.0** :
  - L'écran de lancement de `0,7 s` était un peu trop rapide et ne devait apparaître qu'à la toute première ouverture.
  - La demande de permission de notifications arrivait trop tôt (pendant le lancement).
  - La Politique de confidentialité gagnait à être encore plus directe en retirant le point 3.
- **Changements effectués** :
  - **Écran de lancement REava (`1,7 s`)** : affiché uniquement à la toute première ouverture (`reava_alarm_splash_seen`), puis ouvertures suivantes instantanées.
  - **Permission de notifications différée** : demandée uniquement après la disparition de l'écran de lancement, une fois l'utilisateur réellement entré dans l'application.
  - **Politique de confidentialité épurée en 3 points** : 1. Vos données restent chez vous, 2. Autorisations du téléphone, 3. Aucune publicité, aucune revente (`© REava Alarme · 2026`).
  - **Règle de notification intelligente (héritée de la v1.9.1)** : pas de bandeau de notification en haut si le téléphone est déjà déverrouillé sur REava (prise d'écran directe) ; notification haute priorité + prise d'écran si une autre application est ouverte ou si l'écran est verrouillé.
- **Amélioration obtenue** : Une première impression posée, une confiance immédiate et une application d'alarme complète prête pour la diffusion large.

---

### Étape 13 : Nettoyage des permissions inutilisées (`v2.2`)
- **Changements effectués** :
  - Retrait de la permission inutile `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` du `AndroidManifest.xml` (`AlarmManager.setAlarmClock` gère déjà nativement le réveil en veille profonde).
  - Conservation intacte de `SYSTEM_ALERT_WINDOW` et de la ligne **Afficher par-dessus les applis** dans `Paramètres -> SYSTÈME` pour les utilisateurs qui souhaitent l'activer volontairement.
- **Amélioration obtenue** : Manifeste allégé au strict utile tout en laissant le choix complet à l'utilisateur dans les paramètres.

---

### Étape 14 : Signature `release` permanente & suppression de `SYSTEM_ALERT_WINDOW` (`v2.3`)
- **Problème terrain remonté** :
  - Certains téléphones Android équipés d'antivirus ou Google Play Protect bloquaient l'installation de l'APK à cause de la signature générique `debug` et de la permission `SYSTEM_ALERT_WINDOW`.
  - De plus, en mode `debug`, chaque serveur GitHub Actions générait une clé différente à chaque compilation, obligeant les utilisateurs à désinstaller l'ancienne version avant chaque mise à jour.
- **Changements effectués** :
  - **Clé de signature `release` permanente (`reava-release.p12`, RSA 2048 bits, valable 25 ans)** : sauvegardée en privé hors Git sur le PC et injectée de façon sécurisée dans les secrets GitHub Actions (`REAVA_KEYSTORE_B64`, `REAVA_KEYSTORE_PASS`, `REAVA_KEY_ALIAS`).
  - **Passage du workflow à `./gradlew assembleRelease`** : APK signé en vrai mode `release` et allégé à `2,95 Mo`.
  - **Retrait complet de `SYSTEM_ALERT_WINDOW`** du `AndroidManifest.xml` et de la ligne *Afficher par-dessus les applis* dans `Paramètres` (le plein écran sur écran verrouillé reste 100 % assuré par `USE_FULL_SCREEN_INTENT`, la méthode officielle Android pour les réveils).
- **Amélioration obtenue** : Réduction majeure des faux positifs antivirus, APK plus léger, et **mises à jour futures directes par-dessus sans jamais désinstaller ni perdre ses alarmes**.

---

### Étape 15 : Swipe gauche pour supprimer, Roue crantée haute inertie, Heure actuelle sur `+` & Notification 2h avant (`v2.4`)
- **Retours utilisateurs intégrés** :
  - Pouvoir supprimer une alarme rapidement sans devoir rentrer dans sa fiche d'édition.
  - Avoir une notification discrète et balayable 1h–2h avant une alarme proche (sans supprimer l'alarme lorsqu'on la fait partir).
  - Rendre la roue de sélection d'heure beaucoup plus fluide (forte inertie physique + clic cranté à chaque heure et chaque minute passée) et l'ouvrir directement sur l'heure actuelle au clic sur `+`.
- **Changements effectués** :
  - **Swipe vers la gauche (`SwipeableAlarmRow`)** dans l'onglet Alarmes : glisser une ligne vers la gauche révèle un espace rouge doux (`#DC5A52`) avec l'icône poubelle juste à droite du bouton d'activation pour supprimer en 1 geste.
  - **Notification « Alarme à venir » 2 heures avant (`ACTION_UPCOMING`)** : canal discret `IMPORTANCE_LOW` sans son, **`setOngoing(false)` / `setAutoCancel(true)`** -> 100 % balayable par l'utilisateur sans désactiver ni supprimer l'alarme.
  - **Roue crantée haute inertie (`TimeWheelColumn`)** : vitesse max portée à `3.8 px/ms`, friction douce `0.955` par frame, pas `24 px`, et déclenchement du clic mécanique (`playWheelTick`) sur **chaque heure et chaque minute traversée**.
  - **Heure actuelle par défaut sur `+`** (`openNewAlarm`) : la roue s'ouvre directement sur `now.getHours()` et `now.getMinutes()`.
- **Amélioration obtenue** : Expérience tactile fluide digne d'une application réveil native haut de gamme.

---

### Étape 16 : Notification de sonnerie toujours visible au premier plan (`v2.5`)
- **Retour utilisateur intégré** :
  - Même lorsque la page REava Alarme est déjà ouverte à l'écran, la notification de sonnerie doit toujours apparaître en haut pour savoir immédiatement ce qui sonne et pouvoir l'arrêter facilement.
- **Changements effectués** :
  - Dans `ReavaAlarmReceiver.onReceive` et `AlarmApp.triggerRing`, la notification avec boutons directs `Arrêter` / `Répéter` est désormais postée **systématiquement**, quel que soit l'état de l'écran (verrouillé, autre application, ou REava déjà au premier plan).
- **Amélioration obtenue** : Contrôle immédiat et sans ambiguïté de toute alarme qui sonne.

---

### Étape 17 : Élasticité du swipe & finitions des champs Titre (`v2.6` -> `v2.7`)
- **Retours utilisateurs intégrés** :
  - Ajouter une légère élasticité dans le sens opposé (~1/3 de la course) lorsqu'on glisse une ligne d'alarme pour un ressenti plus naturel.
  - Remonter le champ **Titre** d'environ 1 cm dans les fenêtres **Groupe** et **Événement**, et remplacer les placeholders contenant des exemples (`ex: Loyer`, `e.g. Rent`, `Nom du groupe`) par simplement `Titre` (FR) / `Title` (EN).
- **Changements effectués** :
  - **Élasticité bidirectionnelle dans `SwipeableAlarmRow`** : léger rebond jusqu'à `26 px` (~1/3 de `76 px`) côté droit avec retour ressort fluide (`280ms cubic-bezier(0.22, 1, 0.36, 1)`).
  - **Alignement Titre (+1 cm plus haut)** : `pt-14` réduit à `pt-5` dans les fenêtres Groupe et Événement.
  - **Placeholders épurés (`i18n.ts`)** : `groupNamePlaceholder` et `eventTitlePlaceholder` fixés à `'Titre'` (FR) et `'Title'` (EN), version portée à `2.7` (`2,96 Mo`).
- **Amélioration obtenue** : Finitions visuelles et tactiles abouties, prêtes pour la phase **Google Play Store** (compte personnel `25 $` une fois à vie, 12 testeurs fermés sur 14 jours consécutifs, build `.aab` signé avec la clé permanente `reava-release.p12`).

---

## 4. Chaîne de déploiement reproductible (de la modification à l'APK livré)

1. **Développement & vérification locale** :
   - Modifier le code dans `REava/apps/reava-alarm/src/` (ou les classes natives injectées dans `.github/workflows/build-alarm-apk.yml`).
   - Compiler et vérifier avec `npm run build:alarm`.
   - Mettre à jour la version ciblée dans `apps/reava-alarm/download/index.html`.
2. **Publication Git & compilation Android Cloud (`release` signé)** :
   - `git commit` puis `git push origin main`.
   - GitHub Actions exécute automatiquement :
     - `Build REava Alarme Android APK` (~2–3 min) -> génère l'artefact `REava-Alarme.apk` signé avec `reava-release.p12`.
     - `Deploy REava Suite to GitHub Pages (HTTPS)` -> met à jour la page publique `/REava/alarme/`.
3. **Distribution Release & copies locales** :
   - Télécharger l'artefact `REava-Alarme.apk` validé (> 2,5 Mo, archive ZIP/APK intacte).
   - Copier l'APK sur le PC (`REava/REava-Alarme.apk` et dossier racine).
   - Créer la GitHub Release correspondante (`alarm-vX.Y`) et y attacher `REava-Alarme.apk`.
   - Vérifier que le lien public `https://etonam212g5-art.github.io/REava/alarme/` pointe bien vers la nouvelle Release.
4. **Test sur téléphone réel & suivi** :
   - Installer directement le nouvel APK par-dessus la version précédente (grâce à la clé `release` permanente, plus besoin de désinstaller ni de perdre ses alarmes), tester une alarme écran verrouillé, la notification, le swipe et la roue crantée.
   - Suivre l'adoption via le Hub local `REava_Supervision.bat`.
