// POST /api/cuestionario: guarda una respuesta anonima del cuestionario trimestral.
// Anonimato por diseno: se guardan solo las respuestas validadas, con clave
// aleatoria. Ni IP, ni user agent, ni fecha. El cuerpo nunca va a los logs.
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import {
  MAX_BYTES_CUERPO,
  nombreAlmacen,
  validarEntrada,
} from "../../src/cuestionario/compartido";

type CodigoError =
  | "metodo_no_permitido"
  | "origen_no_permitido"
  | "cerrado"
  | "tipo_no_soportado"
  | "cuerpo_demasiado_grande"
  | "json_invalido"
  | "datos_invalidos"
  | "rechazado"
  | "error_interno";

interface RespuestaExito {
  ok: true;
}

interface RespuestaError {
  ok: false;
  error: CodigoError;
  /** Solo en datos_invalidos: nombre del primer campo no valido. */
  campo?: string;
}

type CuerpoRespuesta = RespuestaExito | RespuestaError;

type LecturaCuerpo =
  | { ok: true; texto: string }
  | { ok: false; motivo: "demasiado_grande" | "no_utf8" };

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

/** Solo se acepta el mismo origen que la propia peticion. Sin Origin, se rechaza. */
function esMismoOrigen(req: Request): boolean {
  const origen = req.headers.get("origin");
  return origen !== null && origen === new URL(req.url).origin;
}

function esJson(req: Request): boolean {
  const tipo = req.headers.get("content-type") ?? "";
  const base = tipo.split(";", 1)[0] ?? "";
  return base.trim().toLowerCase() === "application/json";
}

/** Lee el cuerpo sin pasar de maxBytes, aunque Content-Length mienta o falte. */
async function leerCuerpoLimitado(req: Request, maxBytes: number): Promise<LecturaCuerpo> {
  const declarado = req.headers.get("content-length");
  if (declarado !== null) {
    const bytesDeclarados = Number(declarado);
    if (Number.isFinite(bytesDeclarados) && bytesDeclarados > maxBytes) {
      return { ok: false, motivo: "demasiado_grande" };
    }
  }
  if (req.body === null) return { ok: true, texto: "" };

  const lector = req.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await lector.cancel();
      return { ok: false, motivo: "demasiado_grande" };
    }
    trozos.push(value);
  }

  const bytes = new Uint8Array(total);
  let posicion = 0;
  for (const trozo of trozos) {
    bytes.set(trozo, posicion);
    posicion += trozo.byteLength;
  }
  try {
    return { ok: true, texto: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, motivo: "no_utf8" };
  }
}

async function atender(req: Request, context: Context): Promise<Response> {
  if (req.method !== "POST") return fallo(405, "metodo_no_permitido", { Allow: "POST" });
  if (!esMismoOrigen(req)) return fallo(403, "origen_no_permitido");
  if (Netlify.env.get("CUESTIONARIO_CERRADO") === "true") return fallo(403, "cerrado");
  if (!esJson(req)) return fallo(415, "tipo_no_soportado");

  const lectura = await leerCuerpoLimitado(req, MAX_BYTES_CUERPO);
  if (!lectura.ok) {
    return lectura.motivo === "demasiado_grande"
      ? fallo(413, "cuerpo_demasiado_grande")
      : fallo(400, "json_invalido");
  }

  let datos: unknown;
  try {
    datos = JSON.parse(lectura.texto);
  } catch {
    return fallo(400, "json_invalido");
  }

  const validacion = validarEntrada(datos);
  if (!validacion.ok) {
    if (validacion.motivo === "trampa") return fallo(400, "rechazado");
    return responder(400, { ok: false, error: "datos_invalidos", campo: validacion.campo });
  }

  const almacen = getStore(nombreAlmacen(context.deploy.context));
  const { modified } = await almacen.setJSON(crypto.randomUUID(), validacion.respuesta, {
    onlyIfNew: true,
  });
  if (!modified) {
    console.error("cuestionario: la clave ya existia; respuesta no guardada");
    return fallo(500, "error_interno");
  }
  return responder(201, { ok: true });
}

export default async (req: Request, context: Context): Promise<Response> => {
  try {
    return await atender(req, context);
  } catch (error) {
    // Solo el tipo de error: nunca el mensaje ni el cuerpo de la peticion.
    console.error(
      "cuestionario: error no controlado",
      error instanceof Error ? error.name : typeof error,
    );
    return fallo(500, "error_interno");
  }
};

// Netlify analiza este objeto de forma estatica: los valores van como literales.
export const config: Config = {
  path: "/api/cuestionario",
  rateLimit: {
    action: "rate_limit",
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
