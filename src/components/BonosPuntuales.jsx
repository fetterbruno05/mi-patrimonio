import React, { useState, useMemo } from 'react';

export default function BonosPuntuales({
  bonos = [],
  nombrePeriodo = '',
  billeteras = [],
  cotizacionDolar = 1500,
  formatDinero,
  convertirParaMostrar,
  onRegistrarBono,
  onEditarBono,
  onEliminarBono
}) {
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({
    motivo: '',
    monto: '',
    moneda: 'USD',
    destino: 'cobrar',
    walletId: ''
  });
  const [editando, setEditando] = useState(null);

  const totalBonosUSD = useMemo(() => {
    const coti = parseFloat(cotizacionDolar) || 1500;
    return bonos.reduce((acc, b) => {
      const m = parseFloat(b.totalComision) || 0;
      return acc + (b.moneda === 'USD' ? m : m / coti);
    }, 0);
  }, [bonos, cotizacionDolar]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const ok = onRegistrarBono(form);
    if (ok) {
      setForm({ motivo: '', monto: '', moneda: form.moneda, destino: form.destino, walletId: form.walletId });
      setAbierto(false);
    }
  };

  const handleGuardarEdicion = (e) => {
    e.preventDefault();
    if (!editando) return;
    const ok = onEditarBono(editando.id, {
      motivo: editando.motivoBono,
      monto: editando.totalComision,
      moneda: editando.moneda
    });
    if (ok) setEditando(null);
  };

  return (
    <div className="bg-slate-900 border border-purple-500/35 rounded-2xl p-4 space-y-3 shadow-lg">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
            <i className="fa-solid fa-gift text-purple-400"></i> Bonos Puntuales / Extras — {nombrePeriodo}
          </h3>
          <p className="text-[11px] text-slate-400">
            {bonos.length === 0
              ? 'Registrá premios o extras en USD o ARS sin alterar el contador de equipos.'
              : <>{bonos.length} {bonos.length === 1 ? 'bono registrado' : 'bonos registrados'} • Total: <strong className="text-purple-300 font-mono">{formatDinero(convertirParaMostrar(totalBonosUSD, 'USD'))}</strong></>}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          className={`w-full sm:w-auto px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center justify-center gap-1.5 ${
            abierto
              ? 'bg-slate-800 text-slate-300 border-slate-700'
              : 'bg-purple-600 hover:bg-purple-500 text-white border-purple-400 shadow-md'
          }`}
        >
          <i className={`fa-solid ${abierto ? 'fa-chevron-up' : 'fa-plus'}`}></i>
          {abierto ? 'Ocultar' : 'Cargar Bono Puntual'}
        </button>
      </div>

      {abierto && (
        <form onSubmit={handleSubmit} className="bg-slate-950 border-2 border-purple-500/50 rounded-xl p-3.5 space-y-3 fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-7">
              <label className="text-[10px] font-bold text-purple-300 uppercase block mb-1">Motivo del Bono *</label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej: Bono récord semanal / Extra atención sábado / Premio"
                value={form.motivo}
                onChange={e => setForm({ ...form, motivo: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-white text-xs focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">Monto *</label>
              <div className="flex">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="Ej: 100 o 20000"
                  value={form.monto}
                  onChange={e => setForm({ ...form, monto: e.target.value })}
                  className="w-full min-w-0 bg-slate-900 border border-emerald-500/50 rounded-l-xl px-3 py-2 text-emerald-300 font-mono font-black text-xs focus:outline-none"
                />
                <select
                  value={form.moneda}
                  onChange={e => setForm({ ...form, moneda: e.target.value })}
                  className="bg-slate-900 border border-emerald-500/50 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-black"
                >
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase block">¿Dónde ingresa este bono?</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, destino: 'cobrar' })}
                className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition ${
                  form.destino === 'cobrar'
                    ? 'bg-purple-600 text-white border-purple-400'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                🤝 A Cuentas a Cobrar
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, destino: 'billetera' })}
                className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition ${
                  form.destino === 'billetera'
                    ? 'bg-emerald-600 text-white border-emerald-400'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                💳 Directo a mi Billetera
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, destino: 'solo_registro' })}
                className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition ${
                  form.destino === 'solo_registro'
                    ? 'bg-slate-700 text-white border-slate-500'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                📊 Solo Estadísticas
              </button>
            </div>

            {form.destino === 'billetera' && (
              <select
                required
                value={form.walletId}
                onChange={e => setForm({ ...form, walletId: e.target.value })}
                className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold fade-in"
              >
                <option value="">-- Elegí la billetera donde ingresó --</option>
                {billeteras.map(w => (
                  <option key={w.id} value={w.id}>💳 {w.nombre} ({w.monto} {w.moneda})</option>
                ))}
              </select>
            )}
          </div>

          <button type="submit" className="w-full bg-purple-600 hover:bg-purple-500 text-white font-black py-2 rounded-xl text-xs transition shadow-md">
            <i className="fa-solid fa-check mr-1.5"></i>Registrar Bono Puntual
          </button>
        </form>
      )}

      {bonos.length > 0 && (
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {bonos.map(b => (
            <div key={b.id} className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs">
              {editando && editando.id === b.id ? (
                <form onSubmit={handleGuardarEdicion} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center fade-in">
                  <input
                    type="text"
                    required
                    value={editando.motivoBono}
                    onChange={e => setEditando({ ...editando, motivoBono: e.target.value })}
                    className="sm:col-span-5 bg-slate-900 border border-purple-500 rounded-lg px-2.5 py-1.5 text-white text-xs"
                  />
                  <div className="sm:col-span-4 flex">
                    <input
                      type="number"
                      step="any"
                      required
                      value={editando.totalComision}
                      onChange={e => setEditando({ ...editando, totalComision: e.target.value })}
                      className="w-full min-w-0 bg-slate-900 border border-emerald-500/50 rounded-l-lg px-2.5 py-1.5 text-emerald-300 font-mono text-xs"
                    />
                    <select
                      value={editando.moneda}
                      onChange={e => setEditando({ ...editando, moneda: e.target.value })}
                      className="bg-slate-900 border border-emerald-500/50 border-l-0 rounded-r-lg px-2 text-white text-xs font-bold"
                    >
                      <option value="USD">USD</option>
                      <option value="ARS">ARS</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex gap-1 justify-end">
                    <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1.5 rounded-lg text-[11px]">Guardar</button>
                    <button type="button" onClick={() => setEditando(null)} className="bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-[11px]">X</button>
                  </div>
                </form>
              ) : (
                <div className="flex justify-between items-center gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">
                      <i className="fa-solid fa-gift text-purple-400 mr-1.5"></i>
                      {b.motivoBono || 'Bono puntual'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                      {b.fecha} • {b.destinoDetalle || 'Cuentas a Cobrar'} • Base: {parseFloat(b.totalComision).toLocaleString('es-AR')} {b.moneda}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-black text-purple-300 text-sm mr-1">
                      +{formatDinero(convertirParaMostrar(b.totalComision, b.moneda))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditando({ id: b.id, motivoBono: b.motivoBono || '', totalComision: String(b.totalComision || 0), moneda: b.moneda || 'USD' })}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-7 h-7 rounded-lg text-[10px]"
                      title="Editar bono (actualiza registro y estadísticas)"
                    >
                      <i className="fa-solid fa-pen"></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEliminarBono(b)}
                      className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-[10px]"
                      title="Eliminar bono"
                    >
                      <i className="fa-solid fa-trash"></i>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
