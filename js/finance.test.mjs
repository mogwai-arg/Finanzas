import assert from 'node:assert/strict';
import * as F from './finance.js';

const d = s => F.parseFecha(s);
let ok = 0; const t = (n, fn) => { fn(); ok++; console.log('  ok  ' + n); };

console.log('Ciclo de tarjeta (cierre 20, vence 30)');
const gal = { id: 'g', tipo: 'credito', cierre_dia: 20, vencimiento_dia: 30 };

const ALQ = { id: 'alq', activo: true, nombre: 'Alquiler', monto_estimado: 850,
              moneda: 'USD', dia_vencimiento: 5 };
const PAGOS_ALQ = [
  { recurring_id: 'alq', periodo: '2026-06', monto: 900, pagado_at: '2026-06-05' },
  { recurring_id: 'alq', periodo: '2026-07', monto: 800, pagado_at: '2026-07-05' },
  { recurring_id: 'alq', periodo: '2026-08', monto: 900, pagado_at: '2026-08-05' }
];

t('pagar de mas deja saldo a favor para el mes siguiente', () => {
  // Junio: pago 900 por algo que vale 850.
  assert.equal(F.aPagarRecurrente(ALQ, PAGOS_ALQ, '2026-07').saldo, 50);
  assert.equal(F.aPagarRecurrente(ALQ, PAGOS_ALQ, '2026-07').sugerido, 800);
});

t('el saldo se consume y vuelve a cero', () => {
  // Julio uso los 50 pagando 800: agosto arranca en cero.
  assert.equal(F.aPagarRecurrente(ALQ, PAGOS_ALQ, '2026-08').saldo, 0);
  assert.equal(F.aPagarRecurrente(ALQ, PAGOS_ALQ, '2026-08').sugerido, 850);
});

t('el saldo se acumula mes a mes', () => {
  const pagos = [
    { recurring_id: 'alq', periodo: '2026-06', monto: 900, pagado_at: 'x' },
    { recurring_id: 'alq', periodo: '2026-07', monto: 900, pagado_at: 'x' }
  ];
  assert.equal(F.aPagarRecurrente(ALQ, pagos, '2026-08').saldo, 100);
  assert.equal(F.aPagarRecurrente(ALQ, pagos, '2026-08').sugerido, 750);
});

t('pagar de menos deja saldo en contra', () => {
  const pagos = [{ recurring_id: 'alq', periodo: '2026-06', monto: 800, pagado_at: 'x' }];
  const { saldo, sugerido } = F.aPagarRecurrente(ALQ, pagos, '2026-07');
  assert.equal(saldo, -50);
  assert.equal(sugerido, 900);
});

t('un saldo a favor mas grande que el mes no da un pago negativo', () => {
  const pagos = [{ recurring_id: 'alq', periodo: '2026-06', monto: 2000, pagado_at: 'x' }];
  const { saldo, sugerido } = F.aPagarRecurrente(ALQ, pagos, '2026-07');
  assert.equal(saldo, 1150);
  assert.equal(sugerido, 0);          // y los 300 que sobran siguen arrastrandose
});

t('un mes sin pagar no mueve el saldo', () => {
  const pagos = [{ recurring_id: 'alq', periodo: '2026-06', monto: 900, pagado_at: null }];
  assert.equal(F.aPagarRecurrente(ALQ, pagos, '2026-07').saldo, 0);
});

t('el colegio en pesos funciona igual', () => {
  const col = { id: 'col', activo: true, nombre: 'Colegio', monto_estimado: 259000, moneda: 'ARS', dia_vencimiento: 10 };
  const pagos = [{ recurring_id: 'col', periodo: '2026-08', monto: 260000, pagado_at: 'x' }];
  const { saldo, sugerido } = F.aPagarRecurrente(col, pagos, '2026-09');
  assert.equal(saldo, 1000);
  assert.equal(sugerido, 258000);
});

t('el mes trae el saldo que queda despues de pagar', () => {
  const r = F.recurrentesDelMes([ALQ], PAGOS_ALQ, '2026-06', new Date(2026, 5, 20))[0];
  assert.equal(r.valor, 850);
  assert.equal(r.monto, 900);           // lo que pago de verdad
  assert.equal(r.saldoDespues, 50);     // lo que se lleva a julio
});

t('un reintegro le gana a un descuento del mismo tamaño', () => {
  const promos = [
    { id: 'd', titulo: 'Descuento', tipo: 'descuento', valor: 20, activa: true, dias: [] },
    { id: 'r', titulo: 'Reintegro', tipo: 'reintegro', valor: 20, activa: true, dias: [] }
  ];
  assert.equal(F.promosDelDia(promos, d('2026-09-02'))[0].id, 'r');
});

t('y también a uno un poco más grande', () => {
  const promos = [
    { id: 'd', titulo: 'Descuento', tipo: 'descuento', valor: 30, activa: true, dias: [] },
    { id: 'r', titulo: 'Reintegro', tipo: 'reintegro', valor: 15, activa: true, dias: [] }
  ];
  assert.equal(F.promosDelDia(promos, d('2026-09-02'))[0].id, 'r');
});

t('una marcada como favorita va primero igual', () => {
  const promos = [
    { id: 'r', titulo: 'Reintegro', tipo: 'reintegro', valor: 30, activa: true, dias: [] },
    { id: 'f', titulo: 'La mía', tipo: 'descuento', valor: 10, activa: true, dias: [], favorita: true }
  ];
  assert.equal(F.promosDelDia(promos, d('2026-09-02'))[0].id, 'f');
});

t('entre dos reintegros gana el más alto', () => {
  const promos = [
    { id: 'a', tipo: 'reintegro', valor: 15, activa: true, dias: [] },
    { id: 'b', tipo: 'reintegro', valor: 25, activa: true, dias: [] }
  ];
  assert.equal(F.promosDelDia(promos, d('2026-09-02'))[0].id, 'b');
});

const MANUAL = [
  { id: 'm1', fuente: 'manual', tipo: 'gasto', moneda: 'ARS', monto: 45300,
    fecha: '2026-08-28', account_id: 'visa', comercio: 'super' },
  { id: 'm2', fuente: 'manual', tipo: 'gasto', moneda: 'ARS', monto: 12000,
    fecha: '2026-08-10', account_id: null, comercio: 'nafta' },
  { id: 'a1', fuente: 'resumen', tipo: 'gasto', moneda: 'ARS', monto: 99000,
    fecha: '2026-08-28', account_id: 'visa', comercio: 'COTO' }
];

