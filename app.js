// V.I.E.R.N.E.S — app del iPhone.
// Lee datos.enc (cifrado por el vigilante de GitHub Actions), lo descifra
// aquí con la clave de acceso y pinta 4 módulos: prioritario, correo,
// campus y plazos. Todo lo que viene de correos se pinta como texto.
import { Nucleo } from "./nucleo.js";

const $ = (s) => document.querySelector(s);
const LS = { clave: "viernes.clave", vistos: "viernes.vistos", cache: "viernes.ultimo" };
const HORAS_PLAZO_CERCA = 72;

let datos = null;
let nucleo = null;
let config = { vapid: "", version: "" };
const vistos = new Set(JSON.parse(localStorage.getItem(LS.vistos) || "[]"));

// ---------------------------------------------------------------------------
// Cifrado (espejo de viernes/app_datos.py: PBKDF2-SHA256 + AES-256-GCM)
// ---------------------------------------------------------------------------

const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function descifrar(sobre, clave) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave.trim().toLowerCase()),
    "PBKDF2", false, ["deriveKey"]);
  const llave = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: deB64(sobre.sal), iterations: sobre.iter },
    material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(sobre.iv) }, llave, deB64(sobre.datos));
  return JSON.parse(new TextDecoder().decode(claro));
}

async function descargar() {
  const r = await fetch(`datos.enc?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`sin datos (${r.status})`);
  return r.json();
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function el(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined && texto !== null) e.textContent = texto;
  return e;
}

function urlSegura(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : null;
  } catch { return null; }
}

function hace(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

function hora(iso) {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

function faltan(iso) {
  const h = (new Date(iso) - Date.now()) / 3600000;
  if (h < 1) return { n: Math.max(0, Math.round(h * 60)), u: "MIN", h };
  if (h < 48) return { n: Math.round(h), u: "HORAS", h };
  return { n: Math.round(h / 24), u: "DÍAS", h };
}

function cuando(iso) {
  const v = new Date(iso), hoy = new Date();
  const dias = Math.round((new Date(v.toDateString()) - new Date(hoy.toDateString())) / 86400000);
  const dia = dias === 0 ? "hoy" : dias === 1 ? "mañana" : v.toLocaleDateString("es-ES", { weekday: "long", day: "numeric" });
  return `${dia} · ${hora(iso)}`;
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const esCorreo = (i) => i.tipo === "correo" || i.tipo === "correo_campus";
const esCampus = (i) => i.tipo === "aviso" || i.tipo === "recurso";
const nuevo = (i) => !vistos.has(i.id);

function guardarVistos(ids) {
  ids.forEach((id) => vistos.add(id));
  // Solo se recuerdan los que siguen existiendo.
  const vivos = new Set((datos?.items || []).map((i) => i.id));
  localStorage.setItem(LS.vistos, JSON.stringify([...vistos].filter((id) => vivos.has(id))));
}

// ---------------------------------------------------------------------------
// Secciones
// ---------------------------------------------------------------------------

const SECCIONES = {
  prioritario: { num: "MÓDULO 01", titulo: "PRIORITARIO", items: () => datos.items.filter((i) => i.relevante && i.prioridad === "alta") },
  correo: { num: "MÓDULO 02", titulo: "CORREO", items: () => datos.items.filter(esCorreo) },
  campus: { num: "MÓDULO 03", titulo: "CAMPUS", items: () => datos.items.filter(esCampus) },
  plazos: { num: "MÓDULO 04", titulo: "PLAZOS", items: () => [] },
};

function cuentas() {
  const items = datos.items;
  const prio = SECCIONES.prioritario.items();
  const correos = SECCIONES.correo.items().filter((i) => i.relevante);
  const campus = SECCIONES.campus.items().filter((i) => i.relevante);
  const cerca = datos.plazos.filter((p) => faltan(p.vence).h <= HORAS_PLAZO_CERCA);
  return {
    prioritario: { total: prio.length, nuevos: prio.filter(nuevo).length },
    correo: { total: correos.length, nuevos: correos.filter(nuevo).length },
    campus: { total: campus.length, nuevos: campus.filter(nuevo).length },
    plazos: { total: datos.plazos.length, cerca: cerca.length, hoy: datos.plazos.filter((p) => faltan(p.vence).h <= 24).length },
    sinLeer: Object.values(datos.no_leidos || {}).reduce((a, b) => a + b, 0),
    items,
  };
}

function pintarInicio() {
  const c = cuentas();
  const fijar = (sec, cifra, etiqueta, clase, vivo) => {
    $(`#n-${sec}`).textContent = cifra;
    const b = $(`#b-${sec}`);
    b.hidden = !etiqueta;
    b.textContent = etiqueta || "";
    b.className = `etiqueta ${clase || ""}`;
    const m = document.querySelector(`.modulo[data-seccion="${sec}"]`);
    m.classList.toggle("vivo", !!vivo && clase !== "urgente");
    m.classList.toggle("alarma", clase === "urgente");
  };
  fijar("prioritario", c.prioritario.nuevos || c.prioritario.total, c.prioritario.nuevos ? "URGENTE" : "",
    "urgente", c.prioritario.nuevos);
  fijar("correo", c.correo.nuevos || c.correo.total, c.sinLeer ? `${c.sinLeer} SIN LEER` : "", "media", c.correo.nuevos);
  fijar("campus", c.campus.nuevos || c.campus.total, c.campus.nuevos ? `${c.campus.nuevos} NUEVO${c.campus.nuevos > 1 ? "S" : ""}` : "",
    "", c.campus.nuevos);
  fijar("plazos", c.plazos.cerca, c.plazos.hoy ? "HOY" : "", c.plazos.hoy ? "urgente" : "", c.plazos.cerca);

  // Núcleo: cada novedad relevante es una neurona; las no vistas, encendidas.
  nucleo?.mapear(datos.items.filter((i) => i.relevante).slice(0, 30).map((i) => ({
    encendido: nuevo(i), urgente: nuevo(i) && i.prioridad === "alta",
  })));

  // Informe de la mañana
  const inf = datos.informe;
  $("#btn-informe").hidden = !inf;
  if (inf) $("#informe-hora").textContent = new Date(inf.fecha).toDateString() === new Date().toDateString() ? hora(inf.fecha) : hace(inf.fecha);

  escribirFrase(frase(c));
  try { navigator.setAppBadge?.(c.prioritario.nuevos + c.correo.nuevos); } catch { /* no soportado */ }
}

