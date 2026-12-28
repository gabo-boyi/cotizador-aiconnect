// The chat's words in Spanish, a language AI Connect does not ship. The full sets are written out, with no English
// ones spread underneath, so the type check names any text a new version of the SDK adds.

import type { FailureMessages, ModuleMessages, PickerMessages, WebAccountMessages } from '@tensorpass/aiconnect-react';

export const pickerMessages: PickerMessages = {
  dir: 'ltr',
  title: 'Conecta tu IA',
  close: 'Cerrar',
  back: 'Volver',
  help: 'Cómo funciona',
  aboutTitle: 'Tu IA, en este sitio',
  aboutPoints: [
    'Tus cuentas de IA se quedan en la extensión AI Wallet, en tu computadora.',
    'Este sitio le pide respuestas a la wallet y nunca ve tus claves ni tus otras conversaciones.',
    'Tú eliges la cuenta para cada sitio y puedes desactivar el sitio desde la wallet cuando quieras.',
  ],
  checking: 'Buscando {wallet}',
  connectTitle: 'Usa tu propia IA aquí',
  connectText: '{wallet} responde en este sitio con el plan de IA que ya pagas.',
  connectButton: 'Conectar {wallet}',
  waitingTitle: 'Continúa en {wallet}',
  waitingText: 'Su ventana está abierta. Esta página continúa sola.',
  installTitle: 'Usa aquí tu plan de ChatGPT, Claude o Gemini',
  installText: (browser) => `Agrega AI Wallet a ${browser ?? 'tu navegador'} y este sitio responderá con el plan de IA `
    + 'que ya pagas: ChatGPT, Claude, Gemini, Grok y más.',
  addToBrowser: (browser) => `Agregar a ${browser}`,
  installButton: 'Instalar AI Wallet',
  safariAlreadyAdded: 'Si ya la agregaste, haz clic en AI Wallet en la barra de Safari y elige Permitir siempre en '
    + 'todos los sitios web.',
  phone: {
    appTitle: 'Usa tu IA en este dispositivo',
    appText: 'La app TensorPass guarda tus cuentas de IA en este dispositivo y responde en los sitios que apruebas. '
      + 'Instálala y luego permite AI Wallet en Safari para usar tu IA aquí.',
    appButton: 'Obtener la app TensorPass',
    switchTitle: 'Continúa en Safari o en AI Wallet',
    switchText: 'AI Wallet responde en Safari y en su propia app. Abre esta página en cualquiera de las dos.',
    appOnlyTitle: 'Continúa en AI Wallet',
    appOnlyText: 'AI Wallet responde en su propia app. Abre esta página allí.',
    safariButton: 'Abrir en Safari',
    appBrowserButton: 'Abrir en AI Wallet',
  },
  android: {
    title: 'Usa tu IA en este teléfono',
    text: 'Este sitio responde a través de la app TensorPass de este teléfono, con tus cuentas de IA.',
    button: 'Usar TensorPass',
    blockedTitle: 'Permite que este sitio acceda a la app TensorPass',
    blockedText: 'Este navegador impide que el sitio acceda a las apps de este teléfono. En Chrome, toca Más, luego '
      + 'Controles del sitio, luego Permisos, y permite Apps en el dispositivo. El botón Usar TensorPass vuelve a '
      + 'aparecer aquí cuando el sitio tiene permiso.',
    allowLine: 'Cuando el navegador pregunte si este sitio puede acceder a otras apps y servicios de este '
      + 'dispositivo, toca Permitir.',
  },
  refusals: {
    declined: {
      title: 'Rechazaste este sitio',
      text: 'Para usar tu IA aquí, conéctate de nuevo y aprueba el sitio en {wallet}.',
      action: 'Conectar de nuevo',
    },
    closed: {
      title: 'Se cerró la ventana de {wallet}',
      text: 'Ábrela de nuevo para terminar de conectar este sitio.',
      action: 'Abrir {wallet}',
    },
    interrupted: {
      title: '{wallet} se detuvo antes de terminar',
      text: 'Ábrela de nuevo para terminar de conectar este sitio.',
      action: 'Abrir {wallet}',
    },
    failed: { title: '{wallet} no pudo conectarse', text: '', action: 'Reintentar' },
  },
};