t('el mismo gasto del resumen reconoce al que anoté a mano', () => {
  const d = F.duplicadoManual({ monto: 45300, fecha: '2026-08-29', tipo: 'gasto',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d?.id, 'm1');       // un día de diferencia, el mismo importe
});

t('sin cuenta cargada igual lo reconoce', () => {
  const d = F.duplicadoManual({ monto: 12000, fecha: '2026-08-11', tipo: 'gasto',
    moneda: 'ARS', account_id: 'mp' }, MANUAL);
  assert.equal(d?.id, 'm2');
});

t('otra tarjeta es otro movimiento', () => {
  const d = F.duplicadoManual({ monto: 45300, fecha: '2026-08-28', tipo: 'gasto',
    moneda: 'ARS', account_id: 'master' }, MANUAL);
  assert.equal(d, null);
});

t('lejos en el tiempo no es el mismo', () => {
  const d = F.duplicadoManual({ monto: 45300, fecha: '2026-09-15', tipo: 'gasto',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d, null);
});

t('otro importe no es el mismo', () => {
  const d = F.duplicadoManual({ monto: 45400, fecha: '2026-08-28', tipo: 'gasto',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d, null);
});

t('un ingreso no se confunde con un gasto del mismo importe', () => {
  const d = F.duplicadoManual({ monto: 45300, fecha: '2026-08-28', tipo: 'ingreso',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d, null);
});

t('los dólares no se cruzan con los pesos', () => {
  const d = F.duplicadoManual({ monto: 45300, fecha: '2026-08-28', tipo: 'gasto',
    moneda: 'USD', account_id: 'visa' }, MANUAL);
  assert.equal(d, null);
});

t('no toca los que ya vinieron de un origen automático', () => {
  const d = F.duplicadoManual({ monto: 99000, fecha: '2026-08-28', tipo: 'gasto',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d, null);          // ese ya se deduplica por su identificador
});

t('en dólares nueve centavos ya son otra compra', () => {
  // Con un dólar de margen, un Microsoft de 11,86 adoptó un Apple de 11,95
  // cargado a mano: quedó una fila sola, con el nombre y el importe del Apple.
  const apple = [{ id: 'm9', fuente: 'manual', tipo: 'gasto', moneda: 'USD',
    monto: 11.95, fecha: '2026-12-04', account_id: 'visa', comercio: 'Apple' }];
  const micro = { monto: 11.86, fecha: '2026-12-04', tipo: 'gasto',
    moneda: 'USD', account_id: 'visa', comercio: 'Microsoft*Xbox' };
  assert.equal(F.duplicadoManual(micro, apple), null);
  assert.equal(F.duplicadoManual({ ...micro, monto: 11.95 }, apple)?.id, 'm9');
});

t('una suscripción anotada a mano se reconoce aunque el banco la fechara después', () => {
  // Apple manda el mail el 4 y el banco la cobra el 28 del mes anterior: son
  // seis días y quedaban las dos filas, una en cada moneda y las dos en la
  // tarjeta. Tiene que ser el mismo comercio, el mismo importe y la misma
  // moneda; si no, siguen siendo cuatro días.
  const mano = [{ id: 'm8', fuente: 'manual', tipo: 'gasto', moneda: 'USD',
    monto: 2.99, fecha: '2026-12-04', account_id: 'visa', comercio: 'Apple' }];
  const delBanco = { monto: 2.99, fecha: '2026-11-28', tipo: 'gasto', moneda: 'USD',
    account_id: 'visa', comercio: 'APPLE.COM/BILL MMQHAAAA0' };
  assert.equal(F.duplicadoManual(delBanco, mano)?.id, 'm8');
  // Otro comercio por el mismo importe, no.
  assert.equal(F.duplicadoManual({ ...delBanco, comercio: 'OPENAI' }, mano), null);
  // Y un mes entero sigue siendo otra compra: es la suscripción del mes que viene.
  assert.equal(F.duplicadoManual({ ...delBanco, fecha: '2026-11-04' }, mano), null);
});

t('en pesos el peso de redondeo se sigue perdonando', () => {
  const d = F.duplicadoManual({ monto: 45300.6, fecha: '2026-08-28', tipo: 'gasto',
    moneda: 'ARS', account_id: 'visa' }, MANUAL);
  assert.equal(d?.id, 'm1');
});

t('un dia de cierre que no es un dia del mes no sirve', () => {
  assert.equal(F.diaDelMes(5), true);
  assert.equal(F.diaDelMes('31'), true);
  assert.equal(F.diaDelMes(0), false);
  assert.equal(F.diaDelMes(509), false);     // '5/09' escrito en un campo numerico
  assert.equal(F.tieneCiclo({ tipo: 'credito', cierre_dia: 509 }), false);
});

t('una tarjeta sin cierre ni ciclos no tiene con que calcular', () => {
  assert.equal(F.tieneCiclo({ tipo: 'credito' }), false);
  assert.equal(F.tieneCiclo({ tipo: 'credito', cierre_dia: 5 }), true);
  assert.equal(F.tieneCiclo({ tipo: 'credito', ciclos: [{ cierre: '2026-09-05', vence: '2026-09-10' }] }), true);
  assert.equal(F.tieneCiclo({ tipo: 'credito', ciclos: [] }), false);
});

t('compra el 05/09 cierra el 20/09 y vence el 30/09', () => {
  const c = F.cierreDeCompra(d('2026-09-05'), 20);
  assert.equal(F.fechaISO(c), '2026-09-20');
  assert.equal(F.fechaISO(F.vencimientoDeCierre(c, 30)), '2026-09-30');
});
t('una compra del dia del cierre sale en el resumen SIGUIENTE', () => {
  // Aca decia lo contrario —"el 20 entra entero en el resumen que cierra el
  // 20"— y los resumenes de Galicia dicen que no, dos veces: el que cerro el
  // 29 de octubre no trae las compras del 29 y el que cerro el 26 de
  // noviembre no trae las del 26. Las dos estan en el resumen de despues.
  assert.equal(F.fechaISO(F.cierreDeCompra(d('2026-09-20'), 20)), '2026-10-20');
  assert.equal(F.fechaISO(F.cierreDeCompra(d('2026-09-19'), 20)), '2026-09-20');
  // Los cargos que pone el banco AL cerrar —percepciones, IVA— si llevan la
  // fecha del cierre y son de ese resumen.
  assert.equal(F.fechaISO(F.cierreDeCompra(d('2026-09-20'), 20, { inclusive: true })), '2026-09-20');
});

t('y con un ciclo declarado, igual', () => {
  const t2 = { tipo: 'credito', cierre_dia: 5, vencimiento_dia: 10,
               ciclos: [{ cierre: '2026-09-05', vence: '2026-09-10' },
                        { cierre: '2026-10-05', vence: '2026-10-10' }] };
  assert.equal(F.fechaISO(F.cicloDeCompra(d('2026-09-04'), t2).cierre), '2026-09-05');
  assert.equal(F.fechaISO(F.cicloDeCompra(d('2026-09-05'), t2).cierre), '2026-10-05');
  assert.equal(F.fechaISO(F.cicloDeCompra(d('2026-09-05'), t2, { inclusive: true }).cierre), '2026-09-05');
});

t('la percepcion del cierre queda en su resumen y la compra del mismo dia no', () => {
  const tj = { id: 'tj', tipo: 'credito', cierre_dia: 5, vencimiento_dia: 10,
               ciclos: [{ cierre: '2026-11-26', vence: '2026-12-04' },
                        { cierre: '2026-12-30', vence: '2027-01-08' }] };
  const compra = { fecha: '2026-11-26', monto: 37500, cuotas: 1, fuente: 'resumen',
                   externo_id: 'visa:2026-12-30:2026-11-26:023526:37500' };
  const iva = { fecha: '2026-11-26', monto: 10495.93, cuotas: 1, fuente: 'resumen',
                externo_id: 'visa:2026-11-26:imp:2026-11-26:IVA RG 4240:10495.93' };
  assert.equal(F.esCargoDelBanco(iva), true);
  assert.equal(F.esCargoDelBanco(compra), false);
  assert.equal(F.cronograma(compra, tj, d('2027-01-02'))[0].periodoVenc, '2027-01');
  assert.equal(F.cronograma(iva, tj, d('2027-01-02'))[0].periodoVenc, '2026-12');
});

console.log('El resumen cerrado no se puede evaporar');

t('una tarjeta SIN ciclos declarados también tiene resumen a pagar', () => {
  // El caso que lo rompió: Mercado Pago cargada a mano —cierra el 5, vence el
  // 10—. El día 5 el ciclo en curso saltaba al 5/10 y lo que había que pagar
  // el 10/9 no aparecía en ningún lado. `resumenAPagar` solo miraba los
  // ciclos declarados, así que para esta tarjeta devolvía null siempre.
  const mp = { tipo: 'credito', cierre_dia: 5, vencimiento_dia: 10 };
  const r = F.resumenAPagar(mp, d('2026-09-05'));
  assert.ok(r, 'el día del cierre tiene que haber resumen a pagar');
  assert.equal(F.fechaISO(r.cierre), '2026-09-05');
  assert.equal(F.fechaISO(r.vence), '2026-09-10');
  assert.equal(r.declarado, false);   // sale del día fijo, no del banco
});

t('sigue estando todos los días hasta el vencimiento', () => {
  const mp = { tipo: 'credito', cierre_dia: 5, vencimiento_dia: 10 };
  for (const dia of ['2026-09-05', '2026-09-07', '2026-09-10']) {
    const r = F.resumenAPagar(mp, d(dia));
    assert.ok(r, `falta el ${dia}`);
    assert.equal(F.fechaISO(r.cierre), '2026-09-05');
  }
});

t('y si no se pagó, sigue después de vencer: es lo más urgente que hay', () => {
  // Con `vence >= ref` desaparecía justo el día después del vencimiento, que
  // es cuando más hay que verlo. Se queda hasta que cierre el siguiente; si
  // se pagó, lo saca faltaPagarDeResumen, que es quien sabe de pagos.
  const mp = { tipo: 'credito', cierre_dia: 5, vencimiento_dia: 10 };
  assert.equal(F.fechaISO(F.resumenAPagar(mp, d('2026-09-11')).cierre), '2026-09-05');
  assert.equal(F.fechaISO(F.resumenAPagar(mp, d('2026-10-04')).cierre), '2026-09-05');
  // El 5/10 cierra el siguiente y ESE pasa a ser el que hay que pagar.
  assert.equal(F.fechaISO(F.resumenAPagar(mp, d('2026-10-05')).cierre), '2026-10-05');
});

t('con ciclos declarados también se queda hasta el próximo cierre', () => {
  const gal = { tipo: 'credito', cierre_dia: 27, vencimiento_dia: 4,
                ciclos: [{ cierre: '2026-08-27', vence: '2026-09-04' },
                         { cierre: '2026-10-01', vence: '2026-10-09' }] };
  assert.equal(F.fechaISO(F.resumenAPagar(gal, d('2026-09-04')).cierre), '2026-08-27');
  assert.equal(F.fechaISO(F.resumenAPagar(gal, d('2026-09-20')).cierre), '2026-08-27');
  assert.equal(F.fechaISO(F.resumenAPagar(gal, d('2026-10-01')).cierre), '2026-10-01');
});

t('sin cierre cargado no se inventa ninguno', () => {
  assert.equal(F.resumenAPagar({ tipo: 'credito' }, d('2026-09-05')), null);
});
t('compra el 25/09 cierra el 20/10', () => {
  assert.equal(F.fechaISO(F.cierreDeCompra(d('2026-09-25'), 20)), '2026-10-20');
});

console.log('Cierre 31 en meses cortos');
t('cierre 31 en febrero cae el 28', () => {
  assert.equal(F.fechaISO(F.cierreDeCompra(d('2026-02-10'), 31)), '2026-02-28');
});

console.log('Vencimiento en el mes siguiente (cierre 26, vence 10)');
t('cierre 26/09 vence 10/10', () => {
  const c = F.cierreDeCompra(d('2026-09-10'), 26);
  assert.equal(F.fechaISO(c), '2026-09-26');
  assert.equal(F.fechaISO(F.vencimientoDeCierre(c, 10)), '2026-10-10');
});

console.log('Cronograma de cuotas');
t('12 cuotas de 120.000 arrancan en el resumen de septiembre', () => {
  const tx = { fecha: '2026-09-05', monto: 120000, cuotas: 12, moneda: 'ARS', tipo: 'gasto', account_id: 'g' };
  const cr = F.cronograma(tx, gal, d('2026-09-01'));
  assert.equal(cr.length, 12);
  assert.equal(cr[0].monto, 10000);
  assert.equal(cr[0].periodoVenc, '2026-09');
  assert.equal(cr[11].periodoVenc, '2027-08');
  assert.equal(F.round2(cr.reduce((a, c) => a + c.monto, 0)), 120000);
});
t('1 cuota tambien funciona', () => {
  const cr = F.cronograma({ fecha: '2026-09-05', monto: 5000, cuotas: 1 }, gal);
  assert.equal(cr.length, 1);
  assert.equal(cr[0].monto, 5000);
});
t('debito impacta el mismo dia', () => {
  const cr = F.cronograma({ fecha: '2026-09-05', monto: 5000, cuotas: 1 }, { tipo: 'debito' });
  assert.equal(F.fechaISO(cr[0].vence), '2026-09-05');
});

console.log('Total a pagar y deuda futura');
const txs = [
  { id: 1, fecha: '2026-09-05', monto: 120000, cuotas: 12, moneda: 'ARS', tipo: 'gasto', account_id: 'g' },
  { id: 2, fecha: '2026-09-06', monto: 30000, cuotas: 3, moneda: 'ARS', tipo: 'gasto', account_id: 'g' },
  { id: 3, fecha: '2026-09-07', monto: 900000, cuotas: 1, moneda: 'ARS', tipo: 'ingreso', account_id: null }
];
t('resumen de septiembre suma 10.000 + 10.000', () => {
  assert.equal(F.totalTarjetaEnPeriodo(txs, gal, '2026-09'), 20000);
});
t('los ingresos no entran en el total de la tarjeta', () => {
  assert.equal(F.totalTarjetaEnPeriodo(txs, gal, '2026-12'), 10000);
});
t('deuda futura arranca en el mes corriente y no repite periodos', () => {
  const df = F.deudaFutura(txs, [gal], 'ARS', d('2026-09-01'), 14);
  assert.equal(df[0].periodo, '2026-09');
  assert.equal(df[0].monto, 20000);
  assert.equal(new Set(df.map(x => x.periodo)).size, df.length);
  assert.equal(F.round2(df.reduce((a, x) => a + x.monto, 0)), 150000);
});

console.log('Resumen del mes');
t('separa gastos, ingresos y balance', () => {
  const r = F.resumenMes(txs, '2026-09');
  assert.equal(r.gastos, 150000);
  assert.equal(r.ingresos, 900000);
  assert.equal(r.balance, 750000);
});
t('no mezcla monedas', () => {
  const r = F.resumenMes([...txs, { fecha: '2026-09-08', monto: 100, cuotas: 1, moneda: 'USD', tipo: 'gasto' }], '2026-09', 'USD');
  assert.equal(r.gastos, 100);
});

console.log('Recurrentes');
const recs = [
  { id: 'r1', nombre: 'Colegio', activo: true, dia_vencimiento: 10, monto_estimado: 250000 },
  { id: 'r2', nombre: 'Luz', activo: true, dia_vencimiento: 22, monto_estimado: 60000, variable: true },
  { id: 'r3', nombre: 'Viejo', activo: false, dia_vencimiento: 5, monto_estimado: 1 }
];
t('marca vencidos y ordena por fecha', () => {
  const rr = F.recurrentesDelMes(recs, [], '2026-09', d('2026-09-15'));
  assert.equal(rr.length, 2);
  assert.equal(rr[0].nombre, 'Colegio');
  assert.equal(rr[0].vencido, true);
  assert.equal(rr[1].vencido, false);
});
t('un pago registrado lo saca de vencido y usa el monto real', () => {
  const rr = F.recurrentesDelMes(recs, [{ recurring_id: 'r1', periodo: '2026-09', monto: 262000, pagado_at: 'x' }], '2026-09', d('2026-09-15'));
  // Por id y no por posición: los pagados se van al final de la lista.
  const pagado = rr.find(x => x.id === 'r1');
  assert.equal(pagado.pagado, true);
  assert.equal(pagado.monto, 262000);
  assert.equal(pagado.vencido, false);
});

t('los gastos fijos pendientes van primero', () => {
  const rs = [
    { id: 'a', activo: true, nombre: 'Edesur', monto_estimado: 20000, moneda: 'ARS', dia_vencimiento: 1 },
    { id: 'b', activo: true, nombre: 'Colegio', monto_estimado: 500000, moneda: 'ARS', dia_vencimiento: 10 },
    { id: 'c', activo: true, nombre: 'OSDE', monto_estimado: 300000, moneda: 'ARS', dia_vencimiento: 15 }
  ];
  // Edesur, que vence primero, ya está pagado: tiene que quedar al final.
  const pagos = [{ recurring_id: 'a', periodo: '2026-09', monto: 20000, pagado_at: 'x' }];
  const out = F.recurrentesDelMes(rs, pagos, '2026-09', d('2026-09-05'));
  assert.deepEqual(out.map(x => x.id), ['b', 'c', 'a']);
  // Y entre los pendientes sigue mandando la fecha.
  assert.deepEqual(F.recurrentesDelMes(rs, [], '2026-09', d('2026-09-05')).map(x => x.id),
                   ['a', 'b', 'c']);
});

console.log('Estadísticas');
const SERIE = [
  { tipo: 'ingreso', moneda: 'ARS', monto: 3000000, fecha: '2026-07-01' },
  { tipo: 'gasto',   moneda: 'ARS', monto: 800000,  fecha: '2026-07-05', category_id: 'c1' },
  { tipo: 'gasto',   moneda: 'ARS', monto: 200000,  fecha: '2026-07-06', category_id: 'c2' },
  { tipo: 'ingreso', moneda: 'ARS', monto: 3200000, fecha: '2026-08-01' },
  { tipo: 'gasto',   moneda: 'ARS', monto: 1500000, fecha: '2026-08-10', category_id: 'c1' },
  { tipo: 'gasto',   moneda: 'ARS', monto: 300000,  fecha: '2026-09-02', category_id: 'c2' },
  { tipo: 'gasto',   moneda: 'ARS', monto: 100000,  fecha: '2026-09-02' },
  { tipo: 'transferencia', moneda: 'ARS', monto: 999999, fecha: '2026-09-02' },
  { tipo: 'gasto',   moneda: 'USD', monto: 900,     fecha: '2026-09-02' }
];

t('la serie mensual va del más viejo al más nuevo y marca el mes en curso', () => {
  const s = F.serieMensual(SERIE, 3, 'ARS', d('2026-09-03'));
  assert.deepEqual(s.map(x => x.periodo), ['2026-07', '2026-08', '2026-09']);
  assert.deepEqual(s.map(x => x.enCurso), [false, false, true]);
  assert.equal(s[0].ingresos, 3000000);
  assert.equal(s[0].gastos, 1000000);
  assert.equal(s[0].balance, 2000000);
});

t('las movidas entre cuentas y los dólares no entran en la serie de pesos', () => {
  const s = F.serieMensual(SERIE, 1, 'ARS', d('2026-09-03'))[0];
  assert.equal(s.gastos, 400000);          // 300.000 + 100.000, sin la movida
  assert.equal(s.ingresos, 0);
});

t('las categorías salen de mayor a menor, con su parte del total', () => {
  const cs = F.gastoPorCategoria(SERIE, '2026-07');
  assert.deepEqual(cs.map(x => x.id), ['c1', 'c2']);
  assert.equal(cs[0].monto, 800000);
  assert.equal(Math.round(cs[0].parte * 100), 80);
});

t('lo que no tiene categoría también se cuenta, sin inventarle una', () => {
  const cs = F.gastoPorCategoria(SERIE, '2026-09');
  assert.deepEqual(cs.map(x => x.id), ['c2', null]);
  assert.equal(cs[1].monto, 100000);
});

console.log('Ahorro');
const META = [{ clase: 'ahorro', moneda: 'ARS', monto: 350000 },
              { clase: 'ahorro', moneda: 'USD', monto: 200 }];
const CTAS_AH = [
  { id: 'gal', nombre: 'Galicia', tipo: 'cuenta', moneda: 'ARS',
    saldo_inicial: 1000000, saldo_al: '2026-07-31' },
  { id: 'usd', nombre: 'Dólares', tipo: 'efectivo', moneda: 'USD',
    saldo_inicial: 500, saldo_al: '2026-07-31' }
];

t('el mes en curso nunca se declara cumplido: el día 3 no se sabe', () => {
  // Entró el sueldo el 1 y todavía no se gastó nada: la plata libre está
  // genuinamente arriba, pero eso no es ahorro todavía.
  const txs = [{ tipo: 'ingreso', moneda: 'ARS', monto: 3000000, fecha: '2026-09-01',
                 account_id: 'gal' }];
  const a = F.estadoAhorro(META, { cuentas: CTAS_AH, txs }, '2026-09', 'ARS', d('2026-09-03'));
  assert.equal(a.enCurso, true);
  assert.equal(a.logrado, false, 'no puede darse por cumplido con el mes corriendo');
  assert.equal(a.dias, 27);
  // Y trae con qué compararlo: cómo venía a esta altura del mes pasado.
  assert.equal(typeof a.referencia, 'number');
});

t('un mes cerrado sí se puede declarar cumplido', () => {
  const txs = [
    { tipo: 'ingreso', moneda: 'ARS', monto: 3000000, fecha: '2026-08-01', account_id: 'gal' },
    { tipo: 'gasto',   moneda: 'ARS', monto: 2500000, fecha: '2026-08-15', account_id: 'gal' }
  ];
  const a = F.estadoAhorro(META, { cuentas: CTAS_AH, txs }, '2026-08', 'ARS', d('2026-09-03'));
  assert.equal(a.enCurso, false);
  assert.equal(a.ahorrado, 500000);
  assert.equal(a.logrado, true);
  assert.equal(a.falta, 0);
});

t('en dólares: entraron 1000 y salieron 900, ahorraste 100', () => {
  const txs = [
    { tipo: 'ingreso', moneda: 'USD', monto: 1000, fecha: '2026-09-02', account_id: 'usd' },
    { tipo: 'gasto',   moneda: 'USD', monto: 900,  fecha: '2026-09-02', account_id: 'usd' }
  ];
  const a = F.estadoAhorro(META, { cuentas: CTAS_AH, txs }, '2026-09', 'USD', d('2026-09-03'));
  assert.equal(a.ahorrado, 100);
  assert.equal(a.desde, 500);
  assert.equal(a.ahora, 600);
  assert.equal(a.pct, 50);                 // 100 de los 200 que se propuso
});

t('gastar más de lo que entró da ahorro negativo, no un cero piadoso', () => {
  const txs = [{ tipo: 'gasto', moneda: 'USD', monto: 900, fecha: '2026-09-02', account_id: 'usd' }];
  const a = F.estadoAhorro(META, { cuentas: CTAS_AH, txs }, '2026-09', 'USD', d('2026-09-03'));
  assert.equal(a.ahorrado, -900);
  assert.equal(a.falta, 1100);             // los 200 que quería más los 900 que perdió
});

t('sin meta cargada no hay nada que mostrar', () => {
  assert.equal(F.estadoAhorro([], { cuentas: CTAS_AH, txs: [] }, '2026-09', 'ARS'), null);
  assert.equal(F.estadoAhorro([{ clase: 'ahorro', moneda: 'ARS', monto: 0 }],
    { cuentas: CTAS_AH, txs: [] }, '2026-09', 'ARS'), null);
});

console.log('Presupuesto');
t('clasifica ok / alerta / excedido', () => {
  const res = { porCategoria: { a: 500, b: 850, c: 1200 } };
  const st = F.estadoPresupuesto([
    { category_id: 'a', monto: 1000 }, { category_id: 'b', monto: 1000 }, { category_id: 'c', monto: 1000 }
  ], res, 80);
  // Sale ordenado del más usado al menos: el excedido primero.
  assert.deepEqual(st.map(x => x.estado), ['excedido', 'alerta', 'ok']);
  assert.deepEqual(st.map(x => x.category_id), ['c', 'b', 'a']);
  assert.equal(st[0].restante, -200);      // el excedido, que ahora va primero
});

console.log('Promos');
const promos = [
  { id: 1, activa: true, dias: [2], valor: 20, tope: 20000, favorita: false },
  { id: 2, activa: true, dias: [], valor: 10, favorita: true },
  { id: 3, activa: true, dias: [6], valor: 25, favorita: false },
  { id: 4, activa: false, dias: [], valor: 99, favorita: false },
  { id: 5, activa: true, dias: [], valor: 30, vigencia_hasta: '2026-08-31', favorita: false }
];
t('filtra por dia, vigencia y estado', () => {
  const p = F.promosDelDia(promos, d('2026-09-01')); // martes
  assert.deepEqual(p.map(x => x.id), [2, 1]);
});
t('el sabado aparece la de sabado', () => {
  const p = F.promosDelDia(promos, d('2026-09-05'));
  assert.deepEqual(p.map(x => x.id), [2, 3]);
});
t('la promo de una vez al mes cae solo ese día', () => {
  // "Jueves 10/09" es el jueves 10, no todos los jueves.
  const nafta = { id: 'g', activa: true, recordar: true, dias: [4], valor: 25,
                  vigencia_desde: '2026-09-10', vigencia_hasta: '2026-09-10' };
  assert.equal(F.fechaISO(F.proximaFechaPromo(nafta, d('2026-09-02'))), '2026-09-10');
  assert.equal(F.proximaFechaPromo(nafta, d('2026-09-11')), null);
  assert.deepEqual(F.promosDelDia([nafta], d('2026-09-03')).map(x => x.id), []); // el jueves 3, no
  assert.deepEqual(F.promosDelDia([nafta], d('2026-09-10')).map(x => x.id), ['g']);
});

t('la de todos los jueves cae el jueves que viene', () => {
  const j = { id: 'j', activa: true, recordar: true, dias: [4], valor: 15 };
  assert.equal(F.fechaISO(F.proximaFechaPromo(j, d('2026-09-02'))), '2026-09-03');
  assert.equal(F.fechaISO(F.proximaFechaPromo(j, d('2026-09-04'))), '2026-09-10');
});

t('en Hoy solo se ven las que pediste que te recuerde', () => {
  const lista = [
    { id: 'g', activa: true, recordar: true, dias: [4], valor: 25,
      vigencia_desde: '2026-09-10', vigencia_hasta: '2026-09-10' },
    { id: 'j', activa: true, recordar: true, dias: [4], valor: 15 },
    { id: 'x', activa: true, recordar: false, dias: [], valor: 40 },
    { id: 'v', activa: true, recordar: true, dias: [], valor: 10, vigencia_hasta: '2026-08-31' }
  ];
  const v = F.promosQueSeVienen(lista, d('2026-09-02'), 14);
  // La de todos los jueves es mañana; la del 10 va después; la vencida no está,
  // y la que no marcó tampoco.
  assert.deepEqual(v.map(x => x.promo.id), ['j', 'g']);
  assert.equal(F.fechaISO(v[0].fecha), '2026-09-03');
  assert.equal(F.fechaISO(v[1].fecha), '2026-09-10');
});

t('comprar dólares se ve en las dos monedas', () => {
  const txs = [{ id: 'c', tipo: 'transferencia', moneda: 'ARS', monto: 148500,
                 moneda_destino: 'USD', monto_destino: 100, fecha: '2026-09-02',
                 account_id: 'gal', destino_account_id: 'usd' }];
  // En pesos salieron 148.500; en dólares entraron 100. Antes la pantalla de
  // dólares no mostraba nada.
  const enPesos = F.movimientosEnMoneda(txs, 'ARS');
  assert.equal(enPesos.length, 1);
  assert.equal(enPesos[0].monto, 148500);
  assert.equal(enPesos[0].entrante, false);

  const enDolares = F.movimientosEnMoneda(txs, 'USD');
  assert.equal(enDolares.length, 1);
  assert.equal(enDolares[0].monto, 100);
  assert.equal(enDolares[0].entrante, true);

  assert.equal(F.resumenMes(txs, '2026-09', 'ARS').movido, 148500);
  assert.equal(F.resumenMes(txs, '2026-09', 'USD').movido, 100);
});

t('una movida entre cuentas de la misma moneda se ve una sola vez', () => {
  const txs = [{ id: 'm', tipo: 'transferencia', moneda: 'ARS', monto: 50000,
                 fecha: '2026-09-02', account_id: 'gal', destino_account_id: 'mp' }];
  assert.equal(F.movimientosEnMoneda(txs, 'ARS').length, 1);
  assert.equal(F.movimientosEnMoneda(txs, 'USD').length, 0);
  assert.equal(F.resumenMes(txs, '2026-09', 'USD').movido, 0);
});

t('el presupuesto se ordena por lo más usado, y los vacíos al final', () => {
  const budgets = [
    { id: 'a', category_id: 'c1', monto: 260000, periodo: '2026-09' },
    { id: 'b', category_id: 'c2', monto: 180000, periodo: '2026-09' },
    { id: 'c', category_id: 'c3', monto: 140000, periodo: '2026-09' }
  ];
  const resumen = { porCategoria: { c1: 202336, c2: 0, c3: 152000 } };
  // Combustible está excedido (109 %), Supermercado al 78 %, Gastronomía en 0.
  assert.deepEqual(F.estadoPresupuesto(budgets, resumen).map(x => x.id), ['c', 'a', 'b']);
});

t('un resto de centavos cuenta como resumen pagado', () => {
  const tj = { id: 'v', tipo: 'credito', nombre: 'Visa', moneda: 'ARS',
               ciclos: [{ cierre: '2026-08-27', vence: '2026-09-04' }] };
  const ciclo = { cierre: F.parseFecha('2026-08-27'), vence: F.parseFecha('2026-09-04') };
  const txs = [
    { id: 'g', tipo: 'gasto', moneda: 'ARS', monto: 939323.25, fecha: '2026-08-20',
      account_id: 'v', cuotas: 1 },
    { id: 'p', tipo: 'transferencia', moneda: 'ARS', monto: 939323, fecha: '2026-09-02',
      account_id: 'gal', destino_account_id: 'v' }
  ];
  // Se pagó redondo un resumen con centavos: queda saldado, no "a pagar".
  assert.equal(F.faltaPagarDeResumen(txs, tj, ciclo), 0);
  // Pero una parte de verdad sigue figurando.
  const parcial = [txs[0], { ...txs[1], monto: 400000 }];
  assert.equal(F.faltaPagarDeResumen(parcial, tj, ciclo), 539323.25);
  // Y sin ningún pago, el total entero.
  assert.equal(F.faltaPagarDeResumen([txs[0]], tj, ciclo), 939323.25);
});

t('el resumen nuevo arranca debiendo las cuotas de antes', () => {
  const tj = { id: 'v', tipo: 'credito', moneda: 'ARS', cierre_dia: 27, vencimiento_dia: 4 };
  const txs = [
    // Comprada en julio en 3 cuotas: la 2 y la 3 caen en los resúmenes siguientes.
    { id: 'a', tipo: 'gasto', moneda: 'ARS', monto: 300000, cuotas: 3,
      fecha: '2026-07-10', account_id: 'v' },
    // Comprada este ciclo, en una: es gasto nuevo, no compromiso viejo.
    { id: 'b', tipo: 'gasto', moneda: 'ARS', monto: 50000, cuotas: 1,
      fecha: '2026-09-02', account_id: 'v' }
  ];
  assert.equal(F.comprometidoEnPeriodo(txs, tj, '2026-10'), 100000);
  assert.equal(F.totalTarjetaEnPeriodo(txs, tj, '2026-10'), 150000);
  // En el resumen de la compra, la cuota 1 no es un compromiso de antes.
  assert.equal(F.comprometidoEnPeriodo(txs, tj, '2026-08'), 0);
});

t('el compromiso en cuotas se puede abrir y dice de qué está hecho', () => {
  const tj = { id: 'v', tipo: 'credito', moneda: 'ARS', cierre_dia: 27, vencimiento_dia: 4 };
  const txs = [
    { id: 'a', tipo: 'gasto', moneda: 'ARS', monto: 300000, cuotas: 3, comercio: 'Naked',
      fecha: '2026-07-10', account_id: 'v' },
    { id: 'b', tipo: 'gasto', moneda: 'ARS', monto: 60000, cuotas: 6, comercio: 'Juguetería',
      fecha: '2026-08-01', account_id: 'v' },
    { id: 'c', tipo: 'gasto', moneda: 'ARS', monto: 50000, cuotas: 1, comercio: 'Coto',
      fecha: '2026-09-02', account_id: 'v' }
  ];
  const cs = F.cuotasComprometidas(txs, tj, '2026-10');
  // La compra en una cuota de este ciclo no es un compromiso de antes.
  assert.deepEqual(cs.map(x => x.tx.comercio), ['Naked', 'Juguetería']);
  // Ordenadas de mayor a menor, con cuál de cuántas y cuándo termina.
  assert.equal(cs[0].monto, 100000);
  assert.equal(cs[0].nro, 3);
  assert.equal(cs[0].quedan, 0);
  assert.equal(cs[1].nro, 2);
  assert.equal(cs[1].quedan, 4);
  assert.equal(cs[1].ultimo, '2027-02');
  // Y la suma es exactamente el total que muestra la tarjeta.
  assert.equal(F.comprometidoEnPeriodo(txs, tj, '2026-10'), 110000);
});

t('pagar el resumen libera el límite en el momento', () => {
  const tj = { id: 'v', tipo: 'credito', moneda: 'ARS', limite: 1000000,
               cierre_dia: 27, vencimiento_dia: 4 };
  const txs = [{ id: 'g', tipo: 'gasto', moneda: 'ARS', monto: 300000,
                 fecha: '2026-08-20', account_id: 'v', cuotas: 1 }];
  const sinPagar = F.limiteDeTarjeta(tj, txs, d('2026-09-02'));
  assert.equal(sinPagar.consumido, 300000);
  const pagada = F.limiteDeTarjeta(tj, txs, d('2026-09-02'), 'ARS', 300000);
  assert.equal(pagada.consumido, 0);
  assert.equal(pagada.disponible, 1000000);
});

// --------------------------------------------------------- plata libre
const CUENTAS_PL = [
  { id: 'gal', nombre: 'Galicia', tipo: 'cuenta', moneda: 'ARS',
    saldo_inicial: 3000000, saldo_al: '2026-09-01' },
  { id: 'visa', nombre: 'Visa', tipo: 'credito', moneda: 'ARS',
    ciclos: [{ cierre: '2026-08-27', vence: '2026-09-04' },
             { cierre: '2026-10-01', vence: '2026-10-09' }] }
];
const FIJOS_PL = [
  { id: 'r1', nombre: 'Colegio', monto_estimado: 500000, moneda: 'ARS',
    dia_vencimiento: 10, activo: true, account_id: 'gal' },
  { id: 'r2', nombre: 'Spotify', monto_estimado: 9000, moneda: 'ARS', debito_automatico: true,
    dia_vencimiento: 12, activo: true, account_id: 'visa' }   // cae solo en la tarjeta
];
// El colegio se paga a mano y a veces sale con la tarjeta: no es lo mismo.
const A_MANO_EN_VISA = { id: 'r3', nombre: 'OSDE', monto_estimado: 300000, moneda: 'ARS',
                         dia_vencimiento: 15, activo: true, account_id: 'visa' };
const TXS_PL = [
  // Consumo de agosto: entra al resumen que vence el 4/9.
  { id: 'a', tipo: 'gasto', moneda: 'ARS', monto: 900000, fecha: '2026-08-20',
    account_id: 'visa', cuotas: 1 },
  // Consumo de septiembre: entra al resumen que vence el 9/10.
  { id: 'b', tipo: 'gasto', moneda: 'ARS', monto: 400000, fecha: '2026-09-01',
    account_id: 'visa', cuotas: 1 }
];

t('la plata libre descuenta el resumen y los fijos que faltan', () => {
  const r = F.plataLibre(CUENTAS_PL, TXS_PL, FIJOS_PL, [], d('2026-09-02'));
  assert.equal(r.enCuentas, 3000000);
  assert.equal(r.resumenes, 900000);       // el resumen que vence el 4/9
  assert.equal(r.fijos, 500000);           // el colegio; Spotify va en la tarjeta
  assert.equal(r.libre, 1600000);
});

t('lo consumido este ciclo se aparta para el mes que viene', () => {
  const r = F.plataLibre(CUENTAS_PL, TXS_PL, FIJOS_PL, [], d('2026-09-02'));
  // 400.000 consumidos + 9.000 de Spotify, que todavía no cayó.
  assert.equal(r.proximo, 409000);
  assert.equal(r.libreEstricta, 1191000);
});

t('un fijo que se debita solo en la tarjeta no se cuenta dos veces', () => {
  const soloTarjeta = [FIJOS_PL[1]];
  const r = F.plataLibre(CUENTAS_PL, TXS_PL, soloTarjeta, [], d('2026-09-02'));
  assert.equal(r.fijos, 0);
  assert.ok(F.debitoEnTarjeta(FIJOS_PL[1], CUENTAS_PL));
  assert.ok(!F.debitoEnTarjeta(FIJOS_PL[0], CUENTAS_PL));
});

t('el que se paga a mano sigue contando, aunque a veces salga con la tarjeta', () => {
  // OSDE tiene la Visa como cuenta pero NO es débito automático: hay que
  // acordarse de pagarlo, y con qué se paga se decide ese día.
  assert.ok(!F.debitoEnTarjeta(A_MANO_EN_VISA, CUENTAS_PL));
  const r = F.plataLibre(CUENTAS_PL, TXS_PL, [A_MANO_EN_VISA], [], d('2026-09-02'));
  assert.equal(r.fijos, 300000);
  // Y no se da por descontado en el resumen: no está pagado todavía.
  const ciclo = F.proximoCiclo(CUENTAS_PL[1], d('2026-09-02'));
  assert.equal(F.debitosPrevistos([A_MANO_EN_VISA], TXS_PL, CUENTAS_PL[1], ciclo).total, 0);
});

t('el débito del mes pasado no tapa el de este mes', () => {
  // Spotify cayó en agosto; el ciclo que cierra el 1/10 todavía lo espera.
  const agosto = [...TXS_PL,
    { id: 'v', tipo: 'gasto', moneda: 'ARS', monto: 8999, fecha: '2026-08-12',
      account_id: 'visa', descripcion: 'Spotify', cuotas: 1 }];
  const ciclo = { cierre: F.parseFecha('2026-10-01'), cierreAnterior: F.parseFecha('2026-08-27') };
  assert.equal(F.debitosPrevistos(FIJOS_PL, agosto, CUENTAS_PL[1], ciclo).total, 9000);
});

t('un débito que ya cayó en el resumen no se prevé de nuevo', () => {
  const conSpotify = [...TXS_PL,
    { id: 'c', tipo: 'gasto', moneda: 'ARS', monto: 8999, fecha: '2026-09-12',
      account_id: 'visa', descripcion: 'MERPAGO*SPOTIFY', comercio: 'Spotify', cuotas: 1 }];
  const ciclo = F.proximoCiclo(CUENTAS_PL[1], d('2026-09-13'));
  const antes = F.debitosPrevistos(FIJOS_PL, TXS_PL, CUENTAS_PL[1], ciclo, d('2026-09-13'));
  const despues = F.debitosPrevistos(FIJOS_PL, conSpotify, CUENTAS_PL[1], ciclo, d('2026-09-13'));
  assert.equal(antes.total, 9000);
  assert.equal(despues.total, 0);
});

t('pagar el resumen sube la plata libre en cero: sale de la cuenta y salda la deuda', () => {
  const pago = [...TXS_PL, { id: 'p', tipo: 'transferencia', moneda: 'ARS', monto: 900000,
                             fecha: '2026-09-02', account_id: 'gal', destino_account_id: 'visa' }];
  const r = F.plataLibre(CUENTAS_PL, pago, FIJOS_PL, [], d('2026-09-02'));
  assert.equal(r.enCuentas, 2100000);      // salió la plata
  assert.equal(r.resumenes, 0);            // ya no se debe
  assert.equal(r.libre, 1600000);          // la plata libre no se movió: es la misma
});

t('el reintegro respeta el tope', () => {
  assert.equal(F.reintegroEstimado(200000, promos[0]), 20000);
  assert.equal(F.reintegroEstimado(50000, promos[0]), 10000);
  assert.equal(F.reintegroEstimado(50000, { tipo: 'cuotas', valor: 12 }), 0);
});

// ---------------------------------------------------------------------
// CICLOS DECLARADOS
// En Galicia el cierre no cae un dia fijo del mes: en el resumen de agosto/26
// los cierres son 30-jul, 27-ago y 1-oct. Cuando la tarjeta trae los ciclos
// leidos del resumen, mandan sobre cierre_dia.
// ---------------------------------------------------------------------
console.log('\nCICLOS DECLARADOS');

const GALICIA = {
  id: 'g', tipo: 'credito', cierre_dia: 27, vencimiento_dia: 4,
  ciclos: [
    { cierre: '2026-07-30', vence: '2026-08-07' },
    { cierre: '2026-08-27', vence: '2026-09-04' },
    { cierre: '2026-10-01', vence: '2026-10-09' }
  ]
};

t('pagar el resumen baja lo que falta', () => {
  const t = [
    { id:'g1', account_id:'g', tipo:'gasto', moneda:'ARS', monto:100000, fecha:'2026-08-20', cuotas:1 },
    { id:'p1', tipo:'transferencia', destino_account_id:'g', moneda:'ARS', monto:60000, fecha:'2026-09-02' }
  ];
  const ciclo = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
  assert.equal(F.pagadoDeResumen(t, GALICIA, ciclo), 60000);
  assert.equal(F.faltaPagarDeResumen(t, GALICIA, ciclo), 40000);
});

t('el resumen en dolares se puede pagar en pesos', () => {
  // Es lo que ofrece el banco y es lo normal. Esa transferencia sale de una
  // cuenta en pesos: `monto` en pesos y `monto_destino` en dolares. Mirando
  // `moneda` pasaban las dos cosas peores a la vez —el resumen en dolares no
  // se daba nunca por pagado, y el de PESOS contaba como pagado un importe
  // que no era suyo—.
  const txs = [
    { id:'g1', account_id:'g', tipo:'gasto', moneda:'ARS', monto:500000, fecha:'2026-08-20', cuotas:1 },
    { id:'g2', account_id:'g', tipo:'gasto', moneda:'USD', monto:55, fecha:'2026-08-21', cuotas:1 },
    { id:'p1', tipo:'transferencia', destino_account_id:'g', account_id:'gal',
      moneda:'ARS', monto:75000, moneda_destino:'USD', monto_destino:55,
      fecha:'2026-09-02' }
  ];
  const ciclo = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
  // Lo que LLEGO a la tarjeta fueron 55 dolares.
  assert.equal(F.pagadoDeResumen(txs, GALICIA, ciclo, 'USD'), 55);
  assert.equal(F.faltaPagarDeResumen(txs, GALICIA, ciclo, 'USD'), 0);
  // Y el resumen en pesos sigue intacto: esos 75.000 no eran suyos.
  assert.equal(F.pagadoDeResumen(txs, GALICIA, ciclo, 'ARS'), 0);
  assert.equal(F.faltaPagarDeResumen(txs, GALICIA, ciclo, 'ARS'), 500000);
  // Y de los dos importes sale el tipo de cambio de la operacion.
  assert.equal(F.tipoDeCambio(txs[2]).valor, 1363.64);
});

t('un pago en pesos del resumen en pesos sigue contando igual', () => {
  const txs = [
    { id:'g1', account_id:'g', tipo:'gasto', moneda:'ARS', monto:100000, fecha:'2026-08-20', cuotas:1 },
    { id:'p1', tipo:'transferencia', destino_account_id:'g', moneda:'ARS', monto:60000, fecha:'2026-09-02' }
  ];
  const ciclo = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
  assert.equal(F.pagadoDeResumen(txs, GALICIA, ciclo, 'ARS'), 60000);
  assert.equal(F.pagadoDeResumen(txs, GALICIA, ciclo, 'USD'), 0);
});

t('un pago fuera de la ventana no cuenta para ese resumen', () => {
  const t = [
    { id:'g1', account_id:'g', tipo:'gasto', moneda:'ARS', monto:100000, fecha:'2026-08-20', cuotas:1 },
    { id:'p1', tipo:'transferencia', destino_account_id:'g', moneda:'ARS', monto:60000, fecha:'2026-10-30' }
  ];
  const ciclo = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
  assert.equal(F.pagadoDeResumen(t, GALICIA, ciclo), 0);
});

t('pagar de más no deja el resumen en negativo', () => {
  const t = [
    { id:'g1', account_id:'g', tipo:'gasto', moneda:'ARS', monto:100000, fecha:'2026-08-20', cuotas:1 },
    { id:'p1', tipo:'transferencia', destino_account_id:'g', moneda:'ARS', monto:150000, fecha:'2026-09-02' }
  ];
  const ciclo = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
  assert.equal(F.faltaPagarDeResumen(t, GALICIA, ciclo), 0);
});

t('una compra antes del cierre entra en ese resumen', () => {
  const c = F.cicloDeCompra(d('2026-08-20'), GALICIA);
  assert.equal(F.fechaISO(c.cierre), '2026-08-27');
  assert.equal(F.fechaISO(c.vence), '2026-09-04');
  assert.equal(c.declarado, true);
});
t('una compra el dia del cierre entra en el resumen SIGUIENTE', () => {
  // Decia lo contrario, por miedo a que el resumen recien cerrado se evaporara
  // de la pantalla ese mismo dia. De eso se ocupa `resumenAPagar`, que lo
  // sostiene hasta que cierra el que sigue; y lo que hace el banco —dos
  // resumenes de Galicia a la vista— es mandar la compra del dia del cierre al
  // resumen de despues.
  const c = F.cicloDeCompra(d('2026-08-27'), GALICIA);
  assert.equal(F.fechaISO(c.cierre), '2026-10-01');
  assert.equal(F.fechaISO(F.cicloDeCompra(d('2026-08-26'), GALICIA).cierre), '2026-08-27');
  // Y el resumen que cerro el 27 sigue ahi para pagarlo.
  assert.equal(F.fechaISO(F.resumenAPagar(GALICIA, d('2026-08-27')).cierre), '2026-08-27');
});
t('el 30 de agosto NO cierra el 27 de septiembre: cierra el 1 de octubre', () => {
  // con cierre_dia = 27 la cuenta daria 2026-09-27, que no existe como cierre
  const c = F.cicloDeCompra(d('2026-08-30'), GALICIA);
  assert.equal(F.fechaISO(c.cierre), '2026-10-01');
  assert.notEqual(F.fechaISO(c.cierre), '2026-09-27');
});
t('fuera de los ciclos conocidos vuelve al dia fijo y lo avisa', () => {
  const c = F.cicloDeCompra(d('2027-05-10'), GALICIA);
  assert.equal(c.declarado, false);
  assert.equal(F.fechaISO(c.cierre), '2027-05-27');
});
t('sin ciclos declarados se comporta igual que antes', () => {
  const sinCiclos = { id: 'x', tipo: 'credito', cierre_dia: 27, vencimiento_dia: 4 };
  const c = F.cicloDeCompra(d('2026-08-20'), sinCiclos);
  assert.equal(F.fechaISO(c.cierre), '2026-08-27');
  assert.equal(c.declarado, false);
});
t('la primera cuota usa el ciclo declarado', () => {
  const cr = F.cronograma({ fecha: '2026-08-22', monto: 37400, cuotas: 3 }, GALICIA);
  assert.equal(F.fechaISO(cr[0].vence), '2026-09-04');
  assert.equal(cr[0].declarado, true);
});
t('la segunda cuota salta al ciclo declarado siguiente, no al mes calendario', () => {
  const cr = F.cronograma({ fecha: '2026-08-22', monto: 37400, cuotas: 3 }, GALICIA);
  assert.equal(F.fechaISO(cr[1].cierre), '2026-10-01');
  assert.equal(F.fechaISO(cr[1].vence), '2026-10-09');
});
t('cuando se acaban los ciclos conocidos, extrapola desde el ultimo', () => {
  const cr = F.cronograma({ fecha: '2026-08-22', monto: 37400, cuotas: 3 }, GALICIA);
  assert.equal(cr[2].declarado, false);
  assert.equal(cr.length, 3);
});
t('el monto por cuota no cambia por usar ciclos declarados', () => {
  const cr = F.cronograma({ fecha: '2026-08-22', monto: 37400, cuotas: 3 }, GALICIA);
  cr.forEach(c => assert.equal(Math.round(c.monto * 100) / 100, 12466.67));
});
t('proximoCiclo dice si la fecha es del banco o estimada', () => {
  assert.equal(F.proximoCiclo(GALICIA, d('2026-08-20')).declarado, true);
  assert.equal(F.proximoCiclo(GALICIA, d('2027-05-10')).declarado, false);
});


// ---------------------------------------------------------------------
// LIMITE Y FINANCIACION
// Tres tarjetas reales: las dos de Galicia cierran el 27, Mercado Pago el 5.
// ---------------------------------------------------------------------
console.log('\nLIMITE Y FINANCIACION');

const MP = {
  id: 'mp', tipo: 'credito', nombre: 'Mercado Pago', limite: 2555000,
  cierre_dia: 5, vencimiento_dia: 15,
  ciclos: [{ cierre: '2026-09-05', vence: '2026-09-15' },
           { cierre: '2026-10-05', vence: '2026-10-15' }]
};
const TARJETAS = [GALICIA, { ...GALICIA, id: 'g2', nombre: 'Mastercard' }, MP];

t('el limite consumido incluye las cuotas que todavia no vencieron', () => {
  const txs = [
    // una compra en 3 cuotas de 100.000: las 3 toman limite
    { id: '1', account_id: 'mp', tipo: 'gasto', moneda: 'ARS',
      fecha: '2026-09-02', monto: 300000, cuotas: 3 }
  ];
  const l = F.limiteDeTarjeta(MP, txs, d('2026-09-03'));
  assert.equal(l.consumido, 300000);
  assert.equal(l.disponible, 2255000);
});
t('lo ya vencido deja de tomar limite', () => {
  const txs = [{ id: '1', account_id: 'mp', tipo: 'gasto', moneda: 'ARS',
                 fecha: '2026-09-02', monto: 300000, cuotas: 3 }];
  // pasado el vencimiento de la primera cuota quedan dos
  const l = F.limiteDeTarjeta(MP, txs, d('2026-09-20'));
  assert.equal(l.consumido, 200000);
});
t('los consumos de otra tarjeta no cuentan', () => {
  const txs = [{ id: '1', account_id: 'g', tipo: 'gasto', moneda: 'ARS',
                 fecha: '2026-09-02', monto: 300000, cuotas: 1 }];
  assert.equal(F.limiteDeTarjeta(MP, txs, d('2026-09-03')).consumido, 0);
});
t('los ingresos no consumen limite', () => {
  const txs = [{ id: '1', account_id: 'mp', tipo: 'ingreso', moneda: 'ARS',
                 fecha: '2026-09-02', monto: 300000, cuotas: 1 }];
  assert.equal(F.limiteDeTarjeta(MP, txs, d('2026-09-03')).consumido, 0);
});
t('sin limite cargado no divide por cero', () => {
  const l = F.limiteDeTarjeta({ ...MP, limite: null }, [], d('2026-09-03'));
  assert.equal(l.usado, 0);
});

t('una compra del 4 de septiembre: Galicia da un mes mas de aire', () => {
  const f = F.financiacion(d('2026-09-04'), TARJETAS);
  assert.equal(f[0].tarjeta.id === 'g' || f[0].tarjeta.id === 'g2', true);
  assert.equal(F.fechaISO(f[0].vence), '2026-10-09');
  const mp = f.find(x => x.tarjeta.id === 'mp');
  assert.equal(F.fechaISO(mp.vence), '2026-09-15');   // cierra al dia siguiente
  assert.equal(f[0].diasDeAire - mp.diasDeAire, 24);
});
t('una compra del 6 de septiembre: se da vuelta', () => {
  const f = F.financiacion(d('2026-09-06'), TARJETAS);
  const gal = f.find(x => x.tarjeta.id === 'g');
  const mp = f.find(x => x.tarjeta.id === 'mp');
  // MP ya cerro el 5, asi que cae en el resumen de octubre
  assert.equal(F.fechaISO(mp.vence), '2026-10-15');
  assert.equal(F.fechaISO(gal.vence), '2026-10-09');
  assert.equal(mp.diasDeAire > gal.diasDeAire, true);
});
t('viene ordenado de mas a menos dias de aire', () => {
  const f = F.financiacion(d('2026-09-06'), TARJETAS);
  for (let i = 1; i < f.length; i++)
    assert.equal(f[i - 1].diasDeAire >= f[i].diasDeAire, true);
});
t('las cuentas que no son credito quedan afuera', () => {
  const f = F.financiacion(d('2026-09-06'),
    [...TARJETAS, { id: 'ef', tipo: 'efectivo' }, { id: 'db', tipo: 'debito' }]);
  assert.equal(f.length, 3);
});
t('una tarjeta dada de baja tampoco aparece', () => {
  const f = F.financiacion(d('2026-09-06'), [...TARJETAS, { id: 'x', tipo: 'credito', activo: false }]);
  assert.equal(f.length, 3);
});
t('avisa cuando la fecha sale de los ciclos declarados', () => {
  const f = F.financiacion(d('2027-03-10'), TARJETAS);
  assert.equal(f.every(x => x.declarado === false), true);
});


// ---------------------------------------------------------------------
// TRANSFERENCIAS
// Del extracto real del 01/09: de $ 823.133 que salieron de la cuenta,
// solo $ 84.453 son gasto. El resto cambio de lugar, no se gasto.
// ---------------------------------------------------------------------
console.log('\nTRANSFERENCIAS');

const GAL = { id: 'gal', tipo: 'cuenta', moneda: 'ARS' };
const MPW = { id: 'mpw', tipo: 'billetera', moneda: 'ARS' };
const PP  = { id: 'pp',  tipo: 'billetera', moneda: 'ARS' };
const USD = { id: 'usd', tipo: 'cuenta', moneda: 'USD' };

const DIA1 = [
  { id: 'h', fecha: '2026-09-01', tipo: 'ingreso', moneda: 'ARS', monto: 2026665.38,
    account_id: 'gal', descripcion: 'Acreditamiento de haberes' },
  { id: 't1', fecha: '2026-09-01', tipo: 'transferencia', moneda: 'ARS', monto: 280000,
    account_id: 'gal', destino_account_id: 'mpw' },
  { id: 't2', fecha: '2026-09-01', tipo: 'transferencia', moneda: 'ARS', monto: 62780,
    account_id: 'gal', destino_account_id: 'pp' },
  { id: 't3', fecha: '2026-09-01', tipo: 'transferencia', moneda: 'ARS', monto: 372800,
    account_id: 'gal', destino_account_id: 'mpw' },
  { id: 's1', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 20581.06, account_id: 'gal' },
  { id: 's2', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 37784.00, account_id: 'gal' },
  { id: 's3', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 26087.98, account_id: 'gal' },
  { id: 'd1', fecha: '2026-09-01', tipo: 'transferencia', moneda: 'ARS', monto: 23100,
    account_id: 'gal', destino_account_id: 'usd', monto_destino: 15.55, moneda_destino: 'USD' }
];

t('el gasto del dia son $ 84.453, no $ 823.133', () => {
  const r = F.resumenMes(DIA1, '2026-09');
  assert.equal(r.gastos, 84453.04);
});
t('las transferencias se informan aparte, no como gasto', () => {
  const r = F.resumenMes(DIA1, '2026-09');
  assert.equal(r.movido, 738680);          // 715.580 a billeteras + 23.100 a dolares
});
t('contarlas como gasto inflaria el dia casi diez veces', () => {
  const r = F.resumenMes(DIA1, '2026-09');
  assert.equal(Math.round((r.gastos + r.movido) / r.gastos), 10);
});
t('el ingreso no se ve afectado', () => {
  assert.equal(F.resumenMes(DIA1, '2026-09').ingresos, 2026665.38);
});
t('una transferencia no cae en ninguna categoria', () => {
  const r = F.resumenMes(DIA1, '2026-09');
  assert.equal(Object.values(r.porCategoria).reduce((a, b) => a + b, 0), 84453.04);
});

t('el saldo de Galicia despues del dia 1', () => {
  assert.equal(F.saldoDeCuenta(GAL, DIA1, d('2026-09-01')), 1203532.34);
});
t('lo transferido aparece en la billetera de destino', () => {
  assert.equal(F.saldoDeCuenta(MPW, DIA1, d('2026-09-01')), 652800);   // 280.000 + 372.800
  assert.equal(F.saldoDeCuenta(PP, DIA1, d('2026-09-01')), 62780);
});
t('la plata no se crea ni se destruye: los saldos suman el ingreso menos el gasto', () => {
  const total = [GAL, MPW, PP].reduce((s, c) => s + F.saldoDeCuenta(c, DIA1, d('2026-09-01')), 0);
  const usd = F.saldoDeCuenta(USD, DIA1, d('2026-09-01'));
  assert.equal(F.round2(total), F.round2(2026665.38 - 84453.04 - 23100));
  assert.equal(usd, 15.55);
});
t('comprar dolares deja el importe en dolares del otro lado', () => {
  assert.equal(F.saldoDeCuenta(USD, DIA1, d('2026-09-01')), 15.55);
});
t('de la transferencia entre monedas sale el tipo de cambio', () => {
  const tc = F.tipoDeCambio(DIA1.find(x => x.id === 'd1'));
  assert.equal(tc.de, 'ARS'); assert.equal(tc.a, 'USD');
  assert.equal(tc.valor, 1485.53);
});
t('una transferencia en la misma moneda no tiene tipo de cambio', () => {
  assert.equal(F.tipoDeCambio(DIA1.find(x => x.id === 't1')), null);
});
t('un gasto comun tampoco', () => {
  assert.equal(F.tipoDeCambio(DIA1.find(x => x.id === 's1')), null);
});
t('el saldo respeta la fecha de corte', () => {
  assert.equal(F.saldoDeCuenta(GAL, DIA1, d('2026-08-31')), 0);
});
t('un saldo inicial se suma', () => {
  assert.equal(F.saldoDeCuenta(GAL, DIA1, d('2026-09-01'), 100000), 1303532.34);
});
t('una compra con tarjeta NO baja el saldo de la cuenta', () => {
  const txs = [{ id: 'c', fecha: '2026-09-02', tipo: 'gasto', moneda: 'ARS',
                 monto: 50000, account_id: 'tc' }];
  const tc = { id: 'tc', tipo: 'credito' };
  assert.equal(F.saldoDeCuenta(tc, txs, d('2026-09-03')), 0);
});


console.log('\nSALDO CON CORTE Y RESUMEN A PAGAR');
t('un saldo declarado no vuelve a sumar lo anterior a su fecha', () => {
  const txs = [
    { id: 'a', fecha: '2026-08-20', tipo: 'gasto', moneda: 'ARS', monto: 500000, account_id: 'gal' },
    { id: 'b', fecha: '2026-09-02', tipo: 'gasto', moneda: 'ARS', monto: 100000, account_id: 'gal' }
  ];
  // saldo del banco al 01/09: ya tiene adentro el gasto del 20/08
  const s = F.saldoDeCuenta(GAL, txs, d('2026-09-05'), 1000000, '2026-09-01');
  assert.equal(s, 900000);
});
t('sin fecha de corte se cuenta todo, como antes', () => {
  const txs = [{ id: 'a', fecha: '2026-08-20', tipo: 'gasto', moneda: 'ARS', monto: 500000, account_id: 'gal' }];
  assert.equal(F.saldoDeCuenta(GAL, txs, d('2026-09-05'), 1000000), 500000);
});
t('un movimiento del mismo dia del corte NO se vuelve a contar', () => {
  // Esta prueba decia lo contrario y era el bug: se copiaba el saldo del
  // banco y la app le restaba los gastos de ese mismo dia, que el banco YA
  // habia cobrado. Se anotaba 1.000.000 y la cuenta mostraba 900.000.
  const txs = [{ id: 'a', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 100000, account_id: 'gal' }];
  assert.equal(F.saldoDeCuenta(GAL, txs, d('2026-09-05'), 1000000, '2026-09-01'), 1000000);
});
t('salvo que se haya cargado despues de mirar el banco', () => {
  const cuenta = { ...GAL, saldo_visto_at: '2026-09-01T12:00:00.000Z' };
  const antes = [{ id: 'a', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 100000,
                   account_id: 'gal', created_at: '2026-09-01T09:00:00.000Z' }];
  const despues = [{ id: 'b', fecha: '2026-09-01', tipo: 'gasto', moneda: 'ARS', monto: 100000,
                     account_id: 'gal', created_at: '2026-09-01T20:00:00.000Z' }];
  assert.equal(F.saldoDeCuenta(cuenta, antes, d('2026-09-05'), 1000000, '2026-09-01'), 1000000);
  assert.equal(F.saldoDeCuenta(cuenta, despues, d('2026-09-05'), 1000000, '2026-09-01'), 900000);
});

t('el 1 de septiembre hay un resumen cerrado esperando pago', () => {
  const r = F.resumenAPagar(GALICIA, d('2026-09-01'));
  assert.equal(F.fechaISO(r.cierre), '2026-08-27');
  assert.equal(F.fechaISO(r.vence), '2026-09-04');
});
t('el ciclo en curso es otro: cierra el 1 de octubre', () => {
  assert.equal(F.fechaISO(F.proximoCiclo(GALICIA, d('2026-09-01')).cierre), '2026-10-01');
});
t('el dia del vencimiento todavia cuenta', () => {
  assert.ok(F.resumenAPagar(GALICIA, d('2026-09-04')));
});
t('y pasado el vencimiento TAMBIEN: un resumen impago no se evapora', () => {
  // Antes desaparecia al dia siguiente de vencer, que es justo cuando mas
  // hay que verlo. Se queda hasta que cierre el siguiente; el que lo saca
  // cuando se paga es faltaPagarDeResumen, que es quien sabe de pagos.
  assert.equal(F.fechaISO(F.resumenAPagar(GALICIA, d('2026-09-06')).cierre), '2026-08-27');
  assert.equal(F.fechaISO(F.resumenAPagar(GALICIA, d('2026-09-30')).cierre), '2026-08-27');
  assert.equal(F.fechaISO(F.resumenAPagar(GALICIA, d('2026-10-01')).cierre), '2026-10-01');
});



// ------------------------------------------------ de dónde sale el número
t('un movimiento sin moneda cuenta como pesos, no desaparece', () => {
  // La base pone 'ARS' por omision, pero una fila vieja puede venir sin nada.
  // Comparando con ===, esa fila no era ni de pesos ni de dolares: el sueldo
  // en sobre no sumaba a lo que entro y la app decia que habia entrado la
  // mitad, sin que nada dijera que faltaba algo.
  const txs = [{ id: '1', fecha: '2026-09-01', tipo: 'ingreso', monto: 2026665, moneda: 'ARS' },
               { id: '2', fecha: '2026-09-01', tipo: 'ingreso', monto: 1532000 }];
  assert.equal(F.resumenMes(txs, '2026-09', 'ARS').ingresos, 3558665);
});

t('las categorías suman exactamente lo que salió', () => {
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'gasto', monto: 100, moneda: 'ARS', category_id: 'a' },
               { id: '2', fecha: '2026-09-03', tipo: 'gasto', monto: 50, moneda: 'ARS', category_id: 'a' },
               { id: '3', fecha: '2026-09-04', tipo: 'gasto', monto: 30, moneda: 'ARS', category_id: 'b' }];
  const d = F.deDondeSale(txs, '2026-09', 'ARS', []);
  assert.equal(d.totalGastos, 180);
  assert.equal(d.categorias.reduce((s, c) => s + c.monto, 0), 180);
  assert.equal(d.categorias[0].cuantos, 2);      // de mayor a menor
});

t('el pago de tarjeta y la movida se separan, y ninguno es gasto', () => {
  const cuentas = [{ id: 'tj', tipo: 'credito' }, { id: 'mp', tipo: 'cuenta' }];
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'transferencia', monto: 939323,
                 moneda: 'ARS', destino_account_id: 'tj' },
               { id: '2', fecha: '2026-09-02', tipo: 'transferencia', monto: 652800,
                 moneda: 'ARS', destino_account_id: 'mp' }];
  const d = F.deDondeSale(txs, '2026-09', 'ARS', cuentas);
  assert.equal(d.totalGastos, 0);
  assert.equal(d.pagosTarjeta.monto, 939323);
  assert.equal(d.movidas.monto, 652800);
});

t('mismo día y mismo importe se marca como posible repetido', () => {
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'gasto', monto: 48200, moneda: 'ARS' },
               { id: '2', fecha: '2026-09-02', tipo: 'gasto', monto: 48200, moneda: 'ARS' },
               { id: '3', fecha: '2026-09-03', tipo: 'gasto', monto: 48200, moneda: 'ARS' }];
  const r = F.repetidos(txs);
  assert.equal(r.length, 1);
  assert.equal(r[0].cuantos, 2);
});

