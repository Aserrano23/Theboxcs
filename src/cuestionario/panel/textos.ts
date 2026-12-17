// Textos visibles del panel de resultados. Los extremos de la valoracion y los nombres
// de los niveles salen de ../textos.ts y los objetivos de ../compartido.ts. Los titulos
// de seccion son propios del panel: los enunciados se dirigen al atleta, no a Pablo.
import type { CampoTexto } from "../compartido";

export const PANEL = {
  titulo: "Resultados del cuestionario",
  secciones: {
    valoracion: "Nota de los entrenamientos",
    objetivos: "Mejora en cada objetivo",
    textos: {
      gustado: "Lo que más ha gustado",
      enFalta: "Lo que se ha echado en falta",
      proximo: "Lo que quieren trabajar más",
      otros: "Otros comentarios",
    } satisfies Record<CampoTexto, string>,
  },
  acceso: {
    texto: "Escribe el código de acceso para ver las respuestas.",
    etiquetaCodigo: "Código de acceso",
    mostrar: "Mostrar",
    mostrarNombre: "Mostrar el código",
    recordar: "Recordar en este dispositivo",
    entrar: "Entrar",
    entrando: "Entrando…",
  },
  mensajes: {
    faltaCodigo: "Escribe el código de acceso.",
    caracteres: "El código solo puede tener letras sin tilde, números y guiones, sin espacios.",
    codigoIncorrecto: "El código no es correcto. Revísalo y vuelve a intentarlo.",
    codigoYaNoValido: "El código guardado ya no es válido. Escríbelo de nuevo.",
    limite: "Demasiados intentos seguidos. Inténtalo de nuevo en un minuto.",
    sinConfigurar: "El panel todavía no está configurado. Avisa a quien gestiona la web.",
    red: "No hemos podido cargar los resultados. Revisa tu conexión y vuelve a intentarlo.",
    cargando: "Cargando resultados…",
    actualizados: "Resultados actualizados.",
  },
  resultados: {
    respuestas: (total: number): string => (total === 1 ? "1 respuesta" : total + " respuestas"),
    consultado: (hora: string): string => "Consultado a las " + hora,
    actualizar: "Actualizar",
    actualizando: "Actualizando…",
    salir: "Salir",
    media: "Media",
    deMaximo: (maximo: number): string => "de " + maximo,
    sinDatos: "sin datos",
    cifra: (cantidad: number, porcentaje: number): string => cantidad + " (" + porcentaje + " %)",
    sinResponder: "Sin responder",
    respondieron: (respuestas: number, total: number): string => "Respondieron " + respuestas + " de " + total,
    nadieHaRespondido: "Nadie ha respondido todavía a este objetivo.",
    textosTitulo: "Respuestas escritas",
    avisoTextos: "Los textos salen mezclados y no se pueden relacionar entre preguntas.",
    sinTextos: "Nadie ha escrito nada en esta pregunta.",
    vacio: "Todavía no hay respuestas.",
    vacioDetalle: "Cuando alguien responda, lo verás aquí al pulsar «Actualizar».",
  },
} as const;