function frase(c) {
  const h = new Date().getHours();
  const saludo = h < 6 ? "Buenas noches" : h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
  const partes = [];
  if (c.prioritario.nuevos) partes.push(plural(c.prioritario.nuevos, "asunto urgente", "asuntos urgentes"));
  const correoNoUrg = c.correo.nuevos - datos.items.filter((i) => esCorreo(i) && i.prioridad === "alta" && nuevo(i)).length;
  if (correoNoUrg > 0) partes.push(plural(correoNoUrg, "correo importante", "correos importantes"));
  if (c.campus.nuevos) partes.push(plural(c.campus.nuevos, "novedad en el campus", "novedades en el campus"));
  const prox = datos.plazos[0];
  let entrega = "";
  if (prox && faltan(prox.vence).h <= HORAS_PLAZO_CERCA) {
    const f = faltan(prox.vence);
    entrega = ` Próxima entrega en ${f.n} ${f.u.toLowerCase()}.`;
  }
  if (datos.fallos?.length) return `${saludo}, jefe. Tengo un problema con una de mis fuentes: míralo en ajustes.${entrega}`;
  if (!partes.length) return `${saludo}, jefe. Todo en calma.${entrega}`;
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : partes[0];
  return `${saludo}, jefe. Tienes ${lista}.${entrega}`;
}