t('una transferencia nunca se marca como repetida', () => {
  // Pagar dos tarjetas el mismo dia el mismo importe es normal.
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'transferencia', monto: 5000, moneda: 'ARS' },
               { id: '2', fecha: '2026-09-02', tipo: 'transferencia', monto: 5000, moneda: 'ARS' }];
  assert.equal(F.repetidos(txs).length, 0);
});

// ------------------------------------------------- extracto de una cuenta
t('una cuenta sin saldo inicial de la que sale plata queda marcada', () => {
  // "Eso estaba en efectivo antes, en algun momento ingreso y no lo veo": una
  // movida entre cuentas propias no es un ingreso, asi que si el efectivo
  // nunca tuvo saldo inicial ni ingresos cargados, la plata que sale de ahi
  // no vino de ningun lado que la app conozca.
  const c = { id: 'ef', tipo: 'efectivo', moneda: 'ARS' };
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'transferencia', monto: 1480000,
                 moneda: 'ARS', account_id: 'ef', destino_account_id: 'ga' }];
  const e = F.extractoDeCuenta(c, txs, new Date(2026, 8, 3));
  assert.equal(e.saldo, -1480000);
  assert.equal(e.faltaOrigen, true);
});

t('con el saldo inicial cargado, la cuenta cierra y no se marca', () => {
  const c = { id: 'ef', tipo: 'efectivo', moneda: 'ARS',
              saldo_inicial: 1600000, saldo_al: '2026-08-01' };
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'transferencia', monto: 1480000,
                 moneda: 'ARS', account_id: 'ef', destino_account_id: 'ga' }];
  const e = F.extractoDeCuenta(c, txs, new Date(2026, 8, 3));
  assert.equal(e.saldo, 120000);
  assert.equal(e.faltaOrigen, false);
  assert.equal(e.salidas, 1480000);
});

