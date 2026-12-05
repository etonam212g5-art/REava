export type AppLang = 'fr' | 'en';
export type LangPref = 'auto' | 'fr' | 'en';

export function detectSystemLang(): AppLang {
  try {
    const raw = (navigator.language || (navigator.languages && navigator.languages[0]) || 'fr').toLowerCase();
    return raw.startsWith('fr') ? 'fr' : 'en';
  } catch {
    return 'fr';
  }
}

export function getStoredLangPref(): LangPref {
  try {
    const v = localStorage.getItem('reava_alarm_lang');
    if (v === 'fr' || v === 'en' || v === 'auto') return v;
  } catch { /* ignore */ }
  return 'auto';
}

export function resolveLang(pref: LangPref = getStoredLangPref()): AppLang {
  return pref === 'auto' ? detectSystemLang() : pref;
}

export const LANG: AppLang = resolveLang();
export const IS_12H: boolean = LANG === 'en';

export function formatDisplayTime(hhmm: string, is12h: boolean = IS_12H): { main: string; meridiem?: 'AM' | 'PM' } {
  const [rawH, rawM] = (hhmm || '00:00').split(':').map(Number);
  const h = isNaN(rawH) ? 0 : ((rawH % 24) + 24) % 24;
  const m = isNaN(rawM) ? 0 : ((rawM % 60) + 60) % 60;
  const mm = String(m).padStart(2, '0');
  if (!is12h) {
    return { main: `${String(h).padStart(2, '0')}:${mm}` };
  }
  const meridiem: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { main: `${String(h12).padStart(2, '0')}:${mm}`, meridiem };
}

export function formatInlineTime(hhmm: string, is12h: boolean = IS_12H): string {
  const { main, meridiem } = formatDisplayTime(hhmm, is12h);
  return meridiem ? `${main} ${meridiem}` : main;
}

export const DAY_LABELS_BY_LANG: Record<AppLang, string[]> = {
  fr: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
};

export const DAY_SHORT_BY_LANG: Record<AppLang, string[]> = {
  fr: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

export const MONTH_FULL_BY_LANG: Record<AppLang, string[]> = {
  fr: ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'],
  en: ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'],
};

export const MONTH_SHORT_BY_LANG: Record<AppLang, string[]> = {
  fr: ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUI', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'],
  en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
};

