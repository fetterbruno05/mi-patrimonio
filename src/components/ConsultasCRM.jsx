import React, { useState, useEffect, useMemo } from 'react';

const hoyLocalISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const sumarDiasISO = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const finDeMesISO = () => {
  const d = new Date();
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return `${ult.getFullYear()}-${String(ult.getMonth() + 1).padStart(2, '0')}-${String(ult.getDate()).padStart(2, '0')}`;
};

const diffDiasDesdeHoy = (isoStr) => {
  if (!isoStr) return null;
  const [y, m, d] = String(isoStr).split('-').map(Number);
  if (!y || !m || !d) return null;
  const hoy = new Date();
  const hoyMid = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const targetMid = new Date(y, m - 1, d);
  return Math.round((targetMid - hoyMid) / (1000 * 60 * 60 * 24));
};

const diasDesdeTs = (ts) => {
  if (!ts || isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
};

const formatearFechaAR = (isoStr) => {
  if (!isoStr) return '';
  const [y, m, d] = String(isoStr).split('-');
  if (!y || !m || !d) return isoStr;
  return `${d}/${m}/${y.slice(2)}`;
};

const PESO_INTERES = { alto: 3, medio: 2, bajo: 1 };

const FORM_VACIO = {
  cliente: '',
  canal: 'Instagram',
  contacto: '',
  equipoBuscado: '',
  tipoOperacion: 'Contado',
  equipoEntrega: '',
  cotizacionPasada: '',
  interes: 'alto',
  motivo: '',
  fechaRecordatorio: ''
};

export default function ConsultasCRM({
  consultas = [],
  borrador = null,
  onLimpiarBorrador,
  onGuardarConsultas,
  onIrAVenta
}) {
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [origenBorrador, setOrigenBorrador] = useState('');
  const [form, setForm] = useState(FORM_VACIO);

  const [filtroEstado, setFiltroEstado] = useState('activas');
  const [filtroInteres, setFiltroInteres] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState('prioridad');
  const [copiadoId, setCopiadoId] = useState(null);

  useEffect(() => {
    if (!borrador) return;
    setEditandoId(null);
    setOrigenBorrador(borrador.origenImport || 'Cotizador');
    setForm({
      ...FORM_VACIO,
      equipoBuscado: borrador.equipoBuscado || '',
      tipoOperacion: borrador.tipoOperacion || 'Cuotas Posnet',
      equipoEntrega: borrador.equipoEntrega || '',
      cotizacionPasada: borrador.cotizacionPasada || '',
      interes: 'alto',
      fechaRecordatorio: sumarDiasISO(2)
    });
    setMostrarForm(true);
  }, [borrador]);

  const evaluarUrgencia = (c) => {
    if ((c.estado || 'activa') !== 'activa') {
      return { urgente: false, vencido: false, textoBadge: c.estado === 'vendida' ? 'Vendida' : 'Descartada', diasDiff: 999 };
    }
    if (c.fechaRecordatorio) {
      const diff = diffDiasDesdeHoy(c.fechaRecordatorio);
      if (diff !== null) {
        if (diff < 0) return { urgente: true, vencido: true, textoBadge: `Vencido hace ${Math.abs(diff)}d (${formatearFechaAR(c.fechaRecordatorio)})`, diasDiff: diff };
        if (diff === 0) return { urgente: true, vencido: false, textoBadge: 'Recordatorio HOY', diasDiff: 0 };
        return { urgente: false, vencido: false, textoBadge: `En ${diff}d (${formatearFechaAR(c.fechaRecordatorio)})`, diasDiff: diff };
      }
    }
    const diasSinCont = diasDesdeTs(c.ultimoContactoTs || c.fechaTimestamp || c.id);
    if (diasSinCont >= 2) {
      return { urgente: true, vencido: false, textoBadge: `Hace ${diasSinCont}d sin seguimiento`, diasDiff: -diasSinCont };
    }
    return { urgente: false, vencido: false, textoBadge: diasSinCont === 0 ? 'Consultó hoy' : 'Consultó ayer', diasDiff: 2 - diasSinCont };
  };

  const metricas = useMemo(() => {
    let activas = 0;
    let urgentes = 0;
    let calientes = 0;
    let vendidas = 0;

    consultas.forEach(c => {
      const est = c.estado || 'activa';
      if (est === 'activa') {
        activas += 1;
        if (c.interes === 'alto') calientes += 1;
        if (evaluarUrgencia(c).urgente) urgentes += 1;
      } else if (est === 'vendida') {
        vendidas += 1;
      }
    });
    return { activas, urgentes, calientes, vendidas };
  }, [consultas]);

  const consultasFiltradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    const lista = consultas
      .map(c => ({ ...c, _urg: evaluarUrgencia(c) }))
      .filter(c => {
        const est = c.estado || 'activa';
        if (filtroEstado === 'activas' && est !== 'activa') return false;
        if (filtroEstado === 'urgentes' && (est !== 'activa' || !c._urg.urgente)) return false;
        if (filtroEstado === 'vendidas' && est !== 'vendida') return false;
        if (filtroEstado === 'descartadas' && est !== 'descartada') return false;

        if (filtroInteres !== 'todos' && (c.interes || 'medio') !== filtroInteres) return false;

        if (q) {
          const texto = [c.cliente, c.contacto, c.equipoBuscado, c.equipoEntrega, c.cotizacionPasada, c.motivo, c.canal, c.tipoOperacion]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!texto.includes(q)) return false;
        }
        return true;
      });

    return lista.sort((a, b) => {
      if (orden === 'interes') {
        const dInt = (PESO_INTERES[b.interes] || 2) - (PESO_INTERES[a.interes] || 2);
        if (dInt !== 0) return dInt;
        return (b.fechaTimestamp || b.id) - (a.fechaTimestamp || a.id);
      }
      if (orden === 'fecha_rec') {
        return a._urg.diasDiff - b._urg.diasDiff;
      }
      if (orden === 'recientes') {
        return (b.fechaTimestamp || b.id) - (a.fechaTimestamp || a.id);
      }
      // Prioridad por defecto: Urgentes primero, luego mayor interés, luego más cercano
      if (a._urg.urgente !== b._urg.urgente) return a._urg.urgente ? -1 : 1;
      const dInt = (PESO_INTERES[b.interes] || 2) - (PESO_INTERES[a.interes] || 2);
      if (dInt !== 0) return dInt;
      return a._urg.diasDiff - b._urg.diasDiff;
    });
  }, [consultas, filtroEstado, filtroInteres, busqueda, orden]);

  const abrirFormNuevo = () => {
    setEditandoId(null);
    setOrigenBorrador('');
    setForm({ ...FORM_VACIO, fechaRecordatorio: sumarDiasISO(2) });
    setMostrarForm(true);
    if (onLimpiarBorrador) onLimpiarBorrador();
  };

  const abrirEdicion = (item) => {
    setEditandoId(item.id);
    setOrigenBorrador('');
    setForm({
      cliente: item.cliente || '',
      canal: item.canal || 'Instagram',
      contacto: item.contacto || '',
      equipoBuscado: item.equipoBuscado || '',
      tipoOperacion: item.tipoOperacion || 'Contado',
      equipoEntrega: item.equipoEntrega || '',
      cotizacionPasada: item.cotizacionPasada || '',
      interes: item.interes || 'medio',
      motivo: item.motivo || '',
      fechaRecordatorio: item.fechaRecordatorio || ''
    });
    setMostrarForm(true);
  };

  const cancelarForm = () => {
    setMostrarForm(false);
    setEditandoId(null);
    setOrigenBorrador('');
    setForm(FORM_VACIO);
    if (onLimpiarBorrador) onLimpiarBorrador();
  };

  const guardarConsulta = (e) => {
    e.preventDefault();
    if (!form.cliente.trim()) return alert('Ingresá el nombre o @usuario del interesado.');
    if (!form.equipoBuscado.trim()) return alert('Ingresá el equipo por el que consultó.');

    const ahoraTs = Date.now();
    const fechaHoy = new Date().toLocaleDateString('es-AR');

    if (editandoId) {
      const nuevaLista = consultas.map(c => c.id === editandoId ? {
        ...c,
        cliente: form.cliente.trim(),
        canal: form.canal,
        contacto: form.contacto.trim(),
        equipoBuscado: form.equipoBuscado.trim(),
        tipoOperacion: form.tipoOperacion,
        equipoEntrega: form.equipoEntrega.trim(),
        cotizacionPasada: form.cotizacionPasada.trim(),
        interes: form.interes,
        motivo: form.motivo.trim(),
        fechaRecordatorio: form.fechaRecordatorio || ''
      } : c);
      onGuardarConsultas(nuevaLista, 'Editó Consulta CRM', `Actualizó consulta de ${form.cliente.trim()} (${form.equipoBuscado.trim()}).`);
    } else {
      const nuevoItem = {
        id: ahoraTs,
        fechaTimestamp: ahoraTs,
        ultimoContactoTs: ahoraTs,
        fecha: fechaHoy,
        estado: 'activa',
        cliente: form.cliente.trim(),
        canal: form.canal,
        contacto: form.contacto.trim(),
        equipoBuscado: form.equipoBuscado.trim(),
        tipoOperacion: form.tipoOperacion,
        equipoEntrega: form.equipoEntrega.trim(),
        cotizacionPasada: form.cotizacionPasada.trim(),
        interes: form.interes,
        motivo: form.motivo.trim(),
        fechaRecordatorio: form.fechaRecordatorio || ''
      };
      onGuardarConsultas([nuevoItem, ...consultas], 'Guardó Consulta CRM', `Agregó a ${nuevoItem.cliente} buscando ${nuevoItem.equipoBuscado} (Interés: ${nuevoItem.interes}).`);
    }

    cancelarForm();
  };

  const copiarMensajeSeguimiento = (item) => {
    const rawNombre = (item.cliente || '').trim();
    const esHandle = rawNombre.startsWith('@');
    const primerNombre = !esHandle && rawNombre ? rawNombre.split(' ')[0] : '';
    const saludo = primerNombre ? `Hola ${primerNombre}, ¿cómo andás?` : 'Hola, ¿cómo andás?';
    const eq = item.equipoBuscado;

    let texto = '';
    if (item.tipoOperacion === 'Pedido especial') {
      texto = `${saludo} Me acordé que estabas buscando *${eq}*. ¿Seguís en búsqueda o ya pudiste resolver? Si querés te confirmo disponibilidad y precio actualizado.`;
    } else if (item.equipoEntrega) {
      texto = `${saludo} Te escribo cortito por el *${eq}* que estuvimos viendo entregando tu ${item.equipoEntrega}. ¿Lo pudiste pensar o querés que veamos alguna otra opción sin compromiso?`;
    } else if (item.tipoOperacion === 'Cuotas Posnet') {
      texto = `${saludo} Te escribo por el *${eq}* que me habías consultado en cuotas. Avisame si seguís interesado o si querés que actualicemos algún plan, sin compromiso.`;
    } else {
      texto = `${saludo} Te escribo cortito por el *${eq}* que me habías consultado. ¿Seguís en búsqueda o querés que veamos alguna alternativa?`;
    }

    navigator.clipboard.writeText(texto);
    setCopiadoId(`msg_${item.id}`);
    setTimeout(() => setCopiadoId(prev => (prev === `msg_${item.id}` ? null : prev)), 2500);
  };

  const posponerRecordatorio = (item, dias = 3) => {
    const nuevaFecha = sumarDiasISO(dias);
    const nuevaLista = consultas.map(c => c.id === item.id ? {
      ...c,
      fechaRecordatorio: nuevaFecha,
      ultimoContactoTs: Date.now()
    } : c);
    onGuardarConsultas(nuevaLista, 'Pospuso Seguimiento CRM', `Pospuso seguimiento de ${item.cliente} para el ${formatearFechaAR(nuevaFecha)}.`);
  };

  const cambiarEstadoConsulta = (item, nuevoEstado) => {
    const nuevaLista = consultas.map(c => c.id === item.id ? {
      ...c,
      estado: nuevoEstado,
      fechaCierre: nuevoEstado === 'activa' ? null : new Date().toLocaleDateString('es-AR')
    } : c);
    const etq = nuevoEstado === 'vendida' ? 'Cerró Venta desde CRM' : nuevoEstado === 'descartada' ? 'Descartó Consulta CRM' : 'Reactivó Consulta CRM';
    onGuardarConsultas(nuevaLista, etq, `${item.cliente} — ${item.equipoBuscado}.`);

    if (nuevoEstado === 'vendida' && onIrAVenta) {
      if (window.confirm(`🎉 ¡Genial! "${item.cliente}" quedó marcada como VENDIDA.\n\n¿Querés ir directo a "Ventas de Equipos" para registrar la venta del ${item.equipoBuscado}?`)) {
        onIrAVenta(item.equipoBuscado);
      }
    }
  };

  const eliminarConsulta = (item) => {
    if (!window.confirm(`¿Eliminar definitivamente la consulta de "${item.cliente}" (${item.equipoBuscado})?`)) return;
    const nuevaLista = consultas.filter(c => c.id !== item.id);
    onGuardarConsultas(nuevaLista, 'Eliminó Consulta CRM', `Borró el registro de ${item.cliente} (${item.equipoBuscado}).`);
  };

  const badgeInteres = (nivel) => {
    if (nivel === 'alto') return 'bg-rose-950/80 border-rose-500/60 text-rose-300';
    if (nivel === 'bajo') return 'bg-slate-900 border-slate-700 text-slate-400';
    return 'bg-amber-950/70 border-amber-500/50 text-amber-300';
  };

  const textoInteres = (nivel) => {
    if (nivel === 'alto') return '🔥 Alto';
    if (nivel === 'bajo') return '❄️ Bajo';
    return '⚡ Medio';
  };

  const iconoCanal = (canal) => {
    if (canal === 'Instagram') return 'fa-brands fa-instagram text-pink-400';
    if (canal === 'WhatsApp') return 'fa-brands fa-whatsapp text-emerald-400';
    if (canal === 'Local / Presencial') return 'fa-solid fa-store text-cyan-400';
    return 'fa-solid fa-comment text-slate-400';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 fade-in">
      {/* TARJETAS RESUMEN CLICABLES */}
      <div className="grid grid-cols-3 gap-3">
        <button type="button" onClick={() => setFiltroEstado('urgentes')} className={`rounded-2xl p-3.5 sm:p-4 border text-center transition shadow-lg ${filtroEstado === 'urgentes' ? 'bg-rose-950/60 border-rose-500 ring-1 ring-rose-500/40' : 'bg-slate-900 border-rose-500/30 hover:border-rose-500/60'}`}>
          <p className="text-[9px] sm:text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-bell mr-1"></i>Para Contactar Hoy</p>
          <h2 className="text-xl sm:text-2xl font-black text-rose-400">{metricas.urgentes}</h2>
          <p className="text-[9px] text-slate-400 mt-0.5">Recordatorios / +2d</p>
        </button>

        <button type="button" onClick={() => setFiltroEstado('activas')} className={`rounded-2xl p-3.5 sm:p-4 border text-center transition shadow-lg ${filtroEstado === 'activas' ? 'bg-purple-950/60 border-purple-500 ring-1 ring-purple-500/40' : 'bg-slate-900 border-purple-500/30 hover:border-purple-500/60'}`}>
          <p className="text-[9px] sm:text-[10px] font-bold text-purple-300 uppercase tracking-wider mb-1"><i className="fa-solid fa-fire mr-1"></i>Activas ({metricas.calientes} 🔥)</p>
          <h2 className="text-xl sm:text-2xl font-black text-white">{metricas.activas}</h2>
          <p className="text-[9px] text-slate-400 mt-0.5">En seguimiento</p>
        </button>

        <button type="button" onClick={() => setFiltroEstado('vendidas')} className={`rounded-2xl p-3.5 sm:p-4 border text-center transition shadow-lg ${filtroEstado === 'vendidas' ? 'bg-emerald-950/60 border-emerald-500 ring-1 ring-emerald-500/40' : 'bg-slate-900 border-emerald-500/30 hover:border-emerald-500/60'}`}>
          <p className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-circle-check mr-1"></i>Ventas Cerradas</p>
          <h2 className="text-xl sm:text-2xl font-black text-emerald-400">{metricas.vendidas}</h2>
          <p className="text-[9px] text-slate-400 mt-0.5">Recuperadas por CRM</p>
        </button>
      </div>

      {/* BARRA SUPERIOR + BOTÓN NUEVA CONSULTA */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <i className="fa-solid fa-users-viewfinder text-purple-400"></i> Seguimiento de Consultas Calientes (Mini-CRM)
            </h3>
            <p className="text-[11px] text-slate-400">Guardá interesados desde Cuotas/Plan Canje o cargá consultas individuales para no perder ventas.</p>
          </div>
          <button type="button" onClick={mostrarForm ? cancelarForm : abrirFormNuevo} className={`w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md ${mostrarForm ? 'bg-slate-800 text-slate-300 hover:text-white' : 'bg-purple-600 hover:bg-purple-500 text-white'}`}>
            <i className={`fa-solid ${mostrarForm ? 'fa-xmark' : 'fa-plus'}`}></i>
            {mostrarForm ? 'Cerrar Formulario' : 'Nueva Consulta / Pedido'}
          </button>
        </div>

        {/* FORMULARIO CREAR / EDITAR CONSULTA */}
        {mostrarForm && (
          <form onSubmit={guardarConsulta} className="bg-slate-950 border-2 border-purple-500/50 rounded-2xl p-4 space-y-3.5 fade-in">
            {origenBorrador && (
              <div className="bg-purple-950/60 border border-purple-500/50 rounded-xl px-3 py-2 text-xs text-purple-200 flex items-center justify-between gap-2">
                <span><i className="fa-solid fa-wand-magic-sparkles text-purple-400 mr-1.5"></i>Cotización traída desde <strong>{origenBorrador}</strong>. Sumá el nombre/@IG y guardala.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="text-[10px] font-bold text-purple-300 uppercase block mb-1">Nombre o Usuario de IG *</label>
                <input type="text" required autoFocus placeholder="Ej: @martingomez o Lucas (amigo Nico)" value={form.cliente} onChange={e => setForm({ ...form, cliente: e.target.value })} className="w-full bg-slate-900 border border-purple-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-purple-400" />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Canal</label>
                <select value={form.canal} onChange={e => setForm({ ...form, canal: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs font-bold">
                  <option value="Instagram">Instagram</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Local / Presencial">Local / Presencial</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Teléfono / Dato contacto (Opc.)</label>
                <input type="text" placeholder="Ej: 3415551234" value={form.contacto} onChange={e => setForm({ ...form, contacto: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="text-[10px] font-bold text-cyan-400 uppercase block mb-1">Equipo que busca *</label>
                <input type="text" required placeholder="Ej: iPhone 15 Pro 256GB Titanio" value={form.equipoBuscado} onChange={e => setForm({ ...form, equipoBuscado: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Modalidad</label>
                <select value={form.tipoOperacion} onChange={e => setForm({ ...form, tipoOperacion: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs font-bold">
                  <option value="Contado">Contado</option>
                  <option value="Plan Canje">Plan Canje</option>
                  <option value="Cuotas Posnet">Cuotas Posnet</option>
                  <option value="Canje + Cuotas">Canje + Cuotas</option>
                  <option value="Pedido especial">Pedido especial</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Entrega como parte de pago (Opc.)</label>
                <input type="text" placeholder="Ej: iPhone 13 128GB (toma $350)" value={form.equipoEntrega} onChange={e => setForm({ ...form, equipoEntrega: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">Precio / Diferencia / Cuotas pasadas</label>
                <input type="text" placeholder="Ej: Dif. U$D 480 / 6 cuotas de $165.000" value={form.cotizacionPasada} onChange={e => setForm({ ...form, cotizacionPasada: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-emerald-300 font-mono text-xs" />
              </div>
              <div className="sm:col-span-6">
                <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">Motivo / Qué te dijo (Opc.)</label>
                <input type="text" placeholder="Ej: Cobra el 5 / Consulta con la pareja / Quiere color blanco" value={form.motivo} onChange={e => setForm({ ...form, motivo: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
              </div>
            </div>

            {/* NIVEL DE INTERÉS + RECORDATORIO */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 items-end">
              <div className="sm:col-span-5 space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase block">Nivel de Interés</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'alto', lbl: '🔥 Alto', act: 'bg-rose-600 text-white border-rose-400 shadow' },
                    { id: 'medio', lbl: '⚡ Medio', act: 'bg-amber-600 text-white border-amber-400 shadow' },
                    { id: 'bajo', lbl: '❄️ Bajo', act: 'bg-slate-700 text-white border-slate-500 shadow' }
                  ].map(n => (
                    <button key={n.id} type="button" onClick={() => setForm({ ...form, interes: n.id })} className={`py-2 rounded-xl text-xs font-black border transition ${form.interes === n.id ? n.act : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}`}>
                      {n.lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-7 space-y-1.5">
                <div className="flex justify-between items-center gap-2 flex-wrap">
                  <label className="text-[10px] font-bold text-purple-300 uppercase">Fecha de Recordatorio (Opc.)</label>
                  <div className="flex gap-1 flex-wrap">
                    <button type="button" onClick={() => setForm({ ...form, fechaRecordatorio: sumarDiasISO(2) })} className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">+2d</button>
                    <button type="button" onClick={() => setForm({ ...form, fechaRecordatorio: sumarDiasISO(3) })} className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">+3d</button>
                    <button type="button" onClick={() => setForm({ ...form, fechaRecordatorio: sumarDiasISO(7) })} className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">+7d</button>
                    <button type="button" onClick={() => setForm({ ...form, fechaRecordatorio: finDeMesISO() })} className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">Fin de mes</button>
                    {form.fechaRecordatorio && (
                      <button type="button" onClick={() => setForm({ ...form, fechaRecordatorio: '' })} className="text-rose-400 hover:underline px-1 text-[10px] font-bold">Quitar</button>
                    )}
                  </div>
                </div>
                <input type="date" value={form.fechaRecordatorio} onChange={e => setForm({ ...form, fechaRecordatorio: e.target.value })} className="w-full bg-slate-900 border border-purple-500/40 rounded-xl px-3 py-1.5 text-white font-mono text-xs" />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="submit" className="flex-1 bg-purple-600 hover:bg-purple-500 text-white font-black py-2.5 rounded-xl transition text-xs shadow-md">
                <i className="fa-solid fa-floppy-disk mr-1.5"></i>{editandoId ? 'Guardar Cambios' : 'Guardar Consulta'}
              </button>
              <button type="button" onClick={cancelarForm} className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
            </div>
          </form>
        )}

        {/* FILTROS Y ORDENAMIENTO */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-500 text-xs"></i>
              <input type="text" placeholder="Buscar por nombre, @IG, modelo, canje o motivo..." value={busqueda} onChange={e => setBusqueda(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-white text-xs focus:outline-none focus:border-purple-500" />
            </div>
            <select value={orden} onChange={e => setOrden(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs font-bold focus:outline-none">
              <option value="prioridad">Orden: Prioridad (Urgentes + Interés)</option>
              <option value="interes">Orden: Mayor interés primero</option>
              <option value="fecha_rec">Orden: Recordatorio más próximo</option>
              <option value="recientes">Orden: Más recientes primero</option>
            </select>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex gap-1 flex-wrap">
              {[
                { id: 'activas', lbl: 'Activas' },
                { id: 'urgentes', lbl: `🔔 Hoy / Vencidas (${metricas.urgentes})` },
                { id: 'vendidas', lbl: '✅ Vendidas' },
                { id: 'descartadas', lbl: '❌ Descartadas' }
              ].map(t => (
                <button key={t.id} type="button" onClick={() => setFiltroEstado(t.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${filtroEstado === t.id ? 'bg-purple-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                  {t.lbl}
                </button>
              ))}
            </div>

            <div className="flex gap-1 items-center">
              <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">Interés:</span>
              {[
                { id: 'todos', lbl: 'Todos' },
                { id: 'alto', lbl: '🔥 Alto' },
                { id: 'medio', lbl: '⚡ Medio' },
                { id: 'bajo', lbl: '❄️ Bajo' }
              ].map(n => (
                <button key={n.id} type="button" onClick={() => setFiltroInteres(n.id)} className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${filtroInteres === n.id ? 'bg-slate-700 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                  {n.lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* LISTADO DE CONSULTAS */}
        <div className="space-y-2.5">
          {consultasFiltradas.length === 0 ? (
            <p className="text-center text-slate-500 py-8 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">
              {filtroEstado === 'urgentes'
                ? '¡Al día! No tenés consultas pendientes de seguimiento hoy.'
                : 'No hay consultas en esta vista.'}
            </p>
          ) : consultasFiltradas.map(item => {
            const est = item.estado || 'activa';
            const urg = item._urg;
            const bordeCard = est === 'vendida'
              ? 'border-emerald-500/40'
              : est === 'descartada'
                ? 'border-slate-800 opacity-70'
                : urg.vencido
                  ? 'border-rose-500/70 bg-rose-950/15'
                  : urg.urgente
                    ? 'border-amber-500/60 bg-amber-950/10'
                    : 'border-slate-800';

            return (
              <div key={item.id} className={`bg-slate-950 border rounded-xl p-3.5 sm:p-4 space-y-2.5 transition hover:border-slate-700 ${bordeCard}`}>
                <div className="flex flex-col sm:flex-row justify-between items-start gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${badgeInteres(item.interes)}`}>
                        {textoInteres(item.interes)}
                      </span>
                      <h4 className="font-black text-white text-sm sm:text-base flex items-center gap-1.5">
                        <i className={`${iconoCanal(item.canal)} text-xs`}></i>
                        <span>{item.cliente}</span>
                      </h4>
                      {item.contacto && (
                        <button type="button" onClick={() => { navigator.clipboard.writeText(item.contacto); setCopiadoId(`tel_${item.id}`); setTimeout(() => setCopiadoId(prev => prev === `tel_${item.id}` ? null : prev), 2000); }} className="text-[10px] font-mono text-slate-400 hover:text-white bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded transition" title="Copiar contacto">
                          {copiadoId === `tel_${item.id}` ? '✓ Copiado' : item.contacto}
                        </button>
                      )}
                      <span className="bg-slate-900 border border-slate-700 text-slate-300 px-2 py-0.5 rounded text-[10px] font-bold">
                        {item.tipoOperacion || 'Contado'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm font-bold text-cyan-300">
                      <i className="fa-solid fa-mobile-screen-button mr-1.5 text-cyan-500"></i>
                      Busca: <span className="text-white">{item.equipoBuscado}</span>
                    </p>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      {item.equipoEntrega && (
                        <span className="text-purple-300"><i className="fa-solid fa-arrows-rotate mr-1"></i>Entrega: <strong>{item.equipoEntrega}</strong></span>
                      )}
                      {item.cotizacionPasada && (
                        <span className="text-emerald-400 font-mono font-bold"><i className="fa-solid fa-tag mr-1"></i>{item.cotizacionPasada}</span>
                      )}
                    </div>

                    {item.motivo && (
                      <p className="text-xs text-amber-200 bg-amber-950/30 border border-amber-500/30 rounded-lg px-2.5 py-1.5 mt-1">
                        <i className="fa-solid fa-note-sticky text-amber-400 mr-1.5"></i>
                        <strong>Nota / Motivo:</strong> {item.motivo}
                      </p>
                    )}
                  </div>

                  {/* DERECHA: ESTADO DEL RECORDATORIO Y FECHA */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1.5 shrink-0">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${est === 'vendida' ? 'bg-emerald-950 text-emerald-300 border-emerald-500/50' : est === 'descartada' ? 'bg-slate-900 text-slate-500 border-slate-800' : urg.vencido ? 'bg-rose-950 text-rose-300 border-rose-500/60 animate-pulse' : urg.urgente ? 'bg-amber-950 text-amber-300 border-amber-500/60' : 'bg-slate-900 text-slate-300 border-slate-700'}`}>
                      <i className={`fa-solid ${urg.urgente ? 'fa-bell' : 'fa-calendar'} mr-1`}></i>
                      {urg.textoBadge}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">Consultó: {item.fecha || '-'}</span>
                  </div>
                </div>

                {/* BOTONERA DE ACCIONES */}
                <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-800/70">
                  <div className="flex flex-wrap gap-1.5">
                    {est === 'activa' && (
                      <>
                        <button type="button" onClick={() => copiarMensajeSeguimiento(item)} className={`px-2.5 py-1.5 rounded-lg text-xs font-black border transition flex items-center gap-1.5 ${copiadoId === `msg_${item.id}` ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-purple-950/70 hover:bg-purple-600 text-purple-200 hover:text-white border-purple-500/50'}`}>
                          <i className={`fa-solid ${copiadoId === `msg_${item.id}` ? 'fa-check' : 'fa-paper-plane'}`}></i>
                          {copiadoId === `msg_${item.id}` ? '¡Mensaje Copiado!' : 'Copiar seguimiento'}
                        </button>
                        <button type="button" onClick={() => posponerRecordatorio(item, 3)} className="bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 px-2.5 py-1.5 rounded-lg text-xs font-bold transition" title="Ya le escribí: volver a recordar en 3 días">
                          <i className="fa-solid fa-clock-rotate-left mr-1"></i>+3d
                        </button>
                        <button type="button" onClick={() => cambiarEstadoConsulta(item, 'vendida')} className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-black transition shadow-sm">
                          <i className="fa-solid fa-check mr-1"></i>Vendí
                        </button>
                      </>
                    )}
                    {est !== 'activa' && (
                      <button type="button" onClick={() => cambiarEstadoConsulta(item, 'activa')} className="bg-slate-800 hover:bg-purple-600 text-slate-200 hover:text-white px-2.5 py-1.5 rounded-lg text-xs font-bold transition">
                        <i className="fa-solid fa-rotate-left mr-1"></i>Reactivar
                      </button>
                    )}
                  </div>

                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => abrirEdicion(item)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg text-xs transition" title="Editar consulta">
                      <i className="fa-solid fa-pen"></i>
                    </button>
                    {est === 'activa' && (
                      <button type="button" onClick={() => cambiarEstadoConsulta(item, 'descartada')} className="bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 px-2.5 py-1.5 rounded-lg text-xs transition" title="Descartar (no compró)">
                        <i className="fa-solid fa-ban"></i>
                      </button>
                    )}
                    <button type="button" onClick={() => eliminarConsulta(item)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 px-2.5 py-1.5 rounded-lg text-xs transition" title="Eliminar">
                      <i className="fa-solid fa-trash"></i>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