let temporizadorFrase;
function escribirFrase(texto) {
  const p = $("#frase");
  clearInterval(temporizadorFrase);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { p.textContent = texto; return; }
  let i = 0;
  const cursor = el("span", "cursor");
  temporizadorFrase = setInterval(() => {
    p.textContent = texto.slice(0, ++i);
    p.append(cursor);
    if (i >= texto.length) { clearInterval(temporizadorFrase); setTimeout(() => cursor.remove(), 1800); }
  }, 22);
}

// ---------------------------------------------------------------------------
// Tarjetas
// ---------------------------------------------------------------------------

const NOMBRE_TIPO = { correo: "CORREO", correo_campus: "CORREO CAMPUS", aviso: "AVISO", recurso: "NUEVO RECURSO" };
const ETIQUETA = { alta: ["URGENTE", "urgente"], media: ["IMPORTANTE", ""], baja: ["INFO", "baja"] };

function tarjeta(i) {
  const art = el("article", `item ${i.relevante ? i.prioridad : "baja"}${nuevo(i) ? " nuevo" : ""}`);
  const meta = el("div", "item-meta");
  const [txt, clase] = i.relevante ? ETIQUETA[i.prioridad] || ETIQUETA.media : ["SIN IMPORTANCIA", "baja"];
  meta.append(el("span", `etiqueta ${clase}`, txt), el("span", "", NOMBRE_TIPO[i.tipo] || i.tipo));
  if (i.origen) meta.append(el("span", "", `· ${i.origen}`));
  meta.append(el("span", "", `· ${hace(i.fecha || i.visto)}`));
  art.append(meta, el("h3", "item-titulo", i.titulo));
  if (i.remitente) art.append(el("p", "item-de", i.remitente));
  if (i.resumen && i.resumen.toLowerCase() !== (i.titulo || "").toLowerCase()) art.append(el("p", "item-resumen", i.resumen));

  const extra = [];
  if (i.extracto) extra.push(el("p", "item-extracto", i.extracto));
  const url = urlSegura(i.url);
  if (url) {
    const acc = el("div", "item-acciones");
    const a = el("a", "", "ABRIR ↗");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    acc.append(a);
    extra.push(acc);
  }
  if (extra.length) {
    extra.forEach((e) => (e.hidden = true));
    art.append(...extra);
    art.tabIndex = 0;
    art.setAttribute("role", "button");
    art.setAttribute("aria-expanded", "false");
    const alternar = (ev) => {
      if (ev.target.closest("a")) return;
      const abrir = extra[0].hidden;
      extra.forEach((e) => (e.hidden = !abrir));
      art.setAttribute("aria-expanded", String(abrir));
    };
    art.addEventListener("click", alternar);
    art.addEventListener("keydown", (ev) => { if (ev.key === "Enter") alternar(ev); });
  }
  return art;
}

function vacio(titulo, texto) {
  const d = el("div", "vacio");
  d.append(el("b", "", titulo), document.createTextNode(texto));
  return d;
}