export const moduleMessages: ModuleMessages = {
  dir: 'ltr',
  title: 'Pregunta a la IA',
  pageTitle: 'Modo IA',
  openChat: 'Abrir el chat',
  closeChat: 'Cerrar el chat',
  approvalTitle: '¿Creo esta cotización?',
  approve: 'Aprobar',
  decline: 'Rechazar',
  approveKind: 'Aprobar siempre en este chat',
  approvalAction: 'Esta acción',
  approvalWaiting: 'Espera tu respuesta',
  approvalApproved: 'Aprobada',
  approvalDeclined: 'Rechazada',
  approvalExpired: 'Sin respuesta a tiempo',
  approvalUnanswered: 'Sin respuesta',
  approvalBlocked: 'Acción bloqueada',
  allowAnyway: 'Permitir de todos modos',
  approvalFellBack: 'Se bloquearon demasiadas acciones. Ahora el chat te pregunta antes de cada una.',
  approvalReadOnlyClaim: 'Esta herramienta dice que solo lee, pero esta llamada cambiaría datos.',
  verifyTitle: 'Confirma esta acción con tu segundo factor',
  verifyPasskey: 'Confirmar con una llave de acceso',
  verifyCodeLabel: 'Código',
  verifyCode: 'Confirmar',
  verifyChecking: 'Verificando',
  cosignWaiting: 'Espera la aprobación de {name}',
  cosignApproved: 'Aprobada por {name}',
  cosignRefused: 'Rechazada por {name}',
  cosignWithdraw: 'Retirar la solicitud',
  cosignWithdrawn: 'Solicitud retirada',
  intro: '¿Qué te gustaría saber?',
  placeholder: 'Escribe tu pregunta',
  searchPlaceholder: 'Busca o haz una pregunta',
  searchLabel: 'Pregunta a este sitio',
  suggestionsLabel: 'Preguntas sugeridas',
  send: 'Enviar',
  stop: 'Detener',
  stopped: 'Respuesta detenida',
  newChat: 'Nuevo chat',
  close: 'Cerrar',
  clear: 'Borrar',
  question: 'Tu pregunta',
  answersWith: 'Responde con',
  accountMenu: 'Cuenta',
  signOutOf: 'Cerrar sesión en {account}',
  thinking: 'Pensando',
  toolRunning: 'en curso',
  toolDone: 'listo',
  toolFailed: 'Falló',
  toolStopped: 'detenido',
  connect: 'Conecta tu IA',
  pendingText: 'Tu pregunta está lista. Conecta tu IA para ver la respuesta.',
  retry: 'Reintentar',
  guardQuestion: 'Este chat responde preguntas sobre el sitio. Pregunta por lo que buscas aquí.',
  guardAnswer: 'Esta respuesta se retuvo porque no cumplía las reglas del sitio. Intenta preguntar de otra forma.',
  attach: 'Adjuntar archivos',
  attachDrop: 'Suelta para adjuntar',
  attachRefusedType: 'Este tipo de archivo no se puede adjuntar. Elige otro.',
  attachRefusedSize: 'Es demasiado grande. Los archivos de una pregunta deben sumar menos de {size}.',
  attachRefusedCount: 'Son demasiados archivos. Límite por pregunta: {count}.',
  attachUnreadable: 'Tu navegador no pudo leer {name}. Adjúntalo de nuevo o elige otro archivo.',
  attachmentRemove: 'Quitar {name}',
  attachmentReading: 'Leyendo',
  imageUnread: '{account} no la lee',
  unreadPages: 'Imágenes o páginas que no se enviaron porque {account} no las lee: {count}.',
  dictate: 'Dictar',
  dictating: 'Escuchando',
  transcribing: 'Escribiendo tus palabras',
  dictationCancel: 'Cancelar',
  dictationStop: 'Listo',
  micDenied: 'Permite el micrófono para este sitio en la barra de direcciones y vuelve a intentarlo.',
  dictationFailed: 'El dictado no funcionó. Escribe tu pregunta o inténtalo de nuevo.',
  dictationLimit: 'Este sitio ya usó sus minutos de dictado de hoy. Escribe tu pregunta.',
  openImage: 'Abrir la imagen',
  imageOf: 'Imagen {index} de {count}',
  previousImage: 'Imagen anterior',
  nextImage: 'Imagen siguiente',
  copyCode: 'Copiar código',
  codeCopied: 'Copiado',
  credit: 'Funciones de IA con TensorPass',
};

