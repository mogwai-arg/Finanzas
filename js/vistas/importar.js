// =====================================================================
// vistas/importar.js — traer un resumen de tarjeta entero de una vez.
//
// El parser (resumen.js) ya existia y estaba probado, pero no habia forma de
// usarlo desde la app: habia que cargar cada consumo a mano. Aca se pega el
// texto del PDF y sale todo junto: las seis fechas del ciclo, los consumos,
// las cuotas y los impuestos.
// =====================================================================
import { h, icono, hoja, aviso, campo, select } from '../ui.js';
import { state, guardar, guardarVarios } from '../db.js';
import { sincronizarAjustes } from '../ajuste-resumen.js';
import * as F from '../finance.js';
import { parseResumen, parsePegado, aMovimientos,
         esPercepcionDeGanancias } from '../resumen.js';
import { plata, aFecha } from '../formato.js';

const MARCAS = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex' };

/**
 * `archivo` opcional: cuando el resumen ya vino del correo, se abre con el
 * PDF adentro y no hay nada que elegir.
 */
export function formImportarResumen(yaBajado = null) {
  const texto = h('textarea', {
    rows: '7', placeholder: 'Pegá acá el texto del resumen…',
    // 16px o mas: por debajo de eso iOS hace zoom al tocar el campo y hay que
    // volver a achicar con los dedos.
    style: { width: '100%', fontSize: '16px', lineHeight: '1.45',
             fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace',
             padding: '11px 12px', resize: 'vertical' }
  });
  const salida = h('div');
  const pie = h('div.fila', { style: { marginTop: '4px' } });

  // Elegir el PDF y listo: abrirlo, seleccionar todo y pegar era el paso más
  // molesto de los que quedaban, y encima en el teléfono es incómodo.
  const archivo = h('input', { type: 'file', accept: 'application/pdf,.pdf,.txt',
                               style: { display: 'none' },
                               onchange: e => leerArchivo(e.target.files[0]) });
  const estado = h('div.small.mut', { style: { marginTop: '10px', lineHeight: '1.45' } });

  // La clave del PDF vive en ESTE teléfono y no en la base: es un dato
  // personal —casi siempre el DNI— y no hace falta que viaje a ningún lado
  // para abrir un archivo que ya está acá.
  const CLAVE_KEY = 'bishusha.clavePdf';
  const claveGuardada = () => { try { return localStorage.getItem(CLAVE_KEY) || ''; }
                                catch { return ''; } };

  async function leerArchivo(f, { clave } = {}) {
    if (!f) return;
    salida.replaceChildren(); pie.replaceChildren();
    if (f.name && /\.txt$/i.test(f.name)) {
      texto.value = await f.text();
      estado.textContent = `${f.name} · listo`;
      leer(); return;
    }
    estado.textContent = 'Abriendo el PDF…';
    try {
      const { textoDePDF } = await import('../pdf.js');
      texto.value = await textoDePDF(f, {
        clave: clave ?? claveGuardada(),
        alAvanzar: (n, total) => { estado.textContent = `Leyendo página ${n} de ${total}…`; }
      });
      if (clave) { try { localStorage.setItem(CLAVE_KEY, clave); } catch { /* modo privado */ } }
      if (texto.value.replace(/\s/g, '').length < 40) {
        estado.textContent = 'Ese PDF no tiene texto adentro: es una imagen. ' +
          'Probá bajarlo desde la web del banco, que suele darlo con texto.';
        return;
      }
      estado.textContent = `${f.name || 'El resumen'} · ${texto.value.split('\n').length} líneas leídas`;
      leer();
    } catch (e) {
      if (e?.name === 'PideClave') { pedirClave(f); return; }
      // El error de verdad, no "no pude": puede ser el archivo, puede ser el
      // navegador, y desde afuera se ven igual. Sin decirlo no hay forma de
      // arreglarlo, ni de que me lo cuenten.
      estado.replaceChildren(
        h('div', 'No pude abrir el PDF. Podés abrirlo vos, copiar el texto y pegarlo acá.'),
        h('div', { style: { marginTop: '7px', fontFamily: 'ui-monospace, monospace',
                            fontSize: '11px', color: 'var(--tx3)', lineHeight: '1.5',
                            wordBreak: 'break-word' } },
          `${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 160)}`,
          // La primera línea del stack dice en qué archivo y en qué función
          // pasó. Sin eso, "undefined is not a function" puede ser cualquier
          // cosa de un archivo de medio megabyte.
          e?.stack ? h('div', { style: { marginTop: '5px', opacity: '.75' } },
            String(e.stack).split('\n').slice(0, 3).join(' ⏎ ').slice(0, 260)) : null));
      console.warn('pdf', e);
    }
  }

  /** El resumen viene con clave: se pide una vez y queda en este teléfono. */
  function pedirClave(f) {
    const inp = h('input', { type: 'password', inputmode: 'numeric',
                             placeholder: 'Suele ser tu DNI, sin puntos',
                             value: claveGuardada() });
    const btn = h('button.btn', { style: { marginTop: '14px' } }, 'Abrir el resumen');
    btn.onclick = () => { cerrarClave(); leerArchivo(f, { clave: inp.value.trim() }); };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') btn.click(); });

    const cerrarClave = hoja('El resumen tiene clave', h('div',
      h('div.small.mut', { style: { lineHeight: '1.55', marginBottom: '14px' } },
        'Los bancos protegen el PDF, casi siempre con el DNI sin puntos. ',
        'Queda guardada en este teléfono nada más: no viaja a ningún lado.'),
      campo('Contraseña del PDF', inp), btn));
    estado.textContent = 'El PDF tiene contraseña.';
  }

  const cerrar = hoja('Importar un resumen', h('div',
    h('div.small.mut', { style: { lineHeight: '1.5', marginBottom: '12px' } },
      'Elegí el PDF que te manda el banco y la app lo lee sola: los consumos, ',
      'las cuotas, los impuestos y las seis fechas del ciclo. Lo que ya esté ',
      'cargado no se duplica ni se pisa.'),
    h('button.btn', { onclick: () => archivo.click() },
      icono('recibo', 17), 'Elegir el PDF del resumen'),
    archivo, estado,
    h('div.small.mut', { style: { margin: '18px 0 8px', textAlign: 'center' } }, 'o pegalo a mano'),
    texto,
    h('button.btn.sec', { style: { marginTop: '10px' }, onclick: () => leer() },
      icono('buscar', 16), 'Leer lo pegado'),
    salida, pie));

  // Si el resumen llegó por correo, se lee solo: el paso de elegir el archivo
  // es justamente el que la app se ahorra.
  if (yaBajado) setTimeout(() => leerArchivo(yaBajado), 0);

  function leer() {
    salida.replaceChildren(); pie.replaceChildren();
    let r = parseResumen(texto.value);

    // Si no es un resumen, puede ser la lista de movimientos copiada de la
    // app del banco: otro formato, en vertical, que es lo unico que hay
    // mientras el resumen no cierra.
    if (!r || (!r.consumos.length && !r.impuestos.length)) {
      const p = parsePegado(texto.value);
      if (p.consumos.length) r = p;
    }

    if (!r) {
      salida.append(nota('No reconocí esto. Leo el resumen en PDF de Galicia —Visa y ' +
        'Mastercard— y también la lista de movimientos copiada de la app del banco. ' +
        'Fijate que hayas copiado el texto entero.'));
      return;
    }
    if (!r.consumos.length && !r.impuestos.length) {
      salida.append(nota('Lo reconocí, pero no encontré consumos. Suele pasar cuando ' +
        'se copia solo la primera hoja.'));
      return;
    }
    previsualizar(r);
  }

  function previsualizar(r) {
    // Elegir la tarjeta: se propone la que coincide en marca y últimos cuatro.
    const tarjetas = state.accounts.filter(a => a.tipo === 'credito' && a.activo !== false);
    const propuesta = tarjetas.find(a => a.marca === r.marca &&
      (!r.ultimos4 || !a.ultimos4 || a.ultimos4 === r.ultimos4)) ||
      tarjetas.find(a => a.marca === r.marca);

    // Lo pegado de la app no dice de que tarjeta es: no trae marca, ni
    // ultimos cuatro, ni ciclo. Entonces no se ofrece crear una —quedaria
    // una tarjeta llamada "pegado", sin cierre y sin nada— y hay que elegir
    // una de las que ya estan.
    const dePegado = r.marca === 'pegado';
    const nombreNuevo = r.producto || MARCAS[r.marca] || r.marca;
    const cual = select([
      ...tarjetas.map(a => ({ value: a.id, label: a.nombre })),
      dePegado ? null
        : { value: 'nueva', label: `Crear una nueva (${nombreNuevo}${r.ultimos4 ? ' · ' + r.ultimos4 : ''})` }
    ].filter(Boolean), { value: propuesta?.id || (dePegado ? tarjetas[0]?.id : 'nueva') });

    // Los resúmenes de Mastercard no imprimen los últimos cuatro en ningún
    // lado. En vez de dejar la tarjeta sin número, se piden acá.
    const u4 = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4',
                            placeholder: '9817', value: propuesta?.ultimos4 || '' });
    const pedirU4 = !r.ultimos4 && !dePegado;

    const movs = aMovimientos(r, null);
    const yaEstan = new Set(state.transactions.map(t => t.externo_id).filter(Boolean));
    const nuevos = movs.filter(m => !yaEstan.has(m.externo_id));
    const repetidos = movs.length - nuevos.length;
    const enCuotas = nuevos.filter(m => m.cuotas > 1).length;

    // Los que ya anotaste a mano no se cargan de nuevo: se completan con lo
    // que dice el resumen. Anotar en el momento y despues importar es el uso
    // normal, no un error.
    //
    // Pero el parecido es por importe y fecha, y con eso no alcanza: dos
    // cafes del mismo dia por el mismo precio son dos cafes, no uno. Antes
    // se decidia solo y lo unico que se veia era "3, se completan"; cuando
    // se equivocaba, el consumo desaparecia y no habia como saber cual.
    // Ahora se muestran los dos, uno al lado del otro, y decide quien los
    // hizo.
    const decisiones = new Map();
    const pares = propuesta ? planear(nuevos, propuesta.id).pares : [];
    const reconocidos = () => pares.filter(x => decisiones.get(x.m.externo_id) !== false).length;

    const resumenPares = h('div.small.mut', { style: { lineHeight: '1.5' } });
    const botonImportar = h('button.btn');
    const repintar = () => {
      const unidos = reconocidos();
      const aparte = pares.length - unidos;
      resumenPares.textContent = !aparte
        ? (pares.length === 1
            ? 'Se toma como el mismo: el del resumen completa al que ya tenías.'
            : `Los ${pares.length} se toman como los mismos: el del resumen completa al que ya tenías.`)
        : `${unidos} de ${pares.length} se ${unidos === 1 ? 'une' : 'unen'} · ` +
          `${aparte} ${aparte === 1 ? 'entra' : 'entran'} como consumo aparte.`;
      botonImportar.textContent = `Importar ${nuevos.length - unidos} movimientos`;
    };

    const unDato = (f, com, monto, moneda, extra) =>
      `${dia(f)} · ${String(com || '').slice(0, 26)} · ${plata(moneda === 'USD' ? monto : Math.round(monto), moneda)}${extra || ''}`;

    const listaPares = !pares.length ? null : h('section', { style: { marginTop: '16px' } },
      h('div.ghead', pares.length === 1 ? '¿Es el mismo consumo?' : '¿Son los mismos consumos?'),
      h('div.grp', pares.map(({ m, previo }) => {
        const chk = h('input', { type: 'checkbox', checked: true,
          onchange: () => { decisiones.set(m.externo_id, chk.checked); repintar(); } });
        const dosLineas = h('div.m',
          h('div.t', m.comercio || m.descripcion),
          h('div.s', 'del resumen: ' +
            unDato(m.fecha, m.comercio, m.monto, m.moneda,
                   m.cuotas > 1 ? ` · ${m.cuotas} cuotas` : '')),
          h('div.s', 'ya cargado: ' +
            unDato(previo.fecha, previo.comercio || previo.descripcion,
                   previo.monto, previo.moneda || 'ARS',
                   ((Number(previo.cuotas) || 1) > 1 ? ` · ${previo.cuotas} cuotas` : '') +
                   (previo.account_id ? '' : ' · sin cuenta'))),
          // Cambiarle el importe a algo que ya estaba cargado no se hace en
          // silencio, por mas que el de antes este mal.
          esElImporteDeUnaCuota(previo, m)
            ? h('div.s', { style: { color: 'var(--amb)' } },
                'eso es el importe de una cuota, no el de la compra: se corrige a ' +
                plata(Math.round(m.monto), m.moneda))
            : null);
        return h('label.li', { style: { padding: '11px 0', alignItems: 'flex-start' } },
          dosLineas, chk);
      })),
      resumenPares);

    // Con .filter: `append` convierte un null en el texto "null" y lo escribe
    // en la pantalla. h() los saltea, append no.
    salida.append(...[
      h('div.grp', { style: { marginTop: '14px' } },
        dato('Qué leí', dePegado ? 'Movimientos pegados de la app'
          : `${r.producto || MARCAS[r.marca] || r.marca}${r.ultimos4 ? ' · ' + r.ultimos4 : ''}`),
        r.ciclo ? dato('Cierre', `${dia(r.ciclo.cierre)} · vence ${dia(r.ciclo.vencimiento)}`) : null,
        // Lo que no se entendio se dice y se muestra: callarlo seria perder
        // consumos sin que nadie se entere.
        r.sinLeer?.length ? dato('No pude leer',
          `${r.sinLeer.length} ${r.sinLeer.length === 1 ? 'bloque' : 'bloques'} · abajo`) : null,
        r.total.ars != null ? dato('Total a pagar', plata(r.total.ars)) : null,
        r.total.usd ? dato('En dólares', plata(r.total.usd, 'USD')) : null,
        dato('Consumos nuevos', String(nuevos.length) + (enCuotas ? ` · ${enCuotas} en cuotas` : '')),
        repetidos ? dato('Ya importados', `${repetidos}, no se repiten`) : null,
        pares.length ? dato('Parecidos a algo que ya tenías',
                            `${pares.length} · decidís abajo`) : null,
        r.impuestos.length ? dato('Impuestos', `${r.impuestos.length} · ${plata(sumaImp(r), 'ARS', { signo: true })}`) : null),
      h('div', { style: { marginTop: '14px' } }, campo('Cargar todo en', cual),
        pedirU4 ? h('div',
          campo('Últimos 4 de la tarjeta', u4),
          h('div.small.mut', { style: { marginTop: '-12px', marginBottom: '16px', lineHeight: '1.45' } },
            'Este resumen no los trae. Sirven para reconocer la tarjeta después.')) : null),
      listaPares,
      r.sinLeer?.length ? h('section', { style: { marginTop: '16px' } },
        h('div.ghead', 'Esto no lo entendí'),
        h('div.grp.pad',
          h('div.small.mut', { style: { lineHeight: '1.5', marginBottom: '9px' } },
            'Los importes y los comercios no me dieron la misma cantidad, así que no ',
            'los emparejo a ojo. Cargá estos a mano:'),
          ...r.sinLeer.map(b => h('div', { style: { fontSize: '12.5px', marginTop: '7px',
                                                    fontFamily: 'ui-monospace, monospace',
                                                    color: 'var(--tx2)' } },
            b.join(' · ').slice(0, 120)))))
        : null,
      h('div.small.mut', { style: { lineHeight: '1.5', marginTop: '14px' } },
        r.ciclo ? 'También se guardan las seis fechas del ciclo en la tarjeta: son las que mandan sobre el día fijo de cierre. ' : '',
        enCuotas
          ? `Los consumos entran confirmados —el banco ya los cobró—; ${enCuotas === 1 ? 'la compra en cuotas queda' : 'las ' + enCuotas + ' compras en cuotas quedan'} para revisar.`
          : 'Los consumos entran confirmados: el banco ya los cobró.')
    ].filter(Boolean));

    botonImportar.onclick = () => importar(r, cual.value, nuevos, u4.value.trim(), decisiones);
    botonImportar.textContent = nuevos.length
      ? `Importar ${nuevos.length - reconocidos()} movimientos`
      : 'Guardar las fechas del ciclo';
    if (pares.length) repintar();
    pie.append(botonImportar);
  }

  async function importar(r, destino, nuevos, ultimos4, decisiones = null) {
    const u4 = r.ultimos4 || ultimos4 || null;
    let cuenta = state.accounts.find(a => a.id === destino);
    if (!cuenta) {
      cuenta = await guardar('accounts', {
        nombre: `${r.producto || MARCAS[r.marca] || r.marca}${u4 ? ' ' + u4 : ''}`,
        tipo: 'credito', moneda: 'ARS', banco: 'Galicia', marca: r.marca,
        ultimos4: u4, limite: null,
        cierre_dia: null, vencimiento_dia: null, ciclos: [],
        saldo_inicial: 0, saldo_al: null,
        activo: true, orden: state.accounts.length + 1
      });
    }

    const cambios = {};
    if (r.ciclo) cambios.ciclos = mezclarCiclos(cuenta.ciclos, r.ciclo);
    if (u4 && cuenta.ultimos4 !== u4) cambios.ultimos4 = u4;
    if (Object.keys(cambios).length) cuenta = await guardar('accounts', { ...cuenta, ...cambios });

    // Un consumo del resumen no es una adivinanza: el banco ya lo cobró, con
    // fecha e importe. Entra confirmado. La excepción son las cuotas, que si
    // entran mal arrastran el error doce meses: esas sí van al mazo.
    const { filas, adoptados } = planear(nuevos, cuenta.id, decisiones);

    // Los impuestos y percepciones también se pagan: entran como un gasto más.
    for (const i of r.impuestos) {
      // Menos uno. La percepción del 30% a cuenta de Ganancias sobre los
      // consumos en dólares no se paga si el resumen en dólares se paga con
      // dólares: el banco la reversa contra el pago y la devuelve en el
      // resumen siguiente. Son dos renglones que se anulan, y mientras tanto
      // la app pedía medio millón que nadie iba a pagar.
      if (cuenta.dolares_con_dolares && esPercepcionDeGanancias(i.concepto)) continue;
      const id = `${r.marca}:${r.ciclo?.cierre || ''}:imp:${i.fecha}:${i.concepto}:${i.monto}`;
      if (state.transactions.some(t => t.externo_id === id)) continue;
      // Una devolución viene en negativo en el resumen, pero un movimiento
      // guarda siempre importes positivos: lo que cambia es el tipo.
      filas.push({
        fecha: i.fecha, descripcion: i.concepto, comercio: i.concepto,
        monto: Math.abs(i.monto), moneda: 'ARS',
        tipo: i.monto < 0 ? 'ingreso' : 'gasto', cuotas: 1,
        account_id: cuenta.id, fuente: 'resumen', revisado: true, externo_id: id
      });
    }
    await guardarVarios('transactions', filas);
    const cierre = await cerrarLoAnotado(cuenta, r);
    // Con el resumen cargado de verdad ya no hace falta el gasto que tapaba
    // el agujero: se achica solo, o se va.
    await sincronizarAjustes();

    cerrar();
    const aRevisar = nuevos.filter(m => m.cuotas > 1).length;
    const cargados = nuevos.length - adoptados;
    aviso(!nuevos.length ? 'Fechas del ciclo guardadas'
      : [cargados ? `${cargados} importados` : null,
         adoptados ? `${adoptados} ya estaban` : null,
         aRevisar ? `${aRevisar} en cuotas para revisar` : null].filter(Boolean).join(' · '));
    if (cierre) hoja('El número que habías anotado', cierre);
  }

  /**
   * Cierra lo que se habia anotado a mano del banco, ahora que llego el
   * resumen de verdad.
   *
   * Anotar "el banco dice 610.000" servia para no navegar a ciegas hasta el
   * cierre. Cuando el resumen llega, ese numero deja de hacer falta: o el
   * detalle da lo mismo —y entonces aparecieron los consumos que faltaban— o
   * no da, y eso hay que decirlo, porque significa que el resumen tampoco
   * trae todo.
   *
   * Se borra siempre. Dejarlo puesto seria seguir mandando un numero de
   * memoria por encima de un detalle que ya esta completo.
   */
  async function cerrarLoAnotado(cuenta, r) {
    const todos = state.settings?.saldos_tarjeta || {};
    const dePer = todos[cuenta.id];
    if (!dePer || !r.ciclo?.cierre) return null;
    const moneda = cuenta.moneda || 'ARS';
    // Del resumen las fechas vienen como texto ISO. El vencimiento suele
    // venir; cuando no, se deduce del cierre y del dia de la tarjeta.
    const vence = r.ciclo.vencimiento || F.fechaISO(F.vencimientoDeCierre(
      F.parseFecha(r.ciclo.cierre), Number(cuenta.vencimiento_dia) || 10));
    const per = String(vence).slice(0, 7);
    const anotado = F.saldoDeclarado(todos, cuenta.id, per);
    if (!anotado) return null;

    // Sin los ajustes que puso la app: compararlos con el numero del banco
    // seria comparar ese numero contra si mismo.
    const ahora = F.totalTarjetaEnPeriodo(
      state.transactions.filter(t => !F.esAjusteDeResumen(t)), cuenta, per, moneda);
    const resto = { ...dePer };
    delete resto[per];
    await guardar('settings', { ...(state.settings || {}),
      saldos_tarjeta: { ...todos, [cuenta.id]: resto } });

    const dif = Math.round(ahora - anotado.monto);
    return h('div.flow',
      h('div.small.mut', { style: { lineHeight: '1.55' } },
        'Habías anotado que el banco decía ',
        h('b', { style: { color: 'var(--tx)' } }, plata(Math.round(anotado.monto), moneda)),
        ' de este resumen. Ya llegó el detalle, así que ese número no hace más falta.'),
      h('div.grp.pad',
        h('div', { style: { display: 'flex', justifyContent: 'space-between',
                            alignItems: 'baseline', gap: '10px' } },
          h('span.small.mut', 'El detalle suma'),
          h('span.tabnum', { style: { fontWeight: '700', fontSize: '17px' } },
            plata(Math.round(ahora), moneda))),
        h('div.small', { style: { marginTop: '8px', lineHeight: '1.5',
                                  color: Math.abs(dif) <= 1 ? 'var(--pos)' : 'var(--amb)' } },
          Math.abs(dif) <= 1
            ? 'Da exactamente lo que decía el banco: aparecieron los consumos que faltaban.'
            : `Quedan ${plata(Math.abs(dif), moneda)} de diferencia contra lo que decía el `
              + `banco. ${dif < 0 ? 'El resumen trae MENOS de lo que el banco mostraba en '
                 + 'curso: puede ser un consumo que entró en el ciclo siguiente.'
                 : 'El resumen trae MÁS: puede haber algo cargado dos veces.'}`)));
  }
}

