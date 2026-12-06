/**
 * Our own cardio built-ins, for common activities wger lacks.
 * MET values from the Compendium of Physical Activities. CC-BY-SA 4.0 like
 * the rest of the exercise data (see assets/exercises/LICENSE.md).
 */
export const EXTRA_CARDIO = [
  {
    key: 'ets-hiking',
    met: 6.0,
    primaryMuscles: ['quadriceps', 'glutes', 'calves'],
    names: {
      en: 'Hiking',
      es: 'Senderismo',
      fr: 'Randonnée',
      pt: 'Caminhada na montanha',
      de: 'Wandern',
    },
    instructions: {
      en: [
        'Walk on trails or hilly ground at a steady pace.',
        'Keep a pace where you can still talk in short sentences.',
        'Use poles on steep or uneven ground if you have them.',
      ],
      es: [
        'Camina por senderos o terreno con pendiente a un ritmo constante.',
        'Mantén un ritmo que te permita hablar con frases cortas.',
        'Usa bastones en terreno empinado o irregular si los tienes.',
      ],
      fr: [
        'Marchez sur des sentiers ou un terrain vallonné à un rythme régulier.',
        'Gardez une allure qui vous permet encore de parler par phrases courtes.',
        'Utilisez des bâtons sur un terrain raide ou irrégulier si vous en avez.',
      ],
      pt: [
        'Caminha em trilhos ou terreno inclinado a um ritmo constante.',
        'Mantém um ritmo que ainda te permita falar em frases curtas.',
        'Usa bastões em terreno íngreme ou irregular, se os tiveres.',
      ],
      de: [
        'Geh in gleichmäßigem Tempo auf Wegen oder hügeligem Gelände.',
        'Halte ein Tempo, bei dem du noch in kurzen Sätzen sprechen kannst.',
        'Nutze auf steilem oder unebenem Gelände Stöcke, falls vorhanden.',
      ],
    },
  },
  {
    key: 'ets-hiit',
    met: 8.0,
    primaryMuscles: ['quadriceps', 'glutes', 'abdominals'],
    names: {
      en: 'HIIT (high-intensity intervals)',
      es: 'HIIT (intervalos de alta intensidad)',
      fr: 'HIIT (intervalles à haute intensité)',
      pt: 'HIIT (intervalos de alta intensidade)',
      de: 'HIIT (hochintensive Intervalle)',
    },
    instructions: {
      en: [
        'Warm up for 5 minutes at an easy pace.',
        'Alternate short all-out efforts (20–40 s) with easy recovery (40–90 s).',
        'Repeat for the planned time, then cool down for 5 minutes.',
      ],
      es: [
        'Calienta 5 minutos a un ritmo suave.',
        'Alterna esfuerzos cortos al máximo (20–40 s) con recuperación suave (40–90 s).',
        'Repite durante el tiempo previsto y termina con 5 minutos de vuelta a la calma.',
      ],
      fr: [
        'Échauffez-vous 5 minutes à allure facile.',
        'Alternez des efforts courts à fond (20–40 s) et une récupération facile (40–90 s).',
        'Répétez pendant la durée prévue, puis récupérez 5 minutes au calme.',
      ],
      pt: [
        'Aquece durante 5 minutos a um ritmo leve.',
        'Alterna esforços curtos no máximo (20–40 s) com recuperação leve (40–90 s).',
        'Repete durante o tempo previsto e termina com 5 minutos de retorno à calma.',
      ],
      de: [
        'Wärm dich 5 Minuten in lockerem Tempo auf.',
        'Wechsle kurze Vollgas-Phasen (20–40 s) mit lockerer Erholung (40–90 s) ab.',
        'Wiederhole das für die geplante Zeit und lauf 5 Minuten locker aus.',
      ],
    },
  },
  {
    key: 'ets-treadmill-incline-walk',
    met: 6.0,
    primaryMuscles: ['glutes', 'calves', 'hamstrings'],
    names: {
      en: 'Treadmill incline walk',
      es: 'Caminata inclinada en cinta',
      fr: 'Marche inclinée sur tapis',
      pt: 'Caminhada inclinada na passadeira',
      de: 'Laufband-Gehen mit Steigung',
    },
    instructions: {
      en: [
        'Set the treadmill to a 8–12 % incline and a brisk walking speed.',
        'Walk tall without holding the handrails.',
        'Lower the incline for the last few minutes to cool down.',
      ],
      es: [
        'Pon la cinta con una inclinación del 8–12 % y a paso rápido.',
        'Camina erguido sin agarrarte a las barandillas.',
        'Baja la inclinación los últimos minutos para volver a la calma.',
      ],
      fr: [
        'Réglez le tapis sur une pente de 8–12 % et une marche rapide.',
        'Marchez bien droit sans tenir les poignées.',
        'Réduisez la pente les dernières minutes pour récupérer.',
      ],
      pt: [
        'Coloca a passadeira com 8–12 % de inclinação e a passo rápido.',
        'Caminha direito sem te agarrares aos apoios.',
        'Baixa a inclinação nos últimos minutos para voltar à calma.',
      ],
      de: [
        'Stell das Laufband auf 8–12 % Steigung und zügiges Gehtempo.',
        'Geh aufrecht, ohne dich an den Griffen festzuhalten.',
        'Reduziere die Steigung in den letzten Minuten zum Auslaufen.',
      ],
    },
  },
  {
    key: 'ets-dancing',
    met: 5.0,
    primaryMuscles: ['quadriceps', 'calves', 'glutes'],
    names: { en: 'Dancing', es: 'Baile', fr: 'Danse', pt: 'Dança', de: 'Tanzen' },
    instructions: {
      en: [
        'Dance continuously to music at a pace that raises your heart rate.',
        'Use your arms as well as your legs.',
      ],
      es: [
        'Baila sin parar con música a un ritmo que te suba las pulsaciones.',
        'Mueve también los brazos, no solo las piernas.',
      ],
      fr: [
        'Dansez sans arrêt en musique à un rythme qui fait monter le cœur.',
        'Bougez les bras autant que les jambes.',
      ],
      pt: [
        'Dança sem parar com música a um ritmo que te suba o batimento.',
        'Mexe também os braços, não só as pernas.',
      ],
      de: [
        'Tanz ohne Pause zur Musik, in einem Tempo, das den Puls hebt.',
        'Beweg die Arme genauso wie die Beine.',
      ],
    },
  },
  {
    key: 'ets-aerobics-class',
    met: 7.3,
    primaryMuscles: ['quadriceps', 'calves', 'shoulders'],
    names: {
      en: 'Aerobics class',
      es: 'Clase de aeróbic',
      fr: "Cours d'aérobic",
      pt: 'Aula de aeróbica',
      de: 'Aerobic-Kurs',
    },
    instructions: {
      en: [
        'Follow the instructor’s routine for the length of the class.',
        'Choose the low-impact version of a move if you need to.',
      ],
      es: [
        'Sigue la rutina del instructor durante toda la clase.',
        'Elige la versión de bajo impacto de un movimiento si lo necesitas.',
      ],
      fr: [
        'Suivez l’enchaînement du professeur pendant tout le cours.',
        'Choisissez la version à faible impact d’un mouvement si besoin.',
      ],
      pt: [
        'Segue a rotina do instrutor durante toda a aula.',
        'Escolhe a versão de baixo impacto de um movimento, se precisares.',
      ],
      de: [
        'Mach die Übungsfolge der Trainerin oder des Trainers den ganzen Kurs mit.',
        'Wähle bei Bedarf die gelenkschonende Variante einer Bewegung.',
      ],
    },
  },
  {
    key: 'ets-spinning-class',
    met: 8.5,
    primaryMuscles: ['quadriceps', 'hamstrings', 'calves'],
    names: {
      en: 'Spinning class',
      es: 'Clase de spinning',
      fr: 'Cours de vélo en salle',
      pt: 'Aula de cycling',
      de: 'Spinning-Kurs',
    },
    instructions: {
      en: [
        'Set the saddle at hip height so your knee is slightly bent at the bottom.',
        'Follow the instructor’s cadence and resistance changes.',
      ],
      es: [
        'Ajusta el sillín a la altura de la cadera, con la rodilla un poco flexionada abajo.',
        'Sigue los cambios de cadencia y resistencia del instructor.',
      ],
      fr: [
        'Réglez la selle à hauteur de hanche, genou légèrement fléchi en bas.',
        'Suivez la cadence et les changements de résistance du professeur.',
      ],
      pt: [
        'Ajusta o selim à altura da anca, com o joelho ligeiramente fletido em baixo.',
        'Segue a cadência e as mudanças de resistência do instrutor.',
      ],
      de: [
        'Stell den Sattel auf Hüfthöhe, sodass das Knie unten leicht gebeugt ist.',
        'Folge den Trittfrequenz- und Widerstandswechseln der Trainerin oder des Trainers.',
      ],
    },
  },
  {
    key: 'ets-kickboxing',
    met: 7.8,
    primaryMuscles: ['shoulders', 'abdominals', 'quadriceps'],
    names: {
      en: 'Kickboxing',
      es: 'Kickboxing',
      fr: 'Kick-boxing',
      pt: 'Kickboxing',
      de: 'Kickboxen',
    },
    instructions: {
      en: [
        'Combine punches and kicks in rounds of 2–3 minutes.',
        'Rest about 1 minute between rounds and keep your guard up.',
      ],
      es: [
        'Combina golpes y patadas en asaltos de 2–3 minutos.',
        'Descansa cerca de 1 minuto entre asaltos y mantén la guardia alta.',
      ],
      fr: [
        'Enchaînez coups de poing et coups de pied par rounds de 2–3 minutes.',
        'Récupérez environ 1 minute entre les rounds et gardez la garde haute.',
      ],
      pt: [
        'Combina socos e pontapés em rondas de 2–3 minutos.',
        'Descansa cerca de 1 minuto entre rondas e mantém a guarda alta.',
      ],
      de: [
        'Kombiniere Schläge und Tritte in Runden von 2–3 Minuten.',
        'Pausiere etwa 1 Minute zwischen den Runden und halte die Deckung oben.',
      ],
    },
  },
  {
    key: 'ets-nordic-walking',
    met: 4.8,
    primaryMuscles: ['quadriceps', 'shoulders', 'triceps'],
    names: {
      en: 'Nordic walking',
      es: 'Marcha nórdica',
      fr: 'Marche nordique',
      pt: 'Marcha nórdica',
      de: 'Nordic Walking',
    },
    instructions: {
      en: [
        'Walk briskly with a pole in each hand.',
        'Plant each pole behind you and push back to drive yourself forward.',
      ],
      es: [
        'Camina a paso rápido con un bastón en cada mano.',
        'Clava cada bastón por detrás y empuja hacia atrás para impulsarte.',
      ],
      fr: [
        'Marchez d’un bon pas avec un bâton dans chaque main.',
        'Plantez chaque bâton derrière vous et poussez pour avancer.',
      ],
      pt: [
        'Caminha a passo rápido com um bastão em cada mão.',
        'Apoia cada bastão atrás de ti e empurra para trás para te impulsionares.',
      ],
      de: [
        'Geh zügig mit einem Stock in jeder Hand.',
        'Setz jeden Stock hinter dir auf und drück dich damit nach vorn.',
      ],
    },
  },
];