export const webMessages: WebAccountMessages = {
  offerTitle: 'O usa una cuenta aquí',
  signInWith: 'Iniciar sesión con {account}',
  signingInTitle: 'Continúa en la ventana de {account}',
  signingInText: 'Inicia sesión allí. Esta página continúa sola.',
  cancel: 'Cancelar',
  answers: { tensorpass: 'Responde tu plan de TensorPass', openrouter: 'Responde tu cuenta de OpenRouter' },
  storedText: 'Este sitio guarda tu sesión en este navegador y los scripts del sitio pueden leerla. La extensión '
    + 'AI Wallet mantiene sus cuentas fuera del alcance de los sitios.',
  signOut: 'Cerrar sesión',
  failures: {
    declined: 'Cancelaste el inicio de sesión en {account}.',
    failed: '{account} no completó el inicio de sesión. Inténtalo de nuevo.',
    expired: 'El inicio de sesión en {account} tardó demasiado. Inténtalo de nuevo.',
  },
  activeKey: {
    text: 'Cerraste sesión en este sitio. Tu clave de {account} funciona hasta que la elimines.',
    link: 'Eliminar la clave en {account}',
  },
  plan: {
    title: 'Tu cuenta de TensorPass aún no tiene un plan',
    text: 'Elige un plan para ver la respuesta aquí. Tu pregunta se guarda y se responde cuando el plan esté activo.',
    weekTitle: 'Ya usaste las respuestas gratuitas de esta semana',
    weekText: 'Elige un plan para ver la respuesta aquí. Tu pregunta se guarda y se responde cuando el plan esté '
      + 'activo. Tus respuestas gratuitas vuelven el lunes.',
    choose: 'Elegir {plan}',
    perMonth: '{price} al mes',
    waiting: 'Termina en la pestaña de TensorPass. Este chat responde cuando el plan esté activo.',
    failed: 'TensorPass no envió sus planes. Inténtalo de nuevo.',
  },
  free: {
    intro: 'Este sitio responde gratis tus primeras preguntas, sin iniciar sesión.',
    left: 'Te quedan {count} respuestas gratuitas en este sitio',
    leftOne: 'Te queda 1 respuesta gratuita en este sitio',
    title: 'Sigue la conversación',
    used: 'Ya usaste las respuestas gratuitas de este sitio. Inicia sesión con TensorPass y tendrás 5 a la semana en '
      + 'todos los sitios que lo usan.',
    busy: 'Las respuestas gratuitas están en pausa por hoy en este sitio. Inicia sesión con TensorPass y tendrás 5 a '
      + 'la semana en todos los sitios que lo usan.',
    refused: 'Aquí no hay respuestas gratuitas. Inicia sesión con TensorPass y tendrás 5 a la semana en todos los '
      + 'sitios que lo usan.',
    continueWith: 'Continuar con TensorPass',
    ownAi: 'O usa tu propia IA',
  },
};

