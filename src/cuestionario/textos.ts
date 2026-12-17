// Textos visibles del cuestionario. Se pueden editar sin tocar la logica.
import type { CampoTexto, Nivel } from "./compartido";

export const CABECERA = {
  titulo: "Silverback: tu opinión sobre estos tres meses",
  parrafos: [
    "Cerramos la primera parte de la temporada y quiero saber qué te ha parecido el trabajo de estos meses. Tus respuestas me sirven para planificar los próximos tres.",
    "Son 2 minutos y es anónimo: no te pido nombre ni email, y tu respuesta se guarda sola, sin fecha ni datos de tu dispositivo. Veré las respuestas mezcladas y sin fecha, así que no sabré quién ha escrito cada una.",
  ],
  firma: "Pablo",
} as const;

export const PREGUNTAS = {
  valoracion: {
    enunciado: "¿Qué nota le pones a los entrenamientos de estos tres meses?",
    ayuda: "Toca un número del 1 al 5.",
    extremoMinimo: "Muy mejorable",
    extremoMaximo: "Excelente",
  },
  objetivos: {
    enunciado: "Estos son los objetivos que hemos trabajado. ¿Cuánto crees que has mejorado en cada uno?",
    ayuda: "Toca una opción en cada objetivo.",
    quitar: "Quitar respuesta",
  },
  textos: {
    gustado: "¿Qué es lo que más te ha gustado de estos meses?",
    enFalta: "¿Qué has echado en falta?",
    proximo: "¿Qué te gustaría trabajar más en los próximos tres meses?",
    otros: "¿Algo más que quieras decirme?",
  } satisfies Record<CampoTexto, string>,
} as const;

/** Ayudas bajo el enunciado de las preguntas de texto que la tienen. */
export const AYUDAS_TEXTO: Readonly<Partial<Record<CampoTexto, string>>> = {
  proximo:
    "Lo que tengo previsto: gimnásticos bajo fatiga, cargas más pesadas en halterofilia y más intensidad en los WODs.",
};

export const NOMBRES_NIVEL = {
  nada: "Nada",
  poco: "Poco",
  bastante: "Bastante",
  mucho: "Mucho",
} as const satisfies Record<Nivel, string>;

export const ETIQUETAS = {
  obligatoria: "Obligatoria",
  obligatorio: "Obligatorio",
  opcional: "Opcional",
  tuRespuesta: "Tu respuesta",
  caracteres: "caracteres",
  enviar: "Enviar respuesta",
  enviando: "Enviando…",
  reintentar: "Reintentar",
  volverWeb: "Volver a la web",
  campoTrampa: "No rellenes este campo",
} as const;

export const MENSAJES = {
  faltaValoracion: "Elige una valoración del 1 al 5 antes de enviar.",
  objetivosNoValidos: "Revisa las respuestas sobre los objetivos.",
  faltaObjetivo: "Te falta responder a este objetivo.",
  textoNoValido: "Revisa este texto: es demasiado largo.",
  demasiadoLargo: "Tus respuestas son demasiado largas en total. Acorta alguna y vuelve a intentarlo.",
  limite: "Ahora mismo hay muchas respuestas a la vez. Inténtalo de nuevo en un minuto; lo que has escrito sigue aquí.",
  red: "No hemos podido enviar tu respuesta. Revisa tu conexión y vuelve a intentarlo; lo que has escrito sigue aquí.",
  generico: "No hemos podido enviar tu respuesta. Vuelve a intentarlo; si sigue fallando, dímelo. Lo que has escrito sigue aquí.",
  enviandoEstado: "Enviando tu respuesta…",
} as const;

export const ESTADOS = {
  gracias: {
    titulo: "¡Gracias por tu respuesta!",
    texto: "Se ha guardado de forma anónima. La veré mezclada con las demás, sin fecha.",
  },
  yaRespondido: {
    titulo: "Ya has respondido, ¡gracias!",
    texto: "Tu respuesta de este trimestre ya está guardada.",
    otraVez: "¿Otra persona usa este dispositivo? Responder otra vez",
  },
  cerrado: {
    titulo: "El cuestionario está cerrado",
    texto: "Ya no se admiten respuestas para este trimestre. ¡Gracias por tu interés!",
  },
} as const;
