// Cuestionario trimestral: configuracion y validacion compartidas.
// Lo importan la funcion netlify/functions/cuestionario.ts y, en el bloque C,
// la pagina. Debe seguir siendo puro: sin DOM, sin APIs de Node y sin dependencias.

interface DefinicionObjetivo {
  /** Texto literal aprobado: es la clave con la que se guarda la respuesta. */
  readonly texto: string;
  /** true: se puede dejar sin responder. false: obligatorio. */
  readonly opcional: boolean;
}

/** Objetivos del trimestre 2026 T4. Unico sitio donde se decide cuales son opcionales. */
const DEFINICION_OBJETIVOS: readonly DefinicionObjetivo[] = [
  {
    texto:
      "Trabajar las posiciones de halterofilia sin fatiga: RMs o, al menos, la sensación de mover los pesos anteriores",
    opcional: true,
  },
  { texto: "Eficiencia en el CTB o butterfly (los que estabais empezando)", opcional: false },
  { texto: "Tiradas largas de TTB", opcional: false },
  { texto: "Mejorar el 5RM en básicos", opcional: false },
  { texto: "Tiradas largas de carrera en zona 2/3", opcional: false },
];

/** Textos de los objetivos, en orden. */
export const OBJETIVOS: readonly string[] = DEFINICION_OBJETIVOS.map((d) => d.texto);

const OBJETIVOS_OPCIONALES: ReadonlySet<string> = new Set<string>(
  DEFINICION_OBJETIVOS.filter((d) => d.opcional).map((d) => d.texto),
);

export function esObjetivoOpcional(objetivo: string): boolean {
  return OBJETIVOS_OPCIONALES.has(objetivo);
}

/** De menos a mas. Las respuestas guardadas con los tres niveles antiguos siguen siendo validas. */
export const NIVELES = ["nada", "poco", "bastante", "mucho"] as const;
export type Nivel = (typeof NIVELES)[number];

export const VALORACION_MIN = 1;
export const VALORACION_MAX = 5;

/** Maximo por texto, en unidades UTF-16: lo mismo que cuenta maxlength en HTML. */
export const MAX_CARACTERES_TEXTO = 1000;

/** Maximo del cuerpo de la peticion, en bytes (10 KB). */
export const MAX_BYTES_CUERPO = 10 * 1024;

/** Nombre del campo trampa, oculto en la pagina. */
export const CAMPO_TRAMPA = "web";

export const CAMPOS_TEXTO = ["gustado", "enFalta", "proximo", "otros"] as const;
export type CampoTexto = (typeof CAMPOS_TEXTO)[number];

/** Almacen de Netlify Blobs con las respuestas reales de este trimestre. */
export const ALMACEN_PRODUCCION = "cuestionario-2026-t4";
/** Almacen para cualquier contexto distinto de produccion (previews, ramas, netlify dev). */
export const ALMACEN_PRUEBAS = "cuestionario-pruebas";

export function nombreAlmacen(contextoDeploy: string): string {
  return contextoDeploy === "production" ? ALMACEN_PRODUCCION : ALMACEN_PRUEBAS;
}

/** Lo unico que se guarda: las respuestas. */
export interface RespuestaCuestionario {
  valoracion: number;
  objetivos: Record<string, Nivel>;
  gustado: string;
  enFalta: string;
  proximo: string;
  otros: string;
}

export type ResultadoValidacion =
  | { ok: true; respuesta: RespuestaCuestionario }
  | { ok: false; motivo: "trampa" }
  | {
      ok: false;
      motivo: "invalido";
      campo: string;
      /** Solo cuando falta un objetivo obligatorio: el primero que falta, en el orden de OBJETIVOS. */
      objetivoQueFalta?: string;
    };

const CLAVES_PERMITIDAS: ReadonlySet<string> = new Set<string>([
  "valoracion",
  "objetivos",
  ...CAMPOS_TEXTO,
  CAMPO_TRAMPA,
]);

export function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export function esNivel(valor: unknown): valor is Nivel {
  return typeof valor === "string" && (NIVELES as readonly string[]).includes(valor);
}

function invalido(campo: string): ResultadoValidacion {
  return { ok: false, motivo: "invalido", campo };
}

function faltaObjetivo(objetivo: string): ResultadoValidacion {
  return { ok: false, motivo: "invalido", campo: "objetivos", objetivoQueFalta: objetivo };
}

/** Texto opcional: ausente equivale a "". Devuelve null si no es valido. */
function leerTexto(entrada: Record<string, unknown>, campo: CampoTexto): string | null {
  if (!Object.hasOwn(entrada, campo)) return "";
  const valor = entrada[campo];
  if (typeof valor !== "string") return null;
  const recortado = valor.trim();
  return recortado.length <= MAX_CARACTERES_TEXTO ? recortado : null;
}

export function validarEntrada(entrada: unknown): ResultadoValidacion {
  if (!esObjetoPlano(entrada)) return invalido("cuerpo");

  // Claves desconocidas: se rechaza el envio entero.
  for (const clave of Object.keys(entrada)) {
    if (!CLAVES_PERMITIDAS.has(clave)) return invalido("cuerpo");
  }

  // Campo trampa: ausente o vacio. Relleno, se rechaza.
  if (Object.hasOwn(entrada, CAMPO_TRAMPA)) {
    const trampa = entrada[CAMPO_TRAMPA];
    if (typeof trampa !== "string") return invalido(CAMPO_TRAMPA);
    if (trampa.trim() !== "") return { ok: false, motivo: "trampa" };
  }

  // Valoracion: obligatoria, entero de 1 a 5, tipo number.
  const valoracion = entrada["valoracion"];
  if (
    typeof valoracion !== "number" ||
    !Number.isInteger(valoracion) ||
    valoracion < VALORACION_MIN ||
    valoracion > VALORACION_MAX
  ) {
    return invalido("valoracion");
  }

  // Objetivos: solo claves de OBJETIVOS y valores de NIVELES. Los obligatorios deben venir
  // todos; los opcionales pueden faltar. Sin la clave "objetivos" equivale a {}.
  const pares: [string, Nivel][] = [];
  const objetivosEntrada = Object.hasOwn(entrada, "objetivos") ? entrada["objetivos"] : {};
  if (!esObjetoPlano(objetivosEntrada)) return invalido("objetivos");
  for (const clave of Object.keys(objetivosEntrada)) {
    if (!OBJETIVOS.includes(clave)) return invalido("objetivos");
  }
  // Se recorre OBJETIVOS para guardar siempre en el mismo orden y senalar el primero que falte.
  for (const objetivo of OBJETIVOS) {
    if (!Object.hasOwn(objetivosEntrada, objetivo)) {
      if (esObjetivoOpcional(objetivo)) continue;
      return faltaObjetivo(objetivo);
    }
    const nivel = objetivosEntrada[objetivo];
    if (!esNivel(nivel)) return invalido("objetivos");
    pares.push([objetivo, nivel]);
  }

  const gustado = leerTexto(entrada, "gustado");
  if (gustado === null) return invalido("gustado");
  const enFalta = leerTexto(entrada, "enFalta");
  if (enFalta === null) return invalido("enFalta");
  const proximo = leerTexto(entrada, "proximo");
  if (proximo === null) return invalido("proximo");
  const otros = leerTexto(entrada, "otros");
  if (otros === null) return invalido("otros");

  return {
    ok: true,
    respuesta: {
      valoracion,
      // fromEntries crea propiedades propias: sin riesgo con claves como "__proto__".
      objetivos: Object.fromEntries(pares),
      gustado,
      enFalta,
      proximo,
      otros,
    },
  };
}
