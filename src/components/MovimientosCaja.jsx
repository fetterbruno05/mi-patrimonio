import React, { useState, useMemo, useEffect } from 'react';

const CATEGORIAS_INGRESO_PERSONAL = [
  'Regalo / Familia',
  'Venta Personal',
  'Reintegro / Devolución',
  'Trabajo Extra / Freelance',
  'Otro Ingreso'
];

const redondear = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

const parsearNumSeguro = (str) => {
  const s = String(str || '').trim();
  if (!s) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (s.includes(',') && !s.includes('.')) {
    return parseFloat(s.replace(',', '.')) || 0;
  }
  return parseFloat(s) || 0;
};

const parsearFechaAR = (str) => {
  if (!str) return 0;
  const p = String(str).split('/').map(Number);
  if (p.length === 3) {
    const anio = p[2] < 100 ? 2000 + p[2] : p[2];
    const d = new Date(anio, p[1] - 1, p[0], 12, 0, 0);
    if (!isNaN(d.getTime())) return d.getTime();
  }
  return 0;
};

const obtenerTsItem = (item) => {
  if (item.fechaTimestamp && !isNaN(item.fechaTimestamp)) return Number(item.fechaTimestamp);
  if (typeof item.id === 'number' && item.id > 1000000000000) return item.id;
  if (item.fecha) return parsearFechaAR(item.fecha);
  return 0;
};

