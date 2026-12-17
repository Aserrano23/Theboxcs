// GET /api/cuestionario-resultados: devuelve todas las respuestas del cuestionario
// en orden aleatorio. Protegida con Authorization: Bearer <CUESTIONARIO_ADMIN_KEY>.
// Nunca se registran la clave, la cabecera Authorization ni el contenido de las respuestas.
import type { Config, Context } from "@netlify/functions";
import { nombreAlmacen } from "../../src/cuestionario/compartido";
import type { RespuestaCuestionario } from "../../src/cuestionario/compartido";
import { comprobarAcceso } from "../lib/acceso";
import { barajar, leerRespuestas } from "../lib/almacen-cuestionario";

/** Longitud minima de CUESTIONARIO_ADMIN_KEY. Por debajo, nadie queda autorizado. */
const MIN_CARACTERES_CLAVE = 32;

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

async function atender(req: Request, context: Context): Promise<Response> {
  if (req.method !== "GET") return fallo(405, "metodo_no_permitido", { Allow: "GET" });

  const acceso = comprobarAcceso(req, Netlify.env.get("CUESTIONARIO_ADMIN_KEY"), MIN_CARACTERES_CLAVE);
  if (acceso === "configuracion") {
    console.error("cuestionario-resultados: configuracion de acceso no valida");
    return fallo(500, "configuracion");
  }
  if (acceso === "no_autorizado") {
    return fallo(401, "no_autorizado", { "WWW-Authenticate": "Bearer" });
  }

  const nombre = nombreAlmacen(context.deploy.context);
  const { respuestas, descartadas } = await leerRespuestas(nombre);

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
