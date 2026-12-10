// Listado de socios: todos juntos, con estado, filtros, búsqueda y (solo dueño) edición desde la lista.
import { crear, rpc, traducirError, enLinea } from '../comun.js?v=24';
import { diasEntre, fecha, hoyEn, plural } from '../formato.js?v=24';
import { campo, aviso, enviar, flash } from '../ui.js?v=24';
import { formAviso } from './avisos.js?v=24';

const FILTROS = [
  { id: 'todos', texto: 'Todos' },
  { id: 'activo', texto: 'Activos' },
  { id: 'pronto', texto: 'Vencen pronto' },
  { id: 'pendiente', texto: 'Pago pendiente' },
  { id: 'sinmem', texto: 'Sin membresía' },
  { id: 'congelado', texto: 'Congelados' },
  { id: 'baja', texto: 'De baja', soloDueno: true }
];

const ORDENES = [
  { id: 'apellido', texto: 'Orden: Apellido' },
  { id: 'atraso', texto: 'Orden: Más atrasados' },
  { id: 'vence', texto: 'Orden: Vence antes' }
];

// Texto sin tildes ni mayúsculas, para buscar.
const plano = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Estado de un socio del listado -> grupo (para filtrar), texto, detalle y color.
export function estadoLista(s, hoy, diasAviso) {
  switch (s.estado) {
    case 'baja': return { grupo: 'baja', texto: 'De baja', detalle: '', clase: 'neutro' };
    case 'sin_membresia': return { grupo: 'sinmem', texto: 'Sin membresía', detalle: 'No tiene una membresía activa', clase: 'neutro' };
    case 'congelada': return { grupo: 'congelado', texto: 'Congelado', detalle: 'Congelado hasta el ' + fecha(s.congelada_hasta), clase: 'frio' };
    case 'vencida':
      return { grupo: 'pendiente', texto: 'Pago pendiente', clase: 'mal',
        detalle: s.tiene_cobros === false ? 'Todavía no se le cobró la primera cuota'
          : 'Venció el ' + fecha(s.vence_el) + ' · hace ' + plural(s.dias_atraso, 'día', 'días') };
    case 'al_dia': {
      const d = s.vence_el && hoy ? diasEntre(hoy, s.vence_el) : null;
      const lim = Number.isInteger(diasAviso) ? diasAviso : 3;
      if (d !== null && d <= lim) {
        const cuando = d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : 'Vence el ' + fecha(s.vence_el) + ' (en ' + d + ' días)';
        return { grupo: 'pronto', texto: 'Vence pronto', detalle: cuando, clase: 'atencion' };
      }
      return { grupo: 'activo', texto: 'Activo', detalle: 'Vence el ' + fecha(s.vence_el), clase: 'ok' };
    }
    default: return { grupo: 'otro', texto: 'Estado desconocido', detalle: '', clase: 'neutro' };
  }
}

const porNombre = (a, b) => (a.apellido || '').localeCompare(b.apellido || '', 'es') || (a.nombre || '').localeCompare(b.nombre || '', 'es') || a.numero - b.numero;

// Ordena una copia de la lista. Los que no tienen dato para ese orden van al final.
export function ordenar(lista, orden) {
  const c = lista.slice();
  if (orden === 'atraso') {
    const dias = (s) => (s.estado === 'vencida' ? (Number.isFinite(s.dias_atraso) ? s.dias_atraso : 0) : -1);
    return c.sort((a, b) => (dias(b) - dias(a)) || porNombre(a, b));
  }
  if (orden === 'vence') {
    const v = (s) => (s.estado === 'al_dia' || s.estado === 'vencida') && s.vence_el ? s.vence_el : '9999-12-31';
    return c.sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : 0) || porNombre(a, b));
  }
  return c.sort(porNombre);
}

const pertenece = (grupo, filtro) => filtro === 'todos' || grupo === filtro || (filtro === 'activo' && grupo === 'pronto');

