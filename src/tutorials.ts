// Per-tab tutorials for LifeTrack. Kept as plain data so the modal can show
// every tab's guide and tests can assert full coverage of ViewKey.
import type { ViewKey } from './components/ViewTabs';

export interface TutorialStep {
  title: string;
  body: string;
}

export interface TabTutorial {
  key: ViewKey;
  label: string;
  emoji: string;
  tagline: string;
  steps: TutorialStep[];
  tip: string;
}

export const TUTORIAL_ORDER: ViewKey[] = [
  'grid', 'insights', 'chaos', 'emotions', 'principles',
  'achievements', 'wrapped', 'correlations', 'settings',
];

export const TAB_TUTORIALS: Record<ViewKey, TabTutorial> = {
  grid: {
    key: 'grid',
    label: 'Grid',
    emoji: '▦',
    tagline: 'La grille est le cœur de LifeTrack : tes habitudes, jour par jour.',
    steps: [
      {
        title: 'Créer une habitude',
        body: "Clique sur « + Nouvelle habitude » (ou Ctrl+N). Donne-lui un nom, une couleur, un objectif mensuel et éventuellement une catégorie. Elle apparaît comme une ligne dans la grille.",
      },
      {
        title: 'Cocher au quotidien',
        body: "Clique sur la cellule du jour pour cocher une habitude. Si l'habitude est en multi-clic, chaque clic ajoute une exécution (jusqu'à l'objectif). Clic droit pour décocher ou gérer les notes du jour.",
      },
      {
        title: 'Humeur, énergie, concentration',
        body: "Sous les habitudes, les lignes Humeur, Énergie, Concentration et Dépression enregistrent ton état du jour. Clique pour saisir une valeur précise en pourcentage, clic droit pour baisser rapidement.",
      },
      {
        title: 'Organiser et filtrer',
        body: "Glisse-dépose les lignes pour réordonner tes habitudes. La recherche (Ctrl+F) filtre en direct, et les filtres (à faire, focus du mois, séries, fantômes) réduisent la grille quand elle devient longue.",
      },
      {
        title: 'Sous-habitudes et liens Chaos',
        body: "Une habitude peut contenir des sous-coches (décomposition douce) et être liée à une dimension Chaos : si tu la manques trop longtemps, elle fait monter la pression de cette dimension.",
      },
    ],
    tip: "Ctrl+S force la sauvegarde immédiate. Tout est sauvé localement et automatiquement.",
  },
  insights: {
    key: 'insights',
    label: 'Insights',
    emoji: '📊',
    tagline: 'Insights transforme tes coches en tendances, scores et prédictions lisibles.',
    steps: [
      {
        title: 'Vue d’ensemble',
        body: "Le haut de la page résume ta couverture de données, ton check-in du jour et les tendances récentes. Plus tu coches, plus les analyses deviennent fiables.",
      },
      {
        title: 'Prédicteurs de réussite',
        body: "Le panneau Prédicteurs montre quelles habitudes ou sous-habitudes sont associées à la réussite d'une autre (par exemple sport + téléphone au bureau → No PMO). Tu peux en ajouter ou en retirer.",
      },
      {
        title: 'Deep insights et plans',
        body: "Les cartes d'analyse profonde détectent des schémas (jours à risque, effets de seuil, fenêtres favorables) et proposent des actions concrètes ou des dates de vigilance.",
      },
      {
        title: 'N-of-1 et contrôle privé',
        body: "Le panneau N-of-1 suit tes expérimentations personnelles, et le contrôle privé permet un check-in sensible non diagnostique. La bibliothèque de recherche rassemble les papiers qui fondent les recommandations.",
      },
    ],
    tip: "Un insight n'est pas une vérité : c'est une piste locale à tester sur quelques jours.",
  },
  chaos: {
    key: 'chaos',
    label: 'Chaos',
    emoji: '🌀',
    tagline: 'Le Chaos mesure la pression qui monte quand tu manques ce qui compte pour toi.',
    steps: [
      {
        title: 'Comprendre une dimension',
        body: "Chaque carte (Social, Énergie, Discipline, Estime de soi…) affiche un pourcentage de pression. Elle monte quand des habitudes liées sont manquées, quand un principe n'est pas tenu ou quand un événement passager survient.",
      },
      {
        title: 'Principes et routines',
        body: "Dans chaque dimension, tu peux ajouter un principe (règle tenue / non tenue chaque jour), un plan si-alors, et une routine fixe avec des étapes cochables. Les routines sont visibles et utilisables directement dans la carte Chaos.",
      },
      {
        title: 'Boosts : relâcher la pression',
        body: "Un boost est une action unique (ex. « Acheter une veste »). Ajoute-le, puis coche-le quand il est fait : il retire des points de pression pendant 7 jours, puis l'effet s'estompe. Les boosts sont conservés localement, dans les backups et lors des imports.",
      },
      {
        title: 'Événements passagers',
        body: "Un événement (rejet, conflit, surcharge…) ajoute une pression qui décroît avec une demi-vie apprise. La mémoire des événements te permet de réutiliser un intitulé déjà saisi.",
      },
      {
        title: 'Gérer les dimensions',
        body: "Le bouton « Gérer les dimensions » permet de renommer, masquer, restaurer ou créer tes propres dimensions. Les dimensions masquées restent dans les calculs et peuvent être réaffichées.",
      },
    ],
    tip: "Les principes se recochent chaque matin : un principe non coché est considéré comme non tenu aujourd'hui.",
  },
  emotions: {
    key: 'emotions',
    label: 'Émotions',
    emoji: '🫀',
    tagline: 'Le traitement émotionnel suit la charge d’un événement jusqu’à son apaisement.',
    steps: [
      {
        title: 'Créer un événement',
        body: "Décris ce qui s'est passé, choisis les émotions ressenties (jusqu'à 6) et leur intensité. L'événement devient une carte suivie dans le temps.",
      },
      {
        title: 'Check-in quotidien',
        body: "Chaque jour, note l'intensité ressentie pour chaque événement actif, avec une note si besoin. La courbe montre la charge qui baisse (ou remonte).",
      },
      {
        title: 'Rituel de clôture',
        body: "Quand un événement est apaisé, archive-le avec une note de clôture : « qu'est-ce que ça m'a appris ? ». Cela favorise le sens et la récupération.",
      },
    ],
    tip: "Un événement archivé reste consultable dans l'historique et n'apparaît plus dans les check-ins du jour.",
  },
  principles: {
    key: 'principles',
    label: 'Principes',
    emoji: '📜',
    tagline: 'Tes règles de vie, rangées par dimension Chaos.',
    steps: [
      {
        title: 'Ajouter un principe',
        body: "Dans une dimension, saisis un principe (ex. « Pas de café après 14h »), son poids et son type (violation, tentation, etc.). Il chauffe la dimension quand il n'est pas tenu.",
      },
      {
        title: 'Tenir ou violer',
        body: "Chaque principe est une case du jour : coché = tenu, décoché = non tenu. Le statut se réinitialise chaque matin pour que tu recoches ce que tu tiens réellement.",
      },
      {
        title: 'Si-alors et routines',
        body: "Associe un plan si-alors (déclencheur → action) et une routine fixe avec étapes cochables. La routine te guide quand le principe est violé ou quand l'envie monte.",
      },
      {
        title: 'Supprimer un principe',
        body: "Le bouton supprimer retire définitivement le principe et ses routines. Les principes supprimés ne réapparaissent plus, même après redémarrage ou import.",
      },
    ],
    tip: "Un principe n'est pas une habitude : il se tient dans la journée, tandis qu'une habitude se répète.",
  },
  achievements: {
    key: 'achievements',
    label: 'Achievements',
    emoji: '🏆',
    tagline: 'Tes victoires, ton niveau, tes médailles et ton évolution.',
    steps: [
      {
        title: 'Notes transformées en victoires',
        body: "Quand tu écris une note, tu peux la taguer comme achievement avec une catégorie. Elle apparaît dans la timeline groupée par catégorie.",
      },
      {
        title: 'XP, niveau et médailles',
        body: "Chaque check-in, note ou défi rapporte de l'XP. Les médailles récompensent les séries, les projets, les expériences N-of-1 et les protocoles adoptés.",
      },
      {
        title: 'Évolution et reprise',
        body: "La section évolution compare ta régularité et te montre les records à reprendre. Tu peux relancer un défi sur une habitude pour retrouver une série perdue.",
      },
      {
        title: 'Personas',
        body: "Les personas décrivent la personne que tu deviens (ex. « Sportif régulier ») et suivent les habitudes qui l'incarnent. Les suggestions automatiques peuvent être acceptées ou ignorées.",
      },
    ],
    tip: "Les achievements ne se limitent pas aux coches : une note, un projet terminé ou une émotion traversée comptent aussi.",
  },
  wrapped: {
    key: 'wrapped',
    label: 'Wrapped',
    emoji: '✨',
    tagline: 'Ton bilan annuel façon Spotify Wrapped, calculé à 100 % en local.',
    steps: [
      {
        title: 'Choisir l’année',
        body: "Utilise les flèches ou le sélecteur pour parcourir les années qui contiennent des données. Le Wrapped de l'année en cours se met à jour au fil de tes coches.",
      },
      {
        title: 'Tes chiffres clés',
        body: "Check-ins, jours actifs, meilleure série et nombre d'habitudes suivies : le haut de page résume ton année en un coup d'œil.",
      },
      {
        title: 'Rythme et top habitudes',
        body: "Le graphique mensuel montre tes mois forts et ton pic. Le classement des habitudes affiche leur nombre de coches et leur meilleure série, avec des barres comparatives.",
      },
      {
        title: 'Bien-être et temps forts',
        body: "Humeur dominante, énergie et concentration moyennes, notes, journal, événements émotionnels et boosts Chaos complètent le bilan, avec une liste des moments marquants de l'année.",
      },
    ],
    tip: "Aucune donnée n'est envoyée en ligne : le Wrapped est généré depuis ton stockage local.",
  },
  correlations: {
    key: 'correlations',
    label: 'Corr.',
    emoji: '🔗',
    tagline: 'Explore les liens statistiques entre tes habitudes, humeurs et mesures.',
    steps: [
      {
        title: 'Matrice et top insights',
        body: "La matrice montre les corrélations entre paires de variables. « Top insights » met en avant les liens les plus solides après correction pour tests multiples.",
      },
      {
        title: 'Décalages temporels',
        body: "Les onglets Lag 1, Lag 2, Lag 3 et Lag 7 vérifient si une variable du jour t influence une autre le lendemain ou plusieurs jours après. Utile pour repérer des effets différés.",
      },
      {
        title: 'Contrastes et absences',
        body: "Les vues Absences, Leviers, Contrastes, Week-end et Semaine comparent les jours avec/sans et les périodes pour voir ce qui change vraiment.",
      },
      {
        title: 'Prudence d’interprétation',
        body: "Corrélation n'est pas causalité : une association peut venir d'une troisième variable ou du hasard. Les onglets affichent la force, la p-valeur ajustée et les mises en garde.",
      },
    ],
    tip: "Les tests sont plus fiables avec beaucoup de jours renseignés : reviens voir après quelques semaines de données.",
  },
  settings: {
    key: 'settings',
    label: 'Settings',
    emoji: '⚙️',
    tagline: 'Personnalise l’apparence, l’IA, les mantras, les données et les sauvegardes.',
    steps: [
      {
        title: 'Apparence',
        body: "Choisis le thème clair/sombre, la couleur et active le mode grille compacte si tu as beaucoup d'habitudes.",
      },
      {
        title: 'IA et mantras',
        body: "Configure ton fournisseur d'IA (local Ollama ou cloud) et tes clés si tu utilises les résumés IA. Les mantras contrôlent les rappels quotidiens matin/soir.",
      },
      {
        title: 'Données et sauvegardes',
        body: "Exporte en JSON ou CSV, importe/restaure une sauvegarde, et consulte l'état du stockage. Tu peux aussi gérer l'astro (thème natal, transits) et voir la version de l'app dans About.",
      },
    ],
    tip: "Exporte régulièrement une sauvegarde JSON : elle contient habitudes, check-ins, Chaos (boosts, événements), journal et préférences.",
  },
};
