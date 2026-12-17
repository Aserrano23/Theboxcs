// GET /api/cuestionario-panel: resumen de las respuestas del cuestionario para Pablo.
// Anonimato por diseno: nunca devuelve una respuesta entera. Las cifras van agregadas y
// cada lista de textos se baraja por separado, asi que la salida no permite unir las
// contestaciones de una misma persona. Sin claves, fechas ni nombre del almacen.
// Protegida con Authorization: Bearer <CUESTIONARIO_PANEL_KEY>. Nunca se registran
// el codigo, la cabecera Authorization ni el contenido de las respuestas.
import type { Config, Context } from "@netlify/functions";
import {
  OBJETIVOS,
  VALORACION_MAX,
  VALORACION_MIN,
  esObjetivoOpcional,
  nombreAlmacen,
} from "../../src/cuestionario/compartido";
import type { CampoTexto, RespuestaCuestionario } from "../../src/cuestionario/compartido";
import type { ResumenObjetivo, ResumenPanel } from "../../src/cuestionario/panel/contrato";
import { comprobarAcceso } from "../lib/acceso";
import { barajar, leerRespuestas } from "../lib/almacen-cuestionario";

/** Longitud minima de CUESTIONARIO_PANEL_KEY. Por debajo, nadie queda autorizado. */
const MIN_CARACTERES_CODIGO = 12;

type CodigoError = "metodo_no_permitido" | "configuracion" | "no_autorizado" | "error_interno";

interface RespuestaError {
  ok: false;
  error: CodigoError;
}

type CuerpoRespuesta = RespuestaError | ResumenPanel;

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

/** Textos no vacios de un campo, barajados con node:crypto independientemente de los demas. */
function textosSueltos(respuestas: readonly RespuestaCuestionario[], campo: CampoTexto): string[] {
  const lista = respuestas.map((r) => r[campo]).filter((texto) => texto.trim() !== "");
  barajar(lista);
  return lista;
}

/** Solo cifras agregadas y textos sueltos: ninguna respuesta sale entera. */
function resumir(respuestas: readonly RespuestaCuestionario[]): ResumenPanel {
  const reparto: Record<string, number> = {};
  for (let n = VALORACION_MIN; n <= VALORACION_MAX; n += 1) reparto[String(n)] = 0;
  let suma = 0;
  for (const { valoracion } of respuestas) {
    suma += valoracion;
    const clave = String(valoracion);
    reparto[clave] = (reparto[clave] ?? 0) + 1;
  }
  // Sin redondear: la pagina muestra un decimal y asi no se redondea dos veces.
  const media = respuestas.length > 0 ? suma / respuestas.length : null;

  // En el orden de OBJETIVOS. Las claves guardadas que ya no estan en la lista no se cuentan.
  const objetivos: ResumenObjetivo[] = OBJETIVOS.map((texto) => {
    const fila: ResumenObjetivo = {
      texto,
      opcional: esObjetivoOpcional(texto),
      nada: 0,
      poco: 0,
      bastante: 0,
      mucho: 0,
      sinResponder: 0,
    };
    for (const { objetivos: elegidos } of respuestas) {
      const nivel = Object.hasOwn(elegidos, texto) ? elegidos[texto] : undefined;
      if (nivel === undefined) fila.sinResponder += 1;
      else fila[nivel] += 1;
    }
    return fila;
  });

  return {
    ok: true,
    total: respuestas.length,
    valoracion: { media, reparto },
    objetivos,
    textos: {
      gustado: textosSueltos(respuestas, "gustado"),
      enFalta: textosSueltos(respuestas, "enFalta"),
      proximo: textosSueltos(respuestas, "proximo"),
      otros: textosSueltos(respuestas, "otros"),
    },
  };
}

async function atender(req: Request, context: Context): Promise<Response> {
  if (req.method !== "GET") return fallo(405, "metodo_no_permitido", { Allow: "GET" });

  const acceso = comprobarAcceso(req, Netlify.env.get("CUESTIONARIO_PANEL_KEY"), MIN_CARACTERES_CODIGO);
  if (acceso === "configuracion") {
    console.error("cuestionario-panel: configuracion de acceso no valida");
    return fallo(500, "configuracion");
  }
  if (acceso === "no_autorizado") {
    return fallo(401, "no_autorizado", { "WWW-Authenticate": "Bearer" });
  }

  const { respuestas } = await leerRespuestas(nombreAlmacen(context.deploy.context));
  return responder(200, resumir(respuestas));
}

export default async (req: Request, context: Context): Promise<Response> => {
  try {
    return await atender(req, context);
  } catch (error) {
    // Solo el tipo de error: nunca el codigo, la cabecera ni el contenido.
    console.error(
      "cuestionario-panel: error no controlado",
      error instanceof Error ? error.name : typeof error,
    );
    return fallo(500, "error_interno");
  }
};

// Netlify analiza este objeto de forma estatica: los valores van como literales.
export const config: Config = {
  path: "/api/cuestionario-panel",
  rateLimit: {
    action: "rate_limit",
    windowLimit: 5,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
