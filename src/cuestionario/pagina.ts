// Pagina del cuestionario trimestral. Segunda entrada de Vite, sin React ni router.
// Cero peticiones a terceros: la fuente se sirve desde el propio sitio, sin
// analitica ni banner de cookies. Lo escrito vive solo en memoria.
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/montserrat/latin-800.css";
import "./pagina.css";
import {
  ALMACEN_PRODUCCION,
  CAMPO_TRAMPA,
  CAMPOS_TEXTO,
  MAX_BYTES_CUERPO,
  MAX_CARACTERES_TEXTO,
  NIVELES,
  OBJETIVOS,
  VALORACION_MAX,
  VALORACION_MIN,
  esObjetivoOpcional,
  validarEntrada,
} from "./compartido";
import type { CampoTexto } from "./compartido";
import { CABECERA, ESTADOS, ETIQUETAS, MENSAJES, NOMBRES_NIVEL, PREGUNTAS } from "./textos";

const RUTA_ENVIO = "/api/cuestionario";
/** Ligada al trimestre: al cambiar ALMACEN_PRODUCCION, la marca anterior deja de contar. */
const CLAVE_RESPONDIDO = `cuestionario:${ALMACEN_PRODUCCION}:respondido`;
const TIEMPO_MAXIMO_ENVIO_MS = 20_000;

// Clases de la web (botones rounded-xl font-semibold, emerald-700/800, zinc).
const CLASE_TARJETA = "p-6 bg-white shadow-sm rounded-3xl md:p-8 ring-1 ring-zinc-200";
const CLASE_TITULO =
  "text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl focus:outline-none";
const CLASE_BOTON_PRIMARIO =
  "inline-flex items-center justify-center w-full px-6 py-3 text-base font-semibold text-white shadow cursor-pointer min-h-12 sm:w-auto rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2";
const CLASE_BOTON_SECUNDARIO =
  "inline-flex items-center justify-center px-6 py-3 text-base font-semibold min-h-12 rounded-xl text-emerald-800 ring-1 ring-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";
const CLASE_ENLACE =
  "inline-flex items-center rounded min-h-11 font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700";
const CLASE_OPCION =
  "flex items-center justify-center w-full px-2 font-semibold cursor-pointer select-none min-h-12 rounded-xl ring-1 ring-zinc-300 text-zinc-800 hover:bg-emerald-50 peer-checked:bg-emerald-700 peer-checked:text-white peer-checked:ring-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700 peer-focus-visible:ring-offset-2";
const CLASE_LEYENDA = "text-lg font-semibold text-zinc-900";
const CLASE_ERROR_CAMPO = "mt-2 text-sm font-semibold text-red-700";

// --- DOM: solo textContent y setAttribute; nunca se inserta HTML ---

interface OpcionesElemento {
  clase?: string;
  texto?: string;
  atributos?: Record<string, string>;
}

function el<K extends keyof HTMLElementTagNameMap>(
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
function etiquetaOpcionalidad(texto: string): HTMLSpanElement {
  return el("span", { clase: "text-sm font-normal text-zinc-600", texto: ` (${texto})` });
}

// --- localStorage: siempre en try/catch; si falla, el envio funciona igual ---

function constaRespondido(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_RESPONDIDO) === "1";
  } catch {
    return false;
  }
}

function marcarRespondido(): void {
  try {
    window.localStorage.setItem(CLAVE_RESPONDIDO, "1");
  } catch {
    // Sin almacenamiento disponible: la respuesta ya se ha guardado igualmente.
  }
}

// --- Envio ---

type ResultadoEnvio = "ok" | "limite" | "cerrado" | "reintentable" | "otro";

async function leerJson(respuesta: Response): Promise<unknown> {
  try {
    return await respuesta.json();
  } catch {
    return null;
  }
}

function campoDe(cuerpo: unknown, campo: "ok" | "error"): unknown {
  if (typeof cuerpo !== "object" || cuerpo === null || !(campo in cuerpo)) return undefined;
  return (cuerpo as Record<string, unknown>)[campo];
}