function chips(opciones, activa, alCambiar) {
  const cont = $("#panel-filtros");
  cont.replaceChildren();
  for (const [clave, texto, n] of opciones) {
    const b = el("button", "chip", texto);
    if (n !== undefined) b.append(el("span", "n", String(n)));
    b.setAttribute("aria-pressed", String(clave === activa));
    b.onclick = () => alCambiar(clave);
    cont.append(b);
  }
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

let idsMostrados = [];

function abrirPanel(num, titulo) {
  $("#panel-num").textContent = num;
  $("#panel-titulo").textContent = titulo;
  $("#panel-filtros").replaceChildren();
  $("#panel-cuerpo").replaceChildren();
  $("#panel-cuerpo").scrollTop = 0;
  $("#panel").hidden = false;
  idsMostrados = [];
}

function listar(items, textoVacio) {
  const cuerpo = $("#panel-cuerpo");
  cuerpo.replaceChildren();
  if (!items.length) { cuerpo.append(vacio("SIN NOVEDADES", textoVacio)); return; }
  let grupo = "";
  for (const i of items) {
    const g = (() => {
      const d = (Date.now() - new Date(i.visto || i.fecha)) / 86400000;
      return d < 1 ? "HOY" : d < 2 ? "AYER" : "ESTA SEMANA";
    })();
    if (g !== grupo) { cuerpo.append(el("p", "grupo", g)); grupo = g; }
    cuerpo.append(tarjeta(i));
  }
  idsMostrados.push(...items.map((i) => i.id));
}

function verSeccion(sec) {
  if (!datos) return;
  const S = SECCIONES[sec];
  abrirPanel(S.num, S.titulo);

  if (sec === "prioritario") {
    const cuerpo = $("#panel-cuerpo");
    listar(S.items(), "Nada urgente esta semana. Si llega algo que no puede esperar, te aviso al momento.");
    for (const f of datos.fallos || []) cuerpo.prepend(el("p", "aviso-fallo", `⚠ ${f}`));
  } else if (sec === "correo") {
    const todos = S.items();
    // El correo de las asignaturas va junto en "Campus"; el resto, por cuenta.
    const cuenta = (i) => (i.tipo === "correo_campus" ? "Campus" : i.origen);
    const cuentasCorreo = [...new Set(todos.map(cuenta))];
    const pintar = (filtro) => {
      const n = (f) => todos.filter(f).length;
      chips([["imp", "IMPORTANTES", n((i) => i.relevante)], ["todo", "TODO", todos.length],
        ...cuentasCorreo.map((c) => [`c:${c}`, c.toUpperCase(), (datos.no_leidos || {})[c] !== undefined ? `${datos.no_leidos[c]} sin leer` : n((i) => cuenta(i) === c)])],
      filtro, pintar);
      const lista = filtro === "imp" ? todos.filter((i) => i.relevante) : filtro === "todo" ? todos
        : todos.filter((i) => cuenta(i) === filtro.slice(2));
      listar(lista, filtro === "imp" ? "Ningún correo importante esta semana." : "No ha llegado nada aquí esta semana.");
    };
    pintar("imp");
  } else if (sec === "campus") {
    const todos = S.items();
    const pintar = (filtro) => {
      chips([["todo", "TODO", todos.length], ["aviso", "AVISOS", todos.filter((i) => i.tipo === "aviso").length],
        ["recurso", "RECURSOS", todos.filter((i) => i.tipo === "recurso").length]], filtro, pintar);
      listar(filtro === "todo" ? todos : todos.filter((i) => i.tipo === filtro), "El campus está tranquilo esta semana.");
    };
    pintar("todo");
  } else if (sec === "plazos") {
    const cuerpo = $("#panel-cuerpo");
    if (!datos.plazos.length) cuerpo.append(vacio("SIN PLAZOS", "No tienes entregas en los próximos 7 días."));
    for (const p of datos.plazos) {
      const f = faltan(p.vence);
      const url = urlSegura(p.url);
      const fila = el(url ? "a" : "div", `plazo${f.h <= 24 ? " ya" : f.h <= HORAS_PLAZO_CERCA ? " pronto" : ""}`);
      if (url) { fila.href = url; fila.target = "_blank"; fila.rel = "noopener noreferrer"; }
      const cuenta = el("div", "plazo-cuenta", String(f.n));
      cuenta.append(el("small", "", f.u));
      const info = el("div");
      info.append(el("p", "plazo-nombre", p.nombre), el("p", "plazo-info", `${p.curso ? `${p.curso} · ` : ""}${cuando(p.vence)}`));
      fila.append(cuenta, info);
      cuerpo.append(fila);
    }
  }
}

function verInforme() {
  const inf = datos?.informe;
  if (!inf) return;
  abrirPanel(new Date(inf.fecha).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }).toUpperCase(),
    "INFORME");
  $("#panel-cuerpo").append(el("div", "informe", `${inf.titulo}\n\n${inf.cuerpo}`));
}

