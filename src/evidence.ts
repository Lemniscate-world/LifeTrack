// src/evidence.ts
// Research base for LifeTrack: 28 papers verified by DOI (Crossref/OpenAlex).
// Single source of truth for evidence citations shown in the app and in the
// AI context. Every behavioural feature should point back to an entry here.

export type EvidenceCategory =
  | 'habits'
  | 'predictors'
  | 'sleep'
  | 'emotions'
  | 'motivation'
  | 'pmo';

export interface EvidencePaper {
  id: string;
  category: EvidenceCategory;
  authors: string;
  year: number;
  title: string;
  journal: string;
  doi: string;
  /** One-line takeaway, in French. */
  finding: string;
  /** How LifeTrack applies it concretely. */
  application: string;
}

export const EVIDENCE_CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  habits: 'Habitudes & auto-suivi',
  predictors: 'Prédicteurs, JITAI & N-of-1',
  sleep: 'Téléphone, sommeil & coucher',
  emotions: 'Émotions & autorégulation',
  motivation: 'Motivation & gamification',
  pmo: 'PMO & addictions',
};

export const EVIDENCE_PAPERS: EvidencePaper[] = [
  // --- Habitudes & auto-suivi ---
  {
    id: 'lally-2010', category: 'habits',
    authors: 'Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J.',
    year: 2010, title: 'How are habits formed: Modelling habit formation in the real world',
    journal: 'European Journal of Social Psychology', doi: '10.1002/ejsp.674',
    finding: 'Médiane ~66 jours avant automatisme (très variable) ; manquer un jour n’efface pas la progression.',
    application: 'Courbe de formation (répétitions vs 66), messages « 1 jour manqué ≠ échec » et reprise compatissante.',
  },
  {
    id: 'gardner-2022', category: 'habits',
    authors: 'Gardner, B., Rebar, A. L., & Lally, P.',
    year: 2022, title: 'How does habit form? Guidelines for tracking real-world habit formation',
    journal: 'Cogent Psychology', doi: '10.1080/23311908.2022.2041277',
    finding: 'La force d’habitude se mesure via le contexte et l’automaticité, pas seulement la fréquence.',
    application: 'Champ « déclencheur contextuel » par habitude et suivi du contexte dans les prédicteurs.',
  },
  {
    id: 'wood-neal-2007', category: 'habits',
    authors: 'Wood, W., & Neal, D. T.',
    year: 2007, title: 'A new look at habits and the habit-goal interface',
    journal: 'Psychological Review', doi: '10.1037/0033-295X.114.4.843',
    finding: 'L’habitude est déclenchée par le contexte, pas seulement par la motivation.',
    application: 'Ancrages lieu/heure (si-alors) et redesign d’environnement (téléphone hors de portée).',
  },
  {
    id: 'gollwitzer-1999', category: 'habits',
    authors: 'Gollwitzer, P. M.',
    year: 1999, title: 'Implementation intentions: Strong effects of simple plans',
    journal: 'American Psychologist', doi: '10.1037/0003-066X.54.7.493',
    finding: 'Les plans « Si… alors… » augmentent fortement le passage à l’action.',
    application: 'Plans si-alors par habitude/principe, affichés au bon moment par le JITAI et le mode doux.',
  },
  {
    id: 'wang-2021', category: 'habits',
    authors: 'Wang, G., Wang, Y., & Gai, X.',
    year: 2021, title: 'A Meta-Analysis of the Effects of Mental Contrasting With Implementation Intentions on Goal Attainment',
    journal: 'Frontiers in Psychology', doi: '10.3389/fpsyg.2021.565202',
    finding: 'MCII (contraster souhait et obstacle, puis si-alors) améliore l’atteinte des objectifs.',
    application: 'Mini-parcours WOOP/MCII dans l’édition d’une habitude ; le plan alimente les si-alors.',
  },
  {
    id: 'harkin-2016', category: 'habits',
    authors: 'Harkin, B., Webb, T. L., Chang, B. P. I., et al.',
    year: 2016, title: 'Does monitoring goal progress promote goal attainment? A meta-analysis of the experimental evidence',
    journal: 'Psychological Bulletin', doi: '10.1037/bul0000025',
    finding: 'Suivre sa progression et recevoir un feedback améliore l’atteinte des objectifs.',
    application: 'Feedback hebdomadaire de progression (7 jours vs 7 précédents), pas seulement un streak.',
  },
  {
    id: 'burke-2011', category: 'habits',
    authors: 'Burke, L. E., Wang, J., & Sevick, M. A.',
    year: 2011, title: 'Self-Monitoring in Weight Loss: A Systematic Review of the Literature',
    journal: 'Journal of the American Dietetic Association', doi: '10.1016/j.jada.2010.10.008',
    finding: 'L’auto-surveillance régulière aide, mais l’adhérence au logging est le point de friction.',
    application: 'Coche en un clic, validation douce par sous-coches, feedback immédiat après chaque coche.',
  },

  // --- Prédicteurs, JITAI & N-of-1 ---
  {
    id: 'nahum-shani-2018', category: 'predictors',
    authors: 'Nahum-Shani, I., Smith, S. N., Spring, B. J., et al.',
    year: 2018, title: 'Just-in-Time Adaptive Interventions (JITAIs) in Mobile Health: Key Components and Design Principles for Ongoing Health Behavior Support',
    journal: 'Annals of Behavioral Medicine', doi: '10.1007/s12160-016-9830-8',
    finding: 'Une intervention efficace est déclenchée quand le risque est détecté et que la personne est réceptive.',
    application: 'Bandeau JITAI : croise les prédicteurs épinglés et l’état du jour pour proposer une micro-action ciblée.',
  },
  {
    id: 'shiffman-2008', category: 'predictors',
    authors: 'Shiffman, S., Stone, A. A., & Hufford, M. R.',
    year: 2008, title: 'Ecological Momentary Assessment',
    journal: 'Annual Review of Clinical Psychology', doi: '10.1146/annurev.clinpsy.3.022806.091415',
    finding: 'Capter les états dans le moment réel réduit les biais de mémoire et révèle les déclencheurs.',
    application: 'SOS urge : déclencheur contextuel en un clic (ennui, stress, solitude, écran, fatigue) au moment T.',
  },
  {
    id: 'lillie-2011', category: 'predictors',
    authors: 'Lillie, E. O., Patay, B., Diamant, J., et al.',
    year: 2011, title: 'The N-Of-1 Clinical Trial: The Ultimate Strategy For Individualizing Medicine?',
    journal: 'Personalized Medicine', doi: '10.2217/pme.11.7',
    finding: 'Les essais N-of-1 testent une hypothèse sur une seule personne avec des mesures répétées.',
    application: 'Panneau N-of-1 : hypothèse, durée, critère de succès défini à l’avance, verdict automatique.',
  },
  {
    id: 'li-2010', category: 'predictors',
    authors: 'Li, I., Dey, A., & Forlizzi, J.',
    year: 2010, title: 'A stage-based model of personal informatics systems',
    journal: 'CHI 2010', doi: '10.1145/1753326.1753409',
    finding: 'Les utilisateurs passent par préparation → collecte → intégration → réflexion → action ; beaucoup bloquent à la collecte.',
    application: 'Chaque insight ou carte de données débouche sur une action ou une question, pas un mur de statistiques.',
  },

  // --- Téléphone, sommeil & coucher ---
  {
    id: 'ward-2017', category: 'sleep',
    authors: 'Ward, A. F., Duke, K., Gneezy, A., & Bos, M. W.',
    year: 2017, title: 'Brain Drain: The Mere Presence of One’s Own Smartphone Reduces Available Cognitive Capacity',
    journal: 'Journal of the Association for Consumer Research', doi: '10.1086/691462',
    finding: 'La simple présence du téléphone ponctionne de la capacité cognitive, même éteint.',
    application: 'Rituel « téléphone au bureau avant le coucher » : le retirer de la pièce, pas juste couper les notifications.',
  },
  {
    id: 'chang-2015', category: 'sleep',
    authors: 'Chang, A.-M., Aeschbach, D., Duffy, J. F., & Czeisler, C. A.',
    year: 2015, title: 'Evening use of light-emitting eReaders negatively affects sleep, circadian timing, and next-morning alertness',
    journal: 'PNAS', doi: '10.1073/pnas.1418490112',
    finding: 'Les écrans émissifs le soir retardent l’endormissement et dégradent la vigilance du lendemain.',
    application: 'Rappel du soir et habitude « téléphone déposé » avant le coucher.',
  },
  {
    id: 'kroese-2014', category: 'sleep',
    authors: 'Kroese, F. M., De Ridder, D. T. D., Evers, C., & Adriaanse, M. A.',
    year: 2014, title: 'Bedtime procrastination: introducing a new area of procrastination',
    journal: 'Frontiers in Psychology', doi: '10.3389/fpsyg.2014.00611',
    finding: 'Se coucher plus tard que prévu sans obstacle externe est une forme de procrastination liée à l’autorégulation.',
    application: 'Traiter le dépôt du téléphone / l’heure de coucher comme une habitude mesurable, pas un détail.',
  },

  // --- Émotions & autorégulation ---
  {
    id: 'lieberman-2007', category: 'emotions',
    authors: 'Lieberman, M. D., Eisenberger, N. I., Crockett, M. J., et al.',
    year: 2007, title: 'Putting Feelings Into Words: Affect Labeling Disrupts Amygdala Activity in Response to Affective Stimuli',
    journal: 'Psychological Science', doi: '10.1111/j.1467-9280.2007.01916.x',
    finding: 'Nommer précisément une émotion réduit l’activation amygdalienne.',
    application: 'Émotion en un geste : chips d’émotion au moment T dans Traitement émotionnel et le SOS.',
  },
  {
    id: 'torre-2018', category: 'emotions',
    authors: 'Torre, J. B., & Lieberman, M. D.',
    year: 2018, title: 'Putting Feelings Into Words: Affect Labeling as Implicit Emotion Regulation',
    journal: 'Emotion Review', doi: '10.1177/1754073917742706',
    finding: 'L’étiquetage affectif régule implicitement l’émotion, même sans consigne explicite.',
    application: 'Micro-check-in émotionnel rapide, avant toute analyse.',
  },
  {
    id: 'pennebaker-1986', category: 'emotions',
    authors: 'Pennebaker, J. W., & Beall, S. K.',
    year: 1986, title: 'Confronting a traumatic event: Toward an understanding of inhibition and disease',
    journal: 'Journal of Abnormal Psychology', doi: '10.1037/0021-843X.95.3.274',
    finding: 'Écrire sur un événement stressant plusieurs jours améliore la régulation et la santé.',
    application: 'Journal/notes du Traitement émotionnel + rituel de clôture (« ce que ça m’a appris »).',
  },
  {
    id: 'gross-1998', category: 'emotions',
    authors: 'Gross, J. J.',
    year: 1998, title: 'The Emerging Field of Emotion Regulation: An Integrative Review',
    journal: 'Review of General Psychology', doi: '10.1037/1089-2680.2.3.271',
    finding: 'Réévaluation cognitive vs suppression ; intervenir tôt dans le processus est plus efficace.',
    application: 'Pistes de coping adaptées par émotion (réévaluation, limites, reconnexion) dans Traitement émotionnel.',
  },
  {
    id: 'wohl-2010', category: 'emotions',
    authors: 'Wohl, M. J. A., Pychyl, T. A., & Bennett, S. H.',
    year: 2010, title: 'I forgive myself, now I can study: How self-forgiveness for procrastinating can reduce future procrastination',
    journal: 'Personality and Individual Differences', doi: '10.1016/j.paid.2010.01.029',
    finding: 'Se pardonner une procrastination passée réduit la procrastination future.',
    application: 'Bandeau de reprise « jamais deux fois » sans honte, avec action minimale.',
  },
  {
    id: 'neff-2003', category: 'emotions',
    authors: 'Neff, K. D.',
    year: 2003, title: 'Self-Compassion: An Alternative Conceptualization of a Healthy Attitude Toward Oneself',
    journal: 'Self and Identity', doi: '10.1080/15298860309032',
    finding: 'L’auto-compassion (bienveillance, humanité commune, pleine conscience) est plus efficace que l’auto-critique.',
    application: 'Copies de feedback non culpabilisantes et distinction « je n’ai pas fait » / « je suis nul ».',
  },

  // --- Motivation & gamification ---
  {
    id: 'ryan-deci-2000', category: 'motivation',
    authors: 'Ryan, R. M., & Deci, E. L.',
    year: 2000, title: 'Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being',
    journal: 'American Psychologist', doi: '10.1037/0003-066X.55.1.68',
    finding: 'Autonomie, compétence et lien social nourrissent la motivation autodéterminée.',
    application: 'Chaque médaille est reliée à un besoin (autonomie/compétence/lien) et les personas soutiennent l’identité choisie.',
  },
  {
    id: 'hamari-2014', category: 'motivation',
    authors: 'Hamari, J., Koivisto, J., & Sarsa, H.',
    year: 2014, title: 'Does Gamification Work? — A Literature Review of Empirical Studies on Gamification',
    journal: 'HICSS 2014', doi: '10.1109/HICSS.2014.377',
    finding: 'La gamification fonctionne mais avec des effets hétérogènes et des risques de récompenses contrôlantes.',
    application: 'Garder les récompenses mesurées et dérivées des données réelles ; pas de sur-gamification.',
  },
  {
    id: 'sailer-2017', category: 'motivation',
    authors: 'Sailer, M., Hense, J. U., Mayr, S. K., & Mandl, H.',
    year: 2017, title: 'How gamification motivates: An experimental study of the effects of specific game design elements on psychological need satisfaction',
    journal: 'Computers in Human Behavior', doi: '10.1016/j.chb.2016.12.033',
    finding: 'Badges, classements et récits satisfont différemment compétence, autonomie et relation.',
    application: 'Étiquetage SDT des catégories de médailles dans Achievements.',
  },
  {
    id: 'linke-2015', category: 'pmo',
    authors: 'Linke, S. E., & Ussher, M.',
    year: 2015, title: 'Exercise-based treatments for substance use disorders: evidence, theory, and practicality',
    journal: 'The American Journal of Drug and Alcohol Abuse', doi: '10.3109/00952990.2014.976708',
    finding: 'L’exercice est une aide adjuvante crédible (humeur, craving, structure de la journée).',
    application: 'Le JITAI propose une micro-séance de mouvement si le prédicteur GYM manque avant un risque.',
  },

  // --- PMO & addictions ---
  {
    id: 'kraus-2018', category: 'pmo',
    authors: 'Kraus, S. W., Krueger, R. B., Briken, P., et al.',
    year: 2018, title: 'Compulsive sexual behaviour disorder in the ICD-11',
    journal: 'World Psychiatry', doi: '10.1002/wps.20499',
    finding: 'Le cadre clinique met l’accent sur le contrôle altéré, la compulsivité et la détresse fonctionnelle — pas la morale.',
    application: 'Copies non morales centrées sur contexte, envies, facteurs de risque et fonctionnement.',
  },
  {
    id: 'bothe-2018', category: 'pmo',
    authors: 'Bőthe, B., Tóth-Király, I., Zsila, Á., et al.',
    year: 2018, title: 'The Development of the Problematic Pornography Consumption Scale (PPCS)',
    journal: 'The Journal of Sex Research', doi: '10.1080/00224499.2017.1291798',
    finding: 'Outil multidimensionnel (contrôle, priorité, conflit, rechute, détresse, fonctionnement).',
    application: 'Boussole privée optionnelle sur 6 dimensions, sans diagnostic ni score alarmiste.',
  },
  {
    id: 'baumeister-2024', category: 'pmo',
    authors: 'Baumeister, A., Gehlenborg, J., Schuurmans, L., & Moritz, S.',
    year: 2024, title: 'Reducing problematic pornography use with imaginal retraining — a randomized controlled trial',
    journal: 'Journal of Behavioral Addictions', doi: '10.1556/2006.2024.00018',
    finding: 'L’entraînement imaginal (représenter mentalement une réponse alternative) réduit l’usage problématique.',
    application: 'Script d’imagerie mentale guidé dans le SOS urge (déclencheur → réponse alternative → répétition).',
  },
  {
    id: 'crosby-2016', category: 'pmo',
    authors: 'Crosby, J. M., & Twohig, M. P.',
    year: 2016, title: 'Acceptance and Commitment Therapy for Problematic Internet Pornography Use: A Randomized Trial',
    journal: 'Behavior Therapy', doi: '10.1016/j.beth.2016.02.001',
    finding: 'L’ACT (acceptation, valeurs, engagement) montre des effets dans un essai randomisé.',
    application: 'Prompt ACT dans le SOS : accueillir l’envie sans lutter, nommer sa valeur, choisir une action engagée.',
  },
];

export function getEvidencePaper(id: string): EvidencePaper | undefined {
  return EVIDENCE_PAPERS.find((p) => p.id === id);
}

export function formatEvidenceCitation(p: EvidencePaper): string {
  return `${p.authors} (${p.year}). ${p.title}. ${p.journal}. https://doi.org/${p.doi}`;
}

/** Minimal BCT labels (Michie et al. 2013) used by the AI suggestions. */
export const BCT_LABELS: Record<string, string> = {
  '1.1': 'Objectifs comportementaux',
  '1.2': 'Planification du comportement',
  '1.4': 'Revue du comportement',
  '2.3': 'Auto-surveillance du comportement',
  '2.4': 'Auto-surveillance des résultats',
  '3.1': 'Soutien social non spécifié',
  '4.1': 'Instruction sur le comportement',
  '5.1': 'Information sur les conséquences sanitaires',
  '8.7': 'Gradation des tâches',
  '10.4': 'Réévaluation cognitive',
  '11.2': 'Réduction des indices',
  '12.5': 'Ajout d’objets dans l’environnement',
};

export function bctLabel(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return BCT_LABELS[code];
}
