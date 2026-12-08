// =====================================================================
// inactividad.js · Gestor Gym · cierra la sesión si nadie toca la pantalla
// =====================================================================
// Pensado para la PC compartida del mostrador. Se configura en config.js:
//   inactividad_min: 30   minutos sin tocar nada (0 = desactivado).
// Si el campo no está en config.js se usa 30. Un minuto antes (o la mitad
// del tiempo, si es menor) avisa en pantalla con una cuenta regresiva y un
// botón "Seguir trabajando". Cualquier clic, tecla, rueda o toque cuenta como
// actividad y cancela el aviso.
import { CONFIG } from './config.js?v=20';
import { crear } from './comun.js?v=20';

export const MINUTOS_POR_DEFECTO = 30;

export function minutosConfigurados() {
  const m = CONFIG.inactividad_min === undefined ? MINUTOS_POR_DEFECTO : Number(CONFIG.inactividad_min);
  return Number.isFinite(m) && m > 0 ? m : 0;
}

export function iniciarInactividad({ cerrar }) {
  const minutos = minutosConfigurados();
  if (!minutos) return () => {};

  const limite = minutos * 60000;
  const ventana = Math.min(60000, limite / 2);
  const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  let ultima = Date.now();
  let caja = null;
  let texto = null;
  let cerrando = false;

  const quitarAviso = () => { if (caja) { caja.remove(); caja = null; texto = null; } };
  const actividad = () => { if (cerrando) return; ultima = Date.now(); quitarAviso(); };

  function mostrarAviso(segundos) {
    if (!caja) {
      texto = crear('p', { id: 'inactividad-texto' });
      const seguir = crear('button', { type: 'button', class: 'boton', id: 'inactividad-seguir' }, 'Seguir trabajando');
      caja = crear('div', { id: 'aviso-inactividad', class: 'aviso-inactividad', role: 'alertdialog', 'aria-labelledby': 'inactividad-texto' }, texto, seguir);
      document.body.append(caja);
      seguir.focus();
    }
    texto.textContent = 'Tu sesión se va a cerrar por inactividad en ' + segundos + (segundos === 1 ? ' segundo.' : ' segundos.');
  }

  function revisar() {
    if (cerrando) return;
    const restante = limite - (Date.now() - ultima);
    if (restante <= 0) {
      cerrando = true;
      quitarAviso();
      cerrar();
    } else if (restante <= ventana) {
      mostrarAviso(Math.ceil(restante / 1000));
    }
  }

  eventos.forEach((e) => document.addEventListener(e, actividad, true));
  const reloj = setInterval(revisar, 1000);
  const alVolver = () => { if (!document.hidden) revisar(); };
  document.addEventListener('visibilitychange', alVolver);

  return () => {
    clearInterval(reloj);
    eventos.forEach((e) => document.removeEventListener(e, actividad, true));
    document.removeEventListener('visibilitychange', alVolver);
    quitarAviso();
  };
}
