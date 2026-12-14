/**
 * Textos de la web en español (rioplatense, como habla Fran con sus usuarios).
 * Es el diccionario de referencia: en.ts tiene que tener exactamente las mismas claves.
 * Los textos con números son funciones, así cada idioma arma su plural.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export const es = {
  meta: {
    title: "kora.ai",
    description: "Estudiá con agentes de IA: resúmenes, materias y aulas.",
    login: "Ingresar · kora.ai",
    signup: "Crear cuenta · kora.ai",
    subjects: "Mis materias · kora.ai",
    settings: "Preferencias · kora.ai",
  },

  common: {
    skipToContent: "Saltar al contenido",
    close: "Cerrar",
    cancel: "Cancelar",
    save: "Guardar",
    saving: "Guardando…",
    creating: "Creando…",
    deleting: "Borrando…",
    confirmDelete: "Sí, borrar",
    retry: "Reintentar",
    gotIt: "Entendido",
    oneMoment: "Un momento…",
    loading: "Cargando…",
    logoLabel: "kora, ir al inicio",
    breadcrumbs: "Ubicación",
    optionsFor: (name: string) => `Opciones de “${name}”`,
    deleteTitle: (name: string) => `¿Borrar “${name}”?`,
  },

  count: {
    topics: (n: number) => plural(n, "tema", "temas"),
    pdfs: (n: number) => plural(n, "PDF", "PDFs"),
    pages: (n: number) => plural(n, "página", "páginas"),
  },

  accountTypes: {
    student: "Estudiante",
    teacher: "Docente",
    self_learner: "Autodidacta",
    institution_staff: "Institución",
  } as Record<string, string>,

  nav: {
    openMenu: "Abrir menú",
    closeMenu: "Cerrar menú",
    navigation: "Navegación",
    main: "Principal",
    home: "Inicio",
    subjects: "Mis materias",
    classrooms: "Aulas",
    soon: "Pronto",
    soonHint: "Muy pronto",
    subjectsHeading: "Materias",
    noSubjects: "Todavía no creaste ninguna.",
    myAccount: "Mi cuenta",
    appearance: "Apariencia",
    themeAuto: "Auto",
    themeLight: "Claro",
    themeDark: "Oscuro",
    language: "Idioma",
    preferences: "Preferencias",
    tour: "Ver el tour de bienvenida",
    signOut: "Salir",
  },

  newSubject: {
    label: "Nombre de la materia",
    placeholder: "Ej.: Análisis Matemático I",
    title: "Nueva materia",
    description: "Después vas a poder armar temas adentro y subir tus PDFs.",
    trigger: "Nueva materia",
    submit: "Crear materia",
    tileHint: "Cada una con su color, sus temas y sus apuntes",
    createFirst: "Crear mi primera materia",
  },

  subjects: {
    title: "Mis materias",
    subtitle: "Cada materia tiene sus temas, y cada tema tus PDFs y resúmenes.",
    loadError: "No se pudieron cargar tus materias",
    loadErrorBody: "Revisá tu conexión y recargá la página.",
    emptyTitle: "Todavía no tenés materias",
    emptyBody: "Creá la primera, por ejemplo “Análisis Matemático I”. Adentro vas a poder armar temas y subir tus apuntes.",
  },

  subject: {
    fallbackName: "Materia",
    rename: "Renombrar",
    renameTitle: "Renombrar materia",
    delete: "Borrar materia",
    nameLabel: "Nombre",
    deleteWarning: (topics: number) =>
      `Se borran la materia, ${topics === 1 ? "su tema" : `sus ${topics} temas`} y todos sus PDFs y resúmenes. No se puede deshacer.`,
    topicsHeading: "Temas",
    newTopic: "Nuevo tema",
    topicLabel: "Nombre del tema",
    topicPlaceholder: "Ej.: Unidad 1: Límites",
    topicDescription: (subject: string) => `Dentro de ${subject}. Después subís tus PDFs adentro.`,
    createTopic: "Crear tema",
    emptyTitle: "Esta materia todavía no tiene temas",
    emptyAction: "Crear el primer tema",
    emptyTip: "Tip: un tema por unidad o por parcial funciona muy bien.",
    emptyBody: "Armá un tema y adentro subí los PDFs que quieras convertir en resúmenes.",
  },

  topic: {
    rename: "Renombrar",
    renameTitle: "Renombrar tema",
    delete: "Borrar tema",
    deleteWarning: (pdfs: number) =>
      `Se borran el tema, ${pdfs === 1 ? "su PDF" : `sus ${pdfs} PDFs`} y sus resúmenes. No se puede deshacer.`,
  },

  materials: {
    steps: ["Subido", "En cola", "Resumiendo", "Listo"],
    retrying: "Reintentando",
    progressLabel: "Progreso del resumen",
    stepDone: " (hecho)",
    stepActive: " (en curso)",
    onlyPdf: "Por ahora solo se pueden subir PDFs.",
    tooBig: "El PDF supera los 50 MB.",
    uploadFailed: "No se pudo subir el PDF.",
    deleteFileFailed: (msg: string) => `No se pudo borrar el archivo: ${msg}`,
    deleteFailed: (msg: string) => `No se pudo borrar: ${msg}`,
    uploading: (name: string) => `Subiendo ${name}…`,
    dontClose: "no cierres esta pestaña",
    dropToUpload: "Soltalo para subirlo",
    uploadFirst: "Subí el primer PDF de este tema",
    dragAnother: "Arrastrá otro PDF acá",
    limits: "Hasta 50 MB y 600 páginas. El resumen se arma solo.",
    chooseFile: "Elegir archivo",
    errorTitle: "No se pudo completar",
    heading: "PDFs",
    readingLabel: "Lectura del resumen",
    waitingIllustration: "Hoja de apuntes esperando su resumen",
    waitingTitle: "Tu resumen va a aparecer acá",
    waitingBody: "Mientras kora lee el PDF podés seguir navegando. Cuando esté listo, lo leés en esta columna.",
    notSummarized: "Sin resumir",
    readingNow: "Leyendo ahora",
    summaryReady: "Resumen listo",
    summaryFailed: "No se pudo resumir",
    summarizing: "Resumiendo…",
    queued: "En cola",
    summarize: "Resumir",
    optionsFor: (title: string) => `Opciones de ${title}`,
    deletePdf: "Borrar PDF",
    deletePdfWarning: "Se borran el PDF y su resumen. No se puede deshacer.",
    failedSaved: (reason: string) => `${reason}. Tu PDF quedó guardado.`,
    processing: (ago: string) =>
      `Leyendo el PDF y armando el resumen, empezó ${ago}. Suele tardar entre 1 y 3 minutos; podés seguir navegando.`,
    attemptFailed: (attempt: number, max: number, reason: string) =>
      `El intento ${attempt} de ${max} no salió (${reason.toLowerCase()}). El PDF está guardado y se reintenta solo`,
    retryInSeconds: "en unos segundos",
    retryOnCron: "cuando pase el resumidor automático (cada 5 a 15 minutos)",
    retryNow: "Reintentar ahora",
    queuedFor: (ago: string) => `En cola ${ago}`,
    ahead: (n: number) => (n === 1 ? "hay 1 resumen antes" : `hay ${n} resúmenes antes`),
    startsSoon: "Debería empezar en segundos.",
    cronHint: "El resumidor automático pasa cada 5 a 15 minutos; no hace falta quedarse en la página.",
    slow: "Está tardando más de lo normal. El PDF está guardado bien; el resumen todavía no arrancó.",
    processNow: "Procesar ahora",
    errors: {
      unexpected: "Hubo un error inesperado",
      badKey: "La clave de la IA no es válida",
      overloaded: "El servicio de IA estaba saturado",
      quota: "Se alcanzó el límite del plan gratis de IA",
      unreadable: "No se pudo leer el PDF. ¿Está dañado o protegido con contraseña?",
      tooManyPages: (pages: number, max: number) => `El PDF tiene ${pages} páginas; el máximo es ${max}`,
      empty: "El documento no tiene texto para resumir",
      onlyPdf: "Por ahora solo se pueden resumir PDFs",
    },
    ago: (min: number) =>
      min < 1
        ? "hace menos de un minuto"
        : min < 60
          ? `hace ${plural(min, "minuto", "minutos")}`
          : `hace ${plural(Math.floor(min / 60), "hora", "horas")}`,
    until: (sec: number) => (sec < 60 ? `en ${sec} segundos` : `en ${Math.ceil(sec / 60)} minutos`),
  },

  summary: {
    tabsLabel: "Partes del resumen",
    summary: "Resumen",
    glossary: "Glosario",
    questions: "Preguntas",
    centralIdea: "Idea central",
    keyPoints: "Puntos clave",
    page: "pág.",
    scanned: "Este PDF era escaneado: se leyó como imagen y puede tener errores de lectura.",
  },

  home: {
    steps: [
      { label: "Crear una materia", hint: "El lugar de cada cursada" },
      { label: "Armar un tema", hint: "Una unidad o un parcial" },
      { label: "Subir tu primer PDF", hint: "Apuntes, papers o filminas" },
      { label: "Leer tu primer resumen", hint: "Idea central y repaso" },
    ],
    lastSummary: "Tu último resumen",
    firstSummaryEyebrow: "Tu primer resumen",
    firstSummaryTitle: "Subí un PDF y kora lo convierte en material para estudiar",
    firstSummaryBody:
      "Idea central, puntos clave, glosario y preguntas de repaso, con las páginas de donde sale cada cosa.",
    yourSubjects: "Tus materias",
    seeAll: "Ver todas",
    emptyBody: "Cada materia tiene su color, sus temas y sus apuntes. Empezá por la que estés cursando ahora.",
    keepStudying: "Seguir estudiando",
    keepReading: "Seguir leyendo",
    reviewQuestions: (n: number) => plural(n, "pregunta de repaso", "preguntas de repaso"),
    gettingStarted: "Primeros pasos",
    gettingStartedHint: "Cuatro pasos para arrancar",
    progressLabel: "Avance de primeros pasos",
    done: "Hecho: ",
    pending: "Pendiente: ",
  },

  greeting: {
    hello: "Hola",
    morning: "Buenos días",
    afternoon: "Buenas tardes",
    evening: "Buenas noches",
    /** Hasta qué hora se dice "buenos días" y "buenas tardes". */
    morningUntil: 13,
    afternoonUntil: 20,
  },

  landing: {
    eyebrow: "Tu espacio de estudio con IA",
    titleStart: "Tus apuntes de la facu, convertidos en ",
    titleEmphasis: "material para estudiar",
    titleEnd: ".",
    body: "Subí tus PDFs, ordenalos por materia y tema, y repasá con resúmenes claros antes de cada parcial.",
    signupCta: "Crear cuenta gratis",
    loginCta: "Ya tengo cuenta",
    features: [
      {
        title: "Resúmenes que se leen bien",
        body: "Idea central, puntos clave, glosario y preguntas de repaso de cada PDF, con las páginas de donde sale todo.",
      },
      {
        title: "Tu cursada en orden",
        body: "Materias con su color, temas por unidad o por parcial, y tus apuntes siempre a mano.",
      },
      {
        title: "Aulas con tus profes",
        body: "Pronto: contenido publicado por la cátedra y consultas en tiempo real.",
      },
    ],
    heroSubjects: ["Análisis Matemático I", "Historia Económica"],
    heroIdea: "“La continuidad pide que el límite coincida con el valor de la función.”",
  },

  illustrations: {
    notes: "Carpeta con hojas de apuntes",
    shelf: "Estante con libros de colores",
    upload: "Hoja subiendo hacia una nube",
  },

  auth: {
    login: "Ingresar",
    signup: "Crear cuenta",
    account: "Cuenta",
    loginTitle: "Ingresá a kora",
    loginSubtitle: "Seguí estudiando donde lo dejaste.",
    signupTitle: "Creá tu cuenta",
    signupSubtitle: "Gratis. En un minuto estás subiendo tu primer PDF.",
    asideTagline: "Resúmenes, glosario y preguntas de repaso de cada PDF.",
    fullName: "Nombre y apellido",
    fullNamePlaceholder: "Ej.: Ana López",
    email: "Email",
    emailPlaceholder: "tu@email.com",
    password: "Contraseña",
    passwordHint: "Mínimo 8 caracteres.",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    howWillYouUse: "¿Cómo vas a usar kora?",
    accountTypes: {
      student: "Alumno/a",
      teacher: "Profesor/a",
      self_learner: "Autodidacta",
      institution_staff: "Institución",
    },
    checkEmail: "Revisá tu correo",
    alreadyConfirmed: "¿Ya confirmaste?",
    loginLink: "Ingresá",
    noAccount: "¿No tenés cuenta?",
    signupLink: "Registrate gratis",
    haveAccount: "¿Ya tenés cuenta?",
    confirmLinkInvalid: "El link de confirmación no es válido o ya venció. Ingresá o registrate de nuevo.",
    errors: {
      missingLogin: "Completá el email y la contraseña.",
      missingFields: "Completá todos los campos.",
      shortPassword: "La contraseña tiene que tener al menos 8 caracteres.",
      invalidCredentials: "Email o contraseña incorrectos.",
      emailNotConfirmed: "Todavía no confirmaste tu email. Buscá el mail de kora.ai en tu bandeja (o en spam).",
      userExists: "Ya hay una cuenta con ese email. Probá ingresar.",
      weakPassword: "La contraseña es muy débil. Usá al menos 8 caracteres combinando letras y números.",
      rateLimited: "Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.",
      signupDisabled: "El registro está desactivado por ahora.",
      generic: (msg: string) => `No se pudo completar: ${msg}`,
    },
    confirmSent: (email: string) =>
      `Te mandamos un mail a ${email}. Abrí el link para confirmar tu cuenta y vas a entrar directo.`,
  },

  actions: {
    subjectNameRequired: "Poné un nombre para la materia.",
    subjectCreateFailed: (msg: string) => `No se pudo crear la materia: ${msg}`,
    topicNameRequired: "Poné un nombre para el tema.",
    topicCreateFailed: (msg: string) => `No se pudo crear el tema: ${msg}`,
    nameRequired: "El nombre no puede quedar vacío.",
    renameFailed: (msg: string) => `No se pudo renombrar: ${msg}`,
    subjectDeleteFailed: (msg: string) => `No se pudo borrar la materia: ${msg}`,
    topicGone: "El tema ya no existe.",
    topicDeleteFailed: (msg: string) => `No se pudo borrar el tema: ${msg}`,
    materialsReadFailed: (msg: string) => `No se pudieron leer los materiales: ${msg}`,
    filesDeleteFailed: (msg: string) => `No se pudieron borrar los archivos: ${msg}`,
    signInRequired: "Necesitás iniciar sesión",
    saveFailed: (msg: string) => `No se pudo guardar: ${msg}`,
  },

  tour: {
    steps: {
      "new-subject": {
        title: "Empezá por una materia",
        body: "Tocá este botón y ponele el nombre de una materia que estés cursando. Adentro vas a armar temas y subir tus PDFs.",
      },
      "getting-started": {
        title: "Seguí tu avance",
        body: "Esta lista te lleva paso a paso hasta tu primer resumen con IA. Se va tildando sola a medida que avanzás.",
      },
      "user-menu": {
        title: "Tu cuenta",
        body: "Acá elegís el modo claro u oscuro y el idioma, podés volver a ver este tour cuando quieras, o salir de kora.",
      },
    },
    welcome: (name?: string) => (name ? `Te damos la bienvenida a kora, ${name}` : "Te damos la bienvenida a kora"),
    intro: (steps: number) =>
      `Te mostramos en ${plural(steps, "paso", "pasos")} cómo organizar tus materias y sacar resúmenes de tus PDFs con IA. Dura menos de un minuto.`,
    notNow: "Ahora no",
    start: "Empezar el tour",
    stepOf: (step: number, total: number) => `Paso ${step} de ${total}`,
    skip: "Saltar tour",
    back: "Atrás",
    next: "Siguiente",
    finish: "Terminar",
    doneToast: "Listo. Podés volver a ver el tour desde tu cuenta.",
  },

  settings: {
    title: "Preferencias",
    subtitle: "Elegí en qué idioma ves kora y en qué idioma se escriben tus resúmenes.",
    languageTitle: "Idioma de kora",
    languageBody: "Menús, botones y mensajes.",
    summaryTitle: "Idioma de los resúmenes",
    summaryBody: "Aplica a los resúmenes nuevos. Los que ya tenés no cambian.",
    summaryAuto: "El mismo del material",
    summaryAutoHint: "Un PDF en inglés se resume en inglés; uno en español, en español.",
    summaryFixedHint: (language: string) => `Siempre en ${language.toLowerCase()}, sin importar el idioma del PDF.`,
    /** Nombres de los idiomas en este idioma (el selector de la web usa el nombre propio de cada uno). */
    languageNames: { en: "Inglés", es: "Español" },
    saved: "Listo, guardado.",
  },

  notFound: {
    title: "No encontramos esta página",
    body: "Puede que la hayas borrado o que el link esté mal escrito.",
    back: "Volver al inicio",
  },

  error: {
    title: "Algo salió mal",
    body: "No pudimos cargar esta parte. Probá de nuevo; si sigue fallando, revisá tu conexión.",
    home: "Ir al inicio",
  },
};

export type Dictionary = typeof es;