/**
 * Decide, para cada consumo del resumen, si crea una fila nueva o completa la
 * que ya habias anotado a mano.
 *
 * Al adoptar se le pega el identificador del resumen —para que no vuelva a
 * entrar en otra importacion—, las cuotas y la cuenta, y se respeta lo que
 * hayas escrito: el comercio que pusiste y la categoria que elegiste.
 *
 * `tomados` existe porque dos consumos del mismo dia por el mismo importe
 * podrian adoptar los dos la misma fila y perderse uno.
 */
function planear(nuevos, cuentaId, decisiones = null) {
  const tomados = new Set();
  const filas = [];
  const pares = [];
  let adoptados = 0;

  for (const m of nuevos) {
    const candidatos = state.transactions.filter(t => !tomados.has(t.id));
    const conCuenta = { ...m, account_id: cuentaId };
    // Una compra en cuotas se busca aparte y entre TODAS las filas, no solo
    // las cargadas a mano: la misma compra aparece en todos los resumenes
    // hasta que se termina de pagar, y la que ya esta cargada casi siempre
    // vino de un resumen anterior.
    const previo = F.duplicadoManual(conCuenta, candidatos) ||
                   F.compraEnCuotasYaCargada(conCuenta, candidatos);
    // El parecido es por importe y fecha, y eso no alcanza para estar
    // seguro: dos cafes del mismo dia por el mismo precio son dos cafes.
    // Quien sabe es el que los hizo, asi que se pregunta y esto obedece.
    const unir = !!previo && (!decisiones || decisiones.get(m.externo_id) !== false);
    if (previo) pares.push({ m, previo, unir });
    if (unir) {
      tomados.add(previo.id);
      filas.push({ ...previo, account_id: cuentaId, externo_id: m.externo_id,
                   cuotas: m.cuotas, fecha: m.fecha, fuente: 'resumen',
                   // Si lo guardado era el importe de UNA cuota, manda el del
                   // resumen: la compra vale lo que el banco cobro en total, y
                   // ese importe guardado es el bug viejo, no una decision de
                   // nadie. En cualquier otro caso se respeta lo que estaba:
                   // quien lo cargo tenia el ticket a la vista.
                   monto: esElImporteDeUnaCuota(previo, m) ? m.monto : previo.monto,
                   revisado: m.cuotas <= 1 });
      adoptados++;
    } else {
      filas.push({ ...m, account_id: cuentaId, revisado: m.cuotas <= 1 });
    }
  }
  return { filas, adoptados, pares };
}

