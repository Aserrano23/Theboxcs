// Panel de resultados del cuestionario para Pablo. Entrada propia de Vite, en su propia
// pasada: no comparte chunks con la web ni con el cuestionario. Solo pinta lo que ya
// llega agregado de /api/cuestionario-panel. Los textos de los atletas, siempre con
// textContent. Cero peticiones a terceros: la fuente se sirve desde el propio sitio.
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/montserrat/latin-800.css";
import "./panel.css";
import { CAMPOS_TEXTO, NIVELES, VALORACION_MAX, VALORACION_MIN } from "../compartido";
import { ETIQUETAS, NOMBRES_NIVEL, PREGUNTAS } from "../textos";
import {
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO,
  CLASE_ENLACE,
  CLASE_TARJETA,
  CLASE_TITULO,
  el,
  enfocarTitulo,
  etiquetaOpcionalidad,
  recuperarFoco,
} from "../ui";
import { comoResumen } from "./contrato";
import type { ResumenPanel } from "./contrato";
import { PANEL } from "./textos";

const RUTA_PANEL = "/api/cuestionario-panel";
const CLAVE_CODIGO = "cuestionario:panel:codigo";
const TIEMPO_MAXIMO_MS = 20_000;
/** Lo que viaja sin sorpresas en una cabecera Bearer: ASCII visible, sin espacios. */
const CODIGO_VALIDO = /^[\x21-\x7e]+$/;

const CLASE_SECCION = "text-xl font-bold text-zinc-900";
const CLASE_SUBSECCION = "pt-5 mt-5 border-t border-zinc-200";
const CLASE_AVISO = "p-4 text-red-800 rounded-xl bg-red-50 ring-1 ring-red-200";

// --- Codigo de acceso: siempre en memoria; en localStorage solo si se pide recordar ---

let codigoActual: string | null = null;

function codigoRecordado(): string | null {
  try {
    const valor = window.localStorage.getItem(CLAVE_CODIGO);
    return valor !== null && valor !== "" ? valor : null;
  } catch {
    return null;
  }
}

function guardarCodigo(codigo: string): void {
  try {
    window.localStorage.setItem(CLAVE_CODIGO, codigo);
  } catch {
    // Sin almacenamiento disponible: el codigo queda solo en memoria.
  }
}

function borrarCodigoRecordado(): void {
  try {
    window.localStorage.removeItem(CLAVE_CODIGO);
  } catch {
    // Sin almacenamiento disponible: no hay nada guardado que borrar.
  }
}

// --- Consulta ---

type ResultadoConsulta =
  | { tipo: "ok"; resumen: ResumenPanel }
  | { tipo: "no_autorizado" | "limite" | "configuracion" | "reintentable" };

async function leerJson(respuesta: Response): Promise<unknown> {
  try {
    return await respuesta.json();
  } catch {
    return null;
  }
}

function errorDe(cuerpo: unknown): unknown {
  if (typeof cuerpo !== "object" || cuerpo === null || !("error" in cuerpo)) return undefined;
  return cuerpo.error;
}

/** Nunca lanza. El codigo viaja solo en la cabecera Authorization, nunca en la URL. */
async function consultar(codigo: string): Promise<ResultadoConsulta> {
  const control = new AbortController();
  const temporizador = window.setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
  try {
    const respuesta = await fetch(RUTA_PANEL, {
      method: "GET",
      headers: { Authorization: "Bearer " + codigo },
      cache: "no-store",
      credentials: "same-origin",
      referrerPolicy: "no-referrer",
      signal: control.signal,
    });
    if (respuesta.status === 200) {
      const resumen = comoResumen(await leerJson(respuesta));
      return resumen === null ? { tipo: "reintentable" } : { tipo: "ok", resumen };
    }
    if (respuesta.status === 401) return { tipo: "no_autorizado" };
    if (respuesta.status === 429) return { tipo: "limite" };
    if (errorDe(await leerJson(respuesta)) === "configuracion") return { tipo: "configuracion" };
    return { tipo: "reintentable" };
  } catch {
    // Red caida, tiempo agotado o respuesta cortada.
    return { tipo: "reintentable" };
  } finally {
    window.clearTimeout(temporizador);
  }
}

