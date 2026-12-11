// Pantalla de inicio: resumen del día. Recepción ve contadores; el dueño, además, el dinero.
import { crear, rpc, traducirError, enLinea } from '../comun.js?v=24';
import { moneda, fechaLarga, plural } from '../formato.js?v=24';

function tarjeta(titulo, valor, nota, clase, href) {
  return crear(href ? 'a' : 'div', { class: 'dato ' + (clase || '') + (href ? ' enlace-dato' : ''), href: href || null },
    crear('div', { class: 'dato-titulo' }, titulo),
    crear('div', { class: 'dato-valor' }, valor),
    nota ? crear('div', { class: 'dato-nota' }, nota) : null);
}

function textoCaja(c) {
  if (!c.hay_caja) return { v: 'Sin abrir', n: 'No hay caja abierta', clase: '' };
  if (c.de_dia_anterior) return { v: 'Abierta de ayer', n: 'Hay que cerrarla (la cierra el dueño)', clase: 'alerta' };
  return { v: 'Abierta', n: '', clase: 'bueno' };
}

// Enlace a Socios con un filtro ya aplicado (y sin búsqueda previa que lo esconda).
function enlaceSocios(ctx, filtro, texto, clase, extra) {
  return crear('a', Object.assign({ href: '#/socios', class: clase, 'data-filtro': filtro,
    onclick: () => { ctx.filtroSocios = filtro; ctx.busqueda = ''; } }, extra || {}), texto);
}

function tarjetaAtencion(ctx, { tipo, titulo, n, nota, vacio, filtro, rutaAvisos, base, color }) {
  const botones = [];
  if (n > 0) {
    botones.push(enlaceSocios(ctx, filtro, 'Ver lista', 'boton enlace-boton', { 'data-accion': 'ver' }));
    if (!base) botones.push(crear('a', { href: rutaAvisos, class: 'boton secundario enlace-boton', 'data-accion': 'avisar' }, 'Avisar por WhatsApp'));
  }
  return crear('div', { class: 'tarjeta-atencion ' + (n > 0 ? color : ''), 'data-tipo': tipo },
    crear('div', { class: 'atencion-datos' },
      crear('div', { class: 'dato-titulo' }, titulo),
      crear('div', { class: 'dato-valor' }, String(n)),
      crear('div', { class: 'dato-nota' }, n > 0 ? nota : vacio)),
    botones.length ? crear('div', { class: 'atencion-botones' }, ...botones) : null);
}