t('la cuenta que recibe la movida la ve entrar', () => {
  const c = { id: 'ga', tipo: 'cuenta', moneda: 'ARS' };
  const txs = [{ id: '1', fecha: '2026-09-02', tipo: 'transferencia', monto: 1480000,
                 moneda: 'ARS', account_id: 'ef', destino_account_id: 'ga' }];
  const e = F.extractoDeCuenta(c, txs, new Date(2026, 8, 3));
  assert.equal(e.entradas, 1480000);
  assert.equal(e.filas.length, 1);
  assert.equal(e.filas[0].entra, true);
});

t('lo anterior al saldo declarado no se cuenta dos veces', () => {
  const c = { id: 'ga', tipo: 'cuenta', moneda: 'ARS',
              saldo_inicial: 500000, saldo_al: '2026-09-01' };
  const txs = [{ id: 'viejo', fecha: '2026-08-15', tipo: 'ingreso', monto: 999999,
                 moneda: 'ARS', account_id: 'ga' },
               { id: 'nuevo', fecha: '2026-09-02', tipo: 'gasto', monto: 100000,
                 moneda: 'ARS', account_id: 'ga' }];
  const e = F.extractoDeCuenta(c, txs, new Date(2026, 8, 3));
  assert.equal(e.saldo, 400000);
  assert.equal(e.filas.length, 1);
});

// ----------------------------------------------------------- cierre del mes
t('un mes que todavia no termino no cierra', () => {
  assert.equal(F.cierreDeMes({ txs: [] }, '2026-09', 'ARS', new Date(2026, 8, 3)), null);
});

t('el cierre compara contra el mes anterior, categoria por categoria', () => {
  const txs = [
    { id: 'a', fecha: '2026-07-05', tipo: 'gasto', monto: 200000, moneda: 'ARS', category_id: 'c1' },
    { id: 'b', fecha: '2026-07-10', tipo: 'gasto', monto: 80000, moneda: 'ARS', category_id: 'c2' },
    { id: 'c', fecha: '2026-08-03', tipo: 'gasto', monto: 260000, moneda: 'ARS', category_id: 'c1' },
    { id: 'd', fecha: '2026-08-12', tipo: 'gasto', monto: 40000, moneda: 'ARS', category_id: 'c2' }
  ];
  const cats = [{ id: 'c1', nombre: 'Supermercado' }, { id: 'c2', nombre: 'Salidas' }];
  const d = F.cierreDeMes({ txs, categorias: cats }, '2026-08', 'ARS', new Date(2026, 8, 1));
  assert.equal(d.subio.nombre, 'Supermercado');
  assert.equal(d.subio.cambio, 60000);
  assert.equal(d.bajo.nombre, 'Salidas');
  assert.equal(d.bajo.cambio, -40000);
  assert.equal(d.gastasteMenos, -20000);      // gasto 20.000 MAS que en julio
});

t('una categoria que no existia el mes pasado no cuenta como que subio', () => {
  // Sin esto, cualquier categoria nueva aparece como "lo que mas subio" con
  // todo su valor, y la comparacion no dice nada.
  const txs = [
    { id: 'a', fecha: '2026-07-05', tipo: 'gasto', monto: 10000, moneda: 'ARS', category_id: 'c1' },
    { id: 'b', fecha: '2026-08-05', tipo: 'gasto', monto: 12000, moneda: 'ARS', category_id: 'c1' },
    { id: 'c', fecha: '2026-08-06', tipo: 'gasto', monto: 500000, moneda: 'ARS', category_id: 'nueva' }
  ];
  const cats = [{ id: 'c1', nombre: 'Nafta' }, { id: 'nueva', nombre: 'Mudanza' }];
  const d = F.cierreDeMes({ txs, categorias: cats }, '2026-08', 'ARS', new Date(2026, 8, 1));
  assert.equal(d.subio.nombre, 'Nafta');
});

t('propone un tope redondo para lo que mas subio, y no si ya tiene', () => {
  const txs = [
    { id: 'a', fecha: '2026-07-05', tipo: 'gasto', monto: 137482, moneda: 'ARS', category_id: 'c1' },
    { id: 'b', fecha: '2026-08-05', tipo: 'gasto', monto: 190000, moneda: 'ARS', category_id: 'c1' }
  ];
  const cats = [{ id: 'c1', nombre: 'Combustible' }];
  const d = F.cierreDeMes({ txs, categorias: cats }, '2026-08', 'ARS', new Date(2026, 8, 1));
  assert.equal(d.proponer.tope, 140000);      // 137.482 no es un tope, 140.000 si

  const conTope = F.cierreDeMes({ txs, categorias: cats,
    budgets: [{ periodo: '2026-08', category_id: 'c1', monto: 150000 }] },
    '2026-08', 'ARS', new Date(2026, 8, 1));
  assert.equal(conTope.proponer, null);
});

t('lo que quedo es cuanto subio la plata libre, no ingresos menos gastos', () => {
  // El dia 1 el sueldo ya entro y los gastos todavia no salieron: "ingresos
  // menos gastos" da un superavit enorme que no existe.
  const cuentas = [{ id: 'gal', tipo: 'cuenta', moneda: 'ARS', saldo_inicial: 0, saldo_al: '2026-07-31' }];
  const txs = [
    { id: 'i', fecha: '2026-08-01', tipo: 'ingreso', monto: 3000000, moneda: 'ARS', account_id: 'gal' },
    { id: 'g', fecha: '2026-08-20', tipo: 'gasto', monto: 1000000, moneda: 'ARS', account_id: 'gal' }
  ];
  const d = F.cierreDeMes({ txs, cuentas }, '2026-08', 'ARS', new Date(2026, 8, 1));
  assert.equal(d.entro, 3000000);
  assert.equal(d.salio, 1000000);
  assert.equal(d.quedo, 2000000);             // la plata libre subio eso
  assert.equal(d.hasta - d.desde, 2000000);
});

// -------------------------------------------- aumentos que valen la pena
const FIJOS = [{ id: 'flow', nombre: 'Flow', activo: true },
               { id: 'luz', nombre: 'Edesur', activo: true },
               { id: 'gas', nombre: 'Metrogas', activo: true },
               { id: 'agua', nombre: 'Aysa', activo: true }];
const pg = (id, periodo, monto) => ({ recurring_id: id, periodo, monto,
                                      pagado_at: `${periodo}-05T00:00:00Z` });
const PAGOS = [
  pg('flow', '2026-06', 38000), pg('flow', '2026-09', 46400),
  pg('luz', '2026-06', 20000), pg('luz', '2026-09', 21200),
  pg('gas', '2026-06', 37000), pg('gas', '2026-09', 39220),
  pg('agua', '2026-06', 26000), pg('agua', '2026-09', 27560)
];

t('mide contra lo que subio EL RESTO, no contra cero', () => {
  const r = F.aumentosSospechosos(FIJOS, PAGOS, '2026-09');
  assert.equal(r.normal, 6);
  assert.equal(r.casos.length, 1);
  assert.equal(r.casos[0].nombre, 'Flow');
  assert.equal(Math.round(r.casos[0].demas), 6120);
  assert.equal(r.casos[0].queEs, 'internet');
});