function mensajeDe(tipo: "limite" | "configuracion" | "reintentable"): string {
  if (tipo === "limite") return PANEL.mensajes.limite;
  if (tipo === "configuracion") return PANEL.mensajes.sinConfigurar;
  return PANEL.mensajes.red;
}

// --- Piezas ---

function tarjeta(hijos: Node[]): HTMLElement {
  return el("section", { clase: CLASE_TARJETA }, hijos);
}

function titulo(): HTMLHeadingElement {
  return el("h1", { clase: CLASE_TITULO, texto: PANEL.titulo, atributos: { tabindex: "-1" } });
}

function avisar(contenedor: HTMLElement, mensaje: string): void {
  contenedor.replaceChildren(el("div", { clase: CLASE_AVISO }, [el("p", { texto: mensaje })]));
}

function porcentaje(cantidad: number, total: number): number {
  return total > 0 ? Math.round((cantidad / total) * 100) : 0;
}

/**
 * Cifra y porcentaje siempre en texto; la barra es solo apoyo visual. El lector de
 * pantalla lee una sola frase, "Poco: 1 (5 %)"; la fila visible queda oculta para
 * el, porque el flex separaria la etiqueta de los dos puntos con un espacio.
 */
function filaBarra(etiqueta: string, cantidad: number, base: number): HTMLLIElement {
  const pct = porcentaje(cantidad, base);
  const cifra = PANEL.resultados.cifra(cantidad, pct);
  const relleno = el("div", { clase: "h-full rounded-full bg-emerald-700" });
  relleno.style.width = pct + "%";
  return el("li", { clase: "min-w-0" }, [
    el("span", { clase: "sr-only", texto: etiqueta + ": " + cifra }),
    el("div", { clase: "flex items-baseline justify-between gap-4", atributos: { "aria-hidden": "true" } }, [
      el("span", { clase: "font-medium text-zinc-800", texto: etiqueta }),
      el("span", { clase: "text-sm tabular-nums whitespace-nowrap text-zinc-700", texto: cifra }),
    ]),
    el("div", {
      clase: "h-3 mt-1 overflow-hidden rounded-full bg-zinc-100 ring-1 ring-inset ring-zinc-200",
      atributos: { "aria-hidden": "true" },
    }, [relleno]),
  ]);
}

/** Fila con solo la cifra, sin porcentaje ni barra. Misma lectura: "Sin responder: 3". */
function filaCifra(etiqueta: string, cantidad: number): HTMLLIElement {
  return el("li", { clase: "min-w-0" }, [
    el("span", { clase: "sr-only", texto: etiqueta + ": " + cantidad }),
    el("div", { clase: "flex items-baseline justify-between gap-4", atributos: { "aria-hidden": "true" } }, [
      el("span", { clase: "font-medium text-zinc-800", texto: etiqueta }),
      el("span", { clase: "text-sm tabular-nums whitespace-nowrap text-zinc-700", texto: String(cantidad) }),
    ]),
  ]);
}

