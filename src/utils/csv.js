const redondear = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const aUSDBase = (monto, moneda, coti) => moneda === 'USD' ? (parseFloat(monto) || 0) : ((parseFloat(monto) || 0) / (parseFloat(coti) || 1500));
const limpiarNombre = (txt) =>
  (txt || 'export').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 36);

const escaparCelda = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val).replace(/\r?\n/g, ' ').trim();
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const fmtNumExcel = (num) => {
  const n = parseFloat(num);
  if (isNaN(n)) return '0';
  return String(redondear(n)).replace('.', ',');
};

const entregarCSV = async (filas, nombreArchivo) => {
  const contenido = '\uFEFF' + filas.map(fila => fila.map(escaparCelda).join(';')).join('\r\n');
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });

  const esMovil = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))
  );

  if (esMovil && navigator.share && navigator.canShare) {
    try {
      const archivo = new File([blob], nombreArchivo, { type: 'text/csv' });
      if (navigator.canShare({ files: [archivo] })) {
        await navigator.share({ files: [archivo] });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const exportarVentasCSV = (ventasLista, nombrePeriodo, cotizacionDolar = 1500) => {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const filas = [
    ['Fecha', 'Tipo', 'Modelo', 'Capacidad', 'Color', 'Batería', 'IMEI', 'Precio Venta', 'Moneda Venta', 'Cant. Equipos', 'Comisión Equipo', 'Moneda Com.', 'Cargadores', 'Com. Cargadores (USD)', 'Total Comisión (USD)', 'Total Comisión (ARS)']
  ];

  (ventasLista || []).forEach(v => {
    const esCarg = !!v.esCargadorSuelto;
    const esBono = !!v.esBonoPuntual;
    const cantEq = (esCarg || esBono) ? 0 : (parseInt(v.cantidad) || 1);
    const cantCarg = v.cantidadCargadores !== undefined && v.cantidadCargadores !== null && v.cantidadCargadores !== ''
      ? Math.max(0, parseInt(v.cantidadCargadores) || 0)
      : (v.vendioCargador ? 1 : 0);
    const comiCargUSD = cantCarg * 5;
    const comiEqUSD = aUSDBase(v.totalComision || 0, v.moneda || 'ARS', coti);
    const totUSD = redondear(comiEqUSD + comiCargUSD);
    const totARS = Math.round(totUSD * coti);
    const tipo = esBono ? 'Bono Puntual' : esCarg ? 'Cargador Suelto' : v.esFantasma ? 'Ajuste Previo' : v.modelo ? 'Equipo Individual' : 'Carga Grupal';

    filas.push([
      v.fecha || '-',
      tipo,
      esBono ? (v.motivoBono || 'Bono puntual') : esCarg ? (v.notaCargador || 'Cargador suelto') : (v.modelo || v.notaFantasma || 'Grupal'),
      v.almacenamiento || '',
      v.color || '',
      v.bateria || '',
      v.imei ? `="${v.imei}"` : '',
      v.precioVenta ? fmtNumExcel(v.precioVenta) : '',
      v.precioVenta ? (v.precioVentaMoneda || 'USD') : '',
      cantEq,
      fmtNumExcel(v.totalComision || 0),
      v.moneda || 'ARS',
      cantCarg,
      fmtNumExcel(comiCargUSD),
      fmtNumExcel(totUSD),
      totARS
    ]);
  });

  entregarCSV(filas, `Ventas_${limpiarNombre(nombrePeriodo)}.csv`);
};

export const exportarGastosCSV = (gastosSueltos, gastosFijosActivos, nombrePeriodo, cotizacionDolar = 1500) => {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const filas = [
    ['Tipo', 'Ámbito', 'Fecha / Vencimiento', 'Categoría', 'Detalle', 'Medio / Billetera', 'Monto Original', 'Moneda', 'Equivalente USD', 'Equivalente ARS']
  ];

  (gastosFijosActivos || []).forEach(f => {
    const usd = redondear(aUSDBase(f.monto, f.moneda, coti));
    filas.push([
      f.tipo === 'cuotas' ? `Fijo (Cuota ${f.cuotasPagadas}/${f.cuotasTotales})` : 'Fijo Mensual',
      (f.ambito || 'personal') === 'trabajo' ? 'Trabajo / Taller' : 'Personal',
      f.ultimoPago ? `Pagado ${f.ultimoPago}` : `Vence día ${f.diaVencimiento || 1}`,
      f.concepto || '',
      '',
      f.ultimoPagoWallet || 'Pendiente',
      fmtNumExcel(f.monto),
      f.moneda || 'ARS',
      fmtNumExcel(usd),
      Math.round(usd * coti)
    ]);
  });

  (gastosSueltos || []).forEach(g => {
    const usd = redondear(aUSDBase(g.monto, g.moneda, coti));
    filas.push([
      'Suelto',
      (g.ambito || 'personal') === 'trabajo' ? 'Trabajo / Taller' : 'Personal',
      g.fecha || '-',
      g.concepto || '',
      g.detalle || '',
      g.pagadoCon || '',
      fmtNumExcel(g.monto),
      g.moneda || 'ARS',
      fmtNumExcel(usd),
      Math.round(usd * coti)
    ]);
  });

  entregarCSV(filas, `Gastos_${limpiarNombre(nombrePeriodo)}.csv`);
};

export const exportarHistorialTallerCSV = (reparacionesLista, cotizacionDolar = 1500) => {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const filas = [
    ['Fecha Fin', 'Origen', 'Cliente / Gremio', 'Teléfono', 'Modelo', 'IMEI', 'Trabajo / Falla', 'Repuesto Usado', 'Proveedor Rep.', 'Costo Rep. (USD)', 'Total Cobrado Orig.', 'Moneda Orig.', 'Total (USD)', 'Tu Parte / Neto (USD)', 'Estado Cobro', 'Medios de Pago', 'Garantía (días)', 'Checklist Verificado']
  ];

  (reparacionesLista || []).forEach(r => {
    const eq = r.equipoOriginal || {};
    const totUSD = parseFloat(r.montoCobrado) || 0;
    const costoRepUSD = parseFloat(r.costoRepuestoUSD) || 0;
    const neta = Math.max(0, totUSD - costoRepUSD);
    const miParte = eq.origen === 'gremio' ? totUSD : (costoRepUSD + (neta / 2));
    const medios = Array.isArray(r.detallePagos) && r.detallePagos.length > 0
      ? r.detallePagos.map(p => `${p.metodo}: ${p.monto} ${p.moneda}`).join(' | ')
      : (r.metodosPago || []).join(', ');

    filas.push([
      r.fecha || '-',
      eq.origen === 'gremio' ? 'Gremio' : 'Cliente Particular',
      eq.origen === 'gremio' ? (eq.gremio || '') : (eq.clienteNombre || ''),
      eq.clienteTelefono || '',
      eq.modelo || '',
      eq.imei ? `="${eq.imei}"` : '',
      eq.falla || '',
      r.repuestoUsado || '',
      r.repuestoProveedor || '',
      fmtNumExcel(costoRepUSD),
      fmtNumExcel(r.montoCobradoOriginal || 0),
      r.monedaCobroOriginal || 'ARS',
      fmtNumExcel(totUSD),
      fmtNumExcel(miParte),
      r.estadoCobro || '',
      medios,
      r.diasGarantia !== undefined ? r.diasGarantia : 90,
      Array.isArray(r.checklistEntrega) ? r.checklistEntrega.join(', ') : ''
    ]);
  });

  const hoyStr = new Date().toISOString().slice(0, 10);
  entregarCSV(filas, `Historial_Taller_${hoyStr}.csv`);
};

export const exportarResumenContableCSV = ({
  balanceFinanciero: b,
  cotizacionDolar,
  patrimonioNetoRealUSD,
  tBillUSD,
  tBillArcaUSD,
  tBillNoArcaUSD,
  tStkUSD,
  tActFisUSD,
  tDeudCobUSD,
  tCobPendTallUSD,
  tDeudPenUSD
}) => {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const arca = b.trazabilidadARCA || { arcaUSD: 0, noArcaUSD: 0, pasamanoUSD: 0, cantArca: 0, cantNoArca: 0, cantPasamano: 0, items: [] };
  const fARS = (u) => Math.round((parseFloat(u) || 0) * coti);

  const filas = [
    ['INFORME CONTABLE Y TRAZABILIDAD ARCA', b.nombrePeriodoTexto, `Dólar Ref: $${coti}`, `Fecha: ${new Date().toLocaleDateString('es-AR')}`],
    [],
    ['SECCIÓN', 'CONCEPTO', 'MONTO USD', 'MONTO ARS', 'DETALLE'],
    ['INGRESOS', 'Taller Clientes Particulares (50%)', fmtNumExcel(b.ganTallerClienteUSD), fARS(b.ganTallerClienteUSD), `${b.cantRepCliente} equipos`],
    ['INGRESOS', 'Taller Gremio (100% neto)', fmtNumExcel(b.ganTallerGremioUSD), fARS(b.ganTallerGremioUSD), `${b.cantRepGremio} equipos`],
    ['INGRESOS', 'Ventas Equipos + Cargadores + Bonus', fmtNumExcel(b.ganVentasUSD), fARS(b.ganVentasUSD), `${b.cantEquiposVendidos} eq. / ${b.cantCargadoresVendidos} carg. / Bonus $${Math.round(b.bonusVentasARS || 0)}`],
    ['INGRESOS', 'TOTAL GANANCIA LIMPIA', fmtNumExcel(b.totalIngresosLimpiosUSD), fARS(b.totalIngresosLimpiosUSD), `Recupero Repuestos (no ganancia): U$D ${redondear(b.recuperoRepuestosUSD)}`],
    [],
    ['GASTOS', 'Gastos Trabajo / Taller (Fijos + Sueltos)', fmtNumExcel(-b.gastosTrabajoTotalUSD), fARS(-b.gastosTrabajoTotalUSD), `Fijos: ${redondear(b.gastosTrabajoFijosUSD)} | Sueltos: ${redondear(b.gastosTrabajoSueltosUSD)}`],
    ['RESULTADO', 'RENTABILIDAD REAL DEL NEGOCIO', fmtNumExcel(b.rentabilidadNegocioUSD), fARS(b.rentabilidadNegocioUSD), `Margen operativo: ${b.margenNegocio.toFixed(1)}%`],
    ['GASTOS', 'Gastos Personales (Fijos + Sueltos)', fmtNumExcel(-b.gastosPersonalTotalUSD), fARS(-b.gastosPersonalTotalUSD), `Fijos: ${redondear(b.gastosPersonalFijosUSD)} | Sueltos: ${redondear(b.gastosPersonalSueltosUSD)}`],
    ['RESULTADO', 'AHORRO PERSONAL NETO', fmtNumExcel(b.resultadoNetoUSD), fARS(b.resultadoNetoUSD), `Margen libre: ${b.margenAhorro.toFixed(1)}%`],
    ['CAJA', 'Pagos a Deudas efectuados', fmtNumExcel(-b.pagosDeudasUSD), fARS(-b.pagosDeudasUSD), `${b.detallePagosDeudas.length} pago(s)`],
    ['CAJA', 'LIQUIDEZ LIBRE DEL PERÍODO', fmtNumExcel(b.liquidezLibreUSD), fARS(b.liquidezLibreUSD), ''],
    [],
    ['ARCA', 'Ingresos en Billeteras Supervisadas ARCA', fmtNumExcel(arca.arcaUSD), fARS(arca.arcaUSD), `${arca.cantArca} op. — Visible / Facturable`],
    ['ARCA', 'Ingresos en Efectivo / No Supervisadas', fmtNumExcel(arca.noArcaUSD), fARS(arca.noArcaUSD), `${arca.cantNoArca} op. — Fuera de bancos/MP`],
    ['ARCA', 'Pasamano Directo a Proveedor', fmtNumExcel(arca.pasamanoUSD), fARS(arca.pasamanoUSD), `${arca.cantPasamano} op. — No tocó tu cuenta`],
    [],
    ['PATRIMONIO', 'Saldo Líquido Supervisado ARCA', fmtNumExcel(tBillArcaUSD), fARS(tBillArcaUSD), ''],
    ['PATRIMONIO', 'Saldo Líquido Efectivo / No Supervisado', fmtNumExcel(tBillNoArcaUSD), fARS(tBillNoArcaUSD), ''],
    ['PATRIMONIO', 'Total Líquido', fmtNumExcel(tBillUSD), fARS(tBillUSD), ''],
    ['PATRIMONIO', 'Stock Repuestos', fmtNumExcel(tStkUSD), fARS(tStkUSD), ''],
    ['PATRIMONIO', 'Activos Físicos', fmtNumExcel(tActFisUSD), fARS(tActFisUSD), ''],
    ['PATRIMONIO', 'En la Calle (Por Cobrar + Pend. Taller)', fmtNumExcel(tDeudCobUSD + tCobPendTallUSD), fARS(tDeudCobUSD + tCobPendTallUSD), ''],
    ['PATRIMONIO', 'Deudas a Otros', fmtNumExcel(-tDeudPenUSD), fARS(-tDeudPenUSD), ''],
    ['PATRIMONIO', 'PATRIMONIO NETO TOTAL', fmtNumExcel(patrimonioNetoRealUSD), fARS(patrimonioNetoRealUSD), '']
  ];

  if (arca.items && arca.items.length > 0) {
    filas.push([], ['DETALLE DE INGRESOS ACREDITADOS (ARCA / EFECTIVO / PASAMANO)'], ['Fecha', 'Categoría Fiscal', 'Origen', 'Destino / Billetera', 'Monto USD', 'Monto ARS']);
    arca.items.forEach(it => {
      filas.push([
        it.fecha || '-',
        it.categoria === 'arca' ? 'Supervisada ARCA' : it.categoria === 'pasamano' ? 'Pasamano Proveedor' : 'Efectivo / No sup.',
        it.origen || '',
        it.detalle || '',
        fmtNumExcel(it.montoUSD),
        fARS(it.montoUSD)
      ]);
    });
  }

  entregarCSV(filas, `Resumen_Contable_${limpiarNombre(b.nombrePeriodoTexto)}.csv`);
};