export const MONTH_DATE_BY_LANG: Record<AppLang, string[]> = {
  fr: ['jan.', 'fév.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export const DICT = {
  fr: {
    appSubtitle: 'Alarme',
    tabAlarms: 'Alarme',
    tabGroups: 'Groupes',
    tabEvents: 'Événements',
    silent: 'Silencieux',
    defaultTone: 'Par défaut (Rise Slowly)',
    once: 'Une fois',
    everyDay: 'Tous les jours',
    weekdays: 'Lun - Ven',
    weekend: 'Week-end',
    monthly: 'Chaque mois',
    yearly: 'Chaque année',
    today: 'Aujourd’hui',
    tomorrow: 'Demain',
    cycles: 'Cycles',
    cycleMonthlyShort: 'Mensuel',
    cycleYearlyShort: 'Annuel',
    cycleMonthlyName: 'Échéances mensuelles',
    cycleYearlyName: 'Dates annuelles',
    add: 'Ajouter',
    close: 'Fermer',
    save: 'Enregistrer',
    cancel: 'Annuler',
    edit: 'Modifier',
    delete: 'Supprimer',
    back: 'Retour',
    remove: 'Retirer',
    none: 'Aucun',
    ok: 'OK',
    toggle: 'Activer ou désactiver',
    viewNoteDetails: 'Voir les détails et la note',
    readNote: 'Lire la note',
    noNoteSaved: 'Aucune note enregistrée pour cet événement.',
    editAlarm: 'Modifier l’alarme',
    newAlarm: 'Nouvelle alarme',
    repeat: 'Répéter',
    deleteAfterRing: 'Supprimer après la sonnerie',
    ringtone: 'Sonnerie',
    label: 'Libellé',
    labelPlaceholder: "Nom de l'alarme",
    snooze: 'Répétition',
    vibrateOnRing: 'Vibrer lors de la sonnerie',
    minutes: 'minutes',
    editGroup: 'Modifier le groupe',
    newGroup: 'Nouveau groupe',
    groupDefaultName: 'Groupe',
    groupNamePlaceholder: 'Nom du groupe',
    groupRingtone: 'Sonnerie du groupe',
    modeSelect: 'Sélectionner',
    modeInterval: 'Par intervalle',
    groupTimes: 'Horaires du groupe',
    addAlarm: 'Ajouter une alarme',
    startTime: 'Heure de début',
    interval: 'Intervalle',
    count: 'Nombre de fois',
    endTime: 'Heure de fin',
    days: 'Jours',
    editEvent: 'Modifier l’événement',
    newEvent: 'Nouvel événement',
    eventDefaultTitle: 'Événement',
    eventTitlePlaceholder: 'Titre (ex: Loyer, Anniversaire...)',
    datesAndTimes: 'Dates et heures',
    occurrence: 'Occurrence',
    notesLabel: 'Notes sur ce jour et cette heure',
    notesPlaceholder: 'Ajoutez vos notes...',
    yourSounds: 'Vos sons',
    deviceSounds: 'Sons d’alarme',
    phoneRingtones: 'Sonneries du téléphone',
    alarmFallbackTitle: 'Alarme',
    snoozeAction: (min: number) => `Répéter (${min} min)`,
    stopAction: 'Arrêter',
    everyDayOfMonth: (day: number) => `Chaque ${day} du mois`,
    everyYearDate: (day: number, m: string) => `Chaque ${day} ${m}`,
    sampleGrpMorning: 'Routine Matinale',
    sampleGrpFocus: 'Journée Focus',
    sampleGrpSport: 'Sport & Hydratation',
    sampleGrpEvening: 'Soirée & Repos',
    sampleGrpWeekend: 'Week-end',
    sampleDepart: 'Départ',
    sampleSport: 'Sport',
    sampleRest: 'Repos',
    sampleEv1Title: 'Loyer & charges',
    sampleEv1Note: 'Vérifier le virement mensuel et archiver la quittance.',
    sampleEv2Title: 'Bilan du mois',
    sampleEv2Note: 'Faire le point budget, objectifs et planning du mois suivant.',
    sampleEv3Title: 'Renouvellement annuel',
    sampleEv3Note: 'Vérifier assurances, domaines et abonnements annuels.',
    sampleEv4Title: '13e mois & Noël',
    sampleEv4Note: 'Vérifier le 13e mois dans le compte et fêter Noël.',
    // v2.0 Settings & Privacy
    settingsTitle: 'Paramètres',
    appearanceSection: 'APPARENCE',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    themeAuto: 'Auto',
    systemSection: 'SYSTÈME',
    languageLabel: 'Langue',
    langAuto: 'Automatique',
    langFr: 'Français',
    langEn: 'English',
    displayOverApps: 'Afficher par-dessus les applis',
    privacyPolicy: 'Politique de confidentialité',
    aboutLabel: 'À propos',
    aboutSub: 'Version 2.0 · © REava Alarme',
    privacyFooter: '© REava Alarme · 2026',
    privacyBlocks: [
      {
        h: '1. Vos données restent chez vous',
        p: "Toutes vos alarmes, groupes, événements, notes et sons personnels sont stockés uniquement sur votre téléphone. Aucun compte n'est requis.",
      },
      {
        h: '2. Autorisations du téléphone',
        p: "Les autorisations (notifications, alarmes exactes et affichage optionnel) servent uniquement à faire sonner vos alarmes à l'heure précise. REava Alarme ne lit jamais vos messages, vos photos ni vos autres applications.",
      },
      {
        h: '3. Amélioration et stabilité',
        p: "Aucune donnée personnelle (nom, contact, message ou contenu d'alarme) n'est jamais collectée. Seules des informations techniques anonymes liées à la version de l'application servent à garantir sa stabilité.",
      },
      {
        h: '4. Aucune publicité, aucune revente',
        p: 'REava Alarme ne contient aucune publicité et ne vend aucune donnée à des tiers.',
      },
    ],
  },
  en: {
    appSubtitle: 'Alarm',
    tabAlarms: 'Alarm',
    tabGroups: 'Groups',
    tabEvents: 'Events',
    silent: 'Silent',
    defaultTone: 'Default (Rise Slowly)',
    once: 'Once',
    everyDay: 'Every day',
    weekdays: 'Mon - Fri',
    weekend: 'Weekend',
    monthly: 'Monthly',
    yearly: 'Yearly',
    today: 'Today',
    tomorrow: 'Tomorrow',
    cycles: 'Cycles',
    cycleMonthlyShort: 'Monthly',
    cycleYearlyShort: 'Yearly',
    cycleMonthlyName: 'Monthly cycles',
    cycleYearlyName: 'Yearly dates',
    add: 'Add',
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    back: 'Back',
    remove: 'Remove',
    none: 'None',
    ok: 'OK',
    toggle: 'Toggle on or off',
    viewNoteDetails: 'View details and note',
    readNote: 'Read note',
    noNoteSaved: 'No note saved for this event.',
    editAlarm: 'Edit alarm',
    newAlarm: 'New alarm',
    repeat: 'Repeat',
    deleteAfterRing: 'Delete after ringing',
    ringtone: 'Ringtone',
    label: 'Label',
    labelPlaceholder: 'Alarm label',
    snooze: 'Snooze',
    vibrateOnRing: 'Vibrate when ringing',
    minutes: 'minutes',
    editGroup: 'Edit group',
    newGroup: 'New group',
    groupDefaultName: 'Group',
    groupNamePlaceholder: 'Group name',
    groupRingtone: 'Group ringtone',
    modeSelect: 'Select',
    modeInterval: 'By interval',
    groupTimes: 'Group alarms',
    addAlarm: 'Add alarm',
    startTime: 'Start time',
    interval: 'Interval',
    count: 'Repeat count',
    endTime: 'End time',
    days: 'Days',
    editEvent: 'Edit event',
    newEvent: 'New event',
    eventDefaultTitle: 'Event',
    eventTitlePlaceholder: 'Title (e.g. Rent, Birthday...)',
    datesAndTimes: 'Dates & times',
    occurrence: 'Repeat',
    notesLabel: 'Notes for this date and time',
    notesPlaceholder: 'Add your notes...',
    yourSounds: 'Your sounds',
    deviceSounds: 'Alarm sounds',
    phoneRingtones: 'Phone ringtones',
    alarmFallbackTitle: 'Alarm',
    snoozeAction: (min: number) => `Snooze (${min} min)`,
    stopAction: 'Stop',
    everyDayOfMonth: (day: number) => `Every month on day ${day}`,
    everyYearDate: (day: number, m: string) => `Every ${m} ${day}`,
    sampleGrpMorning: 'Morning Routine',
    sampleGrpFocus: 'Focus Day',
    sampleGrpSport: 'Workout & Hydration',
    sampleGrpEvening: 'Evening & Rest',
    sampleGrpWeekend: 'Weekend',
    sampleDepart: 'Leave',
    sampleSport: 'Workout',
    sampleRest: 'Rest',
    sampleEv1Title: 'Rent & bills',
    sampleEv1Note: 'Check monthly transfer and archive receipt.',
    sampleEv2Title: 'Monthly review',
    sampleEv2Note: 'Review budget, goals and next month schedule.',
    sampleEv3Title: 'Annual renewal',
    sampleEv3Note: 'Check insurance, domains and yearly subscriptions.',
    sampleEv4Title: '13th month & Christmas',
    sampleEv4Note: 'Check the 13th month bonus in the account and celebrate Christmas.',
    // v2.0 Settings & Privacy
    settingsTitle: 'Settings',
    appearanceSection: 'APPEARANCE',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Auto',
    systemSection: 'SYSTEM',
    languageLabel: 'Language',
    langAuto: 'Automatic',
    langFr: 'Français',
    langEn: 'English',
    displayOverApps: 'Display over other apps',
    privacyPolicy: 'Privacy policy',
    aboutLabel: 'About',
    aboutSub: 'Version 2.0 · © REava Alarm',
    privacyFooter: '© REava Alarm · 2026',
    privacyBlocks: [
      {
        h: '1. Your data stays on your device',
        p: 'All your alarms, groups, events, notes and custom sounds are stored strictly on your phone. No account is required.',
      },
      {
        h: '2. Device permissions',
        p: 'Permissions (notifications, exact alarms and optional overlay) are used solely to ring your alarms on time. REava Alarm never reads your messages, photos or other apps.',
      },
      {
        h: '3. Stability and improvements',
        p: 'No personal data (name, contacts, messages or alarm content) is ever collected. Only anonymous technical version signals are used to ensure app stability.',
      },
      {
        h: '4. No ads, no data selling',
        p: 'REava Alarm contains zero ads and never sells any data to third parties.',
      },
    ],
  },
} as const;

export const T = DICT[LANG];
export const DAY_LABELS = DAY_LABELS_BY_LANG[LANG];
export const DAY_SHORT = DAY_SHORT_BY_LANG[LANG];
export const MONTH_FULL = MONTH_FULL_BY_LANG[LANG];
export const MONTH_SHORT = MONTH_SHORT_BY_LANG[LANG];
export const MONTH_DATE = MONTH_DATE_BY_LANG[LANG];
