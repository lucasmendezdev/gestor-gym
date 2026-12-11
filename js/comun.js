// comun.js · conexión con Supabase y utilidades compartidas.
// Regla de oro: lo que viene de la base se muestra SIEMPRE con textContent,
// nunca con innerHTML.
import { CONFIG } from './config.js?v=25';

export const VERSION = 'Etapa 11 · v25';

export function configurado() {
  const u = CONFIG.supabase_url || '';
  const k = CONFIG.supabase_anon_key || '';
  return u.startsWith('https://') && !u.includes('TU-PROYECTO') && k.length > 20 && !k.includes('PEGAR');
}

// Recuperar contraseña: Supabase manda al usuario de vuelta con datos en la parte
// "#" de la dirección (type=recovery). La librería los borra al leerlos, por eso
// se guardan acá, al cargar el archivo, ANTES de crear el cliente.
const _hash = (typeof location !== 'undefined' && location.hash) || '';
export const ES_RECUPERACION = /[#&]type=recovery(&|$)/.test(_hash);
export const ENLACE_CON_ERROR = /[#&]error(_code|_description)?=/.test(_hash);

let _cliente = null;
export function cliente() {
  if (_cliente) return _cliente;
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    throw new Error('FALTA_LIBRERIA');
  }
  _cliente = window.supabase.createClient(CONFIG.supabase_url, CONFIG.supabase_anon_key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: ES_RECUPERACION },
  });
  return _cliente;
}

// Traduce cualquier error a un mensaje claro en español.
export function traducirError(e) {
  const m = String((e && e.message) || e || '');
  if (m === 'FALTA_LIBRERIA') return 'Falta el archivo js/vendor/supabase.js en el sitio. Mirá js/vendor/LEEME.txt.';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) {
    return 'No hay conexión con el servidor. Revisá tu internet e intentá de nuevo.';
  }
  if (/invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Tenés que confirmar tu email antes de ingresar.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
  if (/different from the old password/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (/password should be|weak password|at least \d+ characters/i.test(m)) return 'La contraseña es muy débil o muy corta. Usá al menos 8 caracteres.';
  if (/jwt expired|invalid jwt|not authenticated/i.test(m)) return 'Tu sesión venció. Volvé a ingresar.';
  if (/permission denied/i.test(m)) return 'No tenés permiso para hacer esto.';
  // Los mensajes que escribimos nosotros en la base ya vienen en español.
  return m || 'Ocurrió un error inesperado.';
}

export async function obtenerPerfil() {
  const c = cliente();
  const { data: s, error: e1 } = await c.auth.getSession();
  if (e1) throw e1;
  const sesion = s && s.session;
  if (!sesion) return { sesion: null, perfil: null };
  const { data, error } = await c.from('perfiles').select('id, rol, nombre, activo').eq('id', sesion.user.id).maybeSingle();
  if (error) throw error;
  return { sesion, perfil: data || null };
}

export async function rpc(nombre, args) {
  const { data, error } = await cliente().rpc(nombre, args || {});
  if (error) throw error;
  return data;
}

export const enLinea = () => navigator.onLine !== false;

export const COLORES_MARCA = [
  { valor: '#0f766e', nombre: 'Verde azulado' }, { valor: '#2563eb', nombre: 'Azul' }, { valor: '#7c3aed', nombre: 'Violeta' },
  { valor: '#c2410c', nombre: 'Naranja' }, { valor: '#be185d', nombre: 'Rosa' }, { valor: '#1f2937', nombre: 'Gris oscuro' }];
export const LOGO_VALIDO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

// marca (opcional): { color_acento, logo } guardados por el dueño en la base. Si no hay, se usa config.js.
export function aplicarMarca(nombre, marca) {
  const raiz = document.documentElement;
  const m = marca || {};
  const color = COLORES_MARCA.some((c) => c.valor === m.color_acento) ? m.color_acento : CONFIG.color_acento;
  if (/^#[0-9a-fA-F]{6}$/.test(color || '')) raiz.style.setProperty('--acento', color);
  const n = nombre || CONFIG.nombre;
  document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = VERSION; });
  document.querySelectorAll('[data-nombre-gym]').forEach((el) => { el.textContent = n; });
  document.title = n;
  const origen = typeof m.logo === 'string' && m.logo.length <= 150000 && LOGO_VALIDO.test(m.logo) ? m.logo : CONFIG.logo;
  const logo = document.querySelector('[data-logo]');
  if (logo) {
    if (origen) { logo.src = origen; logo.hidden = false; } else { logo.hidden = true; }
  }
  const ini = n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'G';
  document.querySelectorAll('[data-iniciales]').forEach((el) => { el.textContent = ini; el.hidden = !!(logo && origen); });
}

// Crea un elemento: crear('div', {class:'x'}, 'texto', otroElemento)
export function crear(tag, props, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const h of hijos.flat(Infinity)) {
    if (h == null || h === false) continue;
    el.append(h.nodeType ? h : document.createTextNode(String(h)));
  }
  return el;
}

const ICONOS = {
  inicio: 'M3 11l9-8 9 8M5 10v10h14V10',
  socios: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21c0-4 4-6 8-6s8 2 8 6',
  cobrar: 'M3 7h18v10H3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  asistencia: 'M5 13l4 4L19 7',
  caja: 'M4 8l8-4 8 4v10l-8 4-8-4zM4 8l8 4 8-4M12 12v10',
  rutinas: 'M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12',
  avisos: 'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  reportes: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  configuracion: 'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4',
  mas: 'M5 12h.01M12 12h.01M19 12h.01',
  salir: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
};
export function icono(nombre) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONOS[nombre] || ICONOS.inicio);
  svg.append(p);
  return svg;
}