/** Nunca lanza: traduce el resultado a un estado de la pagina. Se fia del codigo HTTP. */
async function enviarAlServidor(json: string): Promise<ResultadoEnvio> {
  const control = new AbortController();
  const temporizador = window.setTimeout(() => control.abort(), TIEMPO_MAXIMO_ENVIO_MS);
  try {
    const respuesta = await fetch(RUTA_ENVIO, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      cache: "no-store",
      credentials: "same-origin",
      signal: control.signal,
    });
    if (respuesta.status === 201) {
      // Exito solo si ademas el cuerpo es el nuestro: evita dar por bueno un 2xx ajeno.
      return campoDe(await leerJson(respuesta), "ok") === true ? "ok" : "otro";
    }
    if (respuesta.status === 429) return "limite";
    if (respuesta.status === 403) {
      return campoDe(await leerJson(respuesta), "error") === "cerrado" ? "cerrado" : "otro";
    }
    if (respuesta.status >= 500) return "reintentable";
    return "otro";
  } catch {
    // Red caida, tiempo agotado o respuesta cortada.
    return "reintentable";
  } finally {
    window.clearTimeout(temporizador);
  }
}

// --- Estados de la pagina ---

/**
 * Cambio de pantalla: vuelve al principio para que el titulo quede entero por debajo
 * de la cabecera fija, venga de donde venga el desplazamiento, y lo enfoca sin
 * que el navegador vuelva a desplazar.
 */
function enfocarTitulo(encabezado: HTMLElement): void {
  window.scrollTo(0, 0);
  encabezado.focus({ preventScroll: true });
}

function panelEstado(
  raiz: HTMLElement,
  titulo: string,
  texto: string,
  extra: Node[],
  enfocar: boolean,
): void {
  const encabezado = el("h1", { clase: CLASE_TITULO, texto: titulo, atributos: { tabindex: "-1" } });
  raiz.replaceChildren(
    el("section", { clase: CLASE_TARJETA }, [
      encabezado,
      el("p", { clase: "mt-4 leading-relaxed text-zinc-700", texto }),
      ...extra,
    ]),
  );
  if (enfocar) enfocarTitulo(encabezado);
}

function mostrarGracias(raiz: HTMLElement): void {
  const volver = el("a", {
    clase: CLASE_BOTON_SECUNDARIO,
    texto: ETIQUETAS.volverWeb,
    atributos: { href: "/" },
  });
  panelEstado(raiz, ESTADOS.gracias.titulo, ESTADOS.gracias.texto, [el("div", { clase: "mt-6" }, [volver])], true);
}

function mostrarCerrado(raiz: HTMLElement, enfocar: boolean): void {
  panelEstado(raiz, ESTADOS.cerrado.titulo, ESTADOS.cerrado.texto, [], enfocar);
}

function mostrarYaRespondido(raiz: HTMLElement, enfocar: boolean): void {
  const otraVez = el("button", {
    clase: `${CLASE_ENLACE} mt-6 text-sm text-left`,
    texto: ESTADOS.yaRespondido.otraVez,
    atributos: { type: "button" },
  });
  otraVez.addEventListener("click", () => mostrarFormulario(raiz, true));
  panelEstado(raiz, ESTADOS.yaRespondido.titulo, ESTADOS.yaRespondido.texto, [otraVez], enfocar);
}

// --- Formulario ---

interface GrupoObjetivo {
  objetivo: string;
  radios: HTMLInputElement[];
  error: HTMLParagraphElement;
}

interface CampoTextoUi {
  area: HTMLTextAreaElement;
  error: HTMLParagraphElement;
}

function esCampoTexto(campo: string): campo is CampoTexto {
  return (CAMPOS_TEXTO as readonly string[]).includes(campo);
}

