// Piezas de interfaz comunes a las paginas del cuestionario y del panel: clases de la
// web y creacion de nodos. Solo textContent y setAttribute; nunca se inserta HTML.

// Clases de la web (botones rounded-xl font-semibold, emerald-700/800, zinc).
export const CLASE_TARJETA = "p-6 bg-white shadow-sm rounded-3xl md:p-8 ring-1 ring-zinc-200";
export const CLASE_TITULO =
  "text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl focus:outline-none";
export const CLASE_BOTON_PRIMARIO =
  "inline-flex items-center justify-center w-full px-6 py-3 text-base font-semibold text-white shadow cursor-pointer min-h-12 sm:w-auto rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2";
export const CLASE_BOTON_SECUNDARIO =
  "inline-flex items-center justify-center px-6 py-3 text-base font-semibold min-h-12 rounded-xl text-emerald-800 ring-1 ring-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";
export const CLASE_ENLACE =
  "inline-flex items-center rounded min-h-11 font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";
export const CLASE_OPCION =
  "flex items-center justify-center w-full px-2 font-semibold cursor-pointer select-none min-h-12 rounded-xl ring-1 ring-zinc-300 text-zinc-800 hover:bg-emerald-50 peer-checked:bg-emerald-700 peer-checked:text-white peer-checked:ring-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700 peer-focus-visible:ring-offset-2";
export const CLASE_LEYENDA = "text-lg font-semibold text-zinc-900";
export const CLASE_ERROR_CAMPO = "mt-2 text-sm font-semibold text-red-700";

interface OpcionesElemento {
  clase?: string;
  texto?: string;
  atributos?: Record<string, string>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  opciones: OpcionesElemento = {},
  hijos: Node[] = [],
): HTMLElementTagNameMap[K] {
  const nodo = document.createElement(etiqueta);
  if (opciones.clase !== undefined) nodo.className = opciones.clase;
  if (opciones.texto !== undefined) nodo.textContent = opciones.texto;
  for (const [nombre, valor] of Object.entries(opciones.atributos ?? {})) {
    nodo.setAttribute(nombre, valor);
  }
  nodo.append(...hijos);
  return nodo;
}

/** El espacio va en el texto, no en un margen: sin sangria al saltar de linea y presente en el nombre accesible. */
export function etiquetaOpcionalidad(texto: string): HTMLSpanElement {
  return el("span", { clase: "text-sm font-normal text-zinc-600", texto: ` (${texto})` });
}

/**
 * Cambio de pantalla: vuelve al principio para que el titulo quede entero por debajo
 * de la cabecera fija, venga de donde venga el desplazamiento, y lo enfoca sin
 * que el navegador vuelva a desplazar.
 */
export function enfocarTitulo(encabezado: HTMLElement): void {
  window.scrollTo(0, 0);
  encabezado.focus({ preventScroll: true });
}

/**
 * Tras una peticion fallida: al desactivarse durante la espera, el boton pierde el foco
 * y este cae en body. Solo en ese caso vuelve al boton; si la persona ya lo habia
 * movido a otro sitio, no se toca. Va antes de mostrar el aviso, que es role="alert".
 */
export function recuperarFoco(control: HTMLElement): void {
  const activo = document.activeElement;
  if (activo === null || activo === document.body) control.focus();
}
