// Contrato de GET /api/cuestionario-panel. La funcion usa los tipos y la pagina del
// panel los tipos y la lectura. Puro: sin DOM ni APIs de Node.
import {
  CAMPOS_TEXTO,
  NIVELES,
  VALORACION_MAX,
  VALORACION_MIN,
  esObjetoPlano,
} from "../compartido";
import type { CampoTexto, Nivel } from "../compartido";

export interface ResumenObjetivo extends Record<Nivel, number> {
  texto: string;
  opcional: boolean;
  sinResponder: number;
}

export interface ResumenValoracion {
  /** null cuando aun no hay respuestas. */
  media: number | null;
  /** Claves "1" a "5": cuantas respuestas eligieron cada valor. */
  reparto: Record<string, number>;
}

export interface ResumenPanel {
  ok: true;
  total: number;
  valoracion: ResumenValoracion;
  objetivos: ResumenObjetivo[];
  textos: Record<CampoTexto, string[]>;
}

function esConteo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0;
}

function leerValoracion(valor: unknown): ResumenValoracion | null {
  if (!esObjetoPlano(valor)) return null;
  const media = valor["media"];
  if (media !== null && (typeof media !== "number" || !Number.isFinite(media))) return null;
  const repartoEntrada = valor["reparto"];
  if (!esObjetoPlano(repartoEntrada)) return null;
  const reparto: Record<string, number> = {};
  for (let n = VALORACION_MIN; n <= VALORACION_MAX; n += 1) {
    const cuenta = repartoEntrada[String(n)];
    if (!esConteo(cuenta)) return null;
    reparto[String(n)] = cuenta;
  }
  return { media, reparto };
}

function leerObjetivo(valor: unknown): ResumenObjetivo | null {
  if (!esObjetoPlano(valor)) return null;
  const { texto, opcional, sinResponder } = valor;
  if (typeof texto !== "string" || typeof opcional !== "boolean" || !esConteo(sinResponder)) {
    return null;
  }
  const cuentas: Partial<Record<Nivel, number>> = {};
  for (const nivel of NIVELES) {
    const cuenta = valor[nivel];
    if (!esConteo(cuenta)) return null;
    cuentas[nivel] = cuenta;
  }
  const { nada, poco, bastante, mucho } = cuentas;
  if (nada === undefined || poco === undefined || bastante === undefined || mucho === undefined) return null;
  return { texto, opcional, nada, poco, bastante, mucho, sinResponder };
}

function leerTextos(valor: unknown): Record<CampoTexto, string[]> | null {
  if (!esObjetoPlano(valor)) return null;
  const listas: Partial<Record<CampoTexto, string[]>> = {};
  for (const campo of CAMPOS_TEXTO) {
    const entrada = valor[campo];
    if (!Array.isArray(entrada)) return null;
    const lista: unknown[] = entrada;
    if (!lista.every((t): t is string => typeof t === "string")) return null;
    listas[campo] = lista;
  }
  const { gustado, enFalta, proximo, otros } = listas;
  if (gustado === undefined || enFalta === undefined || proximo === undefined || otros === undefined) {
    return null;
  }
  return { gustado, enFalta, proximo, otros };
}

/** Lee el cuerpo de una respuesta 200 del panel, o null si no tiene la forma esperada. */
export function comoResumen(valor: unknown): ResumenPanel | null {
  if (!esObjetoPlano(valor) || valor["ok"] !== true) return null;
  const total = valor["total"];
  if (!esConteo(total)) return null;
  const valoracion = leerValoracion(valor["valoracion"]);
  const textos = leerTextos(valor["textos"]);
  const objetivosEntrada = valor["objetivos"];
  if (valoracion === null || textos === null || !Array.isArray(objetivosEntrada)) return null;
  const listaObjetivos: unknown[] = objetivosEntrada;
  const objetivos: ResumenObjetivo[] = [];
  for (const entrada of listaObjetivos) {
    const objetivo = leerObjetivo(entrada);
    if (objetivo === null) return null;
    objetivos.push(objetivo);
  }
  return { ok: true, total, valoracion, objetivos, textos };
}