async function verAjustes() {
  abrirPanel("SISTEMA", "AJUSTES");
  const cuerpo = $("#panel-cuerpo");

  const avisos = el("section", "ajuste tarjeta");
  avisos.append(el("h3", "", "AVISOS EN ESTE IPHONE"));
  const instalada = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  const soporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!instalada) {
    avisos.append(el("p", "", "Primero añádeme a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y ábreme desde ahí: iOS solo deja que las apps instaladas manden avisos."));
  } else if (!soporta) {
    avisos.append(el("p", "", "Este iPhone no admite avisos de apps web (hace falta iOS 16.4 o posterior)."));
  } else if (!config.vapid) {
    avisos.append(el("p", "", "Falta la clave pública de avisos (VIERNES_VAPID_PUBLICA) en el repositorio."));
  } else {
    const estado = el("p", "", Notification.permission === "granted" ? "Permiso concedido." :
      Notification.permission === "denied" ? "Avisos bloqueados: actívalos en Ajustes del iPhone → Notificaciones → VIERNES." :
        "Aún no me has dado permiso.");
    const boton = el("button", "boton", "Activar avisos");
    const salida = el("textarea");
    salida.readOnly = true; salida.hidden = true;
    const copiar = el("button", "boton secundario", "Copiar");
    copiar.hidden = true;
    const ayuda = el("p", "");
    ayuda.hidden = true;
    ayuda.textContent = "Copia este texto y pégalo en el secreto VIERNES_SUSCRIPCIONES del repositorio. Desde la siguiente pasada, los avisos te llegarán como V.I.E.R.N.E.S.";
    boton.onclick = async () => {
      try {
        const permiso = await Notification.requestPermission();
        if (permiso !== "granted") { estado.textContent = "Sin permiso no puedo avisarte."; return; }
        const reg = await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) ||
          await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uABytes(config.vapid) });
        salida.value = JSON.stringify([sub.toJSON()]);
        salida.hidden = copiar.hidden = ayuda.hidden = false;
        estado.textContent = "Permiso concedido. Falta un paso:";
      } catch (e) {
        estado.textContent = `No he podido activar los avisos: ${e.message}`;
      }
    };
    copiar.onclick = async () => {
      try { await navigator.clipboard.writeText(salida.value); copiar.textContent = "Copiado ✓"; } catch { salida.select(); }
    };
    avisos.append(estado, boton, ayuda, salida, copiar);
  }
  cuerpo.append(avisos);

  const sist = el("section", "ajuste tarjeta");
  sist.append(el("h3", "", "ESTADO"));
  sist.append(el("p", "", datos ? `Última pasada del vigilante: ${hace(datos.ultima_pasada)} (${datos.ultima_pasada ? hora(datos.ultima_pasada) : "–"}).` : "Sin datos todavía."));
  for (const f of datos?.fallos || []) sist.append(el("p", "aviso-fallo", `⚠ ${f}`));
  sist.append(el("p", "", `Versión ${config.version || "?"}`));
  cuerpo.append(sist);

  const salir = el("section", "ajuste tarjeta");
  salir.append(el("h3", "", "CLAVE DE ACCESO"));
  salir.append(el("p", "", "Olvidarla borra de este iPhone la clave y lo que ya has visto."));
  const olvidar = el("button", "boton peligro", "Olvidar clave");
  olvidar.onclick = () => {
    if (!confirm("¿Olvidar la clave de acceso en este iPhone?")) return;
    Object.values(LS).forEach((k) => localStorage.removeItem(k));
    location.hash = ""; location.reload();
  };
  salir.append(olvidar);
  cuerpo.append(salir);
}

function b64uABytes(s) {
  const relleno = "=".repeat((4 - (s.length % 4)) % 4);
  return deB64((s + relleno).replace(/-/g, "+").replace(/_/g, "/"));
}

function cerrarPanel() {
  if ($("#panel").hidden) return;
  $("#panel").hidden = true;
  if (idsMostrados.length) { guardarVistos(idsMostrados); idsMostrados = []; if (datos) pintarInicio(); }
}

