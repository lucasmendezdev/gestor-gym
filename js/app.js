import { CONFIG } from './config.js?v=24';
import { configurado, cliente, obtenerPerfil, traducirError, aplicarMarca, crear, icono, enLinea } from './comun.js?v=24';
import { VISTAS } from './vistas.js?v=24';
import { iniciarInactividad } from './inactividad.js?v=24';

// Orden del menú. "principal" = va en la barra inferior del teléfono.
const SECCIONES = [
  { id: 'inicio', titulo: 'Inicio', principal: true },
  { id: 'socios', titulo: 'Socios', principal: true },
  { id: 'cobrar', titulo: 'Cobrar', principal: true },
  { id: 'asistencia', titulo: 'Asistencia', principal: true },
  { id: 'caja', titulo: 'Caja' },
  { id: 'rutinas', titulo: 'Rutinas', soloFull: true },
  { id: 'avisos', titulo: 'Avisos', soloFull: true },
  { id: 'reportes', titulo: 'Reportes', soloDueno: true, soloFull: true },
  { id: 'configuracion', titulo: 'Configuración', soloDueno: true },
];

const $ = (id) => document.getElementById(id);
let ctx = null;
let visibles = [];
let limpiar = null;

let cerrandoPorInactividad = false;
function irAlLogin() { if (!cerrandoPorInactividad) location.replace('index.html'); }

async function salir() {
  try { await cliente().auth.signOut(); } catch (_) { /* igual salimos */ }
  irAlLogin();
}

// Nadie tocó la pantalla en un rato: se cierra la sesión (también en el servidor) y
// el login lo explica con un mensaje.
async function cerrarPorInactividad() {
  cerrandoPorInactividad = true;
  try { await cliente().auth.signOut(); } catch (_) {
    try { await cliente().auth.signOut({ scope: 'local' }); } catch (__) { /* igual salimos */ }
  }
  location.replace('index.html?s=inactividad');
}