function pintarResumen(cont, r, ctx) {
  const caja = textoCaja(r.caja);
  const base = ctx.edicion === 'base';
  const esDueno = ctx.perfil.rol === 'dueno';
  const dias = plural(r.dias_aviso_vencimiento, 'día', 'días');
  const sinAvisar = (n) => (base ? '' : ' · ' + n + ' sin avisar');
  const hoy = [
    tarjeta('Socios activos', String(r.socios_activos), '', '', '#/socios'),
    tarjeta('Adentro ahora', String(r.adentro_ahora), '', '', '#/asistencia'),
    tarjeta('Entraron hoy', String(r.entraron_hoy), '', '', '#/asistencia'),
  ];
  if (r.dinero) hoy.push(tarjeta('Altas del mes', String(r.dinero.altas_del_mes)));
  // Recepción no ve el dinero: la caja se le muestra solo como estado.
  if (!esDueno) hoy.push(tarjeta('Caja', caja.v, caja.n, (caja.clase ? caja.clase + ' ' : '') + 'ancho'));
  // Los datos sin enlace de Socios/Asistencia: se marcan para que "Socios activos" use el filtro Activos.
  const bloques = [
    crear('p', { class: 'fecha-hoy' }, fechaLarga(r.fecha)),
    crear('h2', { class: 'subtitulo' }, 'Requieren atención'),
    crear('div', { class: 'grilla-atencion', 'data-bloque': 'atencion' },
      tarjetaAtencion(ctx, { tipo: 'mora', titulo: 'En mora', n: r.en_mora, color: 'alerta', filtro: 'pendiente', rutaAvisos: '#/avisos/mora', base,
        nota: (base ? 'Con cuota vencida' : r.en_mora_sin_avisar + ' sin avisar'), vacio: 'Nadie vencido' }),
      tarjetaAtencion(ctx, { tipo: 'pronto', titulo: 'Vencen pronto', n: r.vencen_pronto, color: 'atencion', filtro: 'pronto', rutaAvisos: '#/avisos', base,
        nota: 'En los próximos ' + dias + sinAvisar(r.vencen_pronto_sin_avisar), vacio: 'Nadie vence en los próximos ' + dias })),
    crear('h2', { class: 'subtitulo' }, 'Hoy en el gimnasio'),
    crear('div', { class: 'grilla-datos', 'data-bloque': 'operacion' }, ...hoy),
  ];
  // "Socios activos" abre la lista ya filtrada por Activos.
  if (r.dinero) {
    const d = r.dinero;
    const medios = d.cobrado_hoy_por_medio || [];
    bloques.push(
      crear('div', { class: 'cabecera-dinero' },
        crear('h2', { class: 'subtitulo' }, 'Dinero de hoy'),
        crear('div', { class: 'estado-caja', id: 'estado-caja' },
          crear('span', { class: 'pastilla ' + (caja.clase === 'alerta' ? 'mal' : caja.clase === 'bueno' ? 'ok' : 'atencion') }, 'Caja: ' + caja.v.toLowerCase()),
          crear('a', { href: '#/caja', class: 'boton chico enlace-boton', id: 'ir-caja' }, r.caja.hay_caja ? 'Ir a Caja' : 'Abrir caja'))),
      crear('div', { class: 'grilla-datos', 'data-bloque': 'dinero' },
        tarjeta('Cobrado hoy', moneda(d.cobrado_hoy), 'En efectivo: ' + moneda(d.cobrado_hoy_efectivo)),
        tarjeta('Otros ingresos', moneda(d.ingresos_hoy)),
        tarjeta('Gastos', moneda(d.gastos_hoy)),
        tarjeta('Retiros', moneda(d.retiros_hoy))),
      medios.length
        ? crear('div', { class: 'tarjeta lista-medios' },
            crear('h3', {}, 'Cobrado por medio de pago'),
            crear('ul', {}, medios.map((m) => crear('li', {}, crear('span', {}, m.medio), crear('strong', {}, moneda(m.total))))))
        : null);
  }
  cont.replaceChildren(...bloques.filter(Boolean));
  // Socios activos → filtro Activos.
  const act = cont.querySelector('[data-bloque="operacion"] a[href="#/socios"]');
  if (act) act.addEventListener('click', () => { ctx.filtroSocios = 'activo'; ctx.busqueda = ''; });
}

export function vistaInicio(contenedor, ctx) {
  let activa = true;
  let cargando = false;
  let ultima = 0;
  const zona = crear('div', { class: 'zona-resumen', 'aria-live': 'polite' });
  const boton = crear('button', { type: 'button', class: 'boton secundario chico', id: 'actualizar' }, 'Actualizar');
  const saludo = crear('div', { class: 'cabecera-vista' },
    crear('div', {}, crear('h2', {}, 'Hola, ' + ctx.perfil.nombre), crear('p', { class: 'suave', id: 'rol-linea' }, ctx.negocio)),
    boton);
  contenedor.replaceChildren(saludo, zona);

  async function cargar() {
    if (cargando || !activa) return;
    if (!enLinea()) {
      zona.replaceChildren(crear('div', { class: 'tarjeta' }, crear('p', { class: 'error-texto' }, 'Sin conexión a internet. Cuando vuelva, tocá Actualizar.')));
      return;
    }
    cargando = true; boton.disabled = true;
    if (!zona.firstChild) zona.replaceChildren(crear('p', { class: 'suave' }, 'Cargando…'));
    try {
      const r = await rpc('resumen_de_inicio');
      if (!activa) return;
      pintarResumen(zona, r, ctx);
      ultima = Date.now();
    } catch (e) {
      if (!activa) return;
      zona.replaceChildren(crear('div', { class: 'tarjeta' }, crear('p', { class: 'error-texto' }, traducirError(e))));
    } finally { cargando = false; boton.disabled = false; }
  }

  boton.addEventListener('click', cargar);
  const alVolver = () => { if (!document.hidden && Date.now() - ultima > 30000) cargar(); };
  document.addEventListener('visibilitychange', alVolver);
  window.addEventListener('online', cargar);
  cargar();
  return () => { activa = false; document.removeEventListener('visibilitychange', alVolver); window.removeEventListener('online', cargar); };
}