// Navegación por #hash: el botón atrás / gesto cierra el panel y las
// notificaciones abren directamente su sección (./#prioritario).
function rutear() {
  const h = location.hash.slice(1);
  if (!h) return cerrarPanel();
  if (!datos) return;
  if (h === "informe") verInforme();
  else if (h === "ajustes") verAjustes();
  else if (SECCIONES[h]) verSeccion(h);
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

function ponerEstado(texto, clase) {
  $("#estado-texto").textContent = texto;
  $("#estado").className = `estado ${clase || ""}`;
}

async function sincronizar(manual) {
  const clave = localStorage.getItem(LS.clave);
  if (!clave) return;
  ponerEstado("SINCRONIZANDO…", "sync");
  if (manual) nucleo?.agitar();
  try {
    datos = await descifrar(await descargar(), clave);
    localStorage.setItem(LS.cache, "1");
    const fallos = datos.fallos?.length;
    ponerEstado(fallos ? `ATENCIÓN · ${plural(fallos, "FALLO", "FALLOS")}` : `EN LÍNEA · SINCRONÍA ${datos.ultima_pasada ? hora(datos.ultima_pasada) : "–"}`,
      fallos ? "error" : "");
  } catch (e) {
    if (e.name === "OperationError") {   // la clave ya no abre los datos
      localStorage.removeItem(LS.clave);
      mostrarAcceso("La clave de acceso ha cambiado. Escríbela de nuevo.");
      return;
    }
    ponerEstado(datos ? "SIN CONEXIÓN · ÚLTIMOS DATOS" : "SIN CONEXIÓN", "error");
    if (!datos) { escribirFrase("No consigo contactar con el vigilante, jefe. Lo intento en cuanto haya red."); return; }
  }
  datos.items ||= []; datos.plazos ||= [];
  pintarInicio();
  rutear();
}

function mostrarAcceso(nota) {
  $("#inicio").hidden = true;
  $("#acceso").hidden = false;
  if (nota) { $("#nota-acceso").textContent = nota; $("#nota-acceso").classList.add("error"); }
  nucleo = nucleo || new Nucleo($("#esfera-acceso"));
  setTimeout(() => $("#clave").focus(), 300);
}

function mostrarInicio() {
  $("#acceso").hidden = true;
  $("#inicio").hidden = false;
  nucleo = new Nucleo($("#esfera"));
  const instalada = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  $("#aviso-instalar").hidden = instalada;
}

$("#form-acceso").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const clave = $("#clave").value.trim().toLowerCase();
  const nota = $("#nota-acceso");
  nota.classList.remove("error");
  nota.textContent = "Verificando…";
  try {
    datos = await descifrar(await descargar(), clave);
  } catch (e) {
    nota.classList.add("error");
    nota.textContent = e.name === "OperationError" ? "Clave incorrecta." : `No puedo descargar mis datos: ${e.message}`;
    return;
  }
  localStorage.setItem(LS.clave, clave);
  location.reload();
});

$("#btn-esfera").addEventListener("click", () => sincronizar(true));
$("#btn-informe").addEventListener("click", () => (location.hash = "informe"));
$("#btn-ajustes").addEventListener("click", () => (location.hash = "ajustes"));
$("#btn-volver").addEventListener("click", () => (history.length > 1 ? history.back() : (location.hash = "")));
document.querySelectorAll(".modulo").forEach((b) => b.addEventListener("click", () => (location.hash = b.dataset.seccion)));
addEventListener("hashchange", rutear);
// Si se sale de la app con un panel abierto, lo mostrado cuenta como visto.
addEventListener("pagehide", () => { if (idsMostrados.length) guardarVistos(idsMostrados); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (idsMostrados.length) guardarVistos(idsMostrados); }
  else if (datos) sincronizar(false);
});

(async function arrancar() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try { config = await (await fetch("config.json", { cache: "no-store" })).json(); } catch { /* sin config */ }
  if (!localStorage.getItem(LS.clave)) return mostrarAcceso();
  mostrarInicio();
  await sincronizar(false);
})();
