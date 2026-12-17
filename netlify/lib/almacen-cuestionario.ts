// Lectura de las respuestas guardadas del cuestionario, comun a las funciones
// protegidas. Valida cada entrada contra RespuestaCuestionario y descarta el resto.
// Fuera de netlify/functions: no se despliega como funcion propia.
import { randomInt } from "node:crypto";
import { getStore } from "@netlify/blobs";
import {
  CAMPOS_TEXTO,
  VALORACION_MAX,
  VALORACION_MIN,
  esNivel,
  esObjetoPlano,
} from "../../src/cuestionario/compartido";
import type { Nivel, RespuestaCuestionario } from "../../src/cuestionario/compartido";

/** Lecturas simultaneas maximas contra Netlify Blobs. */
const LECTURAS_SIMULTANEAS = 8;

type Almacen = ReturnType<typeof getStore>;

export interface LecturaAlmacen {
  respuestas: RespuestaCuestionario[];
  descartadas: number;
}

const CLAVES_RESPUESTA: ReadonlySet<string> = new Set<string>([
  "valoracion",
  "objetivos",
  ...CAMPOS_TEXTO,
]);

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

/** Todas las respuestas validas del almacen, con lectura fuerte. Sin claves ni metadatos. */
export async function leerRespuestas(nombre: string): Promise<LecturaAlmacen> {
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
  return { respuestas, descartadas };
}

/** Fisher-Yates in situ con randomInt de node:crypto (sin sesgo). */
export function barajar<T>(elementos: T[]): void {
  for (let i = elementos.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const a = elementos[i];
    const b = elementos[j];
    if (a === undefined || b === undefined) continue;
    elementos[i] = b;
    elementos[j] = a;
  }
}