t('si sube todo parejo no avisa nada', () => {
  // La prueba que decide si esto sirve: en Argentina sube todo todos los
  // meses, y una regla contra cero avisaria por los cuatro cada mes.
  const parejo = PAGOS.map(p => p.recurring_id === 'flow' && p.periodo === '2026-09'
    ? { ...p, monto: 40280 } : p);
  assert.equal(F.aumentosSospechosos(FIJOS, parejo, '2026-09').casos.length, 0);
});

t('un pago sin pagado_at no cuenta como historia', () => {
  // El monto_estimado se pisa cuando uno lo actualiza: no tiene historia, y
  // usarlo seria comparar el precio de hoy contra el precio de hoy.
  const sinPagar = PAGOS.map(p => p.periodo === '2026-06' ? { ...p, pagado_at: null } : p);
  assert.equal(F.aumentosSospechosos(FIJOS, sinPagar, '2026-09').comparados, 0);
});

t('ordena por la plata y no por el porcentaje', () => {
  const con = [...FIJOS, { id: 'spo', nombre: 'Spotify', activo: true }];
  const pagos = [...PAGOS, pg('spo', '2026-06', 9000), pg('spo', '2026-09', 12600)];
  const r = F.aumentosSospechosos(con, pagos, '2026-09');
  assert.equal(r.casos[0].nombre, 'Flow');    // Spotify subio 40 %, son $ 3.000
  assert.equal(r.casos[1].nombre, 'Spotify');
});

t('con menos de tres comparables no opina, salvo referencia a mano', () => {
  const dos = PAGOS.filter(p => ['flow', 'luz'].includes(p.recurring_id));
  assert.equal(F.aumentosSospechosos(FIJOS, dos, '2026-09').normal, null);
  const conRef = F.aumentosSospechosos(FIJOS, dos, '2026-09', { referencia: 6 });
  assert.equal(conRef.casos[0].nombre, 'Flow');
  assert.equal(conRef.mediaPropia, false);
});

t('sabe con quien se puede discutir y con quien no', () => {
  assert.equal(F.queServicio('Flow'), 'internet');
  assert.equal(F.queServicio('Personal Pay'), 'celular');
  assert.equal(F.queServicio('OSDE 210'), 'prepaga');
  assert.equal(F.queServicio('Colegio Juan Bautista'), null);
});

// ------------------------------------------- los meses que no llegaron
const TJ = { id: 'v', nombre: 'Visa', tipo: 'credito', activo: true, moneda: 'ARS',
             cierre_dia: 27, vencimiento_dia: 4 };
const INGRESOS = [
  { id: 'i1', fecha: '2026-08-01', tipo: 'ingreso', monto: 3000000, moneda: 'ARS' },
  { id: 'i2', fecha: '2026-07-01', tipo: 'ingreso', monto: 2900000, moneda: 'ARS' }
];

t('una compra en cuotas compromete meses que todavia no llegaron', () => {
  const txs = [...INGRESOS,
    { id: 'c', fecha: '2026-08-15', tipo: 'gasto', monto: 1200000, moneda: 'ARS',
      account_id: 'v', cuotas: 12 }];
  const p = F.proyeccionMeses({ cuentas: [TJ], txs, recurrings: [] },
                              { meses: 3 }, new Date(2026, 8, 3));
  assert.equal(p.length, 3);
  assert.ok(p.every(m => m.cuotas === 100000), 'cada mes lleva su cuota');
  assert.equal(p[0].entra, 2950000);           // mediana, no promedio
});

t('los fijos tambien tienen dueno todos los meses', () => {
  const rec = [{ id: 'r', nombre: 'Colegio', monto_estimado: 500000, moneda: 'ARS', activo: true }];
  const p = F.proyeccionMeses({ cuentas: [], txs: INGRESOS, recurrings: rec },
                              { meses: 2 }, new Date(2026, 8, 3));
  assert.equal(p[0].fijos, 500000);
  assert.equal(p[0].libre, 2450000);
});

t('simular una compra muestra el antes y el despues', () => {
  const datos = { cuentas: [TJ], txs: INGRESOS, recurrings: [] };
  const ref = new Date(2026, 8, 3);
  const sin = F.proyeccionMeses(datos, { meses: 6 }, ref);
  const con = F.proyeccionMeses(datos, { meses: 6, extra: { monto: 900000, cuotas: 6 } }, ref);
  assert.equal(sin[0].libre - con[0].libre, 150000);
  // La septima proyeccion ya no tiene cuota: seis cuotas son seis meses.
  const largo = F.proyeccionMeses(datos, { meses: 7, extra: { monto: 900000, cuotas: 6 } }, ref);
  assert.equal(largo[6].extra, 0);
});

t('solo avisa cuando un mes queda de verdad apretado', () => {
  // Avisar por cada compra en cuotas seria avisar por todo. Lo que importa es
  // el mes en que lo comprometido se come una parte grande de lo que entra.
  const datos = { cuentas: [TJ], txs: INGRESOS, recurrings: [] };
  const ref = new Date(2026, 8, 3);
  const chica = F.proyeccionMeses(datos, { meses: 6, extra: { monto: 300000, cuotas: 6 } }, ref);
  assert.equal(F.mesQueAprieta(chica), null);
  const grande = F.proyeccionMeses(datos, { meses: 6, extra: { monto: 15000000, cuotas: 6 } }, ref);
  const m = F.mesQueAprieta(grande);
  assert.ok(m && m.pct >= 70, 'con 2,5 millones por mes tiene que apretar');
});

t('sin ingresos cargados no se opina sobre el futuro', () => {
  const p = F.proyeccionMeses({ cuentas: [], txs: [], recurrings: [] },
                              { meses: 3 }, new Date(2026, 8, 3));
  assert.equal(p[0].entra, 0);
  assert.equal(p[0].pct, null);
  assert.equal(F.mesQueAprieta(p), null);
});

t('lo que suele entrar es la mediana, no el promedio', () => {
  // Un mes con aguinaldo levanta el promedio y hace parecer que entra mas de
  // lo que entra todos los meses.
  const txs = [
    { id: '1', fecha: '2026-08-01', tipo: 'ingreso', monto: 3000000, moneda: 'ARS' },
    { id: '2', fecha: '2026-07-01', tipo: 'ingreso', monto: 3000000, moneda: 'ARS' },
    { id: '3', fecha: '2026-06-01', tipo: 'ingreso', monto: 6000000, moneda: 'ARS' }
  ];
  assert.equal(F.ingresoTipico(txs, new Date(2026, 8, 3)), 3000000);
});


t('un gasto variable no arrastra saldo: la luz no se debe ni se tiene a favor', () => {
  // El alquiler vale 850 y pagar 900 deja 50 a favor. La luz no vale nada
  // fijo: lo que salio es lo que salio. Sin esto, una retencion de ingresos
  // brutos de $ 980 contra un estimado de $ 27.200 decia "$ 26.220 a favor".
  const r = { id: 'x', monto_estimado: 27200, variable: true };
  const pagos = [{ recurring_id: 'x', periodo: '2026-07', monto: 980, pagado_at: 'x' },
                 { recurring_id: 'x', periodo: '2026-08', monto: 1100, pagado_at: 'x' }];
  assert.equal(F.saldoRecurrente(r, pagos, '2026-09'), 0);
  // Y la sugerencia es lo ULTIMO que se pago, no el estimado. Esta prueba
  // pedia 27.200 y justamente ese numero es el que no sirve: la retencion
  // fue de 980 y de 1.100, el estimado quedo de una carga vieja. Con
  // aumentos todos los meses, lo ultimo pagado es siempre mejor referencia.
  assert.equal(F.aPagarRecurrente(r, pagos, '2026-09').sugerido, 1100);
});

t('pero uno de monto fijo sigue arrastrando', () => {
  const r = { id: 'a', monto_estimado: 850 };
  const pagos = [{ recurring_id: 'a', periodo: '2026-07', monto: 900, pagado_at: 'x' }];
  assert.equal(F.saldoRecurrente(r, pagos, '2026-09'), 50);
  assert.equal(F.aPagarRecurrente(r, pagos, '2026-09').sugerido, 800);
});


// ---------------------------------------------------------------------
// La plata quieta
// ---------------------------------------------------------------------
const HOY_R = new Date(2026, 8, 20);   // 20 de septiembre
const round2 = n => Math.round(n * 100) / 100;
const CTA = (id, nombre, tna, saldo, extra = {}) =>
  ({ id, nombre, tipo: 'billetera', moneda: 'ARS', tna,
     saldo_inicial: saldo, saldo_al: '2026-09-01', ...extra });

t('lo que rinde por día sale de la tasa anual sobre el saldo', () => {
  assert.equal(F.porDia(500000, 32), 438.36);
  assert.equal(F.porDia(500000, 0), 0);
  assert.equal(F.porDia(0, 32), 0);
  assert.equal(F.porDia(-1000, 32), 0, 'un saldo negativo no rinde');
});

t('el mes se calcula día por día, no sobre el saldo de hoy', () => {
  // Si el sueldo entró el 5 y se fue el 20, el saldo de hoy no dice nada de
  // lo que hubo adentro del mes.
  const c = CTA('mp', 'Mercado Pago', 32, 500000);
  const salio = [{ id: 'g', tipo: 'gasto', moneda: 'ARS', monto: 400000,
                   fecha: '2026-09-10', account_id: 'mp' }];
  const conMovimiento = F.rindioEnElMes(c, salio, '2026-09', HOY_R);
  const sinMovimiento = F.rindioEnElMes(c, [], '2026-09', HOY_R);
  assert.ok(conMovimiento < sinMovimiento, 'sacar plata tiene que rendir menos');
  // 9 días con 500.000 y 11 con 100.000.
  assert.equal(conMovimiento, round2(F.porDia(500000, 32) * 9 + F.porDia(100000, 32) * 11));
});

t('el mes en curso no rinde por adelantado', () => {
  const c = CTA('mp', 'Mercado Pago', 32, 500000);
  const hastaHoy = F.rindioEnElMes(c, [], '2026-09', HOY_R);
  assert.equal(hastaHoy, round2(F.porDia(500000, 32) * 20), 'veinte días, no treinta');
});

t('una cuenta sin tasa no rinde y no rompe', () => {
  assert.equal(F.rinde({ nombre: 'Efectivo' }), null);
  assert.equal(F.rinde({ tna: 0 }), null);
  assert.equal(F.rindioEnElMes({ id: 'e', tna: null }, [], '2026-09', HOY_R), 0);
});

t('lo acreditado de verdad se reconoce por el nombre', () => {
  const txs = [
    { tipo: 'ingreso', moneda: 'ARS', monto: 8000, fecha: '2026-09-15',
      account_id: 'mp', comercio: 'Rendimientos' },
    { tipo: 'ingreso', moneda: 'ARS', monto: 1200, fecha: '2026-09-16',
      account_id: 'mp', comercio: 'Intereses cuenta remunerada' },
    { tipo: 'ingreso', moneda: 'ARS', monto: 500000, fecha: '2026-09-05',
      account_id: 'mp', comercio: 'Transferencia recibida' }
  ];
  assert.equal(F.acreditadoEnElMes({ id: 'mp' }, txs, '2026-09'), 9200);
});

t('dice cuál rinde más y cuánto dejás de ganar', () => {
  const cuentas = [CTA('pp', 'Personal Pay', 35, 100000),
                   CTA('mp', 'Mercado Pago', 28, 400000),
                   CTA('gal', 'Galicia', null, 1000000, { tipo: 'cuenta' })];
  const r = F.dondeRinde(cuentas, [], { moneda: 'ARS' }, HOY_R);
  assert.equal(r.mejor.cuenta.id, 'pp', 'gana la de mayor tasa');
  assert.equal(r.mover.length, 2, 'la de menor tasa y la que no rinde');
  assert.ok(r.dejasDeGanar > 0);
  // Lo que ganaría esa plata al 35 %, menos lo que gana hoy.
  assert.equal(r.dejasDeGanar,
    round2(F.porDia(400000, 35) - F.porDia(400000, 28) + F.porDia(1000000, 35)));
});

t('el efectivo no entra en la recomendación', () => {
  // Uno tiene efectivo por razones que la app no ve. Decirle todos los días
  // que lo deposite es la clase de consejo que hace apagar la sección.
  const cuentas = [CTA('pp', 'Personal Pay', 35, 100000),
                   CTA('ef', 'Efectivo', null, 1500000, { tipo: 'efectivo' })];
  const r = F.dondeRinde(cuentas, [], { moneda: 'ARS' }, HOY_R);
  assert.equal(r.mover.length, 0);
  assert.equal(r.dejasDeGanar, 0);
});

t('no se mezclan monedas', () => {
  const cuentas = [CTA('pp', 'Personal Pay', 35, 100000),
                   { id: 'w', nombre: 'Wallbit', tipo: 'billetera', moneda: 'USD',
                     tna: 4, saldo_inicial: 5000, saldo_al: '2026-09-01' }];
  const r = F.dondeRinde(cuentas, [], { moneda: 'ARS' }, HOY_R);
  assert.equal(r.filas.length, 1);
});

t('una tasa vieja se avisa en vez de usarla callado', () => {
  // Cambian seguido: con una de hace tres meses el cálculo miente sin decirlo.
  assert.equal(F.tasaVieja({ tna: 32, tnaAl: '2026-09-01' }, HOY_R), false);
  assert.equal(F.tasaVieja({ tna: 32, tnaAl: '2026-05-01' }, HOY_R), true);
  assert.equal(F.tasaVieja({ tna: 32, tnaAl: null }, HOY_R), true);
  assert.equal(F.tasaVieja({ tna: null, tnaAl: null }, HOY_R), false, 'sin tasa no hay nada viejo');
});


// ---------------------------------------------------------------------
// Los topes no vencen el 31
// ---------------------------------------------------------------------
const TOPES = [
  { id: 'a1', periodo: '2026-08', category_id: 'c1', monto: 400000, clase: 'categoria' },
  { id: 'a2', periodo: '2026-08', category_id: 'c2', monto: 150000, clase: 'categoria' }
];

t('si el mes tiene sus propios topes, se usan esos', () => {
  const b = [...TOPES, { id: 's1', periodo: '2026-09', category_id: 'c1', monto: 500000 }];
  const r = F.topesDelMes(b, '2026-09');
  assert.equal(r.heredados, false);
  assert.equal(r.topes.length, 1);
  assert.equal(r.topes[0].monto, 500000);
});

t('y si no, se heredan del último mes que los tenga', () => {
  // Sin esto, el día 1 de cada mes la sección decía "sin topes cargados" y se
  // apagaban solas la detección de excedidos, el aviso y el color del hero.
  const r = F.topesDelMes(TOPES, '2026-09');
  assert.equal(r.heredados, true);
  assert.equal(r.de, '2026-08');
  assert.equal(r.topes.length, 2);
});

t('los heredados vienen con el período de ESTE mes', () => {
  // Tienen que poder usarse como si fueran de este mes: los consume el mismo
  // código que los propios.
  const r = F.topesDelMes(TOPES, '2026-09');
  assert.ok(r.topes.every(b => b.periodo === '2026-09'));
  assert.equal(r.topes[0].heredadoDe, '2026-08');
});

t('salta meses vacíos: agosto rige en noviembre si no hubo nada en el medio', () => {
  const r = F.topesDelMes(TOPES, '2026-11');
  assert.equal(r.heredados, true);
  assert.equal(r.de, '2026-08');
});

t('pero no hereda de hace un año', () => {
  // Un tope de hace ocho meses no dice nada de lo que gastás hoy.
  assert.deepEqual(F.topesDelMes(TOPES, '2027-06').topes, []);
});

t('sin ningún tope nunca, no inventa', () => {
  assert.deepEqual(F.topesDelMes([], '2026-09').topes, []);
  assert.equal(F.topesDelMes([], '2026-09').heredados, false);
});

t('heredar no toca el mes del que vino', () => {
  // El original tiene que quedar intacto: si guardar septiembre le cambiara
  // el período a la fila de agosto, revisar un mes borraría la historia del
  // anterior sin que nada lo diga.
  const copia = JSON.parse(JSON.stringify(TOPES));
  F.topesDelMes(TOPES, '2026-09');
  assert.deepEqual(TOPES, copia);
});

// =====================================================================
// TARJETAS: ESTE MES CONTRA EL MISMO TRAMO DEL PASADO
// =====================================================================
console.log('\nGASTO CON TARJETAS');

const VISA = { id: 'visa', tipo: 'credito' };
const MASTER = { id: 'master', tipo: 'credito' };
const COMPRAS = [
  { fecha: '2026-09-03', tipo: 'gasto', account_id: 'visa', monto: 100000, moneda: 'ARS' },
  { fecha: '2026-09-12', tipo: 'gasto', account_id: 'visa', monto: 386300, moneda: 'ARS', cuotas: 12 },
  { fecha: '2026-09-20', tipo: 'gasto', account_id: 'visa', monto: 999, moneda: 'ARS' },
  { fecha: '2026-08-05', tipo: 'gasto', account_id: 'visa', monto: 398100, moneda: 'ARS' },
  { fecha: '2026-08-25', tipo: 'gasto', account_id: 'visa', monto: 494300, moneda: 'ARS' },
  { fecha: '2026-09-10', tipo: 'gasto', account_id: 'caja', monto: 50000, moneda: 'ARS' },
  { fecha: '2026-09-10', tipo: 'ingreso', account_id: 'visa', monto: 700000, moneda: 'ARS' },
  { fecha: '2026-09-11', tipo: 'gasto', account_id: 'visa', monto: 300, moneda: 'USD' }
];

t('compara contra el MISMO TRAMO y no contra el mes entero', () => {
  // Es todo el punto: contra el mes pasado completo, el dia 5 siempre vas
  // barbaro y el 28 siempre vas mal. Lo unico que mide eso es que dia es hoy.
  const r = F.gastoDeTarjetas(COMPRAS, [VISA], new Date(2026, 8, 14));
  assert.equal(r.ahora.total, 486300);
  assert.equal(r.tramo.total, 398100);      // solo el 5 de agosto, no el 25
  assert.equal(r.completo.total, 892400);   // agosto entero, aparte
  assert.equal(r.dif, 88200);
});

t('lo que todavia no paso no cuenta', () => {
  const r = F.gastoDeTarjetas(COMPRAS, [VISA], new Date(2026, 8, 14));
  assert.equal(r.ahora.cuantos, 2);         // la compra del 20 queda afuera
});

t('una compra en cuotas cuenta entera el dia que se hizo', () => {
  // Es lo que decidiste ese dia. Lo que vas a pagar mes a mes es otra
  // pregunta y tiene su propia pantalla.
  const r = F.gastoDeTarjetas(COMPRAS, [VISA], new Date(2026, 8, 14));
  assert.equal(r.ahora.total, 100000 + 386300);
});

t('lo que no es de la tarjeta no entra, y un ingreso tampoco', () => {
  const r = F.gastoDeTarjetas(COMPRAS, [VISA], new Date(2026, 8, 14));
  // El gasto de 'caja', el ingreso y el consumo en dolares quedan afuera.
  assert.equal(r.ahora.cuantos, 2);
  const usd = F.gastoDeTarjetas(COMPRAS, [VISA], new Date(2026, 8, 14), 'USD');
  assert.equal(usd.ahora.total, 300);
});

t('suma varias tarjetas juntas', () => {
  const dos = [...COMPRAS,
    { fecha: '2026-09-08', tipo: 'gasto', account_id: 'master', monto: 25000, moneda: 'ARS' }];
  const r = F.gastoDeTarjetas(dos, [VISA, MASTER], new Date(2026, 8, 14));
  assert.equal(r.ahora.total, 511300);
});

t('el dia 30 contra febrero corta donde los dos meses llegan', () => {
  // Sin esto, el tramo de febrero se "cortaria" en un dia que no existe y la
  // comparacion seria de 30 dias contra 28: siempre a favor del mes corto.
  const txs = [
    { fecha: '2026-03-30', tipo: 'gasto', account_id: 'visa', monto: 10, moneda: 'ARS' },
    { fecha: '2026-02-28', tipo: 'gasto', account_id: 'visa', monto: 7, moneda: 'ARS' }
  ];
  const r = F.gastoDeTarjetas(txs, [VISA], new Date(2026, 2, 30));
  assert.equal(r.dia, 30);
  assert.equal(r.corte, 28);
  assert.equal(r.tramo.total, 7);
});

