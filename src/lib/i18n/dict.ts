export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];

const fr = {
  slogan: "Étudie intelligemment, réussis brillamment.",
  nav: { dashboard: "Tableau de bord", newCourse: "Importer", history: "Historique", profile: "Profil", premium: "Premium", logout: "Déconnexion", login: "Connexion", signup: "Inscription" },
  landing: {
    heroSub: "Ton assistant d'étude : colle ou importe ton cours, obtiens un résumé clair, un quiz corrigé, des flashcards et un tuteur qui s'appuie sur ton cours.",
    cta: "Commencer gratuitement", ctaLogged: "Aller au tableau de bord",
    f1: "Résumé intelligent", f1d: "Notions essentielles, définitions et points clés adaptés à ton niveau.",
    f2: "Quiz corrigé", f2d: "10 QCM avec explications et score automatique.",
    f3: "Flashcards", f3d: "Révise recto/verso et marque les cartes difficiles.",
    f4: "Tuteur IA", f4d: "Pose tes questions : il signale ce qui n'est pas dans ton cours.",
    install: "Installe l'application sur ton téléphone Android depuis le menu du navigateur → « Ajouter à l'écran d'accueil ».",
  },
  auth: {
    email: "Adresse e-mail", password: "Mot de passe", fullName: "Nom complet",
    loginTitle: "Connexion", signupTitle: "Créer un compte",
    loginBtn: "Se connecter", signupBtn: "Créer mon compte",
    noAccount: "Pas encore de compte ?", haveAccount: "Déjà inscrit ?",
    checkEmail: "Compte créé. Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi.",
    passwordHint: "8 caractères minimum.",
    invalid: "E-mail ou mot de passe incorrect.",
    notConfirmed: "Adresse e-mail non confirmée. Vérifie ta boîte mail.",
    weak: "Mot de passe trop court (8 caractères minimum).",
    exists: "Un compte existe déjà avec cette adresse.",
    generic: "Une erreur est survenue. Réessaie.",
  },
  dash: {
    hello: "Bonjour", usage: "Générations IA ce mois-ci", plan: "Offre", free: "Gratuite", premium: "Premium",
    recent: "Cours récents", empty: "Aucun cours pour l'instant. Importe ton premier cours pour commencer.",
    import: "Importer un cours", seeAll: "Tout voir",
  },
  imp: {
    title: "Importer un cours", tabText: "Coller du texte", tabPdf: "Importer un PDF",
    courseTitle: "Titre du cours", courseTitlePh: "Ex. : Introduction à la microéconomie",
    textPh: "Colle ici le texte de ton cours…", chars: "caractères", max: "max",
    pdfPick: "Choisir un fichier PDF", pdfMax: "Taille maximale",
    submit: "Enregistrer le cours", uploading: "Envoi du fichier…", extracting: "Extraction du texte…",
    tooBig: "Fichier trop volumineux pour ton offre.", notPdf: "Le fichier doit être un PDF.",
  },
  course: {
    summary: "Résumé", quiz: "Quiz", flashcards: "Flashcards", tutor: "Tuteur IA", source: "Texte du cours",
    level: "Niveau d'études", generate: "Générer", regenerate: "Régénérer", generating: "Génération en cours… cela peut prendre jusqu'à une minute.",
    delete: "Supprimer le cours", confirmDelete: "Supprimer ce cours et tout son contenu ?",
    ocrNote: "Texte obtenu par reconnaissance de caractères (OCR) : vérifie les passages importants.",
  },
  levels: { lycee: "Lycée", licence: "Licence", master: "Master", doctorat: "Doctorat" },
  sum: {
    overview: "Vue d'ensemble", essentials: "Notions essentielles", definitions: "Définitions", keyPoints: "Points importants",
    gaps: "Limites du cours", none: "Aucun résumé pour ce cours.",
  },
  quiz: {
    none: "Aucun quiz pour ce cours.", question: "Question", of: "sur", next: "Suivante", prev: "Précédente",
    submit: "Valider le quiz", score: "Ton score", corrections: "Corrections", yourAnswer: "Ta réponse",
    correct: "Bonne réponse", explanation: "Explication", fromCourse: "Extrait du cours", unverified: "Extrait non retrouvé tel quel dans le cours — à vérifier.",
    retry: "Refaire le quiz", answerAll: "Réponds à toutes les questions avant de valider.", attempts: "Tentatives précédentes",
    noAnswer: "Sans réponse",
  },
  fc: {
    none: "Aucune flashcard pour ce cours.", flip: "Touche la carte pour la retourner", front: "Question", back: "Réponse",
    difficult: "Difficile", markDifficult: "Marquer difficile", unmark: "Retirer « difficile »", onlyDifficult: "Seulement les difficiles", all: "Toutes",
    prev: "Précédente", next: "Suivante",
  },
  tutor: {
    ph: "Pose ta question sur le cours…", send: "Envoyer", intro: "Pose une question sur ton cours. Je m'appuie d'abord sur son contenu et je te signale quand une information n'y figure pas.",
    simple: "Explique simplement", example: "Donne un exemple", steps: "Étape par étape", hard: "Notion la plus difficile",
    clear: "Effacer la conversation", premiumNote: "Premium : historique de conversation plus long et réponses plus approfondies.",
  },
  hist: { title: "Historique", empty: "Aucun cours analysé.", limited: "Offre gratuite : seuls les 10 derniers cours sont affichés.", summaries: "résumés", quizzes: "quiz", cards: "cartes", best: "meilleur score" },
  prof: {
    title: "Profil et paramètres", save: "Enregistrer", saved: "Profil enregistré.", language: "Langue", email: "E-mail",
    deleteData: "Mes données", deleteNote: "Chaque cours peut être supprimé depuis sa page ; la suppression efface aussi ses résumés, quiz et flashcards.",
  },
  prem: {
    title: "Passe à Premium", sub: "Plus de générations, des documents plus volumineux et un tuteur plus approfondi.",
    free: "Gratuit", premium: "Premium", perMonth: "/ mois", current: "Offre actuelle",
    gens: "générations IA / mois", pdf: "PDF jusqu'à", chars: "caractères par cours", tutorAdv: "Tuteur IA avancé (historique long)",
    fullHistory: "Historique complet", history10: "Historique des 10 derniers cours", cards: "Flashcards illimitées (dans la limite du service)",
    pay: "Paiement bientôt disponible", payNote: "Les paiements par carte bancaire et Mobile Money seront activés prochainement. Aucun paiement n'est effectué pour l'instant.",
    card: "Carte bancaire", momo: "Mobile Money",
  },
  err: {
    quota: "Tu as atteint ta limite de générations IA pour ce mois. Passe à Premium ou attends le mois prochain.",
    tooLong: "Ce cours est trop long pour ton offre.",
    unreadable: "Impossible de lire ce document. Il est peut-être protégé, endommagé ou ne contient pas de texte lisible.",
    tooLarge: "Document trop volumineux.",
    ai: "Le service d'IA est momentanément indisponible. Réessaie dans un instant.",
    refused: "L'IA n'a pas pu traiter ce contenu.",
    network: "Problème de connexion. Vérifie ton accès Internet et réessaie.",
    generic: "Une erreur est survenue. Réessaie.",
    notFound: "Introuvable.",
  },
  common: { loading: "Chargement…", back: "Retour", cancel: "Annuler", save: "Enregistrer", on: "le" },
};

