# REAVA ALARM ROADMAP
## Feuille de route produit, distribution et passage à l'échelle (2026 – 2028)

---

## État actuel — Socle validé (`v2.7` Release Signé)
- **Produit stabilisé** : réveil minimaliste Android (Alarmes, Groupes, Événements cycliques, mode Clair/Sombre/Auto, FR/EN automatique, roue crantée haute inertie, swipe gauche élastique pour supprimer, sonneries natives `TYPE_ALARM` + `TYPE_RINGTONE`, écran de sonnerie plein écran verrouillé, notification 2h avant balayable).
- **Infrastructure prête** : clé de signature `release` permanente (`reava-release.p12`, 25 ans) configurée dans GitHub Actions -> toutes les futures mises à jour s'installent directement sans désinstaller ni perdre les alarmes.
- **Page publique active** : `https://etonam212g5-art.github.io/REava/alarme/`

---

## Phase 1 : Décembre 2026 – Janvier 2027 — Diffusion progressive & Base d'utilisateurs sérieux
**Objectif :** Faire connaître **REava Alarme** organiquement, valider la rétention réelle sur plusieurs téléphones Android et constituer le noyau de testeurs pour Février.

### Étapes concrètes
1. **Distribution organique** : partager le lien public (`.../REava/alarme/`) par bouche-à-oreille, groupes WhatsApp, statut et proches, sans publicité payante.
2. **Suivi d'usage réel** : observer la stabilité, les retours terrain et les statistiques locales via `REava_Supervision.bat`.
3. **Corrections légères uniquement si bloquantes** : ne plus surcharger l'interface ; préserver la simplicité qui fait la force du produit.
4. **Préparation de la liste des testeurs Play Store** : dès Janvier, noter les adresses **Gmail** de **15 à 20 utilisateurs fidèles** (marge de sécurité au-dessus des 12 testeurs exigés par Google) prêts à participer au test fermé en Février.

---

## Phase 2 : Février 2027 — Migration officielle sur le Google Play Store
**Objectif :** Passer du téléchargement APK direct à une distribution officielle sur Google Play (zéro alerte Play Protect, mises à jour automatiques, découvrabilité mondiale).

### Étapes concrètes
1. **Ouverture du compte Google Play Console** :
   - Frais uniques à vie : **25 $ USD**.
   - Vérification d'identité (pièce d'identité + adresse).
2. **Préparation des actifs de la fiche Play Store** :
   - Icône haute définition `512 × 512 px` (symbole fort de l'application).
   - Bannière graphique `1024 × 500 px`.
   - 4 à 6 captures d'écran propres (FR et EN) montrant Alarmes, Groupes, Événements et Mode Sombre.
   - Page publique HTTPS de **Politique de confidentialité** hébergée gratuitement sur GitHub Pages (`/REava/alarme/privacy.html`).
3. **Compilation du Bundle `.aab` signé** :
   - Ajouter `./gradlew bundleRelease` dans `.github/workflows/build-alarm-apk.yml` en utilisant exactement la même clé permanente `reava-release.p12`.
   - Remplir la déclaration *Data Safety* (aucune donnée vendue, stockage local) et la justification des permissions `USE_FULL_SCREEN_INTENT` et `SCHEDULE_EXACT_ALARM` (catégorie officielle Réveil / Horloge).
4. **Validation du Test Fermé obligatoire (14 jours)** :
   - Inscrire les **12+ testeurs** (idéalement 15–20) via leurs adresses Gmail sur le canal de test fermé.
   - Maintenir les testeurs actifs pendant **14 jours consécutifs** (ouvrir l'app quelques fois, envoyer 1 ou 2 retours).
5. **Passage en Production publique** :
   - Soumettre la demande d'accès Production -> validation Google (2 à 7 jours) -> mise à jour de la page publique `/REava/alarme/` avec le bouton officiel **Disponible sur Google Play**.

---

## Phase 3 : Croissance Android vers le cap 100 000 – 1 000 000 d'utilisateurs
**Objectif :** Construire une marque reconnue et une croissance durable avant d'investir dans l'écosystème Apple.

### Étapes supplémentaires clés
1. **ASO (Référencement Play Store FR & EN)** : optimiser titre, sous-titre et mots-clés (*réveil minimaliste, alarme par groupe, rappels mensuels, calm alarm*).
2. **Qualité & Note >= 4,6 étoiles** : répondre personnellement aux premiers avis, corriger rapidement les comportements spécifiques aux constructeurs (Tecno, Infinix, Xiaomi, Samsung).
3. **Sauvegarde / Export local** : permettre à l'utilisateur d'exporter/restaurer ses alarmes, groupes et événements lors d'un changement de téléphone.
4. **Modèle économique sain (optionnel, zéro pub intrusive)** : rester 100 % gratuit et sans publicité sur le cœur du réveil ; envisager plus tard un petit pack optionnel de soutien / thèmes avancés si besoin pour financer les serveurs et licences.
5. **Liste d'attente iOS** : ajouter un simple bouton « Bientôt sur iPhone » sur la page web pour mesurer la demande iOS réelle.

---

## Phase 4 : 3 mois après le cap 100k – 1M — Lancement sur l'App Store (iPhone / iOS)
**Objectif :** Porter une marque déjà prouvée et plébiscitée sur Android vers l'écosystème iOS dans les meilleures conditions.

### Étapes concrètes
1. **Compte Apple Developer** : inscription (**99 $ USD / an**) et validation de l'identité développeur.
2. **Adaptation native iOS (Capacitor iOS)** :
   - Compiler le projet iOS via **GitHub Actions macOS** (sans obligation d'acheter un Mac au départ).
   - Adapter le moteur d'alarme aux contraintes strictes d'iOS (`UNUserNotificationCenter`, sons personnalisés courts, gestion du mode silencieux / *Time Sensitive Notifications* et *Live Activities* sur l'écran verrouillé).
3. **Bêta privée sur TestFlight (2 à 4 semaines)** :
   - Distribuer la version iPhone à 30–100 testeurs iOS issus de la communauté Android / liste d'attente.
   - Valider la fiabilité de la sonnerie et du mode sombre sur plusieurs modèles d'iPhone.
4. **Soumission & Publication App Store** :
   - Préparer captures iPhone (`6.7"` et `6.5"`), fiche FR/EN et conformité *App Privacy*.
   - Publication officielle sur l'App Store -> **REava Alarme** devient une marque multi-plateforme complète (Android + iOS).
