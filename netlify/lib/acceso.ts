// Acceso con "Authorization: Bearer <clave>" para las funciones protegidas del cuestionario.
// Fuera de netlify/functions: Netlify no lo despliega como funcion, solo lo empaqueta
// dentro de las que lo importan. Nunca registra ni devuelve la clave.
import { createHash, timingSafeEqual } from "node:crypto";

export type ResultadoAcceso = "autorizado" | "no_autorizado" | "configuracion";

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

/**
 * Cierre por defecto: si la clave configurada falta o es mas corta que minimo,
 * nadie queda autorizado. Se compara siempre, tambien con la cabecera ausente.
 */
export function comprobarAcceso(
  req: Request,
  esperada: string | undefined,
  minimo: number,
): ResultadoAcceso {
  const clave = esperada ?? "";
  if (clave.length < minimo) return "configuracion";
  const recibida = extraerBearer(req.headers.get("authorization"));
  const coincide = clavesIguales(recibida ?? "", clave);
  return recibida !== null && coincide ? "autorizado" : "no_autorizado";
}
