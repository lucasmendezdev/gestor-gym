// Listado de socios: todos juntos, con estado, filtros, búsqueda y (solo dueño) edición desde la lista.
import { crear, rpc, traducirError, enLinea } from '../comun.js?v=20';
import { diasEntre, fecha, hoyEn, plural } from '../formato.js?v=20';
import { campo, aviso, enviar, flash } from '../ui.js?v=20';

const FILTROS = [
  { id: 'todos', texto: 'Todos' },
  { id: 'activo', texto: 'Activos' },
  { id: 'pronto', texto: 'Vencen pronto' },
  { id: 'pendiente', texto: 'Pago pendiente' },
  { id: 'sinmem', texto: 'Sin membresía' },
  { id: 'congelado', texto: 'Congelados' },
  { id: 'baja', texto: 'De baja', soloDueno: true }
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

const pertenece = (grupo, filtro) => filtro === 'todos' || grupo === filtro || (filtro === 'activo' && grupo === 'pronto');

export function listado(contenedor, ctx) {
  let activa = true;
  const esDueno = ctx.perfil.rol === 'dueno';
  const hoy = hoyEn(ctx.zona);
  let socios = [];
  let filtro = ctx.filtroSocios && FILTROS.some((f) => f.id === ctx.filtroSocios) ? ctx.filtroSocios : 'todos';
  let editando = null;      // id del socio que se está editando
  let boton = null;         // botón "Editar" que abrió el panel (para devolver el foco)

  const entrada = crear('input', { id: 'buscar', type: 'search', placeholder: 'N.º de socio, DNI, apellido o nombre',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', maxlength: '60' });
  const mensajes = crear('div', { class: 'zona-mensajes' });
  const chips = crear('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar por estado' });
  const estado = crear('div', { class: 'estado-busqueda', 'aria-live': 'polite' });
  const lista = crear('ul', { class: 'lista-socios', id: 'lista-socios' });
  const panel = crear('aside', { class: 'panel-edicion', id: 'panel-edicion', 'aria-label': 'Editar socio', hidden: true });
  const nuevo = crear('a', { href: '#/socios/nuevo', class: 'boton chico enlace-boton', id: 'btn-nuevo-socio' }, 'Nuevo socio');

  contenedor.replaceChildren(
    crear('div', { class: 'cabecera-vista' }, crear('h2', {}, 'Socios'), nuevo),
    mensajes,
    crear('div', { class: 'tarjeta' }, crear('label', { for: 'buscar' }, 'Buscar socio'), entrada),
    chips,
    crear('div', { class: 'socios-layout' }, crear('div', { class: 'socios-columna' }, estado, lista), panel));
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
          onclick: (ev) => abrirEdicion(s, ev.currentTarget) }, 'Editar')
      : null;
    return crear('li', { class: 'socio-item' + (s.socio_id === editando ? ' editando' : ''), 'data-socio': s.socio_id },
      crear('div', { class: 'socio-fila' }, cab, btn));
  }

  function pintarLista() {
    const q = plano(entrada.value.trim());
    ctx.busqueda = entrada.value.trim();
    const filas = socios.filter((s) => pertenece(info(s).grupo, filtro) && coincide(s, q));
    lista.replaceChildren(...filas.map(fila));
    const total = socios.length;
    if (!total) estado.replaceChildren(crear('p', { class: 'suave' }, 'Todavía no hay socios cargados. Podés dar de alta al primero con «Nuevo socio».'));
    else if (!filas.length) estado.replaceChildren(crear('p', { class: 'suave' }, 'Ningún socio coincide con lo elegido.'),
      q ? crear('a', { href: '#/socios/nuevo', class: 'enlace-simple', id: 'alta-desde-vacio' }, 'Dar de alta a un socio nuevo') : null);
    else estado.replaceChildren(crear('p', { class: 'suave' },
      filas.length === total ? (total === 1 ? '1 socio.' : total + ' socios.') : filas.length + ' de ' + total + ' socios.'));
  }

  function cerrarEdicion(devolverFoco) {
    editando = null;
    panel.hidden = true;
    panel.replaceChildren();
    lista.querySelectorAll('.socio-item.editando').forEach((li) => li.classList.remove('editando'));
    if (devolverFoco && boton && boton.isConnected) boton.focus();
  }

  function abrirEdicion(s, btn) {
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
    const f = crear('form', { class: 'formulario', novalidate: true },
      campo('Apellido', apellido), campo('Nombre', nombre),
      campo('DNI', dni, 'Cambiarlo es poco frecuente: verificá que sea correcto.'),
      campo('Teléfono (WhatsApp)', tel, 'Con código de área, sin 0 y sin 15. Ejemplo: 2604123456.'),
      campo('Observaciones', obs), err,
      crear('div', { class: 'fila-botones' },
        crear('button', { type: 'submit', class: 'boton' }, 'Guardar cambios'),
        crear('button', { type: 'button', class: 'boton secundario', id: 'e-cancelar', onclick: () => cerrarEdicion(true) }, 'Cancelar')));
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
        crear('button', { type: 'button', class: 'boton secundario chico', id: 'e-cerrar', 'aria-label': 'Cerrar edición', onclick: () => cerrarEdicion(true) }, 'Cerrar')),
      crear('span', { class: 'pastilla ' + e.clase, style: 'display:inline-block' }, e.texto),
      f,
      crear('p', { class: 'panel-enlaces' }, crear('a', { href: '#/socios/' + s.socio_id, class: 'enlace-simple', id: 'e-ficha' }, 'Ver ficha completa: membresía, cobros y rutina')));
    panel.hidden = false;
    apellido.focus();
    panel.scrollIntoView({ block: 'nearest' });
  }

  panel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); cerrarEdicion(true); } });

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