const exportarExtractoCSV = async (movs, cotizacionDolar, nombrePeriodo) => {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const escapar = (v) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ').trim();
    return (s.includes(';') || s.includes('"')) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const fmtExcel = (n) => String(redondear(parseFloat(n) || 0)).replace('.', ',');

  const filas = [
    ['Fecha', 'Tipo', 'Categoría', 'Origen / Destino', 'Detalle', 'Billetera', 'Control ARCA', 'Monto Original', 'Moneda', 'Equiv. USD', 'Equiv. ARS']
  ];

  movs.forEach(m => {
    const signo = m.tipo === 'salida' ? -1 : 1;
    filas.push([
      m.fecha || '-',
      m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'salida' ? 'Salida' : 'Transferencia',
      m.categoria || '',
      m.contraparte || '',
      m.detalle || '',
      m.tipo === 'transferencia' ? `${m.walletNombre} -> ${m.walletDestinoNombre || ''}` : (m.walletNombre || ''),
      m.supervisadaARCA ? 'Supervisada ARCA' : 'Efectivo / No sup.',
      fmtExcel((parseFloat(m.monto) || 0) * signo),
      m.moneda || 'ARS',
      fmtExcel((parseFloat(m.montoUSD) || 0) * signo),
      Math.round((parseFloat(m.montoUSD) || 0) * coti * signo)
    ]);
  });

  const contenido = '\uFEFF' + filas.map(f => f.map(escapar).join(';')).join('\r\n');
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
  const nombreArch = `Movimientos_Caja_${nombrePeriodo.replace(/[^a-zA-Z0-9]+/g, '_')}.csv`;

  const esMovil = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))
  );

  if (esMovil && navigator.share && navigator.canShare) {
    try {
      const archivo = new File([blob], nombreArch, { type: 'text/csv' });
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
  a.download = nombreArch;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export default function MovimientosCaja({
  db,
  billeteras = [],
  esWalletSupervisadaARCA,
  formatDinero,
  convertirParaMostrar,
  modoPrivado = false,
  abrirFormInicial = false,
  onConsumirAbrirForm,
  onRegistrarIngresoExterno,
  onEliminarIngresoExterno
}) {
  const coti = parseFloat(db.cotizacionDolar) || 1500;
  const aUSD = (m, mon) => mon === 'USD' ? (parseFloat(m) || 0) : ((parseFloat(m) || 0) / coti);

  const [mostrarFormIngreso, setMostrarFormIngreso] = useState(false);
  const [formIng, setFormIng] = useState({
    origen: '',
    categoria: 'Regalo / Familia',
    detalle: '',
    monto: '',
    moneda: 'ARS',
    walletId: ''
  });

  // Filtros del extracto
  const [modoVista, setModoVista] = useState('extracto'); // 'extracto' | 'agrupado'
  const [filtroTipo, setFiltroTipo] = useState('todos'); // 'todos' | 'entrada' | 'salida' | 'transferencia'
  const [filtroBilletera, setFiltroBilletera] = useState('todas'); // 'todas' | 'arca' | 'no_arca' | nombre de billetera
  const [filtroPeriodo, setFiltroPeriodo] = useState('mes_actual'); // 'mes_actual' | 'mes_anterior' | 'ult_7' | 'ult_30' | 'historico' | 'rango'
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    if (abrirFormInicial) {
      setMostrarFormIngreso(true);
      if (onConsumirAbrirForm) onConsumirAbrirForm();
    }
  }, [abrirFormInicial, onConsumirAbrirForm]);

  const resolverWallet = (walletId, walletNombre) => {
    const lista = db.activos || [];
    let w = null;
    if (walletId) w = lista.find(a => a.id === parseInt(walletId, 10));
    if (!w && walletNombre) {
      const nomLow = String(walletNombre).trim().toLowerCase();
      w = lista.find(a => (a.nombre || '').trim().toLowerCase() === nomLow);
    }
    const nombreFinal = w ? w.nombre : (walletNombre || 'Billetera');
    const esArca = w ? esWalletSupervisadaARCA(w) : esWalletSupervisadaARCA({ nombre: nombreFinal, tipo: 'billetera' });
    return { walletId: w ? w.id : (walletId || null), walletNombre: nombreFinal, supervisadaARCA: esArca };
  };

  // Reconstrucción unificada de TODOS los movimientos reales de dinero (sin duplicados)
  const todosMovimientos = useMemo(() => {
    const lista = [];
    const tsExplicitos = [];
    const tsIngresos = [];
    const tsDeudas = [];
    const tsFijos = [];

    // 1. Movimientos explícitos en db.movimientosCaja (compras de activos, transferencias nuevas, etc.)
    (db.movimientosCaja || []).forEach(m => {
      const ts = obtenerTsItem(m);
      tsExplicitos.push(ts);
      const wInfo = resolverWallet(m.walletId, m.walletNombre);
      const wDestInfo = m.walletDestinoNombre ? resolverWallet(m.walletDestinoId, m.walletDestinoNombre) : null;
      lista.push({
        id: `mc_${m.id}`,
        ts,
        fecha: m.fecha || new Date(ts).toLocaleDateString('es-AR'),
        hora: ts ? new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '',
        tipo: m.tipo || 'salida',
        categoria: m.categoria || 'Movimiento',
        contraparte: m.contraparte || m.detalle || 'Sin detalle',
        detalle: m.detalle || '',
        monto: parseFloat(m.monto) || 0,
        moneda: m.moneda || 'ARS',
        montoUSD: m.montoUSD !== undefined ? parseFloat(m.montoUSD) : aUSD(m.monto, m.moneda || 'ARS'),
        walletNombre: wInfo.walletNombre,
        walletDestinoNombre: wDestInfo ? wDestInfo.walletNombre : (m.walletDestinoNombre || ''),
        supervisadaARCA: wInfo.supervisadaARCA,
        destinoSupervisadaARCA: wDestInfo ? wDestInfo.supervisadaARCA : false
      });
    });

    // 2. Entradas registradas en db.registroIngresos (Cobros, Liquidaciones, Bonos a billetera, Ingresos personales)
    (db.registroIngresos || []).forEach(r => {
      if (r.destinoTipo && r.destinoTipo !== 'billetera') return;
      const ts = obtenerTsItem(r);
      tsIngresos.push(ts);
      const wInfo = resolverWallet(r.walletId, r.walletNombre);
      let categoria = 'Cobro / Liquidación';
      if (r.esIngresoPersonal) categoria = r.categoriaPersonal || 'Ingreso Personal';
      else if (/bono/i.test(r.concepto || '') || /^bono:/i.test(r.origen || '')) categoria = 'Bono Puntual';
      else if (/activo/i.test(r.concepto || '') || /^liquidaci[oó]n:/i.test(r.origen || '')) categoria = 'Venta Activo Físico';

      lista.push({
        id: `ing_${r.id}`,
        registroIngresoId: r.id,
        esIngresoPersonal: !!r.esIngresoPersonal,
        ts,
        fecha: r.fecha || new Date(ts).toLocaleDateString('es-AR'),
        hora: ts ? new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '',
        tipo: 'entrada',
        categoria,
        contraparte: r.origenPuro || r.origen || 'Ingreso',
        detalle: r.concepto || r.origen || '',
        monto: parseFloat(r.monto) || 0,
        moneda: r.moneda || 'ARS',
        montoUSD: r.montoUSD !== undefined ? parseFloat(r.montoUSD) : aUSD(r.monto, r.moneda || 'ARS'),
        walletId: wInfo.walletId,
        walletNombre: wInfo.walletNombre,
        supervisadaARCA: wInfo.supervisadaARCA
      });
    });

    // 3. Gastos Sueltos
    (db.gastosPuntuales || []).forEach(g => {
      const ts = obtenerTsItem(g);
      const wInfo = resolverWallet(g.walletIdOriginal, g.pagadoCon);
      lista.push({
        id: `gp_${g.id}`,
        ts,
        fecha: g.fecha || new Date(ts).toLocaleDateString('es-AR'),
        hora: ts ? new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '',
        tipo: 'salida',
        categoria: (g.ambito || 'personal') === 'trabajo' ? 'Gasto Trabajo' : 'Gasto Personal',
        contraparte: g.concepto || 'Gasto suelto',
        detalle: g.detalle || `Gasto en ${g.concepto || 'varios'}`,
        monto: parseFloat(g.monto) || 0,
        moneda: g.moneda || 'ARS',
        montoUSD: aUSD(g.monto, g.moneda || 'ARS'),
        walletNombre: wInfo.walletNombre,
        supervisadaARCA: wInfo.supervisadaARCA
      });
    });

    // 4. Pagos de Gastos Fijos (historialPagos)
    (db.gastosFijos || []).forEach(f => {
      (f.historialPagos || []).forEach(p => {
        const ts = obtenerTsItem(p);
        tsFijos.push(ts);
        const wInfo = resolverWallet(null, p.pagadoCon);
        lista.push({
          id: `gf_${f.id}_${p.id}`,
          ts,
          fecha: p.fecha || new Date(ts).toLocaleDateString('es-AR'),
          hora: ts ? new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '',
          tipo: 'salida',
          categoria: (f.ambito || 'personal') === 'trabajo' ? 'Gasto Fijo Trabajo' : 'Gasto Fijo Personal',
          contraparte: f.concepto || 'Gasto Fijo',
          detalle: `Pago cuota/fijo: ${f.concepto}`,
          monto: parseFloat(p.monto) || 0,
          moneda: p.moneda || f.moneda || 'ARS',
          montoUSD: aUSD(p.monto, p.moneda || f.moneda || 'ARS'),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
      });
    });

    // 5. Abonos a Deudas (activas y canceladas, solo los que salieron de billeteras)
    const procesarDeudas = (fuente) => {
      (fuente || []).forEach(d => {
        (d.movimientos || []).forEach(m => {
          if (m.tipo !== 'abono' || m.viaDirecta) return;
          const ts = obtenerTsItem(m);
          tsDeudas.push(ts);
          const mon = m.monedaOriginal || m.moneda || d.moneda || 'ARS';
          const monto = parseFloat(m.montoOriginal !== undefined ? m.montoOriginal : m.monto) || 0;
          const mWallet = m.walletNombre || ((m.motivo || '').match(/desde\s+([^(]+)/i)?.[1] || '').trim() || 'Billetera';
          const wInfo = resolverWallet(null, mWallet);
          lista.push({
            id: `deud_${d.id}_${m.id || ts}`,
            ts,
            fecha: m.fecha || new Date(ts).toLocaleDateString('es-AR'),
            hora: ts ? new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '',
            tipo: 'salida',
            categoria: 'Pago a Deuda',
            contraparte: d.acreedor || 'Acreedor',
            detalle: m.motivo || `Pago deuda a ${d.acreedor}`,
            monto,
            moneda: mon,
            montoUSD: m.montoUSD !== undefined ? parseFloat(m.montoUSD) : aUSD(monto, mon),
            walletNombre: wInfo.walletNombre,
            supervisadaARCA: wInfo.supervisadaARCA
          });
        });
      });
    };
    procesarDeudas(db.deudas);
    procesarDeudas(db.deudasPagadas);

    // 6. Rescate desde Auditoría (Logs) para transferencias, stock pagado con billetera, préstamos, TNA y registros anteriores
    (db.actividad || []).forEach(l => {
      const ts = new Date(l.fecha).getTime();
      if (isNaN(ts)) return;
      const det = l.detalle || '';
      const fechaStr = new Date(ts).toLocaleDateString('es-AR');
      const horaStr = new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

      if (l.accion === 'Movimiento Interno') {
        if (tsExplicitos.some(t => Math.abs(t - ts) < 15000)) return;
        const m = det.match(/Transfiri[oó]\s+([\d.,]+)\s+(USD|ARS)\s+de\s+"([^"]+)"\s+hacia\s+"([^"]+)"/i);
        if (!m) return;
        const monto = parsearNumSeguro(m[1]);
        const mon = m[2].toUpperCase();
        const wOrig = resolverWallet(null, m[3]);
        const wDest = resolverWallet(null, m[4]);
        lista.push({
          id: `log_tr_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'transferencia',
          categoria: 'Transferencia Interna',
          contraparte: `${wOrig.walletNombre} → ${wDest.walletNombre}`,
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wOrig.walletNombre,
          walletDestinoNombre: wDest.walletNombre,
          supervisadaARCA: wOrig.supervisadaARCA,
          destinoSupervisadaARCA: wDest.supervisadaARCA
        });
        return;
      }

      if (l.accion === 'Registró Cobro') {
        if (tsIngresos.some(t => Math.abs(t - ts) < 15000)) return;
        const m = det.match(/Liquid[oó]\s+([\d.,]+)\s+(USD|ARS)(?:\s+\[[^\]]+\])?\s+de\s+"([^"]+)"\.\s*Entr[oó]\s+a\s+([^.]+)/i);
        if (!m) return;
        const monto = parsearNumSeguro(m[1]);
        const mon = m[2].toUpperCase();
        const wInfo = resolverWallet(null, m[4]);
        lista.push({
          id: `log_cob_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'entrada',
          categoria: 'Cobro / Liquidación',
          contraparte: m[3],
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
        return;
      }

      if (l.accion === 'Abonó a Deuda') {
        if (tsDeudas.some(t => Math.abs(t - ts) < 15000)) return;
        const m = det.match(/Pag[oó]\s+([\d.,]+)\s+(USD|ARS)\s+a\s+"([^"]+)"\s+desde\s+([^.]+)\./i);
        if (!m) return;
        const monto = parsearNumSeguro(m[1]);
        const mon = m[2].toUpperCase();
        const wInfo = resolverWallet(null, m[4]);
        lista.push({
          id: `log_deu_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'salida',
          categoria: 'Pago a Deuda',
          contraparte: m[3],
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
        return;
      }

      if (l.accion === 'Efectuó Pago') {
        if (tsFijos.some(t => Math.abs(t - ts) < 60000)) return;
        const m = det.match(/Pag[oó]\s+"([^"]+)"\s+\(([\d.,]+)\s+(USD|ARS)\)\s+desde\s+([^.]+)\./i);
        if (!m) return;
        const monto = parsearNumSeguro(m[2]);
        const mon = m[3].toUpperCase();
        const wInfo = resolverWallet(null, m[4]);
        lista.push({
          id: `log_fij_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'salida',
          categoria: 'Gasto Fijo',
          contraparte: m[1],
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
        return;
      }

      if (l.accion === 'Ingresó Stock' || l.accion === 'Ingresó Pedido Completo') {
        const mPago = det.match(/Pagado desde\s+([^(]+)\s*\(([\d.,]+)\s+(USD|ARS)\)/i);
        if (!mPago) return;
        const wInfo = resolverWallet(null, mPago[1]);
        const monto = parsearNumSeguro(mPago[2]);
        const mon = mPago[3].toUpperCase();
        const mProv = det.match(/Prov:\s*([^)]+)\)/i) || det.match(/de\s+"([^"]+)"/i);
        lista.push({
          id: `log_stk_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'salida',
          categoria: 'Compra Stock',
          contraparte: mProv ? mProv[1].trim() : 'Proveedor Stock',
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
        return;
      }

      if (l.accion === 'Creó Cuenta a Cobrar' || l.accion === 'Aumentó Deuda a Favor') {
        const m = det.match(/Prest[oó]\s+([\d.,]+)\s+(USD|ARS)\s+a\s+"([^"]+)"/i);
        if (!m) return;
        const monto = parsearNumSeguro(m[1]);
        const mon = m[2].toUpperCase();
        lista.push({
          id: `log_pre_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'salida',
          categoria: 'Préstamo Otorgado',
          contraparte: m[3],
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: 'Billetera',
          supervisadaARCA: false
        });
        return;
      }

      if (l.accion === 'Rendimiento Diario (Intereses)') {
        const m = det.match(/"([^"]+)"\s+gener[oó]\s+\+([\d.,]+)\s+(USD|ARS)/i);
        if (!m) return;
        const wInfo = resolverWallet(null, m[1]);
        const monto = parsearNumSeguro(m[2]);
        const mon = m[3].toUpperCase();
        lista.push({
          id: `log_tna_${l.id}`,
          ts,
          fecha: fechaStr,
          hora: horaStr,
          tipo: 'entrada',
          categoria: 'Intereses TNA',
          contraparte: wInfo.walletNombre,
          detalle: det,
          monto,
          moneda: mon,
          montoUSD: aUSD(monto, mon),
          walletNombre: wInfo.walletNombre,
          supervisadaARCA: wInfo.supervisadaARCA
        });
      }
    });

    return lista.sort((a, b) => b.ts - a.ts);
  }, [db.movimientosCaja, db.registroIngresos, db.gastosPuntuales, db.gastosFijos, db.deudas, db.deudasPagadas, db.actividad, db.activos, db.cotizacionDolar]);

  const categoriasDisponibles = useMemo(() => {
    const s = new Set();
    todosMovimientos.forEach(m => { if (m.categoria) s.add(m.categoria); });
    return Array.from(s).sort();
  }, [todosMovimientos]);

  const nombresBilleteras = useMemo(() => {
    const s = new Set();
    billeteras.forEach(b => { if (b.nombre) s.add(b.nombre); });
    todosMovimientos.forEach(m => {
      if (m.walletNombre && m.walletNombre !== 'Billetera') s.add(m.walletNombre);
      if (m.walletDestinoNombre) s.add(m.walletDestinoNombre);
    });
    return Array.from(s).sort();
  }, [billeteras, todosMovimientos]);

  // Aplicar filtros
  const { movimientosFiltrados, totales, agrupadoEntradas, agrupadoSalidas } = useMemo(() => {
    const ahora = new Date();
    let desdeTs = 0;
    let hastaTs = Infinity;

    if (filtroPeriodo === 'mes_actual') {
      desdeTs = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime();
    } else if (filtroPeriodo === 'mes_anterior') {
      desdeTs = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1).getTime();
      hastaTs = new Date(ahora.getFullYear(), ahora.getMonth(), 0, 23, 59, 59, 999).getTime();
    } else if (filtroPeriodo === 'ult_7') {
      desdeTs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    } else if (filtroPeriodo === 'ult_30') {
      desdeTs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    } else if (filtroPeriodo === 'rango') {
      if (fechaDesde) desdeTs = new Date(`${fechaDesde}T00:00:00`).getTime();
      if (fechaHasta) hastaTs = new Date(`${fechaHasta}T23:59:59`).getTime();
    }

    const q = busqueda.toLowerCase().trim();
    const esBilleteraEspecifica = filtroBilletera !== 'todas' && filtroBilletera !== 'arca' && filtroBilletera !== 'no_arca';

    const filtrados = todosMovimientos
      .filter(m => {
        if (m.ts < desdeTs || m.ts > hastaTs) return false;
        if (filtroCategoria !== 'todas' && m.categoria !== filtroCategoria) return false;

        if (filtroBilletera === 'arca') {
          if (m.tipo === 'transferencia') {
            if (!m.supervisadaARCA && !m.destinoSupervisadaARCA) return false;
          } else if (!m.supervisadaARCA) return false;
        } else if (filtroBilletera === 'no_arca') {
          if (m.tipo === 'transferencia') {
            if (m.supervisadaARCA && m.destinoSupervisadaARCA) return false;
          } else if (m.supervisadaARCA) return false;
        } else if (esBilleteraEspecifica) {
          const target = filtroBilletera.toLowerCase();
          const matchOrig = (m.walletNombre || '').toLowerCase() === target;
          const matchDest = (m.walletDestinoNombre || '').toLowerCase() === target;
          if (!matchOrig && !matchDest) return false;
        }

        if (filtroTipo !== 'todos') {
          // Si está mirando una billetera puntual, las transferencias hacia ella cuentan como entrada y desde ella como salida
          if (esBilleteraEspecifica && m.tipo === 'transferencia') {
            const target = filtroBilletera.toLowerCase();
            const esEnt = (m.walletDestinoNombre || '').toLowerCase() === target;
            if (filtroTipo === 'entrada' && !esEnt) return false;
            if (filtroTipo === 'salida' && esEnt) return false;
          } else if (m.tipo !== filtroTipo) {
            return false;
          }
        }

        if (q) {
          const blob = `${m.contraparte} ${m.detalle} ${m.categoria} ${m.walletNombre} ${m.walletDestinoNombre || ''} ${m.fecha}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }

        return true;
      })
      .map(m => {
        // Tipo efectivo cuando se inspecciona una sola billetera
        let tipoEfectivo = m.tipo;
        if (esBilleteraEspecifica && m.tipo === 'transferencia') {
          const target = filtroBilletera.toLowerCase();
          tipoEfectivo = (m.walletDestinoNombre || '').toLowerCase() === target ? 'entrada' : 'salida';
        }
        return { ...m, tipoEfectivo };
      });

    let entUSD = 0; let salUSD = 0; let trUSD = 0;
    let cantEnt = 0; let cantSal = 0; let cantTr = 0;
    const mapEnt = {};
    const mapSal = {};

    filtrados.forEach(m => {
      if (m.tipoEfectivo === 'entrada') {
        entUSD += m.montoUSD;
        cantEnt += 1;
        const k = (m.contraparte || 'Otro').trim();
        if (!mapEnt[k]) mapEnt[k] = { nombre: k, veces: 0, totalUSD: 0, ultimaFecha: m.fecha, categoria: m.categoria };
        mapEnt[k].veces += 1;
        mapEnt[k].totalUSD += m.montoUSD;
      } else if (m.tipoEfectivo === 'salida') {
        salUSD += m.montoUSD;
        cantSal += 1;
        const k = (m.contraparte || 'Otro').trim();
        if (!mapSal[k]) mapSal[k] = { nombre: k, veces: 0, totalUSD: 0, ultimaFecha: m.fecha, categoria: m.categoria };
        mapSal[k].veces += 1;
        mapSal[k].totalUSD += m.montoUSD;
      } else {
        trUSD += m.montoUSD;
        cantTr += 1;
      }
    });

    return {
      movimientosFiltrados: filtrados,
      totales: {
        entUSD: redondear(entUSD),
        salUSD: redondear(salUSD),
        netoUSD: redondear(entUSD - salUSD),
        trUSD: redondear(trUSD),
        cantEnt,
        cantSal,
        cantTr
      },
      agrupadoEntradas: Object.values(mapEnt).sort((a, b) => b.totalUSD - a.totalUSD),
      agrupadoSalidas: Object.values(mapSal).sort((a, b) => b.totalUSD - a.totalUSD)
    };
  }, [todosMovimientos, filtroTipo, filtroBilletera, filtroPeriodo, fechaDesde, fechaHasta, filtroCategoria, busqueda]);

  const handleSubmitIngreso = (e) => {
    e.preventDefault();
    const ok = onRegistrarIngresoExterno(formIng);
    if (ok) {
      setFormIng({ origen: '', categoria: formIng.categoria, detalle: '', monto: '', moneda: formIng.moneda, walletId: formIng.walletId });
      setMostrarFormIngreso(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 fade-in">
      {/* 4 TARJETAS DE RESUMEN DEL FILTRO ACTUAL */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button type="button" onClick={() => setFiltroTipo(filtroTipo === 'entrada' ? 'todos' : 'entrada')} className={`rounded-2xl p-4 border text-left transition shadow-lg ${filtroTipo === 'entrada' ? 'bg-emerald-950/60 border-emerald-400 ring-1 ring-emerald-400/40' : 'bg-slate-900 border-emerald-500/30 hover:border-emerald-500/60'}`}>
          <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-arrow-down mr-1.5"></i>Plata que Entró</p>
          <h2 className="text-lg sm:text-xl font-black text-emerald-400 truncate">+{formatDinero(convertirParaMostrar(totales.entUSD, 'USD'))}</h2>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{totales.cantEnt} {totales.cantEnt === 1 ? 'entrada' : 'entradas'}</p>
        </button>

        <button type="button" onClick={() => setFiltroTipo(filtroTipo === 'salida' ? 'todos' : 'salida')} className={`rounded-2xl p-4 border text-left transition shadow-lg ${filtroTipo === 'salida' ? 'bg-rose-950/60 border-rose-400 ring-1 ring-rose-400/40' : 'bg-slate-900 border-rose-500/30 hover:border-rose-500/60'}`}>
          <p className="text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-arrow-up mr-1.5"></i>Plata que Salió</p>
          <h2 className="text-lg sm:text-xl font-black text-rose-400 truncate">-{formatDinero(convertirParaMostrar(totales.salUSD, 'USD'))}</h2>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{totales.cantSal} {totales.cantSal === 1 ? 'salida' : 'salidas'}</p>
        </button>

        <div className={`rounded-2xl p-4 border shadow-lg ${totales.netoUSD >= 0 ? 'bg-gradient-to-br from-blue-900/35 to-slate-900 border-blue-500/35' : 'bg-gradient-to-br from-rose-950/45 to-slate-900 border-rose-500/40'}`}>
          <p className="text-[10px] font-bold text-blue-300 uppercase tracking-wider mb-1"><i className="fa-solid fa-scale-balanced mr-1.5"></i>Flujo Neto</p>
          <h2 className={`text-lg sm:text-xl font-black truncate ${totales.netoUSD >= 0 ? 'text-white' : 'text-rose-400'}`}>
            {totales.netoUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(totales.netoUSD, 'USD')))}
          </h2>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">Entradas − Salidas</p>
        </div>

        <button type="button" onClick={() => setFiltroTipo(filtroTipo === 'transferencia' ? 'todos' : 'transferencia')} className={`rounded-2xl p-4 border text-left transition shadow-lg ${filtroTipo === 'transferencia' ? 'bg-indigo-950/60 border-indigo-400 ring-1 ring-indigo-400/40' : 'bg-slate-900 border-indigo-500/30 hover:border-indigo-500/60'}`}>
          <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-arrow-right-arrow-left mr-1.5"></i>Entre Billeteras</p>
          <h2 className="text-lg sm:text-xl font-black text-indigo-300 truncate">{formatDinero(convertirParaMostrar(totales.trUSD, 'USD'))}</h2>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{totales.cantTr} {totales.cantTr === 1 ? 'movimiento' : 'movimientos'}</p>
        </button>
      </div>

      {/* PANEL PRINCIPAL: INGRESO EXTERNO + FILTROS */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <i className="fa-solid fa-building-columns text-cyan-400"></i> Extracto Unificado de Dinero (Efectivo + Transferencias)
            </h3>
            <p className="text-[11px] text-slate-400">Cada entrada y salida real de tus billeteras en un solo lugar, con conteo por origen y destino.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
            <button type="button" onClick={() => setMostrarFormIngreso(!mostrarFormIngreso)} className={`flex-1 sm:flex-initial px-3 py-2 rounded-xl text-xs font-black border transition flex items-center justify-center gap-1.5 shadow-md ${mostrarFormIngreso ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400'}`}>
              <i className={`fa-solid ${mostrarFormIngreso ? 'fa-xmark' : 'fa-plus'}`}></i>
              {mostrarFormIngreso ? 'Cerrar' : 'Ingreso Personal / Extra'}
            </button>
            <button type="button" onClick={() => exportarExtractoCSV(movimientosFiltrados, coti, filtroPeriodo)} disabled={movimientosFiltrados.length === 0} className="disabled:opacity-40 bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5">
              <i className="fa-solid fa-file-excel"></i> CSV
            </button>
          </div>
        </div>

        {/* FORMULARIO DE INGRESO EXTERNO / PERSONAL (NO INFLA EL NEGOCIO) */}
        {mostrarFormIngreso && (
          <form onSubmit={handleSubmitIngreso} className="bg-slate-950 border-2 border-emerald-500/50 rounded-2xl p-4 space-y-3 fade-in">
            <div className="flex justify-between items-center gap-2 border-b border-slate-800 pb-2">
              <div>
                <h4 className="text-xs font-black text-emerald-400 uppercase"><i className="fa-solid fa-hand-holding-heart mr-1.5"></i>Registrar Ingreso Externo / Personal (Fuera del Negocio)</h4>
                <p className="text-[11px] text-slate-400">Suma saldo real a tu billetera y queda registrado en ARCA / Extracto sin alterar ventas ni taller.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-emerald-300 uppercase block mb-1">¿Quién te dio la plata / Origen? *</label>
                <input type="text" required autoFocus placeholder="Ej: Mi hermana / Mamá / Venta bici" value={formIng.origen} onChange={e => setFormIng({ ...formIng, origen: e.target.value })} className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-white focus:outline-none" />
              </div>

              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Categoría</label>
                <select value={formIng.categoria} onChange={e => setFormIng({ ...formIng, categoria: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-bold">
                  {CATEGORIAS_INGRESO_PERSONAL.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Motivo / Detalle (Opc.)</label>
                <input type="text" placeholder="Ej: Regalo cumpleaños / Reintegro cena" value={formIng.detalle} onChange={e => setFormIng({ ...formIng, detalle: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>

              <div className="sm:col-span-5">
                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">Monto recibido *</label>
                <div className="flex">
                  <input type="number" step="any" min="0.01" required placeholder="Ej: 200000" value={formIng.monto} onChange={e => setFormIng({ ...formIng, monto: e.target.value })} className="w-full min-w-0 bg-slate-900 border border-emerald-500/50 rounded-l-xl px-3 py-2 text-emerald-300 font-mono font-black focus:outline-none" />
                  <select value={formIng.moneda} onChange={e => setFormIng({ ...formIng, moneda: e.target.value })} className="bg-slate-900 border border-emerald-500/50 border-l-0 rounded-r-xl px-2.5 py-2 text-white font-black">
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-5">
                <label className="text-[10px] font-bold text-cyan-400 uppercase block mb-1">¿A qué billetera ingresó? *</label>
                <select required value={formIng.walletId} onChange={e => setFormIng({ ...formIng, walletId: e.target.value })} className="w-full bg-slate-900 border border-cyan-500/50 rounded-xl px-3 py-2 text-white font-bold">
                  <option value="">-- Elegir billetera --</option>
                  {billeteras.map(w => (
                    <option key={w.id} value={w.id}>{esWalletSupervisadaARCA(w) ? '🏛️' : '💵'} {w.nombre} ({w.monto} {w.moneda})</option>
                  ))}
                </select>
              </div>

              <button type="submit" className="sm:col-span-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2 rounded-xl transition self-end h-[36px] shadow-md">
                Sumar $
              </button>
            </div>
          </form>
        )}

        {/* BARRA DE FILTROS + SELECTOR DE VISTA (EXTRACTO vs AGRUPADO) */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex gap-1 w-full sm:w-auto">
              <button type="button" onClick={() => setModoVista('extracto')} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-black transition ${modoVista === 'extracto' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                📜 Extracto ({movimientosFiltrados.length})
              </button>
              <button type="button" onClick={() => setModoVista('agrupado')} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-black transition ${modoVista === 'agrupado' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                📊 Por Origen / Destino
              </button>
            </div>

            <div className="flex gap-1 flex-wrap w-full sm:w-auto">
              {[
                { id: 'mes_actual', lbl: 'Este Mes' },
                { id: 'mes_anterior', lbl: 'Mes Ant.' },
                { id: 'ult_7', lbl: '7d' },
                { id: 'ult_30', lbl: '30d' },
                { id: 'historico', lbl: 'Todo' },
                { id: 'rango', lbl: '📅 Rango' }
              ].map(p => (
                <button key={p.id} type="button" onClick={() => setFiltroPeriodo(p.id)} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${filtroPeriodo === p.id ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                  {p.lbl}
                </button>
              ))}
            </div>
          </div>

          {filtroPeriodo === 'rango' && (
            <div className="grid grid-cols-2 gap-2 text-xs fade-in">
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Desde</label>
                <input type="date" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Hasta</label>
                <input type="date" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <div className="sm:col-span-5 relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-500 text-[11px]"></i>
              <input type="text" placeholder="Buscar por persona, concepto, billetera..." value={busqueda} onChange={e => setBusqueda(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-7 py-1.5 text-white focus:outline-none focus:border-cyan-500" />
              {busqueda && (
                <button type="button" onClick={() => setBusqueda('')} className="absolute right-2 top-1.5 text-slate-400 hover:text-white px-1"><i className="fa-solid fa-xmark"></i></button>
              )}
            </div>

            <select value={filtroBilletera} onChange={e => setFiltroBilletera(e.target.value)} className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold">
              <option value="todas">💳 Todas las billeteras</option>
              <option value="arca">🏛️ Solo ARCA (Bancos / MP)</option>
              <option value="no_arca">💵 Solo Efectivo / No sup.</option>
              {nombresBilleteras.map(n => <option key={n} value={n}>↳ {n}</option>)}
            </select>

            <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
              <option value="todas">Cat: Todas</option>
              {categoriasDisponibles.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
              <option value="todos">Tipo: Todos</option>
              <option value="entrada">🟢 Entradas</option>
              <option value="salida">🔴 Salidas</option>
              <option value="transferencia">🔵 Transfer.</option>
            </select>
          </div>
        </div>

        {/* MODO 1: EXTRACTO CRONOLÓGICO */}
        {modoVista === 'extracto' && (
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {movimientosFiltrados.length === 0 ? (
              <p className="text-center text-slate-500 py-8 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">
                No hay movimientos registrados con estos filtros.
              </p>
            ) : movimientosFiltrados.map(m => {
              const esEnt = m.tipoEfectivo === 'entrada';
              const esSal = m.tipoEfectivo === 'salida';
              const colorBorde = esEnt ? 'border-emerald-500/30' : esSal ? 'border-rose-500/25' : 'border-indigo-500/30';
              const icono = esEnt ? 'fa-arrow-down text-emerald-400 bg-emerald-950' : esSal ? 'fa-arrow-up text-rose-400 bg-rose-950' : 'fa-arrow-right-arrow-left text-indigo-400 bg-indigo-950';

              return (
                <div key={m.id} className={`bg-slate-950 border ${colorBorde} rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 text-xs hover:border-slate-700 transition`}>
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 mt-0.5 ${icono}`}>
                      <i className={`fa-solid ${icono.split(' ')[0]}`}></i>
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-white text-xs sm:text-sm truncate">{m.contraparte}</span>
                        <span className="bg-slate-900 border border-slate-700 text-slate-300 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase">{m.categoria}</span>
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-black border ${m.supervisadaARCA ? 'bg-blue-950/70 border-blue-500/40 text-blue-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
                          {m.supervisadaARCA ? '🏛️' : '💵'} {m.tipo === 'transferencia' ? `${m.walletNombre} → ${m.walletDestinoNombre}` : m.walletNombre}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                        <span className="font-mono text-slate-500 mr-1.5">{m.fecha}{m.hora ? ` ${m.hora}` : ''}</span>
                        {m.detalle && m.detalle !== m.contraparte && <span>• {m.detalle}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto border-t sm:border-t-0 border-slate-800/60 pt-2 sm:pt-0 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className={`font-mono font-black text-sm block ${esEnt ? 'text-emerald-400' : esSal ? 'text-rose-400' : 'text-indigo-300'}`}>
                        {esEnt ? '+' : esSal ? '-' : ''}{formatDinero(convertirParaMostrar(m.monto, m.moneda))}
                      </span>
                      {!modoPrivado && (
                        <span className="text-[10px] text-slate-500 font-mono">Orig: {parseFloat(m.monto).toLocaleString('es-AR')} {m.moneda}</span>
                      )}
                    </div>

                    {m.esIngresoPersonal && onEliminarIngresoExterno && (
                      <button type="button" onClick={() => onEliminarIngresoExterno(m)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-[10px]" title="Eliminar ingreso personal y descontar de la billetera">
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MODO 2: AGRUPADO POR ORIGEN (ENTRADAS) Y DESTINO (SALIDAS) CON CANTIDAD DE VECES */}
        {modoVista === 'agrupado' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 fade-in">
            {/* DE DÓNDE ENTRÓ */}
            <div className="bg-slate-950 border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <h4 className="text-xs font-black text-emerald-400 uppercase"><i className="fa-solid fa-arrow-down mr-1.5"></i>De dónde entró ({totales.cantEnt} veces)</h4>
                <span className="font-mono font-black text-emerald-400 text-xs">+{formatDinero(convertirParaMostrar(totales.entUSD, 'USD'))}</span>
              </div>
              {agrupadoEntradas.length === 0 ? (
                <p className="text-center text-slate-500 py-5 text-xs">Sin entradas en este filtro.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {agrupadoEntradas.map(g => {
                    const porc = totales.entUSD > 0 ? (g.totalUSD / totales.entUSD) * 100 : 0;
                    return (
                      <button key={g.nombre} type="button" onClick={() => { setBusqueda(g.nombre); setFiltroTipo('entrada'); setModoVista('extracto'); }} className="w-full text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl p-2.5 space-y-1.5 transition">
                        <div className="flex justify-between items-center gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-black text-white truncate">{g.nombre}</p>
                            <p className="text-[10px] text-slate-400">{g.veces} {g.veces === 1 ? 'vez' : 'veces'} • {g.categoria} • Últ: {g.ultimaFecha}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono font-black text-emerald-400 block">+{formatDinero(convertirParaMostrar(g.totalUSD, 'USD'))}</span>
                            {!modoPrivado && <span className="text-[9px] text-slate-500 font-mono">{porc.toFixed(1)}%</span>}
                          </div>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-emerald-500 h-full" style={{ width: modoPrivado ? '0%' : `${porc}%` }}></div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* A DÓNDE SALIÓ */}
            <div className="bg-slate-950 border border-rose-500/30 rounded-xl p-3.5 space-y-2.5">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <h4 className="text-xs font-black text-rose-400 uppercase"><i className="fa-solid fa-arrow-up mr-1.5"></i>A dónde salió ({totales.cantSal} veces)</h4>
                <span className="font-mono font-black text-rose-400 text-xs">-{formatDinero(convertirParaMostrar(totales.salUSD, 'USD'))}</span>
              </div>
              {agrupadoSalidas.length === 0 ? (
                <p className="text-center text-slate-500 py-5 text-xs">Sin salidas en este filtro.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {agrupadoSalidas.map(g => {
                    const porc = totales.salUSD > 0 ? (g.totalUSD / totales.salUSD) * 100 : 0;
                    return (
                      <button key={g.nombre} type="button" onClick={() => { setBusqueda(g.nombre); setFiltroTipo('salida'); setModoVista('extracto'); }} className="w-full text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl p-2.5 space-y-1.5 transition">
                        <div className="flex justify-between items-center gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-black text-white truncate">{g.nombre}</p>
                            <p className="text-[10px] text-slate-400">{g.veces} {g.veces === 1 ? 'vez' : 'veces'} • {g.categoria} • Últ: {g.ultimaFecha}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono font-black text-rose-400 block">-{formatDinero(convertirParaMostrar(g.totalUSD, 'USD'))}</span>
                            {!modoPrivado && <span className="text-[9px] text-slate-500 font-mono">{porc.toFixed(1)}%</span>}
                          </div>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-rose-500 h-full" style={{ width: modoPrivado ? '0%' : `${porc}%` }}></div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