t('sin nada el mes pasado no inventa un porcentaje', () => {
  // "Infinito por ciento mas" no es un dato.
  const solo = [{ fecha: '2026-09-03', tipo: 'gasto', account_id: 'visa',
                  monto: 100000, moneda: 'ARS' }];
  const r = F.gastoDeTarjetas(solo, [VISA], new Date(2026, 8, 14));
  assert.equal(r.difPct, null);
  assert.equal(r.delTotalPrevio, null);
  assert.equal(r.ahora.total, 100000);
});

t('sin tarjetas no hay nada que comparar', () => {
  assert.equal(F.gastoDeTarjetas(COMPRAS, [], new Date(2026, 8, 14)), null);
});

// =====================================================================
// LO QUE DICE EL BANCO DE UN RESUMEN QUE NO CERRO
// =====================================================================
console.log('\nSALDO DECLARADO POR EL BANCO');

const MASTER_TJ = { id: 'master', tipo: 'credito', moneda: 'ARS',
             cierre_dia: 1, vencimiento_dia: 9 };
const CONSUMOS_TJ = [
  { fecha: '2026-09-03', tipo: 'gasto', account_id: 'master', monto: 60000, moneda: 'ARS' },
  { fecha: '2026-09-08', tipo: 'gasto', account_id: 'master', monto: 102326, moneda: 'ARS' }
];
const PER_TJ = F.periodo(F.proximoCiclo(MASTER_TJ, new Date(2026, 8, 14)).vence);

t('sin anotar nada, el total es lo cargado', () => {
  const b = F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, {}, 'ARS');
  assert.equal(b.app, 162326);
  assert.equal(b.banco, null);
  assert.equal(b.dif, 0);
  assert.equal(b.total, 162326);
});

t('anotado, manda el del banco y la diferencia queda con nombre', () => {
  // Es el caso real: la app dice 162.326 y el banco 265.000. Se paga el del
  // banco; los 102.674 que no se encuentran quedan escritos, no escondidos.
  const dec = { master: { [PER_TJ]: { ARS: { monto: 265000, cuando: '2026-09-14' } } } };
  const b = F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, dec, 'ARS');
  assert.equal(b.app, 162326);
  assert.equal(b.banco, 265000);
  assert.equal(b.dif, 102674);
  assert.equal(b.total, 265000);
});

t('si el banco dice MENOS, tambien se ve: algo esta cargado de mas', () => {
  // No se recorta a cero. Un total que sobra tambien es un error, y
  // silenciarlo lo deja adentro para siempre.
  const dec = { master: { [PER_TJ]: { ARS: { monto: 100000 } } } };
  const b = F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, dec, 'ARS');
  assert.equal(b.dif, -62326);
  assert.equal(b.total, 100000);
});

t('lo anotado para OTRO resumen no se aplica a este', () => {
  const dec = { master: { '2099-01': { ARS: { monto: 999999 } } } };
  assert.equal(F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, dec, 'ARS').banco, null);
});

t('un cero es un dato y un vacio no', () => {
  // Cero es "el banco dice que no debo nada", que es distinto de no haberlo
  // anotado. Un texto vacio o una letra no son ninguna de las dos cosas.
  assert.equal(F.saldoDeclarado({ m: { p: { ARS: { monto: 0 } } } }, 'm', 'p').monto, 0);
  assert.equal(F.saldoDeclarado({ m: { p: { ARS: { monto: '' } } } }, 'm', 'p'), null);
  assert.equal(F.saldoDeclarado({ m: { p: { ARS: { monto: -5 } } } }, 'm', 'p'), null);
  assert.equal(F.saldoDeclarado({}, 'm', 'p'), null);
  assert.equal(F.saldoDeclarado(null, 'm', 'p'), null);
});

t('la plata libre aparta lo que dice el banco, no lo que dice la app', () => {
  // Sin esto, anotar la diferencia seria decorativo: la pantalla mostraria
  // 265.000 y el "podes gastar" seguiria calculado con 162.326.
  const cuentas = [{ id: 'caja', tipo: 'caja', moneda: 'ARS',
                     saldo_inicial: 1000000, saldo_al: '2026-09-01', activo: true }, MASTER_TJ];
  const ref = new Date(2026, 8, 14);
  const sin = F.plataLibre(cuentas, CONSUMOS_TJ, [], [], ref, 'ARS', [], {});
  const con = F.plataLibre(cuentas, CONSUMOS_TJ, [], [], ref, 'ARS', [],
                           { master: { [PER_TJ]: { ARS: { monto: 265000 } } } });
  assert.equal(sin.proximo, 162326);
  assert.equal(con.proximo, 265000);
  assert.equal(con.libreEstricta, sin.libreEstricta - 102674);
});

t('los pesos y los dólares se anotan por separado', () => {
  // Una tarjeta argentina tiene DOS saldos y el banco los muestra los dos.
  // Con un solo campo, anotar el de dólares pisaba el de pesos.
  const dec = { master: { [PER_TJ]: { ARS: { monto: 265000 }, USD: { monto: 120 } } } };
  assert.equal(F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, dec, 'ARS').banco, 265000);
  assert.equal(F.brechaDeTarjeta(CONSUMOS_TJ, MASTER_TJ, PER_TJ, dec, 'USD').banco, 120);
});

t('lo anotado en la forma vieja se sigue leyendo, y solo como pesos', () => {
  const viejo = { master: { [PER_TJ]: { monto: 265000 } } };
  assert.equal(F.saldoDeclarado(viejo, 'master', PER_TJ, 'ARS').monto, 265000);
  assert.equal(F.saldoDeclarado(viejo, 'master', PER_TJ, 'USD'), null);
});

t('un gasto de hoy se suma al número del banco, no lo pisa', () => {
  // Anotar el saldo congelaba la tarjeta: se cargaba un gasto de hoy y el
  // total seguía siendo el de ayer. Lo comprado DESPUÉS de anotar no puede
  // estar adentro de ese número —el banco no lo había visto—, así que suma.
  const dec = { master: { [PER_TJ]: { ARS: { monto: 265000, cuando: '2026-09-10' } } } };
  const conHoy = [...CONSUMOS_TJ,
    { fecha: '2026-09-12', tipo: 'gasto', account_id: 'master', monto: 40000, moneda: 'ARS' }];
  const b = F.brechaDeTarjeta(conHoy, MASTER_TJ, PER_TJ, dec, 'ARS');
  assert.equal(b.despues, 40000);
  assert.equal(b.total, 305000);
  // Y el agujero se mide contra lo que el número del banco SÍ abarca: si no,
  // un gasto de hoy achicaría una diferencia que no tiene nada que ver.
  assert.equal(b.dif, 102674);
});

t('un gasto ANTERIOR a la anotación no suma: el banco ya lo tenía', () => {
  const dec = { master: { [PER_TJ]: { ARS: { monto: 265000, cuando: '2026-09-10' } } } };
  const conViejo = [...CONSUMOS_TJ,
    { fecha: '2026-09-09', tipo: 'gasto', account_id: 'master', monto: 40000, moneda: 'ARS' }];
  const b = F.brechaDeTarjeta(conViejo, MASTER_TJ, PER_TJ, dec, 'ARS');
  assert.equal(b.despues, 0);
  assert.equal(b.total, 265000);
  assert.equal(b.dif, 62674);   // el agujero se achica: apareció parte
});

console.log('\nLIMITE DE LA TARJETA');

t('pagar el resumen no libera el límite dos veces', () => {
  // Las cuotas de un resumen vencido ya NO se cuentan como consumidas, así
  // que restar además el pago las descontaba dos veces: el disponible daba
  // el límite entero y "0 % usado" con la tarjeta llena.
  const tj = { id: 'v', tipo: 'credito', moneda: 'ARS', limite: 7000000,
               cierre_dia: 1, vencimiento_dia: 9 };
  const txs = [{ fecha: '2026-09-15', tipo: 'gasto', account_id: 'v',
                 monto: 900000, moneda: 'ARS' }];
  const ref = new Date(2026, 8, 20);
  // Con el pago del resumen anterior, que ya venció: no se resta.
  const l = F.limiteDeTarjeta(tj, txs, ref, 'ARS', 0);
  assert.equal(l.consumido, 900000);
  assert.equal(l.disponible, 6100000);
  assert.equal(l.usado, 13);
});

console.log('\nESPEJOS DE UNA TRANSFERENCIA');

const ESPEJOS = [
  { id: 't1', fecha: '2026-09-05', tipo: 'transferencia', account_id: 'gal',
    destino_account_id: 'mp', monto: 100000, moneda: 'ARS', fuente: 'manual' },
  { id: 'a1', fecha: '2026-09-05', tipo: 'ingreso', account_id: 'mp',
    monto: 100000, moneda: 'ARS', fuente: 'mercadopago' },
  { id: 'm1', fecha: '2026-09-05', tipo: 'gasto', account_id: 'mp',
    monto: 100000, moneda: 'ARS', fuente: 'manual' },
  { id: 'a2', fecha: '2026-09-04', tipo: 'gasto', account_id: 'mp',
    monto: 25000, moneda: 'ARS', fuente: 'mercadopago' },
  { id: 'a3', fecha: '2026-09-05', tipo: 'ingreso', account_id: 'gal',
    monto: 100000, moneda: 'ARS', fuente: 'gmail' }
];

t('encuentra lo que entró solo y es la otra cara de una transferencia', () => {
  const e = F.espejosDeTransferencia(ESPEJOS);
  assert.deepEqual(e.map(x => x.tx.id), ['a1', 'a3']);
  assert.equal(e[0].transferencia.id, 't1');
});

t('lo que se escribió a mano no se toca nunca', () => {
  // m1 coincide en importe y fecha y toca la misma cuenta, pero es de la
  // persona: borrarle algo que escribió a mano es indefendible.
  assert.ok(!F.espejosDeTransferencia(ESPEJOS).some(x => x.tx.id === 'm1'));
});

t('dos importes iguales el mismo día no alcanzan: tiene que tocar la cuenta', () => {
  const otraCuenta = [ESPEJOS[0],
    { id: 'x', fecha: '2026-09-05', tipo: 'ingreso', account_id: 'efectivo',
      monto: 100000, moneda: 'ARS', fuente: 'mercadopago' }];
  assert.deepEqual(F.espejosDeTransferencia(otraCuenta), []);
});

t('sin transferencias no hay espejos', () => {
  assert.deepEqual(F.espejosDeTransferencia(ESPEJOS.filter(t2 => t2.id !== 't1')), []);
});

t('una transferencia que cambia de moneda se reconoce por lo que LLEGA', () => {
  const cambio = [
    { id: 'c', fecha: '2026-09-05', tipo: 'transferencia', account_id: 'gal',
      destino_account_id: 'wb', monto: 120000, moneda: 'ARS',
      monto_destino: 85, moneda_destino: 'USD', fuente: 'manual' },
    { id: 'e', fecha: '2026-09-05', tipo: 'ingreso', account_id: 'wb',
      monto: 85, moneda: 'USD', fuente: 'mercadopago' }
  ];
  assert.deepEqual(F.espejosDeTransferencia(cambio).map(x => x.tx.id), ['e']);
});

// =====================================================================
// DEBITOS QUE FALTAN CAER EN UN RESUMEN QUE SE ESTIRO
// =====================================================================
console.log('\nDEBITOS PREVISTOS');

const TJ_DEB = { id: 'mc', tipo: 'credito', moneda: 'ARS' };
const CARP = { id: 'carp', nombre: 'CARP ADULTO SANTI', activo: true,
               account_id: 'mc', debito_automatico: true, moneda: 'ARS',
               dia_vencimiento: 28, monto_estimado: 35430 };

t('un resumen normal prevé UNA vuelta', () => {
  const ciclo = { cierre: new Date(2026, 9, 1), cierreAnterior: new Date(2026, 8, 1) };
  const d = F.debitosPrevistos([CARP], [], TJ_DEB, ciclo);
  assert.equal(d.items.length, 1);
  assert.equal(d.total, 35430);
});

t('un resumen que se estiró prevé LAS DOS', () => {
  // La tarjeta cerraba el 27 y pasa a cerrar el 1: ese resumen va del 27 de
  // agosto al 1 de octubre y adentro caen dos débitos del día 28. Dando por
  // hecho que era uno, el resumen quedaba corto por el importe entero.
  const ciclo = { cierre: new Date(2026, 9, 1), cierreAnterior: new Date(2026, 7, 27) };
  const d = F.debitosPrevistos([CARP], [], TJ_DEB, ciclo);
  assert.equal(d.items.length, 2);
  assert.equal(d.total, 70860);
  assert.deepEqual(d.items.map(i => F.fechaISO(i.cuando)), ['2026-08-28', '2026-09-28']);
});

t('el que YA cayó no se prevé, pero el otro sí', () => {
  // Es el caso que lo rompía: al ver el débito de agosto ya cargado, dejaba
  // de prever nada y el de septiembre desaparecía.
  const ciclo = { cierre: new Date(2026, 9, 1), cierreAnterior: new Date(2026, 7, 27) };
  const yaCargado = [{ fecha: '2026-08-28', tipo: 'gasto', account_id: 'mc',
                       descripcion: 'CARP ADULTO SANTI', monto: 35430, moneda: 'ARS' }];
  const d = F.debitosPrevistos([CARP], yaCargado, TJ_DEB, ciclo);
  assert.equal(d.items.length, 1);
  assert.equal(F.fechaISO(d.items[0].cuando), '2026-09-28');
});

t('con las dos cargadas no queda nada por caer', () => {
  const ciclo = { cierre: new Date(2026, 9, 1), cierreAnterior: new Date(2026, 7, 27) };
  const ambas = [
    { fecha: '2026-08-28', tipo: 'gasto', account_id: 'mc', descripcion: 'CARP ADULTO SANTI', monto: 35430, moneda: 'ARS' },
    { fecha: '2026-09-28', tipo: 'gasto', account_id: 'mc', descripcion: 'CARP ADULTO SANTI', monto: 35430, moneda: 'ARS' }
  ];
  assert.equal(F.debitosPrevistos([CARP], ambas, TJ_DEB, ciclo).items.length, 0);
});

t('el débito de agosto no tapa al de septiembre', () => {
  // Antes se buscaba en la ventana ENTERA: cualquier fila con ese nombre
  // adentro del resumen daba por caídas a todas las vueltas.
  const ciclo = { cierre: new Date(2026, 9, 1), cierreAnterior: new Date(2026, 7, 27) };
  const soloUna = [{ fecha: '2026-09-28', tipo: 'gasto', account_id: 'mc',
                     descripcion: 'CARP ADULTO SANTI', monto: 35430, moneda: 'ARS' }];
  const d = F.debitosPrevistos([CARP], soloUna, TJ_DEB, ciclo);
  assert.equal(d.items.length, 1);
  assert.equal(F.fechaISO(d.items[0].cuando), '2026-08-28');
});

// =====================================================================
// EL ORDEN DE LA LISTA
//
// La base no promete ningun orden, asi que dos gastos del mismo dia salian
// como quisiera: se cargaba uno y aparecia en el medio, y despues de
// sincronizar estaba en otro lado.
// =====================================================================
const mov = (id, fecha, created_at = null) => ({ id, fecha, created_at });
const orden = lista => lista.slice().sort(F.porFechaYCarga).map(x => x.id).join(' ');

t('dentro del mismo dia, el ultimo cargado va primero', () => {
  assert.equal(orden([mov('b', '2026-09-07', '2026-09-07T10:00:02Z'),
                      mov('a', '2026-09-07', '2026-09-07T10:00:01Z'),
                      mov('c', '2026-09-07', '2026-09-07T10:00:03Z')]),
               'c b a');
});

t('la fecha manda sobre el orden de carga', () => {
  // Cargado hoy pero con fecha de la semana pasada: va abajo igual, donde
  // corresponde por fecha. Si no, anotar un gasto viejo lo pondria arriba de
  // todo y la lista dejaria de ser cronologica.
  assert.equal(orden([mov('viejo', '2026-09-01', '2026-09-07T23:00:00Z'),
                      mov('hoy', '2026-09-07', '2026-09-01T01:00:00Z')]),
               'hoy viejo');
});

t('editar un gasto viejo no lo mueve de lugar', () => {
  // El desempate es created_at, no updated_at: corregirle la nota a un gasto
  // de ayer no lo hace mas nuevo.
  const antes = [mov('uno', '2026-09-07', '2026-09-07T09:00:00Z'),
                 mov('dos', '2026-09-07', '2026-09-07T10:00:00Z')];
  const editado = antes.map(m => m.id === 'uno'
    ? { ...m, updated_at: '2026-09-07T23:59:00Z' } : m);
  assert.equal(orden(editado), orden(antes));
});

t('los que no tienen fecha de carga no bailan', () => {
  // Las filas viejas, de antes de que se escribiera created_at. No se sabe
  // cuando se cargaron, asi que van al fondo de su dia; lo que importa es que
  // salgan siempre igual y no cambien de lugar en cada sincronizacion.
  const l = [mov('x', '2026-09-07'), mov('y', '2026-09-07'), mov('z', '2026-09-07')];
  assert.equal(orden(l), orden(l.slice().reverse()));
  assert.equal(orden([mov('zz', '2026-09-07'), mov('aa', '2026-09-07'),
                      mov('con', '2026-09-07', '2026-09-07T09:00:00Z')]),
               'con zz aa');
});

t('un resumen importado entero conserva el orden del archivo', () => {
  // guardarVarios le suma un milisegundo a cada fila justamente para esto:
  // las cincuenta entran en el mismo instante y sin desempate quedarian en
  // orden aleatorio dentro del dia.
  const base = Date.parse('2026-09-07T12:00:00Z');
  const delArchivo = ['primera', 'segunda', 'tercera'].map((id, i) =>
    mov(id, '2026-09-07', new Date(base + i).toISOString()));
  assert.equal(orden(delArchivo), 'tercera segunda primera');
});

// =====================================================================
// PONER EL SALDO QUE DICE EL BANCO
//
// Es la forma rapida de volver a estar al dia despues de unos dias sin
// cargar nada: se copia el numero del banco y ese pasa a ser el saldo. Lo
// que no puede pasar es que la app lo mueva.
// =====================================================================
const CTA_BCO = { id: 'gal', tipo: 'cuenta', moneda: 'ARS',
              saldo_inicial: 1000000, saldo_al: '2026-09-29',
              saldo_visto_at: '2026-09-29T12:00:00.000Z' };
const movCta = (monto, tipo, created_at, fecha = '2026-09-29') =>
  ({ fecha, tipo, account_id: 'gal', monto, moneda: 'ARS', created_at });
const alDia29 = (cuenta, txs) =>
  F.saldoDeCuenta(cuenta, txs, d('2026-09-29'), cuenta.saldo_inicial, cuenta.saldo_al);

t('el saldo que dice el banco queda tal cual', () => {
  // El caso real: se anotaba 1.000.000 y la cuenta mostraba 970.000, porque
  // le restaba un gasto y le sumaba un ingreso del mismo dia que ya estaban
  // adentro del numero del banco.
  assert.equal(alDia29(CTA_BCO, [movCta(50000, 'gasto', '2026-09-29T10:00:00.000Z'),
                             movCta(20000, 'ingreso', '2026-09-29T10:30:00.000Z')]),
               1000000);
});

t('lo que se carga despues de mirar el banco si se descuenta', () => {
  // El otro lado del mismo problema: si se excluyera el dia entero, el cafe
  // de la tarde no aparecería en ningun saldo. Plata que la app cree que no
  // existe.
  assert.equal(alDia29(CTA_BCO, [movCta(5000, 'gasto', '2026-09-29T18:00:00.000Z')]), 995000);
  assert.equal(alDia29(CTA_BCO, [movCta(50000, 'gasto', '2026-09-29T10:00:00.000Z'),
                             movCta(5000, 'gasto', '2026-09-29T18:00:00.000Z')]), 995000);
});