export function listado(contenedor, ctx) {
  let activa = true;
  const esDueno = ctx.perfil.rol === 'dueno';
  const hoy = hoyEn(ctx.zona);
  let socios = [];
  let filtro = ctx.filtroSocios && FILTROS.some((f) => f.id === ctx.filtroSocios) ? ctx.filtroSocios : 'todos';
  let editando = null;      // id del socio que se está editando
  let sucio = false;        // hay cambios sin guardar en el panel
  let orden = ctx.ordenSocios && ORDENES.some((o) => o.id === ctx.ordenSocios) ? ctx.ordenSocios : 'apellido';
  let boton = null;         // botón "Editar" que abrió el panel (para devolver el foco)

  const entrada = crear('input', { id: 'buscar', type: 'search', placeholder: 'N.º, DNI o nombre',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', maxlength: '60' });
  const selOrden = crear('select', { id: 'orden', 'aria-label': 'Ordenar por',
    onchange: () => { orden = selOrden.value; ctx.ordenSocios = orden; pintarLista(); } },
    ...ORDENES.map((o) => crear('option', { value: o.id }, o.texto)));
  selOrden.value = orden;
  const mensajes = crear('div', { class: 'zona-mensajes' });
  const chips = crear('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar por estado' });
  const estado = crear('div', { class: 'estado-busqueda', 'aria-live': 'polite' });
  const lista = crear('ul', { class: 'lista-socios', id: 'lista-socios' });
  const panel = crear('aside', { class: 'panel-edicion', id: 'panel-edicion', 'aria-label': 'Editar socio', hidden: true });
  const nuevo = crear('a', { href: '#/socios/nuevo', class: 'boton chico enlace-boton', id: 'btn-nuevo-socio' }, 'Nuevo socio');

  contenedor.replaceChildren(
    crear('div', { class: 'cabecera-vista' }, crear('h2', { class: 'solo-lectores' }, 'Socios'), nuevo),
    mensajes,
    crear('div', { class: 'tarjeta' }, crear('label', { for: 'buscar' }, 'Buscar socio'), entrada),
    chips,
    crear('div', { class: 'socios-layout' }, crear('div', { class: 'socios-columna' },
      crear('div', { class: 'fila-orden' }, estado, crear('label', { for: 'orden', class: 'solo-lectores' }, 'Ordenar por'), selOrden), lista), panel));
  flash(ctx, mensajes);

  const visibles = () => FILTROS.filter((f) => !f.soloDueno || esDueno);
  const info = (s) => estadoLista(s, hoy, ctx.diasAviso);

  function coincide(s, q) {
    if (!q) return true;
    // Solo números: es el N.º de socio exacto o, si tiene 5 cifras o más, parte del DNI.
    if (/^[0-9]+$/.test(q)) return String(s.numero) === q || (q.length >= 5 && String(s.dni || '').includes(q));
    const base = plano(s.apellido + ' ' + s.nombre + ' ' + s.nombre + ' ' + s.apellido);
    return q.split(/\s+/).every((t) => base.includes(t));
  }

  function pintarChips() {
    chips.replaceChildren(...visibles().map((f) => {
      const n = socios.filter((s) => pertenece(info(s).grupo, f.id)).length;
      return crear('button', { type: 'button', class: 'chip' + (f.id === filtro ? ' activo' : ''), 'data-filtro': f.id,
        'aria-pressed': f.id === filtro ? 'true' : 'false',
        onclick: () => { filtro = f.id; ctx.filtroSocios = f.id; pintarChips(); pintarLista(); } }, f.texto + ' · ' + n);
    }));
  }

  function fila(s) {
    const e = info(s);
    const cab = crear('a', { class: 'socio-cab', href: '#/socios/' + s.socio_id },
      crear('span', { class: 'socio-nombre' }, s.apellido + ', ' + s.nombre,
        s.dentro ? crear('span', { class: 'etiqueta adentro' }, 'Adentro') : null),
      crear('span', { class: 'socio-sub' }, 'N.º ' + s.numero + (s.plan ? ' · ' + s.plan : '') + ' · DNI ' + s.dni),
      crear('span', { class: 'pastilla ' + e.clase }, e.texto),
      crear('span', { class: 'socio-detalle-corto' }, e.detalle));
    const btn = esDueno
      ? crear('button', { type: 'button', class: 'boton secundario chico btn-editar-fila', 'data-socio': s.socio_id,
          'aria-label': 'Editar a ' + s.apellido + ', ' + s.nombre,
          onclick: (ev) => salirDelPanel(() => abrirEdicion(s, ev.currentTarget)) }, 'Editar')
      : null;
    const acciones = [];
    const pendiente = e.grupo === 'pendiente', pronto = e.grupo === 'pronto';
    if (esDueno && (pendiente || pronto)) {
      acciones.push(crear('a', { href: '#/cobrar/' + s.socio_id, class: 'boton chico enlace-boton btn-cobrar-fila', 'data-socio': s.socio_id,
        'aria-label': 'Cobrar a ' + s.apellido + ', ' + s.nombre }, 'Cobrar'));
    }
    if (ctx.edicion !== 'base' && (pronto || (pendiente && s.tiene_cobros !== false))) {
      acciones.push(crear('button', { type: 'button', class: 'boton secundario chico btn-wa-fila', 'data-socio': s.socio_id,
        'aria-label': 'Avisar por WhatsApp a ' + s.apellido + ', ' + s.nombre,
        onclick: (ev) => abrirAviso(s, ev.currentTarget, pendiente ? 'mora' : 'vencimiento') }, 'WhatsApp'));
    }
    if (btn) acciones.push(btn);
    return crear('li', { class: 'socio-item' + (s.socio_id === editando ? ' editando' : ''), 'data-socio': s.socio_id },
      crear('div', { class: 'socio-fila' }, cab, acciones.length ? crear('div', { class: 'socio-acciones' }, ...acciones) : null));
  }

  function pintarLista() {
    const q = plano(entrada.value.trim());
    ctx.busqueda = entrada.value.trim();
    const filas = ordenar(socios.filter((s) => pertenece(info(s).grupo, filtro) && coincide(s, q)), orden);
    lista.replaceChildren(...filas.map(fila));
    const total = socios.length;
    if (!total) estado.replaceChildren(crear('p', { class: 'suave' }, 'Todavía no hay socios cargados. Podés dar de alta al primero con «Nuevo socio».'));
    else if (!filas.length) estado.replaceChildren(crear('p', { class: 'suave' }, 'Ningún socio coincide con lo elegido.'),
      q ? crear('a', { href: '#/socios/nuevo', class: 'enlace-simple', id: 'alta-desde-vacio' }, 'Dar de alta a un socio nuevo') : null);
    else estado.replaceChildren(crear('p', { class: 'suave' },
      filas.length === total ? (total === 1 ? '1 socio.' : total + ' socios.') : filas.length + ' de ' + total + ' socios.'));
  }

  // Si hay cambios sin guardar pide confirmación antes de seguir; si no, sigue directo.
  function salirDelPanel(seguir) {
    if (!sucio) { seguir(); return; }
    const seguirEd = crear('button', { type: 'button', class: 'boton', id: 'dlg-seguir' }, 'Seguir editando');
    const descartar = crear('button', { type: 'button', class: 'boton secundario peligro', id: 'dlg-descartar' }, 'Descartar cambios');
    const fondo = crear('div', { class: 'dialogo-fondo', id: 'dlg-descarte' },
      crear('div', { class: 'dialogo', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-t', 'aria-describedby': 'dlg-d' },
        crear('h2', { id: 'dlg-t' }, '¿Descartar los cambios?'),
        crear('p', { id: 'dlg-d' }, 'Hay datos sin guardar. Si salís ahora, se pierden.'),
        seguirEd, descartar));
    const cerrarDlg = () => { fondo.remove(); };
    seguirEd.onclick = () => { cerrarDlg(); const f = panel.querySelector('input,textarea'); if (f) f.focus(); };
    descartar.onclick = () => { cerrarDlg(); sucio = false; seguir(); };
    fondo.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); seguirEd.click(); }
      if (ev.key === 'Tab') { ev.preventDefault(); (document.activeElement === seguirEd ? descartar : seguirEd).focus(); }
    });
    contenedor.append(fondo);
    seguirEd.focus();
  }

  function cerrarEdicion(devolverFoco) {
    sucio = false;
    if (typeof panel.limpiarAviso === 'function') { panel.limpiarAviso(); panel.limpiarAviso = null; }
    editando = null;
    panel.hidden = true;
    panel.replaceChildren();
    lista.querySelectorAll('.socio-item.editando').forEach((li) => li.classList.remove('editando'));
    if (devolverFoco && boton && boton.isConnected) boton.focus();
  }

  function abrirEdicion(s, btn) {
    sucio = false;
    if (typeof panel.limpiarAviso === 'function') { panel.limpiarAviso(); panel.limpiarAviso = null; }
    editando = s.socio_id; boton = btn;
    lista.querySelectorAll('.socio-item.editando').forEach((li) => li.classList.remove('editando'));
    const li = btn.closest('.socio-item'); if (li) li.classList.add('editando');
    const e = info(s);
    const nombre = crear('input', { id: 'e-nombre', type: 'text', maxlength: '60', value: s.nombre, required: true });
    const apellido = crear('input', { id: 'e-apellido', type: 'text', maxlength: '60', value: s.apellido, required: true });
    const dni = crear('input', { id: 'e-dni', type: 'text', inputmode: 'numeric', maxlength: '12', value: s.dni });
    const tel = crear('input', { id: 'e-tel', type: 'tel', inputmode: 'tel', maxlength: '20', value: s.telefono, required: true });
    const obs = crear('textarea', { id: 'e-obs', maxlength: '500', rows: '3' }); obs.value = s.observaciones || '';
    const err = crear('div', { 'aria-live': 'polite' });
    const aviso_sucio = crear('p', { class: 'aviso-cambios', id: 'e-sucio', hidden: true, role: 'status' }, 'Tenés cambios sin guardar.');
    const f = crear('form', { class: 'formulario', novalidate: true },
      campo('Apellido', apellido), campo('Nombre', nombre),
      campo('DNI', dni, 'Cambiarlo es poco frecuente: verificá que sea correcto.'),
      campo('Teléfono (WhatsApp)', tel, 'Con código de área, sin 0 y sin 15. Ejemplo: 2604123456.'),
      campo('Observaciones', obs), aviso_sucio, err,
      crear('div', { class: 'fila-botones' },
        crear('button', { type: 'submit', class: 'boton' }, 'Guardar cambios'),
        crear('button', { type: 'button', class: 'boton secundario', id: 'e-cancelar', onclick: () => salirDelPanel(() => cerrarEdicion(true)) }, 'Cancelar')));
    f.addEventListener('input', () => { sucio = true; aviso_sucio.hidden = false; });
    enviar(f, err, async () => {
      const args = { p_id: s.socio_id, p_nombre: nombre.value, p_apellido: apellido.value, p_telefono: tel.value, p_observaciones: obs.value.trim() };
      if (dni.value.replace(/\D/g, '') !== s.dni) args.p_dni = dni.value;
      await rpc('editar_socio', args);
      ctx.flash = 'Datos guardados.';
      cerrarEdicion(false);
      mensajes.replaceChildren(); flash(ctx, mensajes);
      await cargar(true);
    });
    panel.replaceChildren(
      crear('div', { class: 'panel-cab' },
        crear('h3', { id: 'panel-titulo' }, 'Editar socio N.º ' + s.numero),
        crear('button', { type: 'button', class: 'boton secundario chico', id: 'e-cerrar', 'aria-label': 'Cerrar edición', onclick: () => salirDelPanel(() => cerrarEdicion(true)) }, 'Cerrar')),
      crear('span', { class: 'pastilla ' + e.clase, style: 'display:inline-block' }, e.texto),
      f,
      crear('p', { class: 'panel-enlaces' }, crear('a', { href: '#/socios/' + s.socio_id, class: 'enlace-simple', id: 'e-ficha' }, 'Ver ficha completa: membresía, cobros y rutina')));
    panel.hidden = false;
    apellido.focus();
    panel.scrollIntoView({ block: 'nearest' });
  }

  // Aviso por WhatsApp desde la fila: reutiliza el panel y el mismo formulario que la pantalla Avisos.
  function abrirAviso(s, btn, tipo) {
    salirDelPanel(() => {
      sucio = false;
      if (typeof panel.limpiarAviso === 'function') { panel.limpiarAviso(); panel.limpiarAviso = null; }
      editando = s.socio_id; boton = btn;
      lista.querySelectorAll('.socio-item.editando').forEach((li) => li.classList.remove('editando'));
      const li = btn.closest('.socio-item'); if (li) li.classList.add('editando');
      const cerrar = () => cerrarEdicion(true);
      const f = formAviso({ ctx, socioId: s.socio_id, nombre: s.apellido + ', ' + s.nombre, tipo, cerrar,
        alRegistrar: async () => { ctx.flash = 'Aviso registrado.'; cerrarEdicion(false); mensajes.replaceChildren(); flash(ctx, mensajes); } });
      panel.limpiarAviso = f.limpiar;
      panel.replaceChildren(
        crear('div', { class: 'panel-cab' },
          crear('h3', { id: 'panel-titulo' }, tipo === 'mora' ? 'Avisar pago pendiente' : 'Avisar vencimiento'),
          crear('button', { type: 'button', class: 'boton secundario chico', id: 'e-cerrar', 'aria-label': 'Cerrar aviso', onclick: cerrar }, 'Cerrar')),
        f);
      panel.hidden = false;
      panel.scrollIntoView({ block: 'nearest' });
    });
  }

  panel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !ev.defaultPrevented) { ev.preventDefault(); salirDelPanel(() => cerrarEdicion(true)); } });

  async function cargar(silencioso) {
    if (!enLinea()) { estado.replaceChildren(aviso('Sin conexión a internet. No se puede cargar la lista hasta que vuelva.')); return; }
    if (!silencioso) estado.replaceChildren(crear('p', { class: 'suave' }, 'Cargando socios…'));
    try {
      const r = await rpc('listar_socios');
      if (!activa) return;
      socios = r.socios || [];
      pintarChips(); pintarLista();
      if (r.hay_mas) estado.append(aviso('Hay más socios de los que se pueden mostrar juntos: usá el buscador.', 'ok'));
    } catch (e) {
      if (!activa) return;
      estado.replaceChildren(aviso(traducirError(e)),
        crear('button', { type: 'button', class: 'boton secundario chico', id: 'reintentar', onclick: () => cargar() }, 'Reintentar'));
    }
  }

  entrada.addEventListener('input', pintarLista);
  entrada.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.preventDefault(); });
  if (ctx.busqueda) entrada.value = ctx.busqueda;
  pintarChips();
  cargar();
  return () => { activa = false; };
}
