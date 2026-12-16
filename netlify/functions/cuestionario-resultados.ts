// GET /api/cuestionario-resultados: devuelve todas las respuestas del cuestionario
// en orden aleatorio. Protegida con Authorization: Bearer <CUESTIONARIO_ADMIN_KEY>.
// Nunca se registran la clave, la cabecera Authorization ni el contenido de las respuestas.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import {
  CAMPOS_TEXTO,
  NIVELES,
  VALORACION_MAX,
  VALORACION_MIN,
  nombreAlmacen,
} from "../../src/cuestionario/compartido";
import type { Nivel, RespuestaCuestionario } from "../../src/cuestionario/compartido";

/** Longitud minima de CUESTIONARIO_ADMIN_KEY. Por debajo, nadie queda autorizado. */
const MIN_CARACTERES_CLAVE = 32;

/** Lecturas simultaneas maximas contra Netlify Blobs. */
const LECTURAS_SIMULTANEAS = 8;

type CodigoError = "metodo_no_permitido" | "configuracion" | "no_autorizado" | "error_interno";

interface RespuestaError {
  ok: false;
  error: CodigoError;
}

interface RespuestaResultados {
  ok: true;
  almacen: string;
  total: number;
  descartadas: number;
  respuestas: RespuestaCuestionario[];
}

type CuerpoRespuesta = RespuestaError | RespuestaResultados;

type Almacen = ReturnType<typeof getStore>;

const CLAVES_RESPUESTA: ReadonlySet<string> = new Set<string>([
  "valoracion",
  "objetivos",
  ...CAMPOS_TEXTO,
]);