function formatoMedia(media: number): string {
  return media.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

// --- Secciones de resultados ---

function seccionValoracion(resumen: ResumenPanel): HTMLElement {
  const { media, reparto } = resumen.valoracion;
  const filas = el("ul", { clase: "grid gap-3 mt-5" });
  for (let valor = VALORACION_MIN; valor <= VALORACION_MAX; valor += 1) {
    const extremo =
      valor === VALORACION_MIN
        ? PREGUNTAS.valoracion.extremoMinimo
        : valor === VALORACION_MAX
          ? PREGUNTAS.valoracion.extremoMaximo
          : null;
    const etiqueta = extremo === null ? String(valor) : valor + " · " + extremo;
    filas.append(filaBarra(etiqueta, reparto[String(valor)] ?? 0, resumen.total));
  }
  return tarjeta([
    el("h2", { clase: CLASE_SECCION, texto: PREGUNTAS.valoracion.enunciado }),
    el("p", { clase: "mt-3 text-zinc-700" }, [
      document.createTextNode(PANEL.resultados.media + ": "),
      el("strong", {
        clase: "text-2xl font-extrabold text-zinc-900",
        texto: media === null ? PANEL.resultados.sinDatos : formatoMedia(media),
      }),
      document.createTextNode(media === null ? "" : " " + PANEL.resultados.deMaximo(VALORACION_MAX)),
    ]),
    filas,
  ]);
}

function seccionObjetivos(resumen: ResumenPanel): HTMLElement {
  const bloques = resumen.objetivos.map((objetivo) => {
    const encabezado = el("h3", { clase: "font-semibold text-zinc-800" }, [document.createTextNode(objetivo.texto)]);
    if (objetivo.opcional) encabezado.append(etiquetaOpcionalidad(ETIQUETAS.opcional));
    // Los porcentajes de cada nivel van sobre quienes respondieron a este objetivo,
    // redondeados uno a uno: la suma puede quedar en 99 o 101.
    const respondieron = NIVELES.reduce((suma, nivel) => suma + objetivo[nivel], 0);
    const hijos: Node[] = [
      encabezado,
      el("p", { clase: "mt-1 text-sm text-zinc-600", texto: PANEL.resultados.respondieron(respondieron, resumen.total) }),
    ];
    if (respondieron === 0) {
      hijos.push(el("p", { clase: "mt-3 text-sm text-zinc-600", texto: PANEL.resultados.nadieHaRespondido }));
    }
    const filas = el("ul", { clase: "grid gap-3 mt-3" });
    if (respondieron > 0) {
      for (const nivel of NIVELES) filas.append(filaBarra(NOMBRES_NIVEL[nivel], objetivo[nivel], respondieron));
    }
    if (objetivo.sinResponder > 0) filas.append(filaCifra(PANEL.resultados.sinResponder, objetivo.sinResponder));
    if (filas.childElementCount > 0) hijos.push(filas);
    return el("div", { clase: CLASE_SUBSECCION }, hijos);
  });
  return tarjeta([el("h2", { clase: CLASE_SECCION, texto: PREGUNTAS.objetivos.enunciado }), ...bloques]);
}

function seccionTextos(resumen: ResumenPanel): HTMLElement {
  const bloques = CAMPOS_TEXTO.map((campo) => {
    const lista = resumen.textos[campo];
    const contenido =
      lista.length === 0
        ? el("p", { clase: "mt-2 text-sm text-zinc-600", texto: PANEL.resultados.sinTextos })
        : el("ul", { clase: "grid gap-3 mt-3" }, lista.map((texto) =>
            el("li", {
              clase: "min-w-0 px-4 py-3 whitespace-pre-line wrap-anywhere rounded-xl bg-zinc-50 ring-1 ring-zinc-200 text-zinc-800",
              texto,
            }),
          ));
    return el("div", { clase: CLASE_SUBSECCION }, [
      el("h3", { clase: "font-semibold text-zinc-800" }, [
        document.createTextNode(PREGUNTAS.textos[campo]),
        el("span", { clase: "text-sm font-normal text-zinc-600", texto: " (" + lista.length + ")" }),
      ]),
      contenido,
    ]);
  });
  return tarjeta([
    el("h2", { clase: CLASE_SECCION, texto: PANEL.resultados.textosTitulo }),
    el("p", {
      clase: "p-4 mt-3 text-sm rounded-xl bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200",
      texto: PANEL.resultados.avisoTextos,
    }),
    ...bloques,
  ]);
}

// --- Pantallas ---

function mostrarCargando(raiz: HTMLElement): void {
  raiz.replaceChildren(
    tarjeta([
      titulo(),
      el("p", { clase: "mt-4 text-zinc-700", texto: PANEL.mensajes.cargando, atributos: { role: "status" } }),
    ]),
  );
}

interface OpcionesAcceso {
  aviso: string | null;
  codigo: string;
  recordar: boolean;
  enfocar: boolean;
}

function salirAlAcceso(raiz: HTMLElement, aviso: string | null): void {
  codigoActual = null;
  borrarCodigoRecordado();
  mostrarAcceso(raiz, { aviso, codigo: "", recordar: false, enfocar: true });
}

function mostrarAcceso(raiz: HTMLElement, opciones: OpcionesAcceso): void {
  const idCodigo = "codigo-acceso";
  const idAviso = "aviso-acceso";
  const aviso = el("div", { clase: "empty:hidden", atributos: { id: idAviso, role: "alert" } });
  const campo = el("input", {
    clase:
      "block w-full min-w-0 px-4 py-3 text-base border-0 rounded-xl ring-1 ring-zinc-300 text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-700",
    atributos: {
      id: idCodigo,
      name: "codigo",
      type: "password",
      autocomplete: "current-password",
      autocapitalize: "none",
      autocorrect: "off",
      spellcheck: "false",
      required: "",
      "aria-describedby": idAviso,
    },
  });
  campo.value = opciones.codigo;
  const mostrar = el("button", {
    clase: CLASE_BOTON_SECUNDARIO + " shrink-0",
    texto: PANEL.acceso.mostrar,
    atributos: { type: "button", "aria-label": PANEL.acceso.mostrarNombre, "aria-controls": idCodigo, "aria-pressed": "false" },
  });
  mostrar.addEventListener("click", () => {
    const pasaAVisible = campo.type === "password";
    campo.type = pasaAVisible ? "text" : "password";
    mostrar.setAttribute("aria-pressed", String(pasaAVisible));
  });
  const recordar = el("input", { clase: "w-5 h-5 shrink-0 accent-emerald-700", atributos: { type: "checkbox", name: "recordar" } });
  recordar.checked = opciones.recordar;
  const boton = el("button", { clase: CLASE_BOTON_PRIMARIO, texto: PANEL.acceso.entrar, atributos: { type: "submit" } });
  const formulario = el("form", { clase: "grid gap-5 mt-6", atributos: { novalidate: "" } }, [
    el("div", {}, [
      el("label", { clase: "block font-semibold text-zinc-900", texto: PANEL.acceso.etiquetaCodigo, atributos: { for: idCodigo } }),
      el("div", { clase: "flex gap-2 mt-2" }, [campo, mostrar]),
    ]),
    el("label", { clase: "inline-flex items-center gap-3 cursor-pointer min-h-11 text-zinc-800" }, [
      recordar,
      document.createTextNode(PANEL.acceso.recordar),
    ]),
    aviso,
    el("div", {}, [boton]),
  ]);
  const encabezado = titulo();
  raiz.replaceChildren(
    tarjeta([
      encabezado,
      el("p", { clase: "mt-4 leading-relaxed text-zinc-700", texto: PANEL.acceso.texto }),
      formulario,
    ]),
  );
  if (opciones.aviso !== null) avisar(aviso, opciones.aviso);
  if (opciones.enfocar) enfocarTitulo(encabezado);

  function marcarCampo(mensaje: string): void {
    avisar(aviso, mensaje);
    campo.setAttribute("aria-invalid", "true");
    campo.focus();
  }

  let entrando = false;
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (entrando) return;
    aviso.replaceChildren();
    campo.removeAttribute("aria-invalid");
    const codigo = campo.value.trim();
    if (codigo === "") {
      marcarCampo(PANEL.mensajes.faltaCodigo);
      return;
    }
    if (!CODIGO_VALIDO.test(codigo)) {
      marcarCampo(PANEL.mensajes.caracteres);
      return;
    }
    entrando = true;
    boton.disabled = true;
    boton.textContent = PANEL.acceso.entrando;
    void consultar(codigo).then((resultado) => {
      entrando = false;
      boton.disabled = false;
      boton.textContent = PANEL.acceso.entrar;
      if (resultado.tipo === "ok") {
        codigoActual = codigo;
        if (recordar.checked) guardarCodigo(codigo);
        else borrarCodigoRecordado();
        mostrarResultados(raiz, resultado.resumen, "titulo");
        return;
      }
      // Lo escrito se queda en el campo en todos los casos.
      if (resultado.tipo === "no_autorizado") {
        marcarCampo(PANEL.mensajes.codigoIncorrecto);
        return;
      }
      recuperarFoco(boton);
      avisar(aviso, mensajeDe(resultado.tipo));
    });
  });
}