t('lo de los dias siguientes se sigue contando', () => {
  const luego = [movCta(9000, 'gasto', '2026-09-30T09:00:00.000Z', '2026-09-30')];
  assert.equal(alDia29(CTA_BCO, luego), 1000000);            // el 29 todavia no paso
  assert.equal(F.saldoDeCuenta(CTA_BCO, luego, d('2026-09-30'),
                               CTA_BCO.saldo_inicial, CTA_BCO.saldo_al), 991000);
});

t('lo anterior a la fecha del saldo nunca se vuelve a contar', () => {
  assert.equal(alDia29(CTA_BCO, [movCta(300000, 'gasto', '2026-09-20T10:00:00.000Z',
                                    '2026-09-20')]), 1000000);
});

t('sin la hora del banco vale el dia entero', () => {
  // Cuentas de antes de la migracion 023. "El saldo al 29" se lee como el
  // del cierre de ese dia, que es lo razonable con solo una fecha.
  const vieja = { ...CTA_BCO, saldo_visto_at: null };
  assert.equal(alDia29(vieja, [movCta(50000, 'gasto', '2026-09-29T10:00:00.000Z'),
                               movCta(5000, 'gasto', '2026-09-29T18:00:00.000Z')]),
               1000000);
});

t('un movimiento sin fecha de carga se toma por ya contado', () => {
  // Filas viejas, de antes de que la app escribiera created_at. Ante la duda
  // no se descuenta: inventar un gasto que el banco ya cobro es peor que no
  // verlo, porque el numero del banco es el que se paga.
  assert.equal(alDia29(CTA_BCO, [movCta(50000, 'gasto', null)]), 1000000);
});

t('el extracto de la cuenta dice lo mismo que el saldo', () => {
  const txs = [movCta(50000, 'gasto', '2026-09-29T10:00:00.000Z'),
               movCta(5000, 'gasto', '2026-09-29T18:00:00.000Z')];
  const e = F.extractoDeCuenta(CTA_BCO, txs, d('2026-09-29'));
  assert.equal(e.saldo, alDia29(CTA_BCO, txs));
  // Y el que ya estaba adentro no aparece como movimiento nuevo: si saliera
  // en la lista, la cuenta de "arrancó / entró / salió" no cerraría.
  assert.equal(e.filas.length, 1);
  assert.equal(e.salidas, 5000);
});

// =====================================================================
// LO QUE SE VIENE NO TERMINA EL 30
//
// El 29 los gastos fijos del mes estan todos pagados y las expensas del 1
// vencen en dos dias. La lista cortaba en el fin de mes y quedaba vacia
// justo cuando mas sirve.
// =====================================================================
const FIJOS_VEN = [
  { id: 'alq', nombre: 'Alquiler', activo: true, dia_vencimiento: 5, monto: 900000, moneda: 'ARS' },
  { id: 'col', nombre: 'Colegio', activo: true, dia_vencimiento: 10, monto: 400000, moneda: 'ARS' },
  { id: 'exp', nombre: 'Expensas', activo: true, dia_vencimiento: 1, monto: 250000, moneda: 'ARS' }
];
const PAGOS_SEP_VEN = FIJOS_VEN.map(r => ({ recurring_id: r.id, periodo: '2026-09',
                                    pagado_at: '2026-09-05', monto: r.monto }));
const losQueVienen = (ref, pagos = PAGOS_SEP_VEN) =>
  F.recurrentesQueVienen(FIJOS_VEN, pagos, d(ref)).map(x => `${x.periodo} ${x.r.nombre}`);

t('el 29 aparecen los del mes que viene que vencen en días', () => {
  assert.deepEqual(losQueVienen('2026-09-29'), ['2026-10 Expensas', '2026-10 Alquiler']);
});

t('a mitad de mes no aparece ninguno: eso no es "lo que se viene"', () => {
  // Lo del mes siguiente esta a treinta dias. Mostrarlo seria ruido todo el
  // mes para que sirva los ultimos diez dias.
  assert.deepEqual(losQueVienen('2026-09-15'), []);
  assert.deepEqual(losQueVienen('2026-10-02'), []);
});

t('el borde: entra a diez días y no a once', () => {
  assert.deepEqual(losQueVienen('2026-09-21'), ['2026-10 Expensas']);   // el 1/10, a 10 dias
  assert.deepEqual(losQueVienen('2026-09-20'), []);                      // a 11
});

t('uno del mes que viene ya pagado no se lista', () => {
  const pagos = [...PAGOS_SEP_VEN, { recurring_id: 'exp', periodo: '2026-10',
                                 pagado_at: '2026-09-28', monto: 250000 }];
  assert.deepEqual(losQueVienen('2026-09-29', pagos), ['2026-10 Alquiler']);
});

t('viene con su período, para no anotar el pago en el mes equivocado', () => {
  // Es lo que hace que tocar "Pagar" en las expensas de octubre desde Hoy no
  // lo guarde como el pago de septiembre.
  const v = F.recurrentesQueVienen(FIJOS_VEN, PAGOS_SEP_VEN, d('2026-09-29'));
  assert.equal(v[0].periodo, '2026-10');
  assert.equal(F.fechaISO(v[0].r.vence), '2026-10-01');
});

t('la ventana no depende de la hora del día', () => {
  // Las pantallas pasan `new Date()` con la hora puesta. Antes el colegio
  // estaba "a 11 días" a la mañana y "a 10" a la tarde, así que la fila
  // aparecía sola a mitad del día.
  const aLas = h => F.recurrentesQueVienen(FIJOS_VEN, PAGOS_SEP_VEN, new Date(h))
    .map(x => x.r.nombre);
  assert.deepEqual(aLas('2026-09-29T00:30:00'), aLas('2026-09-29T23:30:00'));
  assert.deepEqual(aLas('2026-09-29T13:00:00'), ['Expensas', 'Alquiler']);
});

t('diciembre mira a enero del año siguiente', () => {
  const pagosDic = FIJOS_VEN.map(r => ({ recurring_id: r.id, periodo: '2026-12',
                                     pagado_at: '2026-12-05', monto: r.monto }));
  assert.deepEqual(losQueVienen('2026-12-29', pagosDic), ['2027-01 Expensas', '2027-01 Alquiler']);
});

// =====================================================================
// UN GASTO VARIABLE NO DEJA SALDO, Y SU REFERENCIA ES LO ULTIMO QUE PAGASTE
//
// En Argentina la factura cambia todos los meses: por aumento y por consumo.
// Pagar 39.096 donde el mes pasado fueron 37.784 no es pagar de mas.
// =====================================================================
const LUZ = { id: 'luz', nombre: 'Municipalidad', activo: true, dia_vencimiento: 7,
              monto_estimado: 20000, moneda: 'ARS', variable: true };
const FIJO = { ...LUZ, id: 'fijo', variable: false };
const pagoDe = (id, per, monto) => ({ recurring_id: id, periodo: per, monto,
                                      pagado_at: `${per}-05T12:00:00.000Z` });

t('la referencia de un variable es lo ultimo que pagaste', () => {
  // El monto_estimado se cargo una vez y envejecio. Lo ultimo pagado es el
  // dato mas cercano que hay.
  const pagos = [pagoDe('luz', '2026-08', 31200), pagoDe('luz', '2026-09', 37784)];
  const a = F.aPagarRecurrente(LUZ, pagos, '2026-10');
  assert.equal(a.valor, 37784);
  assert.equal(a.desdeUltimoPago, true);
  assert.equal(a.saldo, 0);
  assert.equal(a.sugerido, 37784);
});

t('sin pagos todavia, se usa lo cargado a mano', () => {
  const a = F.aPagarRecurrente(LUZ, [], '2026-10');
  assert.equal(a.valor, 20000);
  assert.equal(a.desdeUltimoPago, false);
});

t('un gasto fijo de verdad NO cambia: sigue valiendo lo cargado', () => {
  // El alquiler vale lo que dice el contrato, se haya pagado de mas o de
  // menos. Ahi el saldo arrastrado si tiene sentido y no se toca.
  const pagos = [pagoDe('fijo', '2026-09', 25000)];
  const a = F.aPagarRecurrente(FIJO, pagos, '2026-10');
  assert.equal(a.valor, 20000);
  assert.equal(a.saldo, 5000);           // pago 5.000 de mas
  assert.equal(a.sugerido, 15000);
});

t('un variable nunca arrastra saldo, pague lo que pague', () => {
  const pagos = [pagoDe('luz', '2026-08', 31200), pagoDe('luz', '2026-09', 90000)];
  assert.equal(F.aPagarRecurrente(LUZ, pagos, '2026-10').saldo, 0);
});

t('lo ultimo pagado salta los meses sin pago', () => {
  // Una factura bimestral no se paga todos los meses, y la ultima sirve
  // igual.
  const pagos = [pagoDe('luz', '2026-06', 18000), pagoDe('luz', '2026-08', 31200)];
  assert.equal(F.ultimoPagado('luz', pagos, '2026-10'), 31200);
  assert.equal(F.ultimoPagado('luz', pagos, '2026-07'), 18000);
  assert.equal(F.ultimoPagado('luz', [], '2026-10'), null);
});

t('un pago sin monto no cuenta como referencia', () => {
  // Marcado pagado sin anotar cuanto: no se sabe, y un cero inventado seria
  // peor que no tener nada.
  const pagos = [pagoDe('luz', '2026-08', 31200),
                 { recurring_id: 'luz', periodo: '2026-09', monto: null,
                   pagado_at: '2026-09-05T12:00:00.000Z' }];
  assert.equal(F.ultimoPagado('luz', pagos, '2026-10'), 31200);
});

// =====================================================================
// LA TARJETA DECIDE Y MUESTRA CON EL MISMO NUMERO
//
// Caso real: el resumen vencio el 9/10 y esta pagado segun el banco, pero la
// app tiene 209.666 de mas cargados de ese periodo. La tarjeta decidia "hay
// algo que pagar" con lo cargado y mostraba el numero del banco: quedaba
// "VENCIO $ 0" y no pasaba nunca al ciclo en curso.
// =====================================================================
const TJP = { id: 'v', tipo: 'credito', moneda: 'ARS', cierre_dia: 1, vencimiento_dia: 9,
              ciclos: [{ cierre: '2026-10-01', vence: '2026-10-09' },
                       { cierre: '2026-10-29', vence: '2026-11-11' }] };
const CERRADO = { cierre: d('2026-10-01'), vence: d('2026-10-09') };
const CONSUMO = { id: 'c1', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                  monto: 1250969.70, fecha: '2026-09-15', cuotas: 1 };
const PAGO = { id: 'p1', tipo: 'transferencia', account_id: 'gal', destino_account_id: 'v',
               moneda: 'ARS', monto: 1041303, fecha: '2026-10-09' };
const DICE = { v: { '2026-10': { ARS: { monto: 1041303, cuando: '2026-09-28' } } } };

t('pagado segun el banco: no queda nada pendiente', () => {
  // Lo cargado dice que faltan 209.666, pero el banco cobro 1.041.303 y eso
  // se pago. El resumen esta saldado.
  assert.equal(F.faltaPagarDeResumen([CONSUMO, PAGO], TJP, CERRADO), 209666.7);
  assert.equal(F.pendienteDeResumen([CONSUMO, PAGO], TJP, CERRADO, DICE), 0);
});

t('sin numero del banco manda lo cargado', () => {
  assert.equal(F.pendienteDeResumen([CONSUMO, PAGO], TJP, CERRADO, null), 209666.7);
  assert.equal(F.pendienteDeResumen([CONSUMO, PAGO], TJP, CERRADO, {}), 209666.7);
});

t('si el banco dice MAS de lo cargado, eso es lo que falta', () => {
  // Consumos que todavia no llegaron al detalle. El numero del banco es el
  // que se paga, asi que falta esa diferencia tambien.
  const dice = { v: { '2026-10': { ARS: { monto: 1400000, cuando: '2026-09-28' } } } };
  assert.equal(F.pendienteDeResumen([CONSUMO, PAGO], TJP, CERRADO, dice), 358697);
});

t('una compra posterior al numero del banco se suma', () => {
  // El banco no la habia visto cuando se anoto el saldo.
  const despues = { id: 'c2', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                    monto: 50000, fecha: '2026-09-30', cuotas: 1 };
  assert.equal(F.pendienteDeResumen([CONSUMO, despues, PAGO], TJP, CERRADO, DICE), 50000);
});

t('pagar de mas no deja un resumen negativo', () => {
  const pagoDeMas = { ...PAGO, monto: 2000000 };
  assert.equal(F.pendienteDeResumen([CONSUMO, pagoDeMas], TJP, CERRADO, DICE), 0);
  assert.equal(F.pendienteDeResumen([CONSUMO, pagoDeMas], TJP, CERRADO, null), 0);
});

t('sin resumen cerrado no hay nada pendiente', () => {
  assert.equal(F.pendienteDeResumen([CONSUMO], TJP, null, DICE), 0);
});

t('el saldo en dolares se mide aparte del de pesos', () => {
  const enUsd = { id: 'u1', account_id: 'v', tipo: 'gasto', moneda: 'USD',
                  monto: 91.57, fecha: '2026-09-20', cuotas: 1 };
  const txs = [CONSUMO, enUsd, PAGO];
  assert.equal(F.pendienteDeResumen(txs, TJP, CERRADO, DICE, 'USD'), 91.57);
  assert.equal(F.pendienteDeResumen(txs, TJP, CERRADO, DICE, 'ARS'), 0);
});

// =====================================================================
// LAS VENTANAS DE PAGO ENCAJAN, SIN HUECOS
//
// Contaban del cierre al vencimiento mas diez dias. El resumen del 27/08
// contaba pagos hasta el 14/09 y el del 01/10 empezaba el 01/10: un pago del
// 20/09 no era de ninguno de los dos. La plata salia de la cuenta y la
// tarjeta seguia figurando impaga, con el resumen viejo pegado en pantalla.
// =====================================================================
const TJV = { id: 'v', tipo: 'credito', moneda: 'ARS', cierre_dia: 1, vencimiento_dia: 9,
              ciclos: [{ cierre: '2026-08-27', vence: '2026-09-04' },
                       { cierre: '2026-10-01', vence: '2026-10-09' },
                       { cierre: '2026-10-29', vence: '2026-11-11' }] };
const AGO = { cierre: d('2026-08-27'), vence: d('2026-09-04') };
const gastoAgo = { id: 'a', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                   monto: 500000, fecha: '2026-08-20', cuotas: 1 };
const pagoEl = f => ({ id: 'p', tipo: 'transferencia', account_id: 'gal',
                       destino_account_id: 'v', moneda: 'ARS', monto: 500000, fecha: f });

t('un pago en el hueco entre dos resumenes ya cuenta', () => {
  // El 20/09 no era de ninguno. Es el caso de pagar la tarjeta unos dias
  // antes de que cierre el siguiente resumen, que es lo normal.
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-09-20')], TJV, AGO), 500000);
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-09-30')], TJV, AGO), 500000);
});

t('lo que contaba antes sigue contando', () => {
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-08-27')], TJV, AGO), 500000);
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-09-04')], TJV, AGO), 500000);
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-09-14')], TJV, AGO), 500000);
});

t('un pago del resumen siguiente no se le cuenta al anterior', () => {
  // Las ventanas encajan pero no se pisan: el 01/10 ya es del resumen que
  // cerro ese dia.
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-10-01')], TJV, AGO), 0);
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-10-25')], TJV, AGO), 0);
});

t('y uno de antes del cierre tampoco: ese resumen no existia', () => {
  assert.equal(F.pagadoDeResumen([gastoAgo, pagoEl('2026-08-26')], TJV, AGO), 0);
});

t('pagado el resumen, la tarjeta pasa al periodo nuevo', () => {
  // El caso entero: resumen de agosto pagado el 20/09 y una compra de
  // octubre. La tarjeta tiene que mostrar la compra nueva, no el resumen
  // viejo.
  const nuevo = { id: 'b', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                  monto: 88500, fecha: '2026-10-06', cuotas: 1 };
  const txs = [gastoAgo, nuevo, pagoEl('2026-09-20')];
  const hoy = d('2026-10-12');
  const cerrado = F.resumenAPagar(TJV, hoy);
  assert.equal(F.pendienteDeResumen(txs, TJV, cerrado, null), 0);
  const per = F.periodo(F.proximoCiclo(TJV, hoy).vence);
  assert.equal(per, '2026-11');
  assert.equal(F.totalTarjetaEnPeriodo(txs, TJV, per, 'ARS'), 88500);
});

// =====================================================================
// RESUMEN PAGADO AL 100 %, CON NUMEROS REALES
//
// Dos tarjetas pagadas enteras que seguian pidiendo plata. Los importes son
// los que de verdad dieron el problema.
// =====================================================================
const TJR = { id: 'r', tipo: 'credito', moneda: 'ARS', cierre_dia: 1, vencimiento_dia: 9,
              ciclos: [{ cierre: '2026-10-01', vence: '2026-10-09' },
                       { cierre: '2026-10-29', vence: '2026-11-11' }] };
const CIC = { cierre: d('2026-10-01'), vence: d('2026-10-09') };

t('ocho centavos no dejan un resumen impago para siempre', () => {
  // La Master: se anoto que el banco decia 1.522.186,28 y se pagaron
  // 1.522.186,20. Ocho centavos. Quedaba "a pagar $ 0" —el cartel de un
  // resumen vencido con un cero adentro— y la tarjeta no pasaba nunca al
  // mes siguiente.
  const txs = [
    { id: 'c', account_id: 'r', tipo: 'gasto', moneda: 'ARS', monto: 1588047.91,
      fecha: '2026-09-20', cuotas: 1 },
    { id: 'p', tipo: 'transferencia', account_id: 'gal', destino_account_id: 'r',
      moneda: 'ARS', monto: 1522186.20, fecha: '2026-10-07' }
  ];
  const dice = { r: { '2026-10': { ARS: { monto: 1522186.28, cuando: '2026-10-07' } } } };
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, dice), 0);
});

t('pagar MAS de lo cargado no inventa un pendiente', () => {
  // La Visa en dolares: el banco dijo 91,57, la app tenia cargados 78,23 y
  // se pagaron 91,57. `faltaPagarDeResumen` recorta en cero y perdia el
  // sobrante; despues la diferencia con el banco lo volvia a sumar y daba
  // US$ 13,34 a pagar de un resumen pagado entero.
  const txs = [
    { id: 'c', account_id: 'r', tipo: 'gasto', moneda: 'USD', monto: 78.23,
      fecha: '2026-09-20', cuotas: 1 },
    { id: 'p', tipo: 'transferencia', account_id: 'w', destino_account_id: 'r',
      moneda: 'USD', monto: 91.57, fecha: '2026-10-05' }
  ];
  const dice = { r: { '2026-10': { USD: { monto: 91.57, cuando: '2026-10-05' } } } };
  assert.equal(F.faltaPagarDeResumen(txs, TJR, CIC, 'USD'), 0);
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, dice, 'USD'), 0);
});

t('y si de verdad falta, sigue faltando', () => {
  // Que no se arregle apagando el aviso: pagado a medias, tiene que decirlo.
  const txs = [
    { id: 'c', account_id: 'r', tipo: 'gasto', moneda: 'ARS', monto: 1000000,
      fecha: '2026-09-20', cuotas: 1 },
    { id: 'p', tipo: 'transferencia', account_id: 'gal', destino_account_id: 'r',
      moneda: 'ARS', monto: 400000, fecha: '2026-10-07' }
  ];
  const dice = { r: { '2026-10': { ARS: { monto: 1000000, cuando: '2026-10-07' } } } };
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, dice), 600000);
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, null), 600000);
});

t('decir "pagué el total" salda el resumen aunque sobre lo cargado', () => {
  // Es lo que hace la hoja de pago al elegir "El total del resumen": anota
  // que el resumen fue lo que se pago. Lo cargado no se toca —una fila sin
  // comprobante seria plata inventada— y la diferencia queda a la vista.
  const txs = [
    { id: 'c1', account_id: 'r', tipo: 'gasto', moneda: 'ARS', monto: 900000,
      fecha: '2026-09-15', cuotas: 1 },
    { id: 'c2', account_id: 'r', tipo: 'gasto', moneda: 'ARS', monto: 100000,
      fecha: '2026-09-16', cuotas: 1 },   // duplicado que ensucia lo cargado
    { id: 'p', tipo: 'transferencia', account_id: 'gal', destino_account_id: 'r',
      moneda: 'ARS', monto: 900000, fecha: '2026-10-07' }
  ];
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, null), 100000);
  const total = { r: { '2026-10': { ARS: { monto: 900000, cuando: '2026-10-07' } } } };
  assert.equal(F.pendienteDeResumen(txs, TJR, CIC, total), 0);
  // Y la diferencia sigue contada, para poder encontrarla.
  assert.equal(F.brechaDeTarjeta(txs, TJR, '2026-10', total).dif, -100000);
});