export type Dict = typeof fr;

const en: Dict = {
  slogan: "Study smart, succeed brilliantly.",
  nav: { dashboard: "Dashboard", newCourse: "Import", history: "History", profile: "Profile", premium: "Premium", logout: "Log out", login: "Log in", signup: "Sign up" },
  landing: {
    heroSub: "Your study assistant: paste or upload your course and get a clear summary, a corrected quiz, flashcards and a tutor grounded in your course.",
    cta: "Get started for free", ctaLogged: "Go to dashboard",
    f1: "Smart summary", f1d: "Key concepts, definitions and main points tailored to your level.",
    f2: "Corrected quiz", f2d: "10 multiple-choice questions with explanations and automatic scoring.",
    f3: "Flashcards", f3d: "Review front/back and flag the hard ones.",
    f4: "AI tutor", f4d: "Ask questions: it tells you when something isn't in your course.",
    install: "Install the app on your Android phone from the browser menu → “Add to Home screen”.",
  },
  auth: {
    email: "Email address", password: "Password", fullName: "Full name",
    loginTitle: "Log in", signupTitle: "Create an account",
    loginBtn: "Log in", signupBtn: "Create my account",
    noAccount: "No account yet?", haveAccount: "Already registered?",
    checkEmail: "Account created. Check your inbox to confirm your address, then log in.",
    passwordHint: "At least 8 characters.",
    invalid: "Incorrect email or password.",
    notConfirmed: "Email not confirmed. Check your inbox.",
    weak: "Password too short (at least 8 characters).",
    exists: "An account already exists with this email.",
    generic: "Something went wrong. Please try again.",
  },
  dash: {
    hello: "Hello", usage: "AI generations this month", plan: "Plan", free: "Free", premium: "Premium",
    recent: "Recent courses", empty: "No courses yet. Import your first course to get started.",
    import: "Import a course", seeAll: "See all",
  },
  imp: {
    title: "Import a course", tabText: "Paste text", tabPdf: "Upload a PDF",
    courseTitle: "Course title", courseTitlePh: "e.g. Introduction to microeconomics",
    textPh: "Paste your course text here…", chars: "characters", max: "max",
    pdfPick: "Choose a PDF file", pdfMax: "Maximum size",
    submit: "Save course", uploading: "Uploading file…", extracting: "Extracting text…",
    tooBig: "File too large for your plan.", notPdf: "The file must be a PDF.",
  },
  course: {
    summary: "Summary", quiz: "Quiz", flashcards: "Flashcards", tutor: "AI tutor", source: "Course text",
    level: "Study level", generate: "Generate", regenerate: "Regenerate", generating: "Generating… this can take up to a minute.",
    delete: "Delete course", confirmDelete: "Delete this course and all its content?",
    ocrNote: "Text obtained by optical character recognition (OCR): double-check important passages.",
  },
  levels: { lycee: "High school", licence: "Bachelor", master: "Master", doctorat: "PhD" },
  sum: {
    overview: "Overview", essentials: "Key concepts", definitions: "Definitions", keyPoints: "Important points",
    gaps: "Course limits", none: "No summary for this course yet.",
  },
  quiz: {
    none: "No quiz for this course yet.", question: "Question", of: "of", next: "Next", prev: "Previous",
    submit: "Submit quiz", score: "Your score", corrections: "Corrections", yourAnswer: "Your answer",
    correct: "Correct answer", explanation: "Explanation", fromCourse: "From the course", unverified: "Excerpt not found verbatim in the course — double-check.",
    retry: "Retake quiz", answerAll: "Answer every question before submitting.", attempts: "Previous attempts",
    noAnswer: "No answer",
  },
  fc: {
    none: "No flashcards for this course yet.", flip: "Tap the card to flip it", front: "Question", back: "Answer",
    difficult: "Difficult", markDifficult: "Mark difficult", unmark: "Unmark difficult", onlyDifficult: "Difficult only", all: "All",
    prev: "Previous", next: "Next",
  },
  tutor: {
    ph: "Ask a question about the course…", send: "Send", intro: "Ask a question about your course. I rely on its content first and tell you when something isn't in it.",
    simple: "Explain simply", example: "Give an example", steps: "Step by step", hard: "Hardest concept",
    clear: "Clear conversation", premiumNote: "Premium: longer conversation memory and more in-depth answers.",
  },
  hist: { title: "History", empty: "No courses analysed yet.", limited: "Free plan: only your 10 latest courses are shown.", summaries: "summaries", quizzes: "quizzes", cards: "cards", best: "best score" },
  prof: {
    title: "Profile & settings", save: "Save", saved: "Profile saved.", language: "Language", email: "Email",
    deleteData: "My data", deleteNote: "Each course can be deleted from its page; this also deletes its summaries, quizzes and flashcards.",
  },
  prem: {
    title: "Go Premium", sub: "More generations, larger documents and a more in-depth tutor.",
    free: "Free", premium: "Premium", perMonth: "/ month", current: "Current plan",
    gens: "AI generations / month", pdf: "PDFs up to", chars: "characters per course", tutorAdv: "Advanced AI tutor (long memory)",
    fullHistory: "Full history", history10: "History of your last 10 courses", cards: "Unlimited flashcards (within service limits)",
    pay: "Payment coming soon", payNote: "Card and Mobile Money payments will be enabled soon. No payment is taken at this stage.",
    card: "Bank card", momo: "Mobile Money",
  },
  err: {
    quota: "You've reached your AI generation limit for this month. Go Premium or wait until next month.",
    tooLong: "This course is too long for your plan.",
    unreadable: "This document can't be read. It may be protected, damaged or contain no readable text.",
    tooLarge: "Document too large.",
    ai: "The AI service is temporarily unavailable. Please try again shortly.",
    refused: "The AI could not process this content.",
    network: "Connection problem. Check your internet access and try again.",
    generic: "Something went wrong. Please try again.",
    notFound: "Not found.",
  },
  common: { loading: "Loading…", back: "Back", cancel: "Cancel", save: "Save", on: "on" },
};

export const DICTS: Record<Locale, Dict> = { fr, en };

export function isLocale(v: unknown): v is Locale {
  return v === "fr" || v === "en";
}