function responder(
  estado: number,
  cuerpo: CuerpoRespuesta,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

function fallo(
  estado: number,
  error: CodigoError,
  extra: Record<string, string> = {},
): Response {
  return responder(estado, { ok: false, error }, extra);
}

/** Token de "Authorization: Bearer <token>", o null si falta o esta mal formada. */
function extraerBearer(cabecera: string | null): string | null {
  if (cabecera === null) return null;
  const coincidencia = /^Bearer +(\S+) *$/i.exec(cabecera);
  return coincidencia?.[1] ?? null;
}

function resumen(texto: string): Buffer {
  return createHash("sha256").update(texto, "utf8").digest();
}

/**
 * Comparacion en tiempo constante: se comparan los SHA-256 (siempre 32 bytes),
 * asi que la longitud de lo recibido no lanza excepcion ni depende del secreto.
 */
function clavesIguales(recibida: string, esperada: string): boolean {
  return timingSafeEqual(resumen(recibida), resumen(esperada));
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esNivel(valor: unknown): valor is Nivel {
  return typeof valor === "string" && (NIVELES as readonly string[]).includes(valor);
}

/**
 * Valida una entrada guardada contra RespuestaCuestionario y devuelve una copia
 * nueva con solo esos campos, o null si no cumple.
 */
function comoRespuesta(valor: unknown): RespuestaCuestionario | null {
  if (!esObjetoPlano(valor)) return null;
  const claves = Object.keys(valor);
  if (claves.length !== CLAVES_RESPUESTA.size) return null;
  for (const clave of claves) {
    if (!CLAVES_RESPUESTA.has(clave)) return null;
  }

  const valoracion = valor["valoracion"];
  if (
    typeof valoracion !== "number" ||
    !Number.isInteger(valoracion) ||
    valoracion < VALORACION_MIN ||
    valoracion > VALORACION_MAX
  ) {
    return null;
  }

  const objetivosGuardados = valor["objetivos"];
  if (!esObjetoPlano(objetivosGuardados)) return null;
  const pares: [string, Nivel][] = [];
  for (const [objetivo, nivel] of Object.entries(objetivosGuardados)) {
    if (!esNivel(nivel)) return null;
    pares.push([objetivo, nivel]);
  }

  const { gustado, enFalta, proximo, otros } = valor;
  if (
    typeof gustado !== "string" ||
    typeof enFalta !== "string" ||
    typeof proximo !== "string" ||
    typeof otros !== "string"
  ) {
    return null;
  }

  return { valoracion, objetivos: Object.fromEntries(pares), gustado, enFalta, proximo, otros };
}

async function listarClaves(almacen: Almacen): Promise<string[]> {
  const claves: string[] = [];
  for await (const pagina of almacen.list({ paginate: true })) {
    for (const blob of pagina.blobs) claves.push(blob.key);
  }
  return claves;
}

/** Lee todas las entradas como texto, con como mucho "limite" lecturas a la vez. */
async function leerTodas(
  almacen: Almacen,
  claves: readonly string[],
  limite: number,
): Promise<(string | null)[]> {
  const textos: (string | null)[] = new Array<string | null>(claves.length).fill(null);
  let siguiente = 0;
  const trabajador = async (): Promise<void> => {
    for (;;) {
      const indice = siguiente;
      siguiente += 1;
      const clave = claves[indice];
      if (clave === undefined) return;
      textos[indice] = await almacen.get(clave, { type: "text" });
    }
  };
  const trabajadores = Math.min(limite, claves.length);
  await Promise.all(Array.from({ length: trabajadores }, () => trabajador()));
  return textos;
}

/** Fisher-Yates in situ con randomInt de node:crypto (sin sesgo). */
function barajar<T>(elementos: T[]): void {
  for (let i = elementos.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const a = elementos[i];
    const b = elementos[j];
    if (a === undefined || b === undefined) continue;
    elementos[i] = b;
    elementos[j] = a;
  }
}

async function atender(req: Request, context: Context): Promise<Response> {
  if (req.method !== "GET") return fallo(405, "metodo_no_permitido", { Allow: "GET" });

  const esperada = Netlify.env.get("CUESTIONARIO_ADMIN_KEY") ?? "";
  if (esperada.length < MIN_CARACTERES_CLAVE) {
    console.error("cuestionario-resultados: configuracion de acceso no valida");
    return fallo(500, "configuracion");
  }

  // Se compara siempre, tambien con la cabecera ausente o mal formada.
  const recibida = extraerBearer(req.headers.get("authorization"));
  const coincide = clavesIguales(recibida ?? "", esperada);
  if (recibida === null || !coincide) {
    return fallo(401, "no_autorizado", { "WWW-Authenticate": "Bearer" });
  }

  const nombre = nombreAlmacen(context.deploy.context);
  const almacen = getStore({ name: nombre, consistency: "strong" });
  const claves = await listarClaves(almacen);
  const textos = await leerTodas(almacen, claves, LECTURAS_SIMULTANEAS);

  const respuestas: RespuestaCuestionario[] = [];
  let descartadas = 0;
  for (const texto of textos) {
    if (texto === null) {
      descartadas += 1;
      continue;
    }
    let datos: unknown;
    try {
      datos = JSON.parse(texto);
    } catch {
      descartadas += 1;
      continue;
    }
    const respuesta = comoRespuesta(datos);
    if (respuesta === null) {
      descartadas += 1;
      continue;
    }
    respuestas.push(respuesta);
  }

  barajar(respuestas);
  return responder(200, {
    ok: true,
    almacen: nombre,
    total: respuestas.length,
    descartadas,
    respuestas,
  });
}

export default async (req: Request, context: Context): Promise<Response> => {
  try {
    return await atender(req, context);
  } catch (error) {
    // Solo el tipo de error: nunca la clave, la cabecera ni el contenido.
    console.error(
      "cuestionario-resultados: error no controlado",
      error instanceof Error ? error.name : typeof error,
    );
    return fallo(500, "error_interno");
  }
};

// Netlify analiza este objeto de forma estatica: los valores van como literales.
export const config: Config = {
  path: "/api/cuestionario-resultados",
  rateLimit: {
    action: "rate_limit",
    windowLimit: 5,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