// =====================================================================
// UNA COMPRA EN CUOTAS SE RECONOCE EN EL RESUMEN SIGUIENTE
//
// Aparece en todos los resumenes hasta que se termina de pagar. Si no se la
// reconoce, cada mes vuelve a preguntar por el total y la cantidad de cuotas
// de algo que ya esta cargado.
// =====================================================================
const COMPRA = { id: 'vieja', account_id: 'tj', tipo: 'gasto', moneda: 'ARS',
                 fecha: '2026-08-22', comercio: 'MERPAGO*SOMOSLOSJUGUETES',
                 monto: 37399.98, cuotas: 3, fuente: 'resumen' };
const DEL_RESUMEN = { account_id: 'tj', tipo: 'gasto', moneda: 'ARS',
                      fecha: '2026-08-22', comercio: 'MERPAGO*SOMOSLOSJUGUETES',
                      monto: 37400.04, cuotas: 3 };

t('la reconoce aunque haya venido de otro resumen', () => {
  // `duplicadoManual` solo mira las cargadas a mano. La que ya esta casi
  // siempre vino de un resumen anterior, asi que nadie la miraba.
  assert.equal(F.duplicadoManual(DEL_RESUMEN, [COMPRA]), null);
  assert.ok(F.compraEnCuotasYaCargada(DEL_RESUMEN, [COMPRA]));
});

t('el redondeo que el banco reparte entre las cuotas no la despista', () => {
  // 12.466,66 las dos primeras y 12.466,68 la ultima: el total reconstruido
  // sale distinto segun de que resumen se lea.
  assert.ok(F.compraEnCuotasYaCargada({ ...DEL_RESUMEN, monto: 37399.98 }, [COMPRA]));
  assert.ok(F.compraEnCuotasYaCargada({ ...DEL_RESUMEN, monto: 37400.04 }, [COMPRA]));
});

t('reconoce la que quedo guardada con el importe de UNA cuota', () => {
  // Entraron asi todas las que se importaron antes de que eso se arreglara, y
  // son justo las que el resumen siguiente vuelve a traer.
  const mal = { ...COMPRA, monto: 12466.68 };
  assert.ok(F.compraEnCuotasYaCargada(DEL_RESUMEN, [mal]));
});

t('no confunde dos compras distintas del mismo dia', () => {
  const otra = { ...COMPRA, id: 'otra', comercio: 'OTRA TIENDA', monto: 150000 };
  assert.equal(F.compraEnCuotasYaCargada(DEL_RESUMEN, [otra]), null);
});

t('ni una compra de otra fecha, otra tarjeta o en otras cuotas', () => {
  assert.equal(F.compraEnCuotasYaCargada(DEL_RESUMEN, [{ ...COMPRA, fecha: '2026-08-21' }]), null);
  assert.equal(F.compraEnCuotasYaCargada(DEL_RESUMEN, [{ ...COMPRA, account_id: 'otra' }]), null);
  assert.equal(F.compraEnCuotasYaCargada(DEL_RESUMEN, [{ ...COMPRA, cuotas: 6 }]), null);
  assert.equal(F.compraEnCuotasYaCargada(DEL_RESUMEN, [{ ...COMPRA, moneda: 'USD' }]), null);
});

t('un consumo de un solo pago no entra por esta puerta', () => {
  const uno = { ...DEL_RESUMEN, cuotas: 1 };
  assert.equal(F.compraEnCuotasYaCargada(uno, [{ ...COMPRA, cuotas: 1 }]), null);
});

console.log('\nComo vienen los resumenes mes a mes');

// Cierra el 20 y vence el 10 del mes siguiente: una compra del 1 de septiembre
// entra en el resumen que se paga en octubre.
const TJH = { id: 'tjh', tipo: 'credito', nombre: 'Tarjeta', cierre_dia: 20, vencimiento_dia: 10 };
const gastoTj = (fecha, monto, moneda = 'ARS') =>
  ({ id: fecha + monto, account_id: 'tjh', tipo: 'gasto', fecha, monto, moneda, cuotas: 1 });
const HOY_H = d('2026-11-29');
const SERIE_TXS = [
  gastoTj('2026-06-01', 100000),  // vence en 2026-07
  gastoTj('2026-08-01', 4000),    // vence en 2026-09
  gastoTj('2026-09-01', 3000),    // 2026-10
  gastoTj('2026-10-01', 2000),    // 2026-11
  gastoTj('2026-11-01', 1000)     // 2026-12
];
const HIST = F.historialDeTarjetas(SERIE_TXS, [TJH], HOY_H);

t('llega hasta el resumen que se paga el mes que viene, que ya cerro', () => {
  assert.equal(HIST[HIST.length - 1].periodo, '2026-12');
  assert.equal(HIST[HIST.length - 1].total, 1000);
});

t('arranca en el primer mes con datos y no en ceros inventados', () => {
  // Pedimos seis meses contando desde 2026-07, pero si el primero estuviera
  // vacio no tendria que aparecer. Aca el primero SI tiene plata.
  assert.equal(HIST[0].periodo, '2026-07');
  const sinJulio = F.historialDeTarjetas(SERIE_TXS.slice(1), [TJH], HOY_H);
  assert.equal(sinJulio[0].periodo, '2026-09');
  assert.equal(sinJulio.length, 4);
});

t('un mes sin consumos en el medio sigue siendo un mes', () => {
  // Agosto esta en cero de verdad: sacarlo correria los otros y la pendiente
  // diria que se gasta menos por mes de lo que se gasta.
  assert.deepEqual(HIST.map(m => m.periodo),
    ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(HIST[1].total, 0);
});

t('los dolares van aparte y no se suman a los pesos', () => {
  const con = F.historialDeTarjetas([...SERIE_TXS, gastoTj('2026-11-02', 50, 'USD')], [TJH], HOY_H);
  const dic = con[con.length - 1];
  assert.equal(dic.total, 1000);
  assert.equal(dic.usd, 50);
  assert.equal(dic.porTarjeta[0].nombre, 'Tarjeta');
});

t('una tarjeta dada de baja no inventa una columna vacia', () => {
  const con = F.historialDeTarjetas(SERIE_TXS, [TJH, { ...TJH, id: 'x', activo: false }], HOY_H);
  assert.equal(con[0].porTarjeta.length, 1);
});

t('un mes vale lo que dijo el banco', () => {
  // El resumen es un hecho: lo emitio el banco y se pago ese importe. Lo
  // cargado es una reconstruccion, y puede tener consumos de mas.
  const dec = { tjh: { '2026-12': { ARS: { monto: 900, cuando: '2026-11-25' } } } };
  const con = F.historialDeTarjetas(SERIE_TXS, [TJH], HOY_H, { declarados: dec });
  const dic = con.at(-1);
  assert.equal(dic.total, 900);
  assert.equal(dic.porTarjeta[0].monto, 900);
});

t('tal cual se anoto, sin sumarle lo comprado despues', () => {
  // Un resumen cerrado ya no crece. Sumarle lo de despues —que es lo que
  // hace falta mientras el ciclo esta abierto— lo contaria dos veces.
  const tarde = { tjh: { '2026-12': { ARS: { monto: 900, cuando: '2026-10-01' } } } };
  assert.equal(F.historialDeTarjetas(SERIE_TXS, [TJH], HOY_H, { declarados: tarde })
    .at(-1).total, 900);
});

t('y lo cargado viaja al lado, para poder decir en que no coinciden', () => {
  // Es la unica pista de que sobran consumos: la diferencia entre los dos.
  const dec = { tjh: { '2026-12': { ARS: { monto: 900, cuando: '2026-11-25' } } } };
  const x = F.historialDeTarjetas(SERIE_TXS, [TJH], HOY_H, { declarados: dec })
    .at(-1).porTarjeta[0];
  assert.equal(x.cargado, 1000);
  assert.equal(x.delBanco, true);
});

t('sin numero del banco vale lo cargado, y se nota que es asi', () => {
  const x = HIST.at(-1).porTarjeta[0];
  assert.equal(x.monto, 1000);
  assert.equal(x.cargado, 1000);
  assert.equal(x.delBanco, false);
});

console.log('\nSi viene bajando y cuanto por mes');

t('compara el ultimo contra el promedio de los tres anteriores', () => {
  const tend = F.tendenciaDeTarjetas(HIST);
  assert.equal(tend.desde, '2026-09');
  assert.equal(tend.hasta, '2026-12');
  assert.equal(tend.promedio, 3000);      // 4000, 3000 y 2000
  assert.equal(tend.pct, -66.67);
  assert.equal(tend.pctMes, -50);         // contra noviembre solo
  assert.equal(tend.porMes, -1000);
  assert.equal(tend.baja, true);
});

t('la ventana corta deja afuera los meses a medio cargar del principio', () => {
  // Julio tiene 100.000 de un mes que se cargo entero de una vez. Metido en
  // el promedio diria que el gasto se desplomo un 99 %, que es mentira: lo
  // que cambio fueron los datos, no la plata.
  assert.equal(F.tendenciaDeTarjetas(HIST).pct, -66.67);
  assert.ok(F.tendenciaDeTarjetas(HIST, { ventana: 6 }).pct < -90);
});

t('con un solo mes no se opina', () => {
  assert.equal(F.tendenciaDeTarjetas(HIST.slice(-1)), null);
  assert.equal(F.tendenciaDeTarjetas([]), null);
});

t('si los anteriores dan cero no se divide por cero', () => {
  const tend = F.tendenciaDeTarjetas([
    { periodo: '2026-11', total: 0 }, { periodo: '2026-12', total: 500 }]);
  assert.equal(tend.pct, null);
  assert.equal(tend.pctMes, null);
  assert.equal(tend.porMes, 500);
  assert.equal(tend.baja, false);
});

console.log('\nUn gasto fijo que algunos meses no va');

const COLE = { id: 'cole', activo: true, nombre: 'Colegio', monto_estimado: 500000,
               moneda: 'ARS', dia_vencimiento: 10,
               pausa_desde: '2026-12', pausa_hasta: '2027-03' };

t('los meses del rango no van, y en el de vuelta vuelve', () => {
  assert.equal(F.enPausa(COLE, '2026-11'), false);  // antes de pausar
  assert.equal(F.enPausa(COLE, '2026-12'), true);
  assert.equal(F.enPausa(COLE, '2027-01'), true);
  assert.equal(F.enPausa(COLE, '2027-02'), true);
  assert.equal(F.enPausa(COLE, '2027-03'), false); // vuelve
});

t('el pasado no se toca', () => {
  // Una pausa puesta en diciembre no puede hacer que noviembre parezca un
  // mes en que el colegio no iba: en noviembre se pago.
  assert.equal(F.enPausa(COLE, '2026-09'), false);
});

t('sin fecha de vuelta la pausa no termina sola', () => {
  const sin = { ...COLE, pausa_hasta: null };
  assert.equal(F.enPausa(sin, '2027-03'), true);
  assert.equal(F.enPausa(sin, '2029-01'), true);
});

t('un gasto que nunca se pauso no esta en pausa nunca', () => {
  assert.equal(F.enPausa({ ...COLE, pausa_desde: null }, '2027-01'), false);
  assert.equal(F.enPausa(null, '2027-01'), false);
});

t('un gasto fijo sin `activo` puesto sigue estando', () => {
  // Con el filtro truthy desaparecia de Pagar —"lo busco y no esta"— y
  // seguia contando en las proyecciones.
  const sinCampo = { id: 'x', nombre: 'Luz', monto_estimado: 50000, moneda: 'ARS',
                     dia_vencimiento: 10 };
  assert.equal(F.recurrentesDelMes([sinCampo], [], '2027-01', d('2027-01-20')).length, 1);
  assert.equal(F.recurrentesDelMes([{ ...sinCampo, activo: false }], [], '2027-01',
                                   d('2027-01-20')).length, 0);
});

t('el mes pausado no vence ni cuenta como deuda', () => {
  const [r] = F.recurrentesDelMes([COLE], [], '2027-01', d('2027-01-20'));
  assert.equal(r.pausado, true);
  // Vencio el 10 y estamos a 20: sin la pausa estaria en rojo pidiendo plata.
  assert.equal(r.vencido, false);
});

t('y el mes en que vuelve pide lo de siempre', () => {
  const [r] = F.recurrentesDelMes([COLE], [], '2027-03', d('2027-03-20'));
  assert.equal(r.pausado, false);
  assert.equal(r.vencido, true);
  assert.equal(r.monto, 500000);
});

t('pausar no deja saldo en contra, que es lo que pasaba pagando cero', () => {
  // Marcarlo pagado en cero dejaba 500.000 en contra: una deuda inventada.
  const enCero = [{ recurring_id: 'cole', periodo: '2027-01', monto: 0, pagado_at: 'x' }];
  assert.equal(F.aPagarRecurrente(COLE, enCero, '2027-02').saldo, -500000);
  // Pausado no se anota ningun pago, asi que no hay nada que arrastrar.
  assert.equal(F.aPagarRecurrente(COLE, [], '2027-02').saldo, 0);
  assert.equal(F.aPagarRecurrente(COLE, [], '2027-03').sugerido, 500000);
});

t('no aparece en "los que se vienen" mientras esta en pausa', () => {
  // El 29 de diciembre, el colegio del 10 de enero esta a doce dias y no
  // tendria que asomar; en febrero, a dias de volver en marzo, tampoco.
  assert.equal(F.recurrentesQueVienen([COLE], [], d('2026-12-31')).length, 0);
  assert.equal(F.recurrentesQueVienen([COLE], [], d('2027-02-28')).length, 1);
});

t('y no se cuenta como comprometido en los meses pausados', () => {
  const proy = F.proyeccionMeses({ cuentas: [], txs: [], recurrings: [COLE] },
                                 { meses: 5, entra: 3000000 }, d('2026-11-30'));
  const de = per => proy.find(x => x.periodo === per);
  assert.equal(de('2026-12').fijos, 0);
  assert.equal(de('2027-01').fijos, 0);
  assert.equal(de('2027-03').fijos, 500000);
});

console.log('\nLo que el banco dice que falta cargar');

const TJF = { id: 'v', nombre: 'Visa', tipo: 'credito', activo: true, moneda: 'ARS',
              cierre_dia: 1, vencimiento_dia: 9,
              ciclos: [{ cierre: '2026-10-01', vence: '2026-10-09' },
                       { cierre: '2026-10-29', vence: '2026-11-11' }] };
const CARGADO = [{ id: 'f1', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                   monto: 100000, fecha: '2026-09-15', cuotas: 1 }];
const REF_F = d('2026-10-05');

t('dice cuanto falta y de que tarjeta', () => {
  const dec = { v: { '2026-10': { ARS: { monto: 154298, cuando: '2026-10-02' } } } };
  const f = F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F);
  assert.equal(f.total, 54298);
  assert.equal(f.casos.length, 1);
  assert.equal(f.casos[0].nombre, 'Visa');
  assert.equal(f.casos[0].periodo, '2026-10');
});

t('sin numero del banco no hay nada que decir', () => {
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], null, REF_F).total, 0);
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], {}, REF_F).casos.length, 0);
});

t('si coincide tampoco', () => {
  const dec = { v: { '2026-10': { ARS: { monto: 100000, cuando: '2026-10-02' } } } };
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F).total, 0);
});

t('cargado de MAS no es algo que falte cargar', () => {
  // Es un problema, pero otro: sobran consumos. Decir "falta cargar -20.000"
  // seria restarle a un total que ya tiene de mas.
  const dec = { v: { '2026-10': { ARS: { monto: 80000, cuando: '2026-10-02' } } } };
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F).total, 0);
});

t('los dolares se cuentan aparte', () => {
  const dec = { v: { '2026-10': { USD: { monto: 50, cuando: '2026-10-02' } } } };
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F, 'ARS').total, 0);
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F, 'USD').total, 50);
});

t('una anotacion de un resumen que ya no esta en juego no cuenta', () => {
  // Los dos resumenes en juego el 5/10 son el que vence el 9/10 y el que
  // vence el 11/11. Lo anotado de agosto es historia.
  const dec = { v: { '2026-08': { ARS: { monto: 999999, cuando: '2026-08-02' } } } };
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F).total, 0);
});

t('viene con la fecha del cierre: el ultimo dia posible de esas compras', () => {
  const dec = { v: { '2026-10': { ARS: { monto: 154298, cuando: '2026-10-02' } } } };
  const f = F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F);
  assert.equal(f.casos[0].fecha, '2026-10-01');
});

t('pero nunca en el futuro', () => {
  // El resumen en curso cierra el 29/10. Un gasto con fecha de mañana
  // ensucia el mes, los saldos y todo lo que corta por hoy.
  const dec = { v: { '2026-11': { ARS: { monto: 70000, cuando: '2026-10-05' } } } };
  const f = F.faltaCargarDeResumenes(CARGADO, [TJF], dec, REF_F);
  assert.equal(f.casos[0].periodo, '2026-11');
  assert.equal(f.casos[0].fecha, '2026-10-05');   // hoy, no el 29
});

t('un ajuste que ya puso la app no cuenta como cargado', () => {
  // Si contara, taparia el agujero que el mismo mide: el calculo oscilaria
  // entre "faltan 54.298" y "no falta nada" en cada pasada.
  const dec = { v: { '2026-10': { ARS: { monto: 154298, cuando: '2026-10-02' } } } };
  const conAjuste = [...CARGADO, { id: 'aj', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
                                   monto: 54298, fecha: '2026-10-01', cuotas: 1,
                                   fuente: 'ajuste', externo_id: 'ajuste:v:2026-10:ARS' }];
  const f = F.faltaCargarDeResumenes(conAjuste, [TJF], dec, REF_F);
  assert.equal(f.total, 54298);
  assert.equal(F.esAjusteDeResumen(conAjuste[1]), true);
  assert.equal(F.esAjusteDeResumen(CARGADO[0]), false);
});

t('pero para todo lo demas es un gasto como cualquier otro', () => {
  // Es el punto: que lo cuente el mes, el gasto con tarjetas y las
  // estadisticas, no solo la ficha de la tarjeta.
  const aj = { id: 'aj', account_id: 'v', tipo: 'gasto', moneda: 'ARS',
               monto: 54298, fecha: '2026-10-01', cuotas: 1, fuente: 'ajuste' };
  assert.equal(F.totalTarjetaEnPeriodo([...CARGADO, aj], TJF, '2026-10'), 154298);
  assert.equal(F.gastoDeTarjetas([...CARGADO, aj], [TJF], d('2026-10-05')).ahora.total, 54298);
});

t('una tarjeta dada de baja no aporta', () => {
  const dec = { v: { '2026-10': { ARS: { monto: 154298, cuando: '2026-10-02' } } } };
  assert.equal(F.faltaCargarDeResumenes(CARGADO, [{ ...TJF, activo: false }], dec, REF_F).total, 0);
});

console.log('\nLa plata libre usa el numero del banco');

t('lo que se aparta para el resumen es lo que dice el banco', () => {
  // Sin esto, la plata libre apartaba lo cargado y daba de mas justo cuando
  // el banco pide mas: el error va para el lado de creerse con plata.
  const cuentas = [{ id: 'c', tipo: 'banco', moneda: 'ARS', activo: true,
                     saldo_inicial: 1000000, saldo_al: '2026-10-01' }, TJF];
  const dec = { v: { '2026-10': { ARS: { monto: 154298, cuando: '2026-10-02' } } } };
  const sin = F.plataLibre(cuentas, CARGADO, [], [], REF_F, 'ARS', [], {});
  const con = F.plataLibre(cuentas, CARGADO, [], [], REF_F, 'ARS', [], dec);
  assert.equal(sin.resumenes, 100000);
  assert.equal(con.resumenes, 154298);
  assert.equal(round2(sin.libre - con.libre), 54298);
});

console.log(`\n${ok} pruebas OK`);