function mostrarFormulario(raiz: HTMLElement, enfocar: boolean): void {
  let enviando = false;

  const avisos = el("div", { clase: "empty:hidden", atributos: { role: "alert" } });
  const estado = el("p", { clase: "sr-only", atributos: { role: "status" } });

  // 1. Valoracion (obligatoria)
  const errorValoracion = el("p", {
    clase: CLASE_ERROR_CAMPO,
    atributos: { id: "error-valoracion", hidden: "" },
  });
  const radiosValoracion: HTMLInputElement[] = [];
  const opcionesValoracion = el("div", { clase: "grid grid-cols-5 gap-2 mt-4 sm:gap-3" });
  for (let valor = VALORACION_MIN; valor <= VALORACION_MAX; valor += 1) {
    const id = `valoracion-${valor}`;
    // Los extremos llevan su nombre en aria-label: "1, Muy mejorable" sin espacio antes de la coma.
    const extremo =
      valor === VALORACION_MIN
        ? PREGUNTAS.valoracion.extremoMinimo
        : valor === VALORACION_MAX
          ? PREGUNTAS.valoracion.extremoMaximo
          : null;
    const radio = el("input", {
      clase: "peer sr-only",
      atributos: {
        type: "radio",
        name: "valoracion",
        id,
        value: String(valor),
        required: "",
        "aria-describedby": "error-valoracion",
      },
    });
    if (extremo !== null) radio.setAttribute("aria-label", `${valor}, ${extremo}`);
    radio.addEventListener("change", () => {
      errorValoracion.hidden = true;
      for (const r of radiosValoracion) r.removeAttribute("aria-invalid");
    });
    const etiqueta = el("label", { clase: `${CLASE_OPCION} text-lg`, texto: String(valor), atributos: { for: id } });
    radiosValoracion.push(radio);
    opcionesValoracion.append(el("div", { clase: "relative" }, [radio, etiqueta]));
  }
  const extremos = el("div", {
    clase: "flex justify-between gap-4 mt-2 text-sm text-zinc-600",
    atributos: { "aria-hidden": "true" },
  }, [
    el("span", { texto: `${VALORACION_MIN} · ${PREGUNTAS.valoracion.extremoMinimo}` }),
    el("span", { clase: "text-right", texto: `${VALORACION_MAX} · ${PREGUNTAS.valoracion.extremoMaximo}` }),
  ]);
  const preguntaValoracion = el("fieldset", { clase: "min-w-0" }, [
    el("legend", { clase: CLASE_LEYENDA }, [
      document.createTextNode(PREGUNTAS.valoracion.enunciado),
      etiquetaOpcionalidad(ETIQUETAS.obligatoria),
    ]),
    opcionesValoracion,
    extremos,
    errorValoracion,
  ]);

  // 2. Objetivos (solo si la lista tiene elementos)
  const gruposObjetivo: GrupoObjetivo[] = [];
  const preguntas: HTMLElement[] = [preguntaValoracion];
  if (OBJETIVOS.length > 0) {
    const subgrupos: HTMLElement[] = [];
    OBJETIVOS.forEach((objetivo, indice) => {
      const opcional = esObjetivoOpcional(objetivo);
      const idError = `error-objetivo-${indice}`;
      const error = el("p", { clase: CLASE_ERROR_CAMPO, atributos: { id: idError, hidden: "" } });
      const radios: HTMLInputElement[] = [];
      const opciones = el("div", { clase: "grid grid-cols-3 gap-2 mt-3 sm:gap-3" });
      for (const nivel of NIVELES) {
        const id = `objetivo-${indice}-${nivel}`;
        const radio = el("input", {
          clase: "peer sr-only",
          atributos: { type: "radio", name: `objetivo-${indice}`, id, value: nivel, "aria-describedby": idError },
        });
        if (!opcional) radio.setAttribute("required", "");
        radio.addEventListener("change", () => {
          error.hidden = true;
          for (const r of radios) r.removeAttribute("aria-invalid");
        });
        radios.push(radio);
        opciones.append(
          el("div", { clase: "relative" }, [
            radio,
            el("label", { clase: `${CLASE_OPCION} text-base`, texto: NOMBRES_NIVEL[nivel], atributos: { for: id } }),
          ]),
        );
      }
      // "Quitar respuesta" solo en los opcionales: un obligatorio no se puede dejar vacio.
      const controles: Node[] = [];
      if (opcional) {
        const quitar = el("button", {
          clase: `${CLASE_ENLACE} mt-1 text-sm`,
          texto: PREGUNTAS.objetivos.quitar,
          atributos: { type: "button", "aria-label": `${PREGUNTAS.objetivos.quitar}: ${objetivo}` },
        });
        quitar.addEventListener("click", () => {
          for (const r of radios) r.checked = false;
        });
        controles.push(quitar);
      }
      gruposObjetivo.push({ objetivo, radios, error });
      // El separador va en un contenedor: en el propio fieldset, el borde se partiria por la leyenda.
      subgrupos.push(
        el("div", { clase: "pt-4 mt-4 border-t border-zinc-200" }, [
          el("fieldset", { clase: "min-w-0" }, [
            el("legend", { clase: "font-semibold text-zinc-800" }, [
              document.createTextNode(objetivo),
              etiquetaOpcionalidad(opcional ? ETIQUETAS.opcional : ETIQUETAS.obligatorio),
            ]),
            opciones,
            ...controles,
            error,
          ]),
        ]),
      );
    });
    preguntas.push(
      el("fieldset", { clase: "min-w-0", atributos: { "aria-describedby": "ayuda-objetivos" } }, [
        el("legend", { clase: CLASE_LEYENDA }, [
          document.createTextNode(PREGUNTAS.objetivos.enunciado),
          etiquetaOpcionalidad(ETIQUETAS.obligatoria),
        ]),
        el("p", { clase: "mt-1 text-sm text-zinc-600", texto: PREGUNTAS.objetivos.ayuda, atributos: { id: "ayuda-objetivos" } }),
        ...subgrupos,
      ]),
    );
  }

  // 3 a 6. Textos (opcionales)
  const camposTexto = new Map<CampoTexto, CampoTextoUi>();
  for (const campo of CAMPOS_TEXTO) {
    const idArea = `texto-${campo}`;
    const idContador = `contador-${campo}`;
    const idError = `error-${campo}`;
    const contador = el("p", { clase: "mt-1 text-sm text-right text-zinc-600", atributos: { id: idContador } });
    const area = el("textarea", {
      clase:
        "block w-full px-4 py-3 mt-3 text-base border-0 rounded-xl ring-1 ring-zinc-300 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-700",
      atributos: {
        id: idArea,
        rows: "4",
        maxlength: String(MAX_CARACTERES_TEXTO),
        "aria-describedby": `${idContador} ${idError}`,
      },
    });
    const actualizarContador = (): void => {
      contador.textContent = `${area.value.length} / ${MAX_CARACTERES_TEXTO} ${ETIQUETAS.caracteres}`;
    };
    actualizarContador();
    area.addEventListener("input", actualizarContador);
    const error = el("p", { clase: CLASE_ERROR_CAMPO, atributos: { id: idError, hidden: "" } });
    camposTexto.set(campo, { area, error });
    preguntas.push(
      el("fieldset", { clase: "min-w-0" }, [
        el("legend", { clase: CLASE_LEYENDA }, [
          document.createTextNode(PREGUNTAS.textos[campo]),
          etiquetaOpcionalidad(ETIQUETAS.opcional),
        ]),
        el("label", { clase: "sr-only", texto: ETIQUETAS.tuRespuesta, atributos: { for: idArea } }),
        area,
        contador,
        error,
      ]),
    );
  }

  // Campo trampa: fuera de la vista, del arbol de accesibilidad, del tabulador y del autorrelleno.
  const trampa = el("input", {
    atributos: {
      type: "text",
      id: "cq-control-h",
      tabindex: "-1",
      autocomplete: "off",
      "data-1p-ignore": "true",
      "data-lpignore": "true",
      "data-bwignore": "true",
      "data-form-type": "other",
    },
  });
  const contenedorTrampa = el("div", {
    clase: "absolute w-px h-px overflow-hidden -left-[10000px] top-auto",
    atributos: { "aria-hidden": "true", inert: "" },
  }, [el("label", { texto: ETIQUETAS.campoTrampa, atributos: { for: "cq-control-h" } }), trampa]);

  const boton = el("button", { clase: CLASE_BOTON_PRIMARIO, texto: ETIQUETAS.enviar, atributos: { type: "submit" } });
  const formulario = el("form", { clase: "relative grid gap-10 mt-8", atributos: { novalidate: "" } }, [
    ...preguntas,
    contenedorTrampa,
    el("div", { clase: "grid gap-4" }, [avisos, el("div", {}, [boton]), estado]),
  ]);

  const encabezado = el("h1", { clase: CLASE_TITULO, texto: CABECERA.titulo, atributos: { tabindex: "-1" } });
  raiz.replaceChildren(
    el("section", { clase: CLASE_TARJETA }, [
      encabezado,
      el("p", { clase: "mt-4 leading-relaxed text-zinc-700", texto: CABECERA.texto }),
      formulario,
    ]),
  );
  if (enfocar) enfocarTitulo(encabezado);

  function limpiarErrores(): void {
    avisos.replaceChildren();
    errorValoracion.hidden = true;
    for (const r of radiosValoracion) r.removeAttribute("aria-invalid");
    for (const { radios, error } of gruposObjetivo) {
      error.hidden = true;
      for (const r of radios) r.removeAttribute("aria-invalid");
    }
    for (const { area, error } of camposTexto.values()) {
      error.hidden = true;
      area.removeAttribute("aria-invalid");
    }
  }

  function mostrarAviso(mensaje: string, alReintentar: (() => void) | null): void {
    const hijos: Node[] = [el("p", { texto: mensaje })];
    if (alReintentar !== null) {
      const reintentar = el("button", {
        clase: `${CLASE_BOTON_SECUNDARIO} mt-3 bg-white`,
        texto: ETIQUETAS.reintentar,
        atributos: { type: "button" },
      });
      reintentar.addEventListener("click", alReintentar);
      hijos.push(reintentar);
    }
    avisos.replaceChildren(el("div", { clase: "p-4 text-red-800 rounded-xl bg-red-50 ring-1 ring-red-200" }, hijos));
  }

  function senalarCampo(campo: string, objetivoQueFalta: string | undefined): void {
    if (campo === "valoracion") {
      errorValoracion.textContent = MENSAJES.faltaValoracion;
      errorValoracion.hidden = false;
      for (const r of radiosValoracion) r.setAttribute("aria-invalid", "true");
      mostrarAviso(MENSAJES.faltaValoracion, null);
      radiosValoracion[0]?.focus();
      return;
    }
    const grupo = gruposObjetivo.find((g) => g.objetivo === objetivoQueFalta);
    if (campo === "objetivos" && grupo !== undefined) {
      grupo.error.textContent = MENSAJES.faltaObjetivo;
      grupo.error.hidden = false;
      for (const r of grupo.radios) r.setAttribute("aria-invalid", "true");
      mostrarAviso(MENSAJES.faltaObjetivo, null);
      grupo.radios[0]?.focus();
      return;
    }
    if (campo === "objetivos") {
      mostrarAviso(MENSAJES.objetivosNoValidos, null);
      gruposObjetivo[0]?.radios[0]?.focus();
      return;
    }
    const ui = esCampoTexto(campo) ? camposTexto.get(campo) : undefined;
    if (ui !== undefined) {
      ui.error.textContent = MENSAJES.textoNoValido;
      ui.error.hidden = false;
      ui.area.setAttribute("aria-invalid", "true");
      mostrarAviso(MENSAJES.textoNoValido, null);
      ui.area.focus();
      return;
    }
    mostrarAviso(MENSAJES.generico, null);
  }

  async function enviar(): Promise<void> {
    if (enviando) return;
    limpiarErrores();

    const entrada: Record<string, unknown> = {
      objetivos: Object.fromEntries(
        gruposObjetivo.flatMap(({ objetivo, radios }) => {
          const marcado = radios.find((r) => r.checked);
          return marcado === undefined ? [] : [[objetivo, marcado.value]];
        }),
      ),
      [CAMPO_TRAMPA]: trampa.value,
    };
    const valoracion = radiosValoracion.find((r) => r.checked);
    if (valoracion !== undefined) entrada["valoracion"] = Number(valoracion.value);
    for (const [campo, { area }] of camposTexto) entrada[campo] = area.value;

    // Las mismas reglas que el servidor, importadas del modulo compartido.
    const validacion = validarEntrada(entrada);
    if (!validacion.ok) {
      if (validacion.motivo === "trampa") {
        // Unico momento en que se vacia el campo trampa: cuando el atleta pulsa Reintentar.
        mostrarAviso(MENSAJES.generico, () => {
          trampa.value = "";
          void enviar();
        });
      } else {
        senalarCampo(validacion.campo, validacion.objetivoQueFalta);
      }
      return;
    }
    const json = JSON.stringify({ ...validacion.respuesta, [CAMPO_TRAMPA]: trampa.value });
    if (new Blob([json]).size > MAX_BYTES_CUERPO) {
      mostrarAviso(MENSAJES.demasiadoLargo, null);
      return;
    }

    enviando = true;
    boton.disabled = true;
    boton.textContent = ETIQUETAS.enviando;
    formulario.setAttribute("aria-busy", "true");
    estado.textContent = MENSAJES.enviandoEstado;
    const resultado = await enviarAlServidor(json);
    enviando = false;
    boton.disabled = false;
    boton.textContent = ETIQUETAS.enviar;
    formulario.removeAttribute("aria-busy");
    estado.textContent = "";

    switch (resultado) {
      case "ok":
        marcarRespondido();
        mostrarGracias(raiz);
        return;
      case "cerrado":
        mostrarCerrado(raiz, true);
        return;
      case "limite":
        mostrarAviso(MENSAJES.limite, null);
        return;
      case "reintentable":
        mostrarAviso(MENSAJES.red, () => void enviar());
        return;
      case "otro":
        mostrarAviso(MENSAJES.generico, null);
        return;
    }
  }

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    void enviar();
  });
}

// --- Arranque ---

// Al cargar, el navegador no restaura un scroll guardado: la pagina empieza arriba y el
// titulo queda entero por debajo de la cabecera en cualquier estado. El foco no se mueve.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const raiz = document.getElementById("contenido");
const anio = document.getElementById("anio");
if (anio !== null) anio.textContent = String(new Date().getFullYear());
if (raiz !== null) {
  if (__CUESTIONARIO_CERRADO__) mostrarCerrado(raiz, false);
  else if (constaRespondido()) mostrarYaRespondido(raiz, false);
  else mostrarFormulario(raiz, false);
}
