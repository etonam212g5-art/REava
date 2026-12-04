# SUPERVISION DE REAVA ALARME

Ce document regroupe tout ce qu'il faut pour superviser **REava Alarme** au quotidien (utilisateurs réels, téléchargements, rétention et archives locales sur votre PC).

---

## 1. Votre Centre de Supervision local (style Visuel B)

Ouvrez simplement ce fichier par double-clic dans votre navigateur (il fonctionne hors-ligne et sans serveur) :

- **Site de supervision local** : `REava\donnees-supervision\index.html`
- **Dossier d'archives PC** : `REava\donnees-supervision\exports\` (ignoré par Git via `.gitignore`, reste 100 % privé sur votre PC)
- **Synchronisation en 1 double-clic** : `REava\donnees-supervision\Synchroniser_Donnees.bat`
  - Au 1er lancement uniquement, collez votre clé **Secret key** Supabase (`sb_secret_...` depuis https://supabase.com/dashboard/project/asbnzwnnvbxjqhgbexmz/settings/api-keys) — elle est enregistrée uniquement sur votre PC dans `secret_local.json` (jamais envoyée sur GitHub).
  - À chaque double-clic suivant, le script télécharge toutes vos données dans `exports\app_pings_YYYY-MM-DD.csv` (ouvrable dans Excel), `exports\dau_YYYY-MM-DD.csv` et `exports\snapshot_YYYY-MM-DD.json`, et met automatiquement à jour les compteurs de `index.html`.

---

## 2. Vos liens essentiels

- **Page publique de téléchargement à partager (WhatsApp / SMS / PC)** : https://etonam212g5-art.github.io/REava/alarme/
- **Lien APK direct (`REava Alarme v1.4.2`, 3,69 Mo)** : https://github.com/etonam212g5-art/REava/releases/download/alarm-v1.4.2/REava-Alarme.apk
- **Tableau de bord PostHog (EU Cloud)** : https://eu.posthog.com/project/382124
- **Base de données Supabase (Table Editor)** : https://supabase.com/dashboard/project/asbnzwnnvbxjqhgbexmz/editor

---

## 3. Comment superviser au quotidien (en 2 minutes)

### Sur PostHog (courbes, téléchargements et rétention)
1. **Voir l'activité en temps réel** : menu gauche -> **Activity** (ou **Events**) :
   - `download_page_view` : une personne a ouvert votre lien `/alarme/`
   - `download_apk_click` : elle a cliqué sur *"Télécharger gratuitement"*
   - `app_open` : elle a vraiment installé et ouvert l'application sur son téléphone
   - `alarm_created` / `group_created` / `event_created` : fonctions réellement utilisées
2. **Voir le vrai nombre d'utilisateurs actifs (DAU / WAU / MAU)** :
   - Menu gauche -> **Product analytics -> + New insight -> Trends**
   - Choisissez l'événement **`app_open`** et passez de `Total count` à **`Unique users`**.
3. **Voir combien reviennent après 7 jours et 30 jours** :
   - Menu gauche -> **Product analytics -> + New insight -> Retention** (sur `app_open`).

### Sur Supabase (votre base de données PostgreSQL souveraine)
Ouvrez https://supabase.com/dashboard/project/asbnzwnnvbxjqhgbexmz/editor :
- **`app_pings`** : liste des appareils uniques actifs par jour (`install_id` anonyme, version, plateforme, langue).
- **`v_reava_dau`** : nombre exact d'utilisateurs uniques actifs **par jour**.
- **`v_reava_mau`** : nombre exact d'utilisateurs uniques actifs **sur les 30 derniers jours**.