export const failureMessages: FailureMessages = {
  codes: {
    plan_inactive: 'Tu plan de TensorPass no está activo. Elige un plan en {wallet} para seguir usándolo.',
    plan_budget_spent: 'Tu plan de TensorPass ya usó su presupuesto de este mes. Cambia a un plan mayor en {wallet} o '
      + 'espera al próximo mes.',
    plan_level_not_included: 'Tu plan de TensorPass no incluye este nivel de inteligencia. Elige otro nivel en '
      + '{wallet} o cambia a un plan mayor.',
    free_used: 'Ya usaste las respuestas gratuitas de este sitio. Inicia sesión para seguir preguntando.',
    free_busy: 'Las respuestas gratuitas están en pausa por hoy en este sitio. Inicia sesión para seguir preguntando.',
    free_refused: 'Aquí no hay respuestas gratuitas. Inicia sesión para seguir preguntando.',
    free_week_used: 'Ya usaste las respuestas gratuitas de esta semana. Elige un plan de TensorPass para seguir '
      + 'preguntando.',
    account_signed_out: '{account} cerró tu sesión. Vuelve a iniciar sesión en {account} desde {wallet} e inténtalo '
      + 'de nuevo.',
    account_key_invalid: 'Tu clave de API de {account} fue rechazada. Cámbiala en {wallet} e inténtalo de nuevo.',
    account_no_credit: 'Tu cuenta de {account} no tiene crédito. Agrega crédito en {account} o elige otra cuenta en '
      + '{wallet}.',
    account_limit: '{account} llegó a su límite de uso por ahora. Inténtalo más tarde o elige otra cuenta en {wallet}.',
    conversation_too_long: 'Esta conversación es más larga de lo que {account} puede leer. Empieza una nueva o envía '
      + 'menos archivos.',
    provider_down: '{account} no responde en este momento. Inténtalo de nuevo en un momento.',
    provider_unreachable: 'No se pudo contactar con {account}. Revisa tu conexión a internet e inténtalo de nuevo.',
    model_unavailable: '{account} no ofrece este modelo. Elige otro para este sitio en {wallet}.',
    provider_refused: '{account} no pudo responder esta pregunta. Inténtalo de nuevo o elige otra cuenta en {wallet}.',
    answer_interrupted: 'La respuesta se cortó antes de terminar. Pregunta de nuevo para verla completa.',
    site_busy: 'Este sitio está haciendo demasiadas preguntas a la vez. Espera un momento e inténtalo de nuevo.',
    site_daily_limit: 'Este sitio ya usó la IA que tiene permitida por hoy. Sube el límite diario en los ajustes de '
      + '{wallet} o inténtalo mañana.',
    site_dictation_limit: 'Este sitio ya usó sus minutos de dictado de hoy. Escribe tu pregunta o sube el límite en '
      + 'los ajustes de {wallet}.',
    wallet_locked: '{wallet} está bloqueada. Desbloquéala e inténtalo de nuevo.',
    wallet_not_set_up: '{wallet} aún no está configurada. Abre {wallet} para configurarla e inténtalo de nuevo.',
    no_account: '{wallet} aún no tiene una cuenta de IA. Agrega una en {wallet} e inténtalo de nuevo.',
    account_removed: 'La cuenta que respondía se quitó de {wallet}. Pregunta de nuevo para usar otra cuenta.',
    site_not_connected: 'Este sitio aún no está conectado a tu IA. Conéctalo e inténtalo de nuevo.',
    approval_needed: '{wallet} necesita tu aprobación para este sitio. Haz clic en Conecta tu IA para aprobarlo.',
    site_declined: 'Rechazaste este sitio en {wallet}. Conéctate de nuevo para aprobarlo.',
    wallet_window_closed: 'La ventana de {wallet} se cerró antes de terminar. Conéctate de nuevo para completar el paso.',
    wallet_stopped: '{wallet} se detuvo antes de terminar. Inténtalo de nuevo.',
    answer_stopped: 'La respuesta se detuvo en {wallet}. Pregunta de nuevo cuando quieras.',
    wallet_updated: '{wallet} se actualizó. Recarga esta página para seguir usándola.',
    wallet_error: '{wallet} no pudo responder. Inténtalo de nuevo en un momento.',
    dictation_unavailable: '{account} no admite dictado. Escribe tu pregunta o elige en {wallet} una cuenta que lo '
      + 'admita.',
    site_tools_failed: 'Las herramientas de este sitio no responden. Inténtalo de nuevo en un momento.',
    tool_images_unsupported: '{account} no puede ver las imágenes que devolvió este sitio. Elige en {wallet} un modelo '
      + 'que lea imágenes e inténtalo de nuevo.',
  },
  local: {
    approval_needed: 'TensorPass necesita tu aprobación para este sitio. Toca la notificación de TensorPass para '
      + 'aprobarlo.',
    wallet_window_closed: 'TensorPass se cerró antes de terminar. Toca Usar TensorPass otra vez para completar el paso.',
    wallet_stopped: 'TensorPass dejó de responder en este teléfono. Abre TensorPass e inténtalo de nuevo.',
  },
  web: {
    plan_inactive: 'Tu plan de TensorPass no está activo. Elige un plan para seguir usándolo.',
    plan_budget_spent: 'Tu plan de TensorPass ya usó su presupuesto de este mes. Cambia a un plan mayor o espera al '
      + 'próximo mes.',
    plan_level_not_included: 'Tu plan de TensorPass no incluye este nivel de inteligencia. Cambia a un plan mayor para '
      + 'usarlo.',
    account_signed_out: '{account} cerró tu sesión. Conecta tu IA de nuevo para iniciar sesión.',
    account_no_credit: 'Tu cuenta de {account} no tiene crédito. Agrega crédito en '
      + 'https://openrouter.ai/settings/credits o cierra sesión para conectar otra cuenta.',
    account_limit: '{account} llegó a su límite de uso por ahora. Inténtalo más tarde.',
    model_unavailable: '{account} no ofrece el modelo que usa este sitio. Conecta otra cuenta o inténtalo más tarde.',
    provider_refused: '{account} no pudo responder esta pregunta. Inténtalo de nuevo en un momento.',
    dictation_unavailable: '{account} no admite dictado. Escribe tu pregunta.',
    tool_images_unsupported: '{account} no puede ver las imágenes que devolvió este sitio. Haz una pregunta que no '
      + 'necesite imágenes.',
  },
  generic: 'Algo salió mal. Inténtalo de nuevo en un momento.',
};