/** Si lo guardado es una cuota y no la compra entera. */
function esElImporteDeUnaCuota(previo, m) {
  const n = Number(m.cuotas) || 1;
  if (n <= 1) return false;
  const suyo = Math.abs(Number(previo.monto) || 0);
  return Math.abs(suyo - Math.abs(Number(m.monto) || 0) / n) <= 1;
}

// Las fechas nuevas se suman a las que ya estaban, sin repetir cierres.
function mezclarCiclos(previos = [], ciclo) {
  const m = new Map((previos || []).map(c => [c.cierre, c]));
  const pares = [[ciclo.cierreAnterior, ciclo.vencimientoAnterior],
                 [ciclo.cierre, ciclo.vencimiento],
                 [ciclo.cierreProximo, ciclo.vencimientoProximo]];
  for (const [cierre, vence] of pares) if (cierre && vence) m.set(cierre, { cierre, vence });
  return [...m.values()].sort((a, b) => a.cierre < b.cierre ? -1 : 1);
}

const sumaImp = r => r.impuestos.reduce((a, i) => a + i.monto, 0);
// Corto, como en el resto de la app: la fila no da para 'jueves 27 de agosto'.
const dia = iso => { const d = aFecha(iso); return `${d.getDate()}/${d.getMonth() + 1}`; };
const dato = (t, v) => h('div.li', h('div.m', h('div.t', t)), h('div.v', v));
const nota = txt => h('div.aviso.amb', { style: { marginTop: '14px' } },
  h('div.av.amb', icono('rayo', 17)), h('div.txt', h('div.ds', txt)));
