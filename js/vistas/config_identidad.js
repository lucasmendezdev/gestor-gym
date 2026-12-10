// Configuración · Identidad (solo dueño): logo y color de la app. Se guarda en la base y se ve en todos los equipos.
import { crear, rpc, aplicarMarca, COLORES_MARCA, LOGO_VALIDO } from '../comun.js?v=24';
import { CONFIG } from '../config.js?v=24';
import { aviso, enviar, flash } from '../ui.js?v=24';

const LADO = 256;        // el logo se achica a 256 px de lado como máximo
const MAX = 140000;      // tope de caracteres (la base acepta hasta 150.000)

// Lee una imagen PNG/JPG, la achica y la devuelve como PNG en texto (data URL).
function prepararLogo(archivo) {
  return new Promise((resolve, reject) => {
    if (!archivo || !/^image\/(png|jpeg)$/.test(archivo.type)) { reject(new Error('El logo tiene que ser una imagen PNG o JPG.')); return; }
    if (archivo.size > 5 * 1024 * 1024) { reject(new Error('La imagen es demasiado pesada (hasta 5 MB).')); return; }
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo abrir la imagen: probá con otra.'));
      img.onload = () => {
        let lado = LADO;
        for (let i = 0; i < 4; i += 1) {
          const k = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/png');
          if (url.length <= MAX && LOGO_VALIDO.test(url)) { resolve(url); return; }
          lado = Math.round(lado * 0.6);
        }
        reject(new Error('El logo es muy complejo: probá con una imagen más simple.'));
      };
      img.src = String(lector.result);
    };
    lector.readAsDataURL(archivo);
  });
}

export function vistaIdentidad(contenedor, ctx) {
  const actual = ctx.marca || {};
  let color = COLORES_MARCA.some((c) => c.valor === actual.color_acento) ? actual.color_acento : (CONFIG.color_acento || COLORES_MARCA[0].valor);
  let logoNuevo = null;        // data URL elegido y todavía sin guardar
  let quitar = false;          // quitar el logo guardado
  let logoGuardado = actual.logo || null;   // el que está en la base ahora

  const mensajes = crear('div', { class: 'zona-mensajes' });
  const vista = crear('div', { class: 'logo-vista', id: 'logo-vista', 'aria-label': 'Vista previa del logo' });
  const archivo = crear('input', { id: 'i-archivo', type: 'file', accept: 'image/png,image/jpeg', class: 'solo-lectores' });
  const botonSubir = crear('label', { class: 'boton secundario', for: 'i-archivo', id: 'i-subir', role: 'button', tabindex: '0' }, 'Subir logo');
  const botonQuitar = crear('button', { type: 'button', class: 'boton secundario', id: 'i-quitar' }, 'Quitar logo');
  const errArchivo = crear('div', { 'aria-live': 'polite', id: 'i-error-archivo' });
  const paleta = crear('div', { class: 'paleta', role: 'radiogroup', 'aria-label': 'Color principal' });
  const prueba = crear('div', { class: 'prueba-color', id: 'i-prueba' },
    crear('span', { class: 'boton chico boton-muestra' }, 'Así se ven los botones'),
    crear('span', { class: 'etiqueta' }, 'Etiqueta'));
  const err = crear('div', { 'aria-live': 'polite' });

  function pintarLogo() {
    const origen = quitar ? null : (logoNuevo || logoGuardado);
    vista.replaceChildren(origen
      ? crear('img', { src: origen, alt: 'Logo del gimnasio' })
      : crear('span', { class: 'logo-sin' }, (ctx.negocio || 'G').trim().slice(0, 2).toUpperCase()));
    botonQuitar.hidden = !origen;
  }
  function pintarPaleta() {
    paleta.replaceChildren(...COLORES_MARCA.map((c) => crear('button', { type: 'button', class: 'muestra' + (c.valor === color ? ' elegida' : ''),
      role: 'radio', 'aria-checked': c.valor === color ? 'true' : 'false', 'aria-label': c.nombre, title: c.nombre, 'data-color': c.valor,
      onclick: () => { color = c.valor; pintarPaleta(); } })));
    prueba.style.setProperty('--acento', color);
  }

  archivo.addEventListener('change', async () => {
    errArchivo.replaceChildren();
    const f = archivo.files && archivo.files[0];
    if (!f) return;
    try { logoNuevo = await prepararLogo(f); quitar = false; pintarLogo(); }
    catch (e) { errArchivo.replaceChildren(aviso(e.message)); }
    archivo.value = '';
  });
  botonSubir.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); archivo.click(); } });
  botonQuitar.addEventListener('click', () => { logoNuevo = null; quitar = !!logoGuardado; pintarLogo(); });

  const f = crear('form', { class: 'formulario tarjeta', novalidate: true },
    crear('h3', {}, 'Logo'),
    crear('div', { class: 'fila-logo' }, vista, crear('div', { class: 'acciones-logo' }, botonSubir, archivo, botonQuitar,
      crear('p', { class: 'suave ayuda' }, 'PNG o JPG. Se achica solo; mejor si es cuadrado.'))),
    errArchivo,
    crear('h3', {}, 'Color principal'), paleta, prueba,
    crear('p', { class: 'suave ayuda' }, 'Son los colores del menú, los botones y los filtros. Los estados (mora, vence pronto) mantienen su color.'),
    err,
    crear('div', { class: 'fila-botones' }, crear('button', { type: 'submit', class: 'boton', id: 'i-guardar' }, 'Guardar cambios')));
  enviar(f, err, async () => {
    const args = { p_color: color };
    if (logoNuevo) args.p_logo = logoNuevo;
    else if (quitar) args.p_quitar_logo = true;
    const r = await rpc('editar_identidad', args);
    ctx.marca = { color_acento: r.color_acento || null, logo: r.logo || null };
    logoGuardado = r.logo || null; logoNuevo = null; quitar = false;
    aplicarMarca(ctx.negocio, ctx.marca);
    ctx.flash = 'Identidad guardada.';
    mensajes.replaceChildren(); flash(ctx, mensajes);
    pintarLogo();
  });

  contenedor.replaceChildren(
    crear('p', {}, crear('a', { href: '#/configuracion', class: 'enlace-simple' }, '← Volver a Configuración')),
    crear('div', { class: 'cabecera-vista' }, crear('h2', {}, 'Identidad del gimnasio')),
    mensajes, f);
  pintarLogo(); pintarPaleta();
  return () => {};
}