function seccionActual() {
  const partes = (location.hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  const s = visibles.find((x) => x.id === partes[0]);
  return s ? { s, params: partes.slice(1) } : { s: visibles[0], params: [], corregir: true };
}

function enlace(s, clase) {
  const a = crear('a', { href: '#/' + s.id, class: clase, 'data-seccion': s.id }, icono(s.id), crear('span', {}, s.titulo));
  return a;
}

function armarMenu() {
  const lateral = $('menu-lateral');
  const inferior = $('menu-inferior');
  const mas = $('panel-mas');
  lateral.replaceChildren(...visibles.map((s) => enlace(s, 'item')));

  const principales = visibles.filter((s) => s.principal);
  const resto = visibles.filter((s) => !s.principal);
  inferior.replaceChildren(...principales.map((s) => enlace(s, 'item')));
  mas.replaceChildren(...resto.map((s) => enlace(s, 'item')));

  if (resto.length) {
    const b = crear('button', { type: 'button', class: 'item', id: 'boton-mas', 'aria-expanded': 'false', 'aria-controls': 'panel-mas' },
      icono('mas'), crear('span', {}, 'Más'));
    b.addEventListener('click', () => alternarMas());
    inferior.append(b);
  }
}

function alternarMas(forzar) {
  const panel = $('panel-mas');
  const abrir = forzar === undefined ? panel.hidden : forzar;
  panel.hidden = !abrir;
  const b = $('boton-mas');
  if (b) b.setAttribute('aria-expanded', String(abrir));
}

const SUBTITULOS = {
  inicio: 'Lo que pasa hoy en tu gimnasio.',
  socios: 'Buscá, filtrá y editá a tus socios.',
  cobrar: 'Registrá el pago de una cuota.',
  asistencia: 'Registrá entradas y salidas del día.',
  caja: 'Efectivo, ingresos, gastos y retiros.',
  rutinas: 'Armá y asigná rutinas de entrenamiento.',
  avisos: 'Mensajes a socios con cuota vencida o por vencer.',
  reportes: 'Cobros, asistencia y altas por período.',
  configuracion: 'Datos, equipo e identidad del gimnasio.',
};

function subtitular(s) {
  const h2 = $('contenido').querySelector('.cabecera-vista > h2');
  if (!h2 || h2.textContent !== s.titulo || !SUBTITULOS[s.id]) return;
  const caja = crear('div', { class: 'titulo-vista' });
  h2.replaceWith(caja);
  caja.append(h2, crear('p', { class: 'sub-vista suave' }, SUBTITULOS[s.id]));
}

function pintar() {
  const { s, params, corregir } = seccionActual();
  if (corregir) { history.replaceState(null, '', '#/' + s.id); }
  document.querySelectorAll('[data-seccion]').forEach((a) => {
    if (a.dataset.seccion === s.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const enMas = !visibles.find((x) => x.id === s.id).principal;
  const b = $('boton-mas');
  if (b) b.classList.toggle('activo', enMas);
  $('titulo-seccion').textContent = s.titulo;
  alternarMas(false);
  if (typeof limpiar === 'function') { try { limpiar(); } catch (_) { /* nada */ } }
  limpiar = null;
  const vista = VISTAS[s.id];
  try { limpiar = vista($('contenido'), ctx, params); } catch (e) {
    $('contenido').replaceChildren(crear('div', { class: 'tarjeta' }, crear('p', { class: 'error-texto' }, traducirError(e))));
  }
  subtitular(s);
  if (!$('contenido').contains(document.activeElement)) $('contenido').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function avisoConexion() {
  $('sin-conexion').hidden = enLinea();
  document.body.classList.toggle('sin-conexion', !enLinea());
}

// Vuelve a mirar quién es el usuario: si lo desactivaron, lo sacamos.
async function verificarVigencia() {
  try {
    const { sesion, perfil } = await obtenerPerfil();
    if (!sesion || !perfil || !perfil.activo) irAlLogin();
  } catch (_) { /* sin conexión: se reintenta al volver */ }
}

async function arrancar() {
  if (!configurado()) return irAlLogin();
  let r;
  try { cliente(); r = await obtenerPerfil(); } catch (e) {
    // Mostramos el error en pantalla (si no, la página queda en blanco).
    document.body.classList.remove('cargando');
    $('contenido').replaceChildren(crear('div', { class: 'tarjeta' }, crear('p', { class: 'error-texto' }, traducirError(e))));
    return;
  }
  if (!r.sesion || !r.perfil || !r.perfil.activo) return irAlLogin();
  ctx = { perfil: r.perfil, sesion: r.sesion };

  let nombreGym = CONFIG.nombre;
  try {
    const { data } = await cliente().from('negocio').select('nombre, zona_horaria, prefijo_whatsapp, aviso_vencimiento_dias').limit(1).maybeSingle();
    if (data && data.nombre) nombreGym = data.nombre;
    if (data && data.zona_horaria) ctx.zona = data.zona_horaria;
    if (data && data.prefijo_whatsapp) ctx.prefijo = data.prefijo_whatsapp;
    if (data && data.aviso_vencimiento_dias != null) ctx.diasAviso = data.aviso_vencimiento_dias;
  } catch (_) { /* usa el nombre de config.js */ }
  ctx.edicion = 'full';
  try {
    const { data } = await cliente().from('licencia').select('edicion').limit(1).maybeSingle();
    if (data && data.edicion === 'base') ctx.edicion = 'base';
  } catch (_) { /* sin dato: se asume Full (las funciones igual lo validan en la base) */ }
  ctx.negocio = nombreGym;
  ctx.marca = null;
  try {
    const { data, error } = await cliente().from('negocio').select('color_acento, logo').limit(1).maybeSingle();
    if (!error && data) ctx.marca = { color_acento: data.color_acento || null, logo: data.logo || null };
  } catch (_) { /* la base todavía no tiene 16_identidad.sql: se usa config.js */ }
  aplicarMarca(nombreGym, ctx.marca);

  visibles = SECCIONES.filter((s) => (!s.soloDueno || r.perfil.rol === 'dueno') && (!s.soloFull || ctx.edicion !== 'base'));
  $('usuario-nombre').textContent = r.perfil.nombre;
  $('usuario-rol').textContent = r.perfil.rol === 'dueno' ? 'Dueño' : 'Recepción';
  armarMenu();

  document.querySelectorAll('[data-salir]').forEach((b) => b.addEventListener('click', salir));
  window.addEventListener('hashchange', pintar);
  window.addEventListener('online', () => { avisoConexion(); verificarVigencia(); });
  window.addEventListener('offline', avisoConexion);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarVigencia(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') alternarMas(false); });
  document.addEventListener('click', (ev) => {
    if (!$('panel-mas').hidden && !ev.target.closest('#panel-mas, #boton-mas')) alternarMas(false);
  });
  cliente().auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') irAlLogin(); });

  iniciarInactividad({ cerrar: cerrarPorInactividad });

  avisoConexion();
  document.body.classList.remove('cargando');
  pintar();
}

arrancar();