function mostrarResultados(raiz: HTMLElement, resumen: ResumenPanel, foco: "titulo" | "actualizar" | null): void {
  const aviso = el("div", { clase: "mt-4 empty:hidden", atributos: { role: "alert" } });
  const estado = el("p", { clase: "sr-only", atributos: { role: "status" } });
  const encabezado = titulo();
  const actualizar = el("button", { clase: CLASE_BOTON_SECUNDARIO, texto: PANEL.resultados.actualizar, atributos: { type: "button" } });
  const salir = el("button", { clase: CLASE_ENLACE, texto: PANEL.resultados.salir, atributos: { type: "button" } });
  const hora = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

  const secciones =
    resumen.total === 0
      ? [
          tarjeta([
            el("h2", { clase: CLASE_SECCION, texto: PANEL.resultados.vacio }),
            el("p", { clase: "mt-2 text-zinc-700", texto: PANEL.resultados.vacioDetalle }),
          ]),
        ]
      : [seccionValoracion(resumen), seccionObjetivos(resumen), seccionTextos(resumen)];

  raiz.replaceChildren(
    el("div", { clase: "grid gap-6" }, [
      tarjeta([
        encabezado,
        el("p", { clase: "mt-4 text-2xl font-extrabold text-zinc-900", texto: PANEL.resultados.respuestas(resumen.total) }),
        el("p", { clase: "mt-1 text-sm text-zinc-600", texto: PANEL.resultados.consultado(hora) }),
        el("div", { clase: "flex flex-wrap items-center mt-6 gap-x-6 gap-y-3" }, [actualizar, salir]),
        aviso,
        estado,
      ]),
      ...secciones,
    ]),
  );

  let actualizando = false;
  actualizar.addEventListener("click", () => {
    const codigo = codigoActual;
    if (actualizando || codigo === null) return;
    actualizando = true;
    actualizar.disabled = true;
    actualizar.textContent = PANEL.resultados.actualizando;
    aviso.replaceChildren();
    void consultar(codigo).then((resultado) => {
      actualizando = false;
      actualizar.disabled = false;
      actualizar.textContent = PANEL.resultados.actualizar;
      if (resultado.tipo === "ok") mostrarResultados(raiz, resultado.resumen, "actualizar");
      else if (resultado.tipo === "no_autorizado") salirAlAcceso(raiz, PANEL.mensajes.codigoYaNoValido);
      else {
        recuperarFoco(actualizar);
        avisar(aviso, mensajeDe(resultado.tipo));
      }
    });
  });
  salir.addEventListener("click", () => salirAlAcceso(raiz, null));

  if (foco === "titulo") enfocarTitulo(encabezado);
  if (foco === "actualizar") {
    actualizar.focus({ preventScroll: true });
    window.setTimeout(() => {
      estado.textContent = PANEL.mensajes.actualizados;
    }, 100);
  }
}

async function entrarConRecordado(raiz: HTMLElement, codigo: string): Promise<void> {
  const resultado = await consultar(codigo);
  if (resultado.tipo === "ok") {
    codigoActual = codigo;
    mostrarResultados(raiz, resultado.resumen, null);
    return;
  }
  if (resultado.tipo === "no_autorizado") {
    borrarCodigoRecordado();
    mostrarAcceso(raiz, { aviso: PANEL.mensajes.codigoYaNoValido, codigo: "", recordar: false, enfocar: false });
    return;
  }
  // Fallo pasajero: se conserva el codigo recordado y se deja listo para reintentar.
  mostrarAcceso(raiz, { aviso: mensajeDe(resultado.tipo), codigo, recordar: true, enfocar: false });
}

// --- Arranque ---

if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const raiz = document.getElementById("contenido");
const anio = document.getElementById("anio");
if (anio !== null) anio.textContent = String(new Date().getFullYear());
if (raiz !== null) {
  const recordado = codigoRecordado();
  if (recordado === null) {
    mostrarAcceso(raiz, { aviso: null, codigo: "", recordar: false, enfocar: false });
  } else {
    mostrarCargando(raiz);
    void entrarConRecordado(raiz, recordado);
  }
}
