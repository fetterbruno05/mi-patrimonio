import React, { useState, useEffect, useMemo, Component, useRef } from 'react';
import { supaClient } from './lib/supabase.js';
import { descargarPDFRecepcion as generarPDFRecepcion, descargarPDFGarantia as generarPDFGarantia, descargarPDFLiquidacion as generarPDFLiquidacion, descargarPDFCierreMensual as generarPDFCierreMensual } from './utils/pdf.js';
import { exportarVentasCSV, exportarGastosCSV, exportarHistorialTallerCSV, exportarResumenContableCSV } from './utils/csv.js';
import ConsultasCRM from './components/ConsultasCRM.jsx';
import ArmadorListas from './components/ArmadorListas.jsx';
import BonosPuntuales from './components/BonosPuntuales.jsx';
import MovimientosCaja from './components/MovimientosCaja.jsx';

    class ErrorBoundary extends Component {
      constructor(props) { super(props); this.state = { hasError: false, errorInfo: null }; }
      static getDerivedStateFromError(error) { return { hasError: true, errorInfo: error.message }; }
      render() {
        if (this.state.hasError) {
          return (
            <div className="flex altura-dinamica items-center justify-center p-4">
              <div className="bg-rose-950 border border-rose-500 p-5 rounded-xl text-center max-w-sm w-full">
                <h1 className="text-white font-bold mb-2">Error Visual</h1>
                <p className="text-rose-300 text-xs mb-4">{this.state.errorInfo}</p>
                <button onClick={() => window.location.reload()} className="bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-lg font-bold w-full">Recargar App</button>
              </div>
            </div>
          );
        }
        return this.props.children;
      }
    }

    const DB_TEMPLATE = { 
        cotizacionDolar: 1500, fechaUltimaCotizacion: '',
        activos: [], gastosFijos: [], gastosPuntuales: [], 
        deudas: [], deudasPagadas: [], deudasCobrar: [], 
        historialPatrimonio: [],
        configComercial: null,
        registroIngresos: [],
        movimientosCaja: [],
        consultas: [],
        catalogoEquipos: null,
        stock: [], ventas: [], taller: [], reparacionesFin: [], rmaProveedores: [],
        historiaConceptos: [], historiaStock: [], historiaGremios: ['iConnecture'], 
        historiaMetodosPago: ['Efectivo', 'Transferencia'], historiaProveedores: ['Proveedor Principal'],
        actividad: [] 
    };

    const COLORES_GRAFICO = ['bg-rose-500', 'bg-blue-500', 'bg-amber-500', 'bg-emerald-500', 'bg-purple-500', 'bg-cyan-500', 'bg-pink-500', 'bg-indigo-500'];
    const ITEMS_CHECKLIST_TALLER = ['Face ID', 'True Tone', 'Cámaras', 'Micrófono / Audio', 'Carga', 'Señal', 'Táctil'];

    const TITULOS_VISTAS = {
      patrimonio: 'Patrimonio Real',
        movimientos: 'Movimientos de Caja',
      gastos: 'Gastos y Análisis',
      ventas: 'Ventas de Equipos',
      taller: 'Taller Activo',
      reparacionesFin: 'Historial de Taller',
      garantias: 'Garantías y RMA',
      cobrar: 'Cuentas a Cobrar',
      deudas: 'Deudas a Otros',
      stock: 'Stock Repuestos',
      estadisticas: 'Estadísticas',
      cuotas: 'Cotizador Comercial',
      consultas: 'Consultas (CRM)',  
      actividad: 'Auditoría (Logs)'
    };

    function App() {
      const [authChecking, setAuthChecking] = useState(true);
      const [isLoaded, setIsLoaded] = useState(false);
      const [sesion, setSesion] = useState(null);
      const [emailInput, setEmailInput] = useState('');
      const [passInput, setPassInput] = useState('');
      const [cargandoLogin, setCargandoLogin] = useState(false);
      const [errorLogin, setErrorLogin] = useState('');
      const [db, setDb] = useState(DB_TEMPLATE);
      const [vista, setVista] = useState('patrimonio'); 
      const [menuAbierto, setMenuAbierto] = useState(false);
      const [estadoSync, setEstadoSync] = useState('conectado');
      const versionLocalRef = useRef(0);
      const guardandoLocalRef = useRef(false);

      const [bloqueoCotizacion, setBloqueoCotizacion] = useState(false);
      const [cotizacionDiariaInput, setCotizacionDiariaInput] = useState('');
      const [bloqueoBackup, setBloqueoBackup] = useState(false);
      const [monedaVisual, setMonedaVisual] = useState('USD'); 
      const [modoPrivado, setModoPrivado] = useState(false); 

      const [nuevoActivo, setNuevoActivo] = useState({ nombre: '', monto: '', moneda: 'USD', tipo: 'billetera', tna: '', supervisadaARCA: true, origenCompra: 'propio', walletPagoId: '' });
      const [abrirIngresoExterno, setAbrirIngresoExterno] = useState(false);
      const [revisionTnaCola, setRevisionTnaCola] = useState([]);
      const [revisionTnaForm, setRevisionTnaForm] = useState({ cambio: false, nuevaTna: '', saldoReal: '' });
      const [nuevaTransferencia, setNuevaTransferencia] = useState({ origenId: '', destinoId: '', monto: '', moneda: 'ARS' });
      const [nuevoGastoPuntual, setNuevoGastoPuntual] = useState({ concepto: '', detalle: '', ambito: 'personal', monto: '', moneda: 'ARS', walletId: '' });
      const [categoriaGastoAbierta, setCategoriaGastoAbierta] = useState(null);
      const [filtroGraficoGastos, setFiltroGraficoGastos] = useState('todos');
      const [filtroMesGastos, setFiltroMesGastos] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      });
      const [filtroAmbitoGastos, setFiltroAmbitoGastos] = useState('todos');
      const [mostrarInputConceptoLibre, setMostrarInputConceptoLibre] = useState(false);
      const [nuevoGastoFijo, setNuevoGastoFijo] = useState({ concepto: '', ambito: 'personal', monto: '', moneda: 'ARS', tipo: 'fijo', cuotasTotales: '3', diaVencimiento: '1' });
      const [proyeccionConfig, setProyeccionConfig] = useState({ meses: '12', modoAhorro: 'real', ahorroManualUSD: '600' });
      const [mostrarCargaHistPat, setMostrarCargaHistPat] = useState(false);
      const [nuevoPuntoPat, setNuevoPuntoPat] = useState({ mes: '', patrimonioUSD: '' });
      const [nuevaDeuda, setNuevaDeuda] = useState({ acreedor: '', motivo: '', monto: '', moneda: 'USD' });
      const [nuevaDeudaCobrar, setNuevaDeudaCobrar] = useState({ deudor: '', motivo: '', monto: '', moneda: 'USD', walletId: '' }); 
      
      const [nuevoStock, setNuevoStock] = useState({ concepto: '', cantidad: '1', monto: '', moneda: 'USD', proveedor: '', modalidadPago: 'billetera', walletId: '', dolarProveedor: '', recargoPorc: '' });
      const [mostrarInputStockLibre, setMostrarInputStockLibre] = useState(false);
      const [mostrarInputProveedorLibre, setMostrarInputProveedorLibre] = useState(false);
      const [filtroStock, setFiltroStock] = useState({ busqueda: '', soloCritico: false, orden: 'modelo_az' });
      const [desgloseStockKey, setDesgloseStockKey] = useState(null);
      const [tabCotizador, setTabCotizador] = useState('cuotas');
      const [planCanje, setPlanCanje] = useState({
        equipoEntrega: '',
        valorToma: '',
        monedaToma: 'USD',
        textoLista: '',
        incluirPesos: true,
        incluirCuotas: false,
        incluirAvisoCoti: true,
        canalMensaje: 'whatsapp',
        copiadoTodo: false,
        copiadoParteIdx: null
      });
      const [buscadorGlobalAbierto, setBuscadorGlobalAbierto] = useState(false);
      const [busquedaGlobal, setBusquedaGlobal] = useState('');
      const [clienteFicha, setClienteFicha] = useState(null);
      const [borradorConsulta, setBorradorConsulta] = useState(null);  
      const [calcCuotas, setCalcCuotas] = useState({
        concepto: '',
        monto: '',
        moneda: 'USD',
        extraDolar: '100',
        redondeo: '100',
        incluirContado: true,
        mostrarTotalEnTexto: false,
        copiado: false,
        modoMulti: 'separado',
        items: [],
        mostrarMasivo: false,
        textoMasivo: '',
        modoInverso: false,
        cuotaInversaPlan: '6',
        cuotaInversaMonto: '',
        canalMensaje: 'whatsapp',
        incluirAvisoCoti: true,
        copiadoParteIdx: null,
        planes: [
          { cuotas: 3, recargo: 22, activo: true },
          { cuotas: 6, recargo: 33, activo: true },
          { cuotas: 9, recargo: 50, activo: true },
          { cuotas: 12, recargo: 60, activo: true },
          { cuotas: 18, recargo: 100, activo: true }
        ]
      });
      const [cotizador, setCotizador] = useState({
        modoVista: 'lista', modoCalculo: 'escalera', gananciaObjetivoUSD: '19', escalonUSD: '3.5', multGremio: '2.5', baseGremioUSD: '10',
        redondeoARS: '1000', soloBateriasLista: true, copiadoTipo: '', preciosManualesARS: {},
        grupoKey: '', busq: '', menuAbierto: false, precioCliente: '', monedaCliente: 'ARS'
      });
      const [mostrarPedidoMasivo, setMostrarPedidoMasivo] = useState(false);
      const [pedidoMasivo, setPedidoMasivo] = useState({
        proveedor: '', moneda: 'USD', descuentoPorc: '', recargoPorc: '', dolarProveedor: '',
        modalidadPago: 'billetera', walletId: '',
        itemConcepto: '', itemCantidad: '1', itemMonto: '',
        inputConceptoLibre: false, inputProvLibre: false,
        items: []
      });

      const [nuevaVenta, setNuevaVenta] = useState({ modelo: '', almacenamiento: '128GB', color: '', bateria: '100%', imei: '', precioVenta: '', precioVentaMoneda: 'USD', comisionPorUnidad: '20000', moneda: 'ARS', vendioCargador: false });
      const [filtroVentas, setFiltroVentas] = useState('');
      const [filtroMesVentas, setFiltroMesVentas] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      });
      const [desgloseVentaFecha, setDesgloseVentaFecha] = useState(null);
      const [editandoVenta, setEditandoVenta] = useState(null);
      const [mostrarCargadorSuelto, setMostrarCargadorSuelto] = useState(false);
      const [nuevoCargadorSuelto, setNuevoCargadorSuelto] = useState({ cantidad: '1', nota: 'Cargador 20W USB-C' });
      
      const [nuevaReparacion, setNuevaReparacion] = useState({ origen: 'cliente', gremio: '', modelo: '', imei: '', clienteNombre: '', clienteTelefono: '', estadoVisual: '', falla: '', presupuesto: '', presupuestoMoneda: 'ARS', sena: '', senaMoneda: 'ARS', senaMetodo: 'Efectivo', reparadoAntesIngreso: 'no', detalleReparadoIngreso: '' });
      const [mostrarInputGremioLibre, setMostrarInputGremioLibre] = useState(false);
      const [nuevaReparacionFinalizada, setNuevaReparacionFinalizada] = useState({ idEquipoTaller: '', montoCobrado: '', monedaCobro: 'ARS', repuestoId: '', repuestosStock: [], diasGarantia: '90', mostrarExterno: false, extNombre: '', extCosto: '', extMoneda: 'ARS', extProveedor: '', abiertoPreviamente: '', detalleAbiertoPreviamente: '', checklistEntrega: [] });
      const [menuRepFinAbierto, setMenuRepFinAbierto] = useState(false);
      const [busquedaRepFin, setBusquedaRepFin] = useState('');
      const [panelCobroReparacion, setPanelCobroReparacion] = useState({ idReparacion: null, walletId: '', montoCobro: '', monedaPago: 'ARS', metodoPago: '' });
      const [mostrarInputMetodoLibre, setMostrarInputMetodoLibre] = useState(false);

      // ESTADOS DE GARANTÍAS Y RMA
      const [filtroGarantia, setFiltroGarantia] = useState({ busqueda: '', estado: 'todas', orden: 'menos_tiempo' });
      const [panelReclamoGarantia, setPanelReclamoGarantia] = useState({ idReparacion: null, motivoFalla: '', tipoSolucion: 'cambio_rma', repuestoReemplazoId: '' });

      const [filtroRep, setFiltroRep] = useState({ cliente: '', telefono: '', modelo: '', imei: '', origen: '', estadoCobro: '', metodoPago: '', fechaExacta: '', desde: '', hasta: '' });

      const [editandoDolar, setEditandoDolar] = useState(false);
      const [dolarInput, setDolarInput] = useState('');
      const [pagoActivo, setPagoActivo] = useState({ idGasto: null, walletId: '' });
      const [pagoDeudaActivo, setPagoDeudaActivo] = useState({ idDeuda: null, walletId: '', montoAbono: '', monedaAbono: 'ARS' });
      const [cobroDeudaActivo, setCobroDeudaActivo] = useState({ idDeuda: null, destinoTipo: 'billetera', walletId: '', deudaProveedorId: '', imputacion: 'proporcional', montoCobro: '', monedaCobro: 'ARS' }); 
      const [desgloseCobrarId, setDesgloseCobrarId] = useState(null); 
      const [desgloseDeudaId, setDesgloseDeudaId] = useState(null); 
      const [mostrarDeudasPagadas, setMostrarDeudasPagadas] = useState(false);
      const [editandoDeudaPagada, setEditandoDeudaPagada] = useState(null);
      
      const [editandoActivo, setEditandoActivo] = useState(null);
      const [liquidandoActivo, setLiquidandoActivo] = useState(null);
      const [arqueoAbierto, setArqueoAbierto] = useState(false);
      const [arqueoSaldos, setArqueoSaldos] = useState({});
      const [configGuardadaOk, setConfigGuardadaOk] = useState('');
      const ultimaConfigAplicadaRef = useRef('');
      const [mostrarPanelLiqGlobal, setMostrarPanelLiqGlobal] = useState(false);
      const [cuentasLiqGlobal, setCuentasLiqGlobal] = useState(null);
      const [editandoFijo, setEditandoFijo] = useState(null);
      const [editandoDeuda, setEditandoDeuda] = useState(null);
      const [editandoDeudaCobrar, setEditandoDeudaCobrar] = useState(null); 
      const [editandoStock, setEditandoStock] = useState(null);
      const [editandoGastoPuntual, setEditandoGastoPuntual] = useState(null); 
      const [editandoTaller, setEditandoTaller] = useState(null);
      const [editandoRepHist, setEditandoRepHist] = useState(null);
      const [copiadoId, setCopiadoId] = useState(null);
      const [modalRegistroActividad, setModalRegistroActividad] = useState(null);
      const [backupParaRestaurar, setBackupParaRestaurar] = useState(null);
      const inputBackupRef = useRef(null);

      const [filtroUsuario, setFiltroUsuario] = useState('');
      const [filtroFechaExacta, setFiltroFechaExacta] = useState('');
      const [filtroDesde, setFiltroDesde] = useState('');
      const [filtroHasta, setFiltroHasta] = useState('');
      const [consultaAsistente, setConsultaAsistente] = useState('');
      const [chatAsistente, setChatAsistente] = useState([{ emisor: 'bot', texto: '¡Hola! Soy tu asistente de auditoría. Preguntame por ej: "qué gastos agregué ayer", o "movimientos de stock".' }]);
      const chatEndRef = useRef(null);

      const generarLog = (accion, detalle) => ({ id: Date.now() + Math.floor(Math.random() * 1000), fecha: new Date().toISOString(), usuario: 'Bruno', accion, detalle });

      const opcionesConcepto = useMemo(() => [...new Set(db.historiaConceptos || [])], [db.historiaConceptos]);
      const opcionesStock = useMemo(() => [...new Set(db.historiaStock || [])], [db.historiaStock]);
      const opcionesGremios = useMemo(() => [...new Set(db.historiaGremios || ['iConnecture'])], [db.historiaGremios]);
      const opcionesProveedores = useMemo(() => [...new Set(db.historiaProveedores || ['Proveedor Principal'])], [db.historiaProveedores]);
      const billeterasDisponibles = useMemo(() => (db.activos || []).filter(a => a.tipo !== 'activo'), [db.activos]);

      const normalizarPayloadNube = (payload) => ({
        cotizacionDolar: payload.cotizacionDolar || 1500,
        fechaUltimaCotizacion: payload.fechaUltimaCotizacion || '',
        tsUltimaCotizacion: payload.tsUltimaCotizacion || 0,
        tsUltimoBackup: payload.tsUltimoBackup || 0,
        ultimaModificacionTs: payload.ultimaModificacionTs || 0,
        activos: Array.isArray(payload.activos) ? payload.activos.filter(Boolean) : [],
        gastosFijos: Array.isArray(payload.gastosFijos) ? payload.gastosFijos.filter(Boolean) : [],
        gastosPuntuales: Array.isArray(payload.gastosPuntuales) ? payload.gastosPuntuales.filter(Boolean) : [],
        deudas: Array.isArray(payload.deudas) ? payload.deudas.filter(Boolean) : [],
        deudasPagadas: Array.isArray(payload.deudasPagadas) ? payload.deudasPagadas.filter(Boolean) : [],
        historialPatrimonio: Array.isArray(payload.historialPatrimonio) ? payload.historialPatrimonio.filter(Boolean) : [],
        configComercial: payload.configComercial && typeof payload.configComercial === 'object' ? payload.configComercial : null,
        registroIngresos: Array.isArray(payload.registroIngresos) ? payload.registroIngresos.filter(Boolean) : [],
        movimientosCaja: Array.isArray(payload.movimientosCaja) ? payload.movimientosCaja.filter(Boolean) : [],
        consultas: Array.isArray(payload.consultas) ? payload.consultas.filter(Boolean) : [], 
        catalogoEquipos: payload.catalogoEquipos && typeof payload.catalogoEquipos === 'object' ? payload.catalogoEquipos : null,
        deudasCobrar: Array.isArray(payload.deudasCobrar) ? payload.deudasCobrar.filter(Boolean) : [],
        stock: Array.isArray(payload.stock) ? payload.stock.filter(Boolean).map(s => {
            if (s.moneda === 'ARS') {
                const cotiRef = payload.cotizacionDolar || 1500;
                return { ...s, monto: Math.round(((parseFloat(s.monto) / cotiRef) + Number.EPSILON) * 100) / 100, moneda: 'USD' };
            }
            return s;
        }) : [],
        ventas: Array.isArray(payload.ventas) ? payload.ventas.filter(Boolean) : [],
        taller: Array.isArray(payload.taller) ? payload.taller.filter(Boolean) : [],
        reparacionesFin: Array.isArray(payload.reparacionesFin) ? payload.reparacionesFin.filter(Boolean) : [],
        rmaProveedores: Array.isArray(payload.rmaProveedores) ? payload.rmaProveedores.filter(Boolean) : [],
        historiaConceptos: Array.isArray(payload.historiaConceptos) ? payload.historiaConceptos : [],
        historiaStock: Array.isArray(payload.historiaStock) ? payload.historiaStock : [],
        historiaGremios: Array.isArray(payload.historiaGremios) ? payload.historiaGremios : ['iConnecture'],
        historiaMetodosPago: Array.isArray(payload.historiaMetodosPago) ? payload.historiaMetodosPago : ['Efectivo', 'Transferencia'],
        historiaProveedores: Array.isArray(payload.historiaProveedores) ? payload.historiaProveedores : ['Proveedor Principal'],
        bonosVentasAcreditados: payload.bonosVentasAcreditados && typeof payload.bonosVentasAcreditados === 'object' ? payload.bonosVentasAcreditados : {},
        actividad: Array.isArray(payload.actividad) ? payload.actividad.filter(Boolean) : []
      });

      const sincronizarDesdeNube = async (mostrarAviso = false) => {
        if (!supaClient || guardandoLocalRef.current) return;
        try {
          const { data, error } = await supaClient.from('iconnecture_data').select('payload').eq('id', 1).single();
          if (error || !data || !data.payload) return;
          const tsRemoto = data.payload.ultimaModificacionTs || 0;
          if (tsRemoto > versionLocalRef.current || mostrarAviso) {
            versionLocalRef.current = tsRemoto;
            setDb(normalizarPayloadNube(data.payload));
            setEstadoSync('actualizado');
            setTimeout(() => setEstadoSync(prev => (prev === 'actualizado' ? 'conectado' : prev)), 2500);
          }
        } catch (err) {
          console.error('Error al sincronizar:', err);
        }
      };

      useEffect(() => {
        if (!supaClient) {
          setAuthChecking(false);
          return;
        }
        supaClient.auth.getSession().then(({ data }) => {
          setSesion(data?.session || null);
          setAuthChecking(false);
        }).catch(() => {
          setAuthChecking(false);
        });

        const { data: authListener } = supaClient.auth.onAuthStateChange((_event, sessionAct) => {
          setSesion(sessionAct || null);
          setAuthChecking(false);
        });

        return () => {
          if (authListener?.subscription) authListener.subscription.unsubscribe();
        };
      }, []);

      const usuarioAuthId = sesion?.user?.id || null;

      useEffect(() => {
        if (!usuarioAuthId) {
          versionLocalRef.current = 0;
          setIsLoaded(false);
          return;
        }

        setIsLoaded(false);

        async function fetchNube() {
          if (!supaClient) { setIsLoaded(true); return; }
          try {
            const { data, error } = await supaClient.from('iconnecture_data').select('payload').eq('id', 1).single();
            if (error) {
              console.error("Error leyendo base:", error);
              alert("⚠️ No se pudo leer tu base de datos. Si recién activaste el candado RLS, revisá que el email del permiso SQL coincida exacto con tu email de inicio de sesión.");
              setIsLoaded(true);
              return;
            }
            if (data && data.payload) {
              const baseCargada = normalizarPayloadNube(data.payload);
              const ahoraTs = Date.now();
              const dHoy = new Date();
              const hoyISO = `${dHoy.getFullYear()}-${String(dHoy.getMonth() + 1).padStart(2, '0')}-${String(dHoy.getDate()).padStart(2, '0')}`;
              const SEIS_HORAS = 6 * 60 * 60 * 1000;
              const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000;

              let huboInteres = false;
              const logsInteres = [];
              const colaRevision = [];

              baseCargada.activos = baseCargada.activos.map(w => {
                const tnaNum = parseFloat(w.tna) || 0;
                if ((w.tipo === 'billetera' || !w.tipo) && tnaNum > 0) {
                  let wAct = { ...w };
                  if (!wAct.ultimoDiaInteres) {
                    wAct.ultimoDiaInteres = hoyISO;
                    huboInteres = true;
                  } else if (wAct.ultimoDiaInteres !== hoyISO) {
                    const [y1, m1, d1] = wAct.ultimoDiaInteres.split('-').map(Number);
                    const [y2, m2, d2] = hoyISO.split('-').map(Number);
                    const dias = Math.max(0, Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / (1000 * 60 * 60 * 24)));
                    const saldoBase = parseFloat(wAct.monto) || 0;
                    if (dias > 0 && saldoBase > 0) {
                      const nuevoSaldo = saldoBase * Math.pow(1 + ((tnaNum / 100) / 365), dias);
                      const ganancia = Math.round(((nuevoSaldo - saldoBase) + Number.EPSILON) * 100) / 100;
                      if (ganancia > 0) {
                        wAct.monto = nuevoSaldo.toFixed(2);
                        logsInteres.push(generarLog('Rendimiento Diario (Intereses)', `"${wAct.nombre}" generó +${ganancia.toLocaleString('es-AR')} ${wAct.moneda} (${dias} ${dias === 1 ? 'día' : 'días'} al ${tnaNum}% TNA).`));
                      }
                    }
                    wAct.ultimoDiaInteres = hoyISO;
                    huboInteres = true;
                  }
                  if (!wAct.tsUltimaRevisionTna || (ahoraTs - wAct.tsUltimaRevisionTna) >= SIETE_DIAS) {
                    colaRevision.push(wAct);
                  }
                  return wAct;
                }
                return w;
              });

              if (huboInteres) {
                if (logsInteres.length > 0) {
                  baseCargada.actividad = [...logsInteres, ...(baseCargada.actividad || [])].slice(0, 500);
                }
                baseCargada.ultimaModificacionTs = Date.now();
                await supaClient.from('iconnecture_data').update({ payload: baseCargada }).eq('id', 1);
              }

              versionLocalRef.current = baseCargada.ultimaModificacionTs || 0;
              setDb(baseCargada);
              if (colaRevision.length > 0) setRevisionTnaCola(colaRevision);

              if (!baseCargada.tsUltimaCotizacion || (ahoraTs - baseCargada.tsUltimaCotizacion) >= SEIS_HORAS) {
                  setCotizacionDiariaInput(baseCargada.cotizacionDolar);
                  setBloqueoCotizacion(true);
              }
              if (!baseCargada.tsUltimoBackup || (ahoraTs - baseCargada.tsUltimoBackup) >= SIETE_DIAS) {
                  setBloqueoBackup(true);
              }
            }
          } catch (err) { console.error("Error inicial:", err); }
          setIsLoaded(true);
        }
        fetchNube();

        // 1. CANAL TIEMPO REAL (SUPABASE REALTIME AUTENTICADO)
        let canalRealtime = null;
        if (supaClient) {
          canalRealtime = supaClient
            .channel('iconnecture-live-sync')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'iconnecture_data', filter: 'id=eq.1' }, (cambio) => {
              if (guardandoLocalRef.current) return;
              const remoto = cambio.new?.payload;
              if (!remoto) return;
              const tsRemoto = remoto.ultimaModificacionTs || 0;
              if (tsRemoto > versionLocalRef.current) {
                versionLocalRef.current = tsRemoto;
                setDb(normalizarPayloadNube(remoto));
                setEstadoSync('actualizado');
                setTimeout(() => setEstadoSync(prev => (prev === 'actualizado' ? 'conectado' : prev)), 3000);
              }
            })
            .subscribe();
        }

        // 2. AUTO-REFRESCO AL VOLVER A LA PESTAÑA / DESBLOQUEAR IPHONE
        const alVolverFoco = () => {
          if (document.visibilityState === 'visible') {
            sincronizarDesdeNube(false);
          }
        };
        document.addEventListener('visibilitychange', alVolverFoco);
        window.addEventListener('focus', alVolverFoco);

        return () => {
          document.removeEventListener('visibilitychange', alVolverFoco);
          window.removeEventListener('focus', alVolverFoco);
          if (canalRealtime && supaClient) supaClient.removeChannel(canalRealtime);
        };
      }, [usuarioAuthId]);

      const guardarEnNube = async (nuevoEstadoDb, forzarSobrescritura = false) => {
        if (!supaClient) {
          setDb(nuevoEstadoDb);
          return true;
        }

        setEstadoSync('guardando');
        guardandoLocalRef.current = true;

        try {
          // ESCUDO ANTI-PISADO: verifica si otro dispositivo guardó algo más nuevo
          if (!forzarSobrescritura) {
            const { data: actualNube, error: errCheck } = await supaClient.from('iconnecture_data').select('payload').eq('id', 1).single();
            if (!errCheck && actualNube?.payload) {
              const tsRemoto = actualNube.payload.ultimaModificacionTs || 0;
              if (tsRemoto > versionLocalRef.current) {
                versionLocalRef.current = tsRemoto;
                setDb(normalizarPayloadNube(actualNube.payload));
                setEstadoSync('actualizado');
                setTimeout(() => setEstadoSync('conectado'), 3000);
                alert('⚠️ Otro dispositivo guardó cambios recién. Actualizamos tu pantalla automáticamente para no pisar esos datos.\n\nRevisá y volvé a confirmar tu acción.');
                return false;
              }
            }
          }

          const nuevoTs = Date.now();
          const cotiSnap = parseFloat(nuevoEstadoDb.cotizacionDolar) || 1500;
          const aUsdSnap = (m, mon) => mon === 'USD' ? (parseFloat(m) || 0) : ((parseFloat(m) || 0) / cotiSnap);
          const patActSnap = (nuevoEstadoDb.activos || []).reduce((acc, a) => acc + aUsdSnap(a.monto, a.moneda), 0);
          const patStkSnap = (nuevoEstadoDb.stock || []).reduce((acc, s) => acc + (aUsdSnap(s.monto, s.moneda) * (parseInt(s.cantidad) || 0)), 0);
          const patCobSnap = (nuevoEstadoDb.deudasCobrar || []).reduce((acc, d) => acc + aUsdSnap(d.monto, d.moneda || 'USD'), 0);
          const patTallSnap = (nuevoEstadoDb.reparacionesFin || []).reduce((acc, r) => r.estadoCobro === 'pendiente' ? acc + (parseFloat(r.montoAdeudadoRestante) || 0) : acc, 0);
          const patDeudSnap = (nuevoEstadoDb.deudas || []).reduce((acc, d) => acc + aUsdSnap(d.monto, d.moneda), 0);
          const patNetoSnapUSD = Math.round(((patActSnap + patStkSnap + patCobSnap + patTallSnap - patDeudSnap) + Number.EPSILON) * 100) / 100;

          const dSnap = new Date();
          const mesSnapKey = `${dSnap.getFullYear()}-${String(dSnap.getMonth() + 1).padStart(2, '0')}`;
          const histPrev = Array.isArray(nuevoEstadoDb.historialPatrimonio) ? [...nuevoEstadoDb.historialPatrimonio] : [];
          const idxSnap = histPrev.findIndex(h => h.mes === mesSnapKey);
          const puntoMesActual = { mes: mesSnapKey, patrimonioUSD: patNetoSnapUSD, cotizacion: cotiSnap, actualizadoTs: nuevoTs };
          if (idxSnap !== -1) histPrev[idxSnap] = puntoMesActual;
          else histPrev.push(puntoMesActual);
          histPrev.sort((a, b) => a.mes.localeCompare(b.mes));

          const actividadLiviana = (nuevoEstadoDb.actividad || []).slice(0, 500).map(({ datosExtra, ...resto }) => resto);
          const estadoFinal = { ...nuevoEstadoDb, actividad: actividadLiviana, historialPatrimonio: histPrev, ultimaModificacionTs: nuevoTs };
          const { error } = await supaClient.from('iconnecture_data').update({ payload: estadoFinal }).eq('id', 1);

          if (error) {
            setEstadoSync('error');
            alert("Atención: No se pudo guardar en la nube. Revisá tu conexión.");
            return false;
          }

          versionLocalRef.current = nuevoTs;
          setDb(estadoFinal);
          setEstadoSync('conectado');
          return true;
        } finally {
          setTimeout(() => { guardandoLocalRef.current = false; }, 800);
        }
      };

      const login = async (e) => {
        e.preventDefault();
        if (!supaClient) return setErrorLogin('No hay conexión con el servidor.');
        setCargandoLogin(true);
        setErrorLogin('');
        try {
          const { data, error } = await supaClient.auth.signInWithPassword({
            email: emailInput.trim(),
            password: passInput
          });
          if (error) {
            setErrorLogin('Email o contraseña incorrectos.');
            setPassInput('');
          } else if (data?.session) {
            setSesion(data.session);
            setPassInput('');
          }
        } catch (err) {
          setErrorLogin('Error de conexión al iniciar sesión.');
        } finally {
          setCargandoLogin(false);
        }
      };

      const cerrarSesion = async () => {
        if (!window.confirm('¿Seguro querés cerrar sesión en este dispositivo?')) return;
        if (supaClient) await supaClient.auth.signOut();
        setSesion(null);
        setDb(DB_TEMPLATE);
        versionLocalRef.current = 0;
        setIsLoaded(false);
        setBloqueoCotizacion(false);
        setBloqueoBackup(false);
        setRevisionTnaCola([]);
        setMenuAbierto(false);
      };

      const procesarBloqueoCotizacion = (e) => {
          e.preventDefault();
          const val = parseFloat(cotizacionDiariaInput) || 1500;
          const hoyStr = new Date().toLocaleDateString();
          const log = generarLog('Actualizó Cotización (Control 6hs)', `Confirmó cotización a $${val}`);
          guardarEnNube({...db, cotizacionDolar: val, fechaUltimaCotizacion: hoyStr, tsUltimaCotizacion: Date.now(), actividad: [log, ...(db.actividad || [])].slice(0, 500)});
          setBloqueoCotizacion(false);
      };

      const ejecutarDescargaBackup = () => {
          const fechaArchivo = new Date().toISOString().slice(0, 10);
          const log = generarLog('Descargó Backup', `Generó copia de seguridad completa (${fechaArchivo}).`);
          const nuevoEstado = { ...db, tsUltimoBackup: Date.now(), actividad: [log, ...(db.actividad || [])].slice(0, 500) };
          const blob = new Blob([JSON.stringify(nuevoEstado, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `backup_patrimonio_bruno_${fechaArchivo}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          guardarEnNube(nuevoEstado);
          setBloqueoBackup(false);
      };
      const leerArchivoBackup = (e) => {
          const archivo = e.target.files?.[0];
          e.target.value = '';
          if (!archivo) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
              try {
                  const parsed = JSON.parse(ev.target.result);
                  if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.activos) && !Array.isArray(parsed.stock) && !Array.isArray(parsed.reparacionesFin))) {
                      return alert('El archivo seleccionado no parece ser un backup válido de este sistema.');
                  }
                  setBackupParaRestaurar({ nombreArchivo: archivo.name, data: parsed });
              } catch (err) {
                  alert('No se pudo leer el archivo JSON. Verificá que no esté dañado.');
              }
          };
          reader.readAsText(archivo);
      };

      const confirmarRestauracionBackup = async () => {
          if (!backupParaRestaurar?.data) return;
          if (!window.confirm(`⚠️ ÚLTIMA CONFIRMACIÓN:\n\nEsto va a REEMPLAZAR toda tu base de datos actual en la nube por el archivo "${backupParaRestaurar.nombreArchivo}".\n\n¿Estás 100% seguro de continuar?`)) return;

          const d = backupParaRestaurar.data;
          const logRestauracion = generarLog('Restauró Backup', `Restauró la base completa desde "${backupParaRestaurar.nombreArchivo}".`);
          const estadoRestaurado = {
              ...DB_TEMPLATE,
              ...d,
              cotizacionDolar: parseFloat(d.cotizacionDolar) || 1500,
              activos: Array.isArray(d.activos) ? d.activos.filter(Boolean) : [],
              gastosFijos: Array.isArray(d.gastosFijos) ? d.gastosFijos.filter(Boolean) : [],
              gastosPuntuales: Array.isArray(d.gastosPuntuales) ? d.gastosPuntuales.filter(Boolean) : [],
              deudas: Array.isArray(d.deudas) ? d.deudas.filter(Boolean) : [],
              deudasPagadas: Array.isArray(d.deudasPagadas) ? d.deudasPagadas.filter(Boolean) : [],
              historialPatrimonio: Array.isArray(d.historialPatrimonio) ? d.historialPatrimonio.filter(Boolean) : [],
              configComercial: d.configComercial && typeof d.configComercial === 'object' ? d.configComercial : null,
              registroIngresos: Array.isArray(d.registroIngresos) ? d.registroIngresos.filter(Boolean) : [],
              movimientosCaja: Array.isArray(d.movimientosCaja) ? d.movimientosCaja.filter(Boolean) : [],
              consultas: Array.isArray(d.consultas) ? d.consultas.filter(Boolean) : [],
              catalogoEquipos: d.catalogoEquipos && typeof d.catalogoEquipos === 'object' ? d.catalogoEquipos : null,
              deudasCobrar: Array.isArray(d.deudasCobrar) ? d.deudasCobrar.filter(Boolean) : [],
              stock: Array.isArray(d.stock) ? d.stock.filter(Boolean) : [],
              ventas: Array.isArray(d.ventas) ? d.ventas.filter(Boolean) : [],
              taller: Array.isArray(d.taller) ? d.taller.filter(Boolean) : [],
              reparacionesFin: Array.isArray(d.reparacionesFin) ? d.reparacionesFin.filter(Boolean) : [],
              rmaProveedores: Array.isArray(d.rmaProveedores) ? d.rmaProveedores.filter(Boolean) : [],
              historiaConceptos: Array.isArray(d.historiaConceptos) ? d.historiaConceptos : [],
              historiaStock: Array.isArray(d.historiaStock) ? d.historiaStock : [],
              historiaGremios: Array.isArray(d.historiaGremios) ? d.historiaGremios : ['iConnecture'],
              historiaMetodosPago: Array.isArray(d.historiaMetodosPago) ? d.historiaMetodosPago : ['Efectivo', 'Transferencia'],
              historiaProveedores: Array.isArray(d.historiaProveedores) ? d.historiaProveedores : ['Proveedor Principal'],
              bonosVentasAcreditados: d.bonosVentasAcreditados && typeof d.bonosVentasAcreditados === 'object' ? d.bonosVentasAcreditados : {},
              actividad: [logRestauracion, ...(Array.isArray(d.actividad) ? d.actividad.filter(Boolean) : [])].slice(0, 500)
          };

          await guardarEnNube(estadoRestaurado, true);
          setBackupParaRestaurar(null);
          alert('✅ Backup restaurado correctamente en la nube.');
      };

      const redondear = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
      const aUSDBase = (monto, moneda, coti) => moneda === 'USD' ? (parseFloat(monto) || 0) : ((parseFloat(monto) || 0) / coti);
      
      const convertirParaMostrar = (montoBase, monedaBase, forzarMonedaVisual = null) => {
          const val = parseFloat(montoBase) || 0;
          const monedaObjetivo = forzarMonedaVisual || monedaVisual;
          if (monedaObjetivo === 'USD') return monedaBase === 'USD' ? redondear(val) : redondear(val / db.cotizacionDolar);
          else return monedaBase === 'ARS' ? Math.round(val) : Math.round(val * db.cotizacionDolar);
      };

      const formatDinero = (monto, overrideMoneda = null) => {
          if (modoPrivado) return `**** ${overrideMoneda || monedaVisual}`;
          const val = parseFloat(monto || 0);
          const monedaFinal = overrideMoneda || monedaVisual;
          if (monedaFinal === 'USD') return `U$D ${val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
          else return `$ ${Math.round(val).toLocaleString('es-AR')} ARS`;
      };

      const calcularDiasPasados = (timestamp) => {
          if (!timestamp || isNaN(timestamp)) return 0;
          return Math.floor((Date.now() - timestamp) / (1000 * 60 * 60 * 24)); 
      };

      const esWalletSupervisadaARCA = (w) => {
          if (!w || w.tipo === 'activo') return false;
          if (w.supervisadaARCA !== undefined) return !!w.supervisadaARCA;
          const nom = (w.nombre || '').toLowerCase();
          if (/(efectivo|cash|mano|fisic|físic|billete|caja|cueva|usdt|cripto)/i.test(nom)) return false;
          if (/(mercado|mp\b|uala|ualá|brubank|banco|galicia|santander|bbva|macro|nacion|nación|provincia|icbc|naranja|personal|modo|lemon|bna|cuenta|transf)/i.test(nom)) return true;
          return false;
      };

      useEffect(() => {
          const onKeyDown = (e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                  if (!sesion) return;
                  e.preventDefault();
                  setBuscadorGlobalAbierto(prev => !prev);
              } else if (e.key === 'Escape') {
                  setBuscadorGlobalAbierto(false);
                  setClienteFicha(null);
                  setArqueoAbierto(false);
                  setLiquidandoActivo(null);
                  setEditandoActivo(null);
                  setEditandoFijo(null);
                  setEditandoDeudaPagada(null);
                  setEditandoDeuda(null);
                  setEditandoDeudaCobrar(null);
                  setEditandoStock(null);
                  setEditandoRepHist(null);
                  setEditandoTaller(null);
                  setEditandoVenta(null);
                  setEditandoGastoPuntual(null);
                  setModalRegistroActividad(null);
                  setBackupParaRestaurar(null);
                  setMenuAbierto(false);
              }
          };
          window.addEventListener('keydown', onKeyDown);
          return () => window.removeEventListener('keydown', onKeyDown);
      }, [sesion]);
      
      const esTextoBateria = (texto) => {
          if (!texto) return false;
          const t = texto.toLowerCase();
          return t.includes('bateria') || t.includes('batería') || t.includes('bat ');
      };

      const limpiarHistoriaConceptos = () => {
        if(window.confirm("¿Estás seguro de vaciar el historial de nombres de gastos?")) {
          const log = generarLog('Limpió Historial', 'Vació la memoria de conceptos de gastos.');
          guardarEnNube({...db, historiaConceptos: [], actividad: [log, ...(db.actividad || [])].slice(0, 500)});
        }
      };

      const limpiarHistoriaStock = () => {
        if(window.confirm("¿Estás seguro de vaciar el historial de nombres de repuestos?")) {
          const log = generarLog('Limpió Historial', 'Vació la memoria de conceptos de stock.');
          guardarEnNube({...db, historiaStock: [], actividad: [log, ...(db.actividad || [])].slice(0, 500)});
        }
      };

      useEffect(() => { if(chatEndRef.current) chatEndRef.current.scrollIntoView({ behavior: 'smooth' }); }, [chatAsistente, vista]);

      const procesarConsultaAsistente = (e) => {
        e.preventDefault();
        const textoUser = consultaAsistente.trim();
        if(!textoUser) return;
        setChatAsistente(prev => [...prev, { emisor: 'user', texto: textoUser }]);
        setConsultaAsistente('');

        const lower = textoUser.toLowerCase();
        let logsMatch = [...(db.actividad || [])];
        const hoy = new Date();
        const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);

        if (lower.includes('hoy')) logsMatch = logsMatch.filter(l => new Date(l.fecha).toLocaleDateString() === hoy.toLocaleDateString());
        else if (lower.includes('ayer')) logsMatch = logsMatch.filter(l => new Date(l.fecha).toLocaleDateString() === ayer.toLocaleDateString());

        if (lower.includes('gasto') || lower.includes('gastos')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('gasto'));
        else if (lower.includes('deuda') || lower.includes('deudas')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('deuda'));
        else if (lower.includes('stock') || lower.includes('repuesto')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('stock') || l.accion.toLowerCase().includes('repuesto'));
        else if (lower.includes('activo') || lower.includes('billetera') || lower.includes('transferencia')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('billetera') || l.accion.toLowerCase().includes('activo') || l.accion.toLowerCase().includes('movimiento'));
        else if (lower.includes('venta') || lower.includes('comision')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('venta') || l.accion.toLowerCase().includes('comisi'));
        else if (lower.includes('taller') || lower.includes('reparacion') || lower.includes('garantia') || lower.includes('garantía')) logsMatch = logsMatch.filter(l => l.accion.toLowerCase().includes('taller') || l.accion.toLowerCase().includes('equipo') || l.accion.toLowerCase().includes('garant'));

        if (lower.includes('bruno')) logsMatch = logsMatch.filter(l => l.usuario.toLowerCase() === 'bruno');

        setTimeout(() => {
            let respuesta = '';
            if (logsMatch.length === 0) respuesta = "Revisé los registros y no encontré ningún movimiento que coincida con lo que me pedís.";
            else {
                let limite = 5;
                const ultimos = logsMatch.slice(0, limite);
                respuesta = `Encontré ${logsMatch.length} movimientos relacionados a eso. Acá tenés los más recientes:\n\n` + ultimos.map(l => `• ${l.detalle}`).join('\n\n');
                if(logsMatch.length > limite) respuesta += `\n\n*(Y ${logsMatch.length - limite} movimientos más que podés ver abajo en la tabla)*`;
            }
            setChatAsistente(prev => [...prev, { emisor: 'bot', texto: respuesta }]);
        }, 500); 
      };

      const procesarDescuentoSeguro = (walletId, montoGasto, monedaGasto, activosActuales) => {
        const activosClon = [...activosActuales];
        const idx = activosClon.findIndex(w => w.id === parseInt(walletId));
        if (idx === -1) return { success: false, msg: 'Billetera no encontrada' };
        
        const wallet = activosClon[idx];
        let montoARestar = parseFloat(montoGasto);
        if (monedaGasto === 'ARS' && wallet.moneda === 'USD') montoARestar = montoARestar / db.cotizacionDolar;
        if (monedaGasto === 'USD' && wallet.moneda === 'ARS') montoARestar = montoARestar * db.cotizacionDolar;
        
        if (parseFloat(wallet.monto) < redondear(montoARestar)) return { success: false, msg: `Saldo insuficiente.` };
        activosClon[idx].monto = (parseFloat(wallet.monto) - montoARestar).toFixed(2);
        return { success: true, activosActualizados: activosClon };
      };

      const procesarReembolsoWallet = (walletId, montoAReembolsar, monedaReembolso, activosActuales) => {
        const activosClon = [...activosActuales];
        const idx = activosClon.findIndex(w => w.id === parseInt(walletId));
        if (idx === -1) return activosClon; 
        
        const wallet = activosClon[idx];
        let montoASumar = parseFloat(montoAReembolsar);
        if (monedaReembolso === 'ARS' && wallet.moneda === 'USD') montoASumar = montoASumar / db.cotizacionDolar;
        if (monedaReembolso === 'USD' && wallet.moneda === 'ARS') montoASumar = montoASumar * db.cotizacionDolar;
        
        activosClon[idx].monto = (parseFloat(wallet.monto) + montoASumar).toFixed(2);
        return activosClon;
      };

      const fechaHoyLocalISO = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      const agregarActivo = (e) => {
        e.preventDefault();
        const tnaNum = nuevoActivo.tipo === 'billetera' ? (parseFloat(nuevoActivo.tna) || 0) : 0;
        const tsNow = Date.now();
        const fechaHoy = new Date().toLocaleDateString('es-AR');
        const item = {
          id: tsNow,
          nombre: nuevoActivo.nombre.trim(),
          monto: parseFloat(nuevoActivo.monto) || 0,
          moneda: nuevoActivo.moneda,
          tipo: nuevoActivo.tipo,
          tna: tnaNum,
          supervisadaARCA: nuevoActivo.tipo === 'billetera' ? !!nuevoActivo.supervisadaARCA : false,
          ultimoDiaInteres: tnaNum > 0 ? fechaHoyLocalISO() : null,
          tsUltimaRevisionTna: tnaNum > 0 ? tsNow : null
        };

        let activosBase = [...(db.activos || [])];
        let movsCajaAc = [...(db.movimientosCaja || [])];
        let log;

        if (nuevoActivo.tipo === 'activo' && nuevoActivo.origenCompra === 'billetera') {
          if (!nuevoActivo.walletPagoId) return alert('Elegí la billetera con la que compraste este activo.');
          const op = procesarDescuentoSeguro(nuevoActivo.walletPagoId, item.monto, item.moneda, activosBase);
          if (!op.success) return alert(op.msg);
          activosBase = op.activosActualizados;
          const wPago = activosBase.find(w => w.id === parseInt(nuevoActivo.walletPagoId, 10));
          const movCompra = {
            id: tsNow + 1,
            fechaTimestamp: tsNow,
            fecha: fechaHoy,
            tipo: 'salida',
            categoria: 'Compra Activo Físico',
            contraparte: item.nombre,
            detalle: `Compró activo físico "${item.nombre}" desde ${wPago?.nombre || 'Billetera'}`,
            monto: item.monto,
            moneda: item.moneda,
            montoUSD: aUSDBase(item.monto, item.moneda, db.cotizacionDolar),
            walletId: wPago?.id || null,
            walletNombre: wPago?.nombre || 'Billetera',
            supervisadaARCA: esWalletSupervisadaARCA(wPago)
          };
          movsCajaAc = [movCompra, ...movsCajaAc];
          log = generarLog('Compró Activo Físico', `Compró "${item.nombre}" (${item.monto} ${item.moneda}) descontando de "${wPago?.nombre || 'Billetera'}".`, item);
        } else {
          log = generarLog('Creó Billetera/Activo', `Creó ${item.tipo}: "${item.nombre}" con saldo inicial de ${item.monto} ${item.moneda}${tnaNum > 0 ? ` (TNA ${tnaNum}%)` : ''}`, item);
        }

        guardarEnNube({ ...db, activos: [item, ...activosBase], movimientosCaja: movsCajaAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevoActivo({ nombre: '', monto: '', moneda: 'USD', tipo: 'billetera', tna: '', supervisadaARCA: true, origenCompra: 'propio', walletPagoId: '' });
      };

      const registrarIngresoExterno = ({ origen, categoria, detalle, monto, moneda, walletId }) => {
        const origenTrim = (origen || '').trim();
        const montoNum = parseFloat(monto) || 0;
        if (!origenTrim) return alert('Ingresá quién te dio la plata o de dónde vino.');
        if (montoNum <= 0) return alert('Ingresá un monto mayor a 0.');
        if (!walletId) return alert('Elegí la billetera donde ingresó el dinero.');

        const activosAc = procesarReembolsoWallet(walletId, montoNum, moneda || 'ARS', db.activos || []);
        const walletObj = activosAc.find(w => w.id === parseInt(walletId, 10));
        if (!walletObj) return alert('Billetera no encontrada.');

        const tsNow = Date.now();
        const fechaHoy = new Date().toLocaleDateString('es-AR');
        const catLim = categoria || 'Ingreso Personal';
        const detLim = (detalle || '').trim();

        const regIng = {
          id: tsNow,
          fechaTimestamp: tsNow,
          fecha: fechaHoy,
          origen: `${catLim}: ${origenTrim}`,
          origenPuro: origenTrim,
          categoriaPersonal: catLim,
          concepto: detLim || catLim,
          esIngresoPersonal: true,
          monto: montoNum,
          moneda: moneda || 'ARS',
          montoUSD: aUSDBase(montoNum, moneda || 'ARS', db.cotizacionDolar),
          destinoTipo: 'billetera',
          walletId: walletObj.id,
          walletNombre: walletObj.nombre,
          supervisadaARCA: esWalletSupervisadaARCA(walletObj)
        };

        const log = generarLog('Ingreso Personal / Extra', `Recibió ${montoNum} ${regIng.moneda} de "${origenTrim}" (${catLim}${detLim ? ` • ${detLim}` : ''}) en "${walletObj.nombre}".`);
        guardarEnNube({
          ...db,
          activos: activosAc,
          registroIngresos: [regIng, ...(db.registroIngresos || [])],
          actividad: [log, ...(db.actividad || [])].slice(0, 500)
        });
        return true;
      };

      const eliminarIngresoExterno = (mov) => {
        if (!window.confirm(`¿Eliminar el ingreso de "${mov.contraparte}" (${mov.monto} ${mov.moneda})?\n\nTambién se descontará ese monto de "${mov.walletNombre}".`)) return;
        let activosAc = [...(db.activos || [])];
        if (mov.walletId) {
          const op = procesarDescuentoSeguro(mov.walletId, mov.monto, mov.moneda, activosAc);
          if (op.success) activosAc = op.activosActualizados;
        }
        const regFiltrados = (db.registroIngresos || []).filter(r => r.id !== mov.registroIngresoId);
        const log = generarLog('Eliminó Ingreso Personal', `Borró ingreso de "${mov.contraparte}" (${mov.monto} ${mov.moneda}) de "${mov.walletNombre}".`);
        guardarEnNube({ ...db, activos: activosAc, registroIngresos: regFiltrados, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const confirmarRevisionTnaSemanal = (e, huboCambio) => {
        if (e) e.preventDefault();
        const walletActual = revisionTnaCola[0];
        if (!walletActual) return;

        const hoyISO = fechaHoyLocalISO();
        let nuevaTna = parseFloat(walletActual.tna) || 0;
        let nuevoSaldo = parseFloat(walletActual.monto) || 0;
        let detalleLog = `Confirmó que "${walletActual.nombre}" mantiene su tasa en ${nuevaTna}% TNA.`;

        if (huboCambio) {
          nuevaTna = parseFloat(revisionTnaForm.nuevaTna);
          if (isNaN(nuevaTna) || nuevaTna < 0) return alert('Ingresá un porcentaje anual (TNA) válido.');
          const saldoIngresado = parseFloat(revisionTnaForm.saldoReal);
          if (isNaN(saldoIngresado) || saldoIngresado < 0) return alert('Ingresá el saldo real actual que tenés en esta billetera.');
          nuevoSaldo = saldoIngresado;
          detalleLog = `Actualizó "${walletActual.nombre}" a ${nuevaTna}% TNA y ajustó saldo real a ${nuevoSaldo} ${walletActual.moneda}.`;
        }

        const activosAc = (db.activos || []).map(a => a.id === walletActual.id ? {
          ...a,
          tna: nuevaTna,
          monto: nuevoSaldo.toFixed(2),
          ultimoDiaInteres: nuevaTna > 0 ? hoyISO : null,
          tsUltimaRevisionTna: Date.now()
        } : a);

        const log = generarLog('Control Semanal TNA', detalleLog);
        guardarEnNube({ ...db, activos: activosAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setRevisionTnaCola(prev => prev.slice(1));
        setRevisionTnaForm({ cambio: false, nuevaTna: '', saldoReal: '' });
      };

      const procesarTransferenciaInterna = (e) => {
          e.preventDefault();
          if (nuevaTransferencia.origenId === nuevaTransferencia.destinoId) return alert('La billetera origen debe ser distinta al destino.');
          const mTransferir = parseFloat(nuevaTransferencia.monto);
          if (mTransferir <= 0) return alert('Monto inválido.');
          const op = procesarDescuentoSeguro(nuevaTransferencia.origenId, mTransferir, nuevaTransferencia.moneda, db.activos);
          if (!op.success) return alert(op.msg);
          const activosPost = procesarReembolsoWallet(nuevaTransferencia.destinoId, mTransferir, nuevaTransferencia.moneda, op.activosActualizados);
          const wOrigen = db.activos.find(a => a.id === parseInt(nuevaTransferencia.origenId, 10));
          const wDestino = db.activos.find(a => a.id === parseInt(nuevaTransferencia.destinoId, 10));
          const nOrigen = wOrigen?.nombre || 'Origen';
          const nDestino = wDestino?.nombre || 'Destino';
          const tsNow = Date.now();
          const movTr = {
            id: tsNow,
            fechaTimestamp: tsNow,
            fecha: new Date().toLocaleDateString('es-AR'),
            tipo: 'transferencia',
            categoria: 'Transferencia Interna',
            contraparte: `${nOrigen} → ${nDestino}`,
            detalle: `Transfirió ${mTransferir} ${nuevaTransferencia.moneda} de "${nOrigen}" hacia "${nDestino}".`,
            monto: mTransferir,
            moneda: nuevaTransferencia.moneda,
            montoUSD: aUSDBase(mTransferir, nuevaTransferencia.moneda, db.cotizacionDolar),
            walletId: wOrigen?.id || null,
            walletNombre: nOrigen,
            walletDestinoId: wDestino?.id || null,
            walletDestinoNombre: nDestino,
            supervisadaARCA: esWalletSupervisadaARCA(wOrigen)
          };
          const log = generarLog('Movimiento Interno', `Transfirió ${mTransferir} ${nuevaTransferencia.moneda} de "${nOrigen}" hacia "${nDestino}".`);
          guardarEnNube({ ...db, activos: activosPost, movimientosCaja: [movTr, ...(db.movimientosCaja || [])], actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setNuevaTransferencia({ origenId: '', destinoId: '', monto: '', moneda: 'ARS' });
      };

      useEffect(() => {
        const cfg = db.configComercial;
        if (!cfg || typeof cfg !== 'object') return;
        const firma = JSON.stringify(cfg);
        if (firma === ultimaConfigAplicadaRef.current) return;
        ultimaConfigAplicadaRef.current = firma;

        if (cfg.cuotas) {
          setCalcCuotas(prev => ({
            ...prev,
            extraDolar: cfg.cuotas.extraDolar !== undefined ? String(cfg.cuotas.extraDolar) : prev.extraDolar,
            redondeo: cfg.cuotas.redondeo !== undefined ? String(cfg.cuotas.redondeo) : prev.redondeo,
            planes: Array.isArray(cfg.cuotas.planes) && cfg.cuotas.planes.length > 0 ? cfg.cuotas.planes : prev.planes
          }));
        }
        if (cfg.baterias) {
          setCotizador(prev => ({
            ...prev,
            modoCalculo: cfg.baterias.modoCalculo || prev.modoCalculo,
            gananciaObjetivoUSD: cfg.baterias.gananciaObjetivoUSD !== undefined ? String(cfg.baterias.gananciaObjetivoUSD) : prev.gananciaObjetivoUSD,
            escalonUSD: cfg.baterias.escalonUSD !== undefined ? String(cfg.baterias.escalonUSD) : prev.escalonUSD,
            multGremio: cfg.baterias.multGremio !== undefined ? String(cfg.baterias.multGremio) : prev.multGremio,
            baseGremioUSD: cfg.baterias.baseGremioUSD !== undefined ? String(cfg.baterias.baseGremioUSD) : prev.baseGremioUSD,
            redondeoARS: cfg.baterias.redondeoARS !== undefined ? String(cfg.baterias.redondeoARS) : prev.redondeoARS,
            preciosManualesARS: cfg.baterias.preciosManualesARS && typeof cfg.baterias.preciosManualesARS === 'object' ? cfg.baterias.preciosManualesARS : prev.preciosManualesARS
          }));
        }
      }, [db.configComercial]);

      const guardarConfigComercialNube = async (seccion) => {
        const cfgActual = db.configComercial && typeof db.configComercial === 'object' ? db.configComercial : {};
        const nuevaCfg = { ...cfgActual };
        let textoLog = '';

        if (seccion === 'cuotas') {
          nuevaCfg.cuotas = {
            extraDolar: String(calcCuotas.extraDolar ?? '100'),
            redondeo: String(calcCuotas.redondeo ?? '100'),
            planes: (calcCuotas.planes || []).map(p => ({
              cuotas: parseInt(p.cuotas),
              recargo: parseFloat(p.recargo) || 0,
              activo: !!p.activo
            }))
          };
          const resumenPlanes = nuevaCfg.cuotas.planes.filter(p => p.activo).map(p => `${p.cuotas}c:+${p.recargo}%`).join(', ');
          textoLog = `Guardó tasas Posnet en la nube (Extra dólar: +$${nuevaCfg.cuotas.extraDolar} • ${resumenPlanes}).`;
        } else {
          nuevaCfg.baterias = {
            modoCalculo: cotizador.modoCalculo || 'escalera',
            gananciaObjetivoUSD: String(cotizador.gananciaObjetivoUSD ?? '19'),
            escalonUSD: String(cotizador.escalonUSD ?? '3.5'),
            multGremio: String(cotizador.multGremio ?? '2.5'),
            baseGremioUSD: String(cotizador.baseGremioUSD ?? '10'),
            redondeoARS: String(cotizador.redondeoARS ?? '1000'),
            preciosManualesARS: cotizador.preciosManualesARS || {}
          };
          const cantManuales = Object.values(nuevaCfg.baterias.preciosManualesARS).filter(v => v !== '' && v !== undefined).length;
          textoLog = `Guardó config de Baterías en la nube (Modo: ${nuevaCfg.baterias.modoCalculo} • Base: +${nuevaCfg.baterias.gananciaObjetivoUSD} USD • ${cantManuales} precios manuales).`;
        }

        const log = generarLog('Actualizó Config Comercial', textoLog);
        const ok = await guardarEnNube({ ...db, configComercial: nuevaCfg, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        if (ok) {
          setConfigGuardadaOk(seccion);
          setTimeout(() => setConfigGuardadaOk(prev => (prev === seccion ? '' : prev)), 2500);
        }
      };

      const abrirArqueoBilleteras = () => {
        if (billeterasDisponibles.length === 0) return alert('No tenés billeteras líquidas cargadas para cuadrar.');
        const mapaInicial = {};
        billeterasDisponibles.forEach(w => {
          mapaInicial[w.id] = String(w.monto);
        });
        setArqueoSaldos(mapaInicial);
        setArqueoAbierto(true);
      };

      const procesarArqueoBilleteras = async (e) => {
        e.preventDefault();
        const cambios = [];
        const activosAc = (db.activos || []).map(a => {
          if (a.tipo === 'activo') return a;
          const rawVal = arqueoSaldos[a.id];
          if (rawVal === undefined || rawVal === '') return a;
          const nvoSaldo = parseFloat(rawVal);
          const antSaldo = parseFloat(a.monto) || 0;
          if (isNaN(nvoSaldo) || nvoSaldo < 0) return a;
          const diff = redondear(nvoSaldo - antSaldo);
          if (Math.abs(diff) >= 0.01) {
            cambios.push({
              nombre: a.nombre,
              moneda: a.moneda,
              anterior: antSaldo,
              nuevo: nvoSaldo,
              diff
            });
            return { ...a, monto: nvoSaldo.toFixed(2) };
          }
          return a;
        });

        if (cambios.length === 0) {
          setArqueoAbierto(false);
          return alert('Todas las billeteras ya coincidían exacto. No hubo cambios.');
        }

        const resumenTexto = cambios.map(c =>
          `• ${c.nombre}: ${c.anterior.toLocaleString('es-AR')} → ${c.nuevo.toLocaleString('es-AR')} ${c.moneda} (${c.diff > 0 ? '+' : ''}${c.diff.toLocaleString('es-AR')})`
        ).join('\n');

        if (!window.confirm(`¿Confirmás cuadrar ${cambios.length} ${cambios.length === 1 ? 'billetera' : 'billeteras'}?\n\n${resumenTexto}`)) return;

        const detalleLog = cambios.map(c =>
          `${c.nombre}: ${c.anterior} → ${c.nuevo} ${c.moneda} (${c.diff > 0 ? '+' : ''}${c.diff})`
        ).join(' | ');
        const log = generarLog('Arqueo de Caja (Cuadrar)', `Ajustó ${cambios.length} billetera(s): ${detalleLog}.`);
        const ok = await guardarEnNube({ ...db, activos: activosAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        if (ok) setArqueoAbierto(false);
      };
      
      const procesarLiquidacionActivo = (e) => {
        e.preventDefault();
        if (!liquidandoActivo) return;
        if (!liquidandoActivo.walletDestinoId) return alert('Elegí la billetera donde ingresa el dinero.');
        const montoReal = parseFloat(liquidandoActivo.montoReal);
        if (isNaN(montoReal) || montoReal <= 0) return alert('Ingresá un monto real de liquidación mayor a 0.');

        const walletDest = (db.activos || []).find(w => w.id === parseInt(liquidandoActivo.walletDestinoId));
        if (!walletDest) return alert('Billetera destino no encontrada.');

        const monReal = liquidandoActivo.monedaReal || 'USD';
        const valDeclaradoUSD = aUSDBase(liquidandoActivo.monto, liquidandoActivo.moneda, db.cotizacionDolar);
        const valRealUSD = aUSDBase(montoReal, monReal, db.cotizacionDolar);
        const diffUSD = redondear(valRealUSD - valDeclaradoUSD);
        const txtDiff = diffUSD === 0
          ? 'mismo valor declarado'
          : (diffUSD > 0 ? `+U$D ${diffUSD} por encima del declarado` : `-U$D ${Math.abs(diffUSD)} por debajo del declarado`);

        if (!window.confirm(`¿Confirmás liquidar "${liquidandoActivo.nombre}" por ${montoReal.toLocaleString('es-AR')} ${monReal}?\n\n• Entra a: ${walletDest.nombre}\n• Diferencia: ${txtDiff}\n• El activo físico se dará de baja.`)) return;

        const activosConIngreso = procesarReembolsoWallet(liquidandoActivo.walletDestinoId, montoReal, monReal, db.activos);
        const activosFinales = activosConIngreso.filter(a => a.id !== liquidandoActivo.id);

        const log = generarLog('Liquidó Activo Físico', `Vendió "${liquidandoActivo.nombre}" (declarado: ${liquidandoActivo.monto} ${liquidandoActivo.moneda}) por ${montoReal} ${monReal} (${txtDiff}). Ingresó a "${walletDest.nombre}".`, { activo: liquidandoActivo, montoReal, monReal, destino: walletDest.nombre });
        const tsLiqNow = Date.now();
        const regIngresoLiq = {
          id: tsLiqNow,
          fechaTimestamp: tsLiqNow,
          fecha: new Date().toLocaleDateString('es-AR'),
          origen: `Liquidación: ${liquidandoActivo.nombre}`,
          concepto: 'Venta de activo físico',
          monto: montoReal,
          moneda: monReal,
          montoUSD: valRealUSD,
          destinoTipo: 'billetera',
          walletId: walletDest.id,
          walletNombre: walletDest.nombre,
          supervisadaARCA: esWalletSupervisadaARCA(walletDest)
        };
        guardarEnNube({ ...db, activos: activosFinales, registroIngresos: [regIngresoLiq, ...(db.registroIngresos || [])], actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setLiquidandoActivo(null);
      };
      
      const agregarGastoPuntual = (e) => {
        e.preventDefault();
        if (!nuevoGastoPuntual.walletId || !nuevoGastoPuntual.concepto) return alert('Completá los datos.');
        const op = procesarDescuentoSeguro(nuevoGastoPuntual.walletId, nuevoGastoPuntual.monto, nuevoGastoPuntual.moneda, db.activos);
        if (!op.success) return alert(op.msg);
        const walletUsada = db.activos.find(w => w.id === parseInt(nuevoGastoPuntual.walletId));
        const conceptoTrim = nuevoGastoPuntual.concepto.trim();
        const detalleTrim = (nuevoGastoPuntual.detalle || '').trim();
        const ambitoVal = nuevoGastoPuntual.ambito || 'personal';
        const dHoy = new Date();
        const mesActualStr = `${dHoy.getFullYear()}-${String(dHoy.getMonth() + 1).padStart(2, '0')}`;
        const item = {
          id: Date.now(),
          fechaTimestamp: Date.now(),
          mesKey: mesActualStr,
          concepto: conceptoTrim,
          detalle: detalleTrim,
          ambito: ambitoVal,
          monto: parseFloat(nuevoGastoPuntual.monto) || 0,
          moneda: nuevoGastoPuntual.moneda,
          fecha: dHoy.toLocaleDateString('es-AR'),
          pagadoCon: walletUsada?.nombre || 'Desconocido',
          walletIdOriginal: walletUsada?.id
        };
        const nuevasCats = [...new Set([conceptoTrim, ...(db.historiaConceptos || [])])];
        const etqAmb = ambitoVal === 'trabajo' ? 'Trabajo' : 'Personal';
        const log = generarLog('Creó Gasto Suelto', `Registró gasto [${etqAmb}] en "${item.concepto}"${detalleTrim ? ` (${detalleTrim})` : ''} por ${item.monto} ${item.moneda}. Pagado con ${item.pagadoCon}.`, item);
        guardarEnNube({ ...db, activos: op.activosActualizados, gastosPuntuales: [item, ...(db.gastosPuntuales || [])], historiaConceptos: nuevasCats, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevoGastoPuntual({ concepto: '', detalle: '', ambito: ambitoVal, monto: '', moneda: 'ARS', walletId: nuevoGastoPuntual.walletId });
        setMostrarInputConceptoLibre(false);
      };

      const eliminarGastoPuntual = (itemGasto) => {
        if(window.confirm(`¿Eliminar gasto de ${itemGasto.concepto}? El dinero será reembolsado a ${itemGasto.pagadoCon}.`)){
            const activosReembolsados = procesarReembolsoWallet(itemGasto.walletIdOriginal, itemGasto.monto, itemGasto.moneda, db.activos);
            const log = generarLog('Eliminó Gasto Suelto', `Eliminó gasto de "${itemGasto.concepto}" por ${itemGasto.monto} ${itemGasto.moneda}. Dinero reembolsado a ${itemGasto.pagadoCon}.`, itemGasto);
            guardarEnNube({ ...db, activos: activosReembolsados, gastosPuntuales: db.gastosPuntuales.filter(x => x.id !== itemGasto.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        }
      };

      const procesarEdicionGastoPuntual = (e) => {
        e.preventDefault();
        if (!window.confirm(`¿Confirmás guardar los cambios en el gasto "${editandoGastoPuntual.concepto}"?`)) return;
        const gastoOrig = db.gastosPuntuales.find(g => g.id === editandoGastoPuntual.id);
        const activosReemb = procesarReembolsoWallet(gastoOrig.walletIdOriginal, gastoOrig.monto, gastoOrig.moneda, db.activos);
        const opNuevo = procesarDescuentoSeguro(editandoGastoPuntual.walletIdOriginal, editandoGastoPuntual.monto, editandoGastoPuntual.moneda, activosReemb);
        if (!opNuevo.success) return alert(opNuevo.msg + " (El gasto original no se modificó).");
        const nombreWalletNueva = opNuevo.activosActualizados.find(w => w.id === parseInt(editandoGastoPuntual.walletIdOriginal))?.nombre;
        const detalleTrim = (editandoGastoPuntual.detalle || '').trim();
        const ambitoVal = editandoGastoPuntual.ambito || 'personal';
        const gastosAc = db.gastosPuntuales.map(g => {
            if (g.id === editandoGastoPuntual.id) return { ...g, concepto: editandoGastoPuntual.concepto, detalle: detalleTrim, ambito: ambitoVal, monto: parseFloat(editandoGastoPuntual.monto), moneda: editandoGastoPuntual.moneda, walletIdOriginal: parseInt(editandoGastoPuntual.walletIdOriginal), pagadoCon: nombreWalletNueva };
            return g;
        });
        const log = generarLog('Editó Gasto Suelto', `Editó gasto a "${editandoGastoPuntual.concepto}" [${ambitoVal === 'trabajo' ? 'Trabajo' : 'Personal'}]${detalleTrim ? ` (${detalleTrim})` : ''}. Monto: ${editandoGastoPuntual.monto}.`, { original: gastoOrig, nuevo: editandoGastoPuntual });
        guardarEnNube({ ...db, activos: opNuevo.activosActualizados, gastosPuntuales: gastosAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setEditandoGastoPuntual(null);
      };

      const agregarGastoFijo = (e) => {
        e.preventDefault();
        const ambitoVal = nuevoGastoFijo.ambito || 'personal';
        const item = {
          id: Date.now(), concepto: nuevoGastoFijo.concepto.trim(), ambito: ambitoVal, monto: parseFloat(nuevoGastoFijo.monto) || 0, moneda: nuevoGastoFijo.moneda, tipo: nuevoGastoFijo.tipo, diaVencimiento: nuevoGastoFijo.diaVencimiento,
          cuotasTotales: nuevoGastoFijo.tipo === 'cuotas' ? parseInt(nuevoGastoFijo.cuotasTotales) || 1 : null, cuotasPagadas: nuevoGastoFijo.tipo === 'cuotas' ? 0 : null, ultimoPago: null
        };
        const log = generarLog('Creó Gasto Fijo', `Registró "${item.concepto}" [${ambitoVal === 'trabajo' ? 'Trabajo' : 'Personal'}] por ${item.monto} ${item.moneda}.`, item);
        guardarEnNube({ ...db, gastosFijos: [item, ...(db.gastosFijos || [])], actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevoGastoFijo({ concepto: '', ambito: ambitoVal, monto: '', moneda: 'ARS', tipo: 'fijo', cuotasTotales: '3', diaVencimiento: '1' });
      };

      const esGastoFijoActivo = (g) => !(g.tipo === 'cuotas' && g.cuotasTotales && (parseInt(g.cuotasPagadas) || 0) >= parseInt(g.cuotasTotales));
      const estaPagadoEsteMes = (itemFijo) => {
        const hoy = new Date();
        const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
        if (itemFijo.ultimoPagoMes) return itemFijo.ultimoPagoMes === mesActual;
        if (itemFijo.ultimoPagoTs) {
          const d = new Date(itemFijo.ultimoPagoTs);
          return d.getFullYear() === hoy.getFullYear() && d.getMonth() === hoy.getMonth();
        }
        if (itemFijo.ultimoPago) {
          const partes = String(itemFijo.ultimoPago).split('/').map(Number);
          if (partes.length === 3) {
            const anio = partes[2] < 100 ? 2000 + partes[2] : partes[2];
            const mesIdx = partes[1] > 12 ? (partes[0] - 1) : (partes[1] - 1);
            if (anio === hoy.getFullYear() && mesIdx === hoy.getMonth()) return true;
          }
        }
        return false;
      };

      const obtenerEstadoGastoFijo = (itemFijo) => {
        if (itemFijo.tipo === 'cuotas' && itemFijo.cuotasTotales && itemFijo.cuotasPagadas >= itemFijo.cuotasTotales) {
          return { codigo: 'completado', texto: 'COMPLETADO', color: 'verde' };
        }
        if (estaPagadoEsteMes(itemFijo)) {
          return { codigo: 'pagado', texto: `PAGADO (${itemFijo.ultimoPago || 'Este mes'})`, color: 'verde' };
        }
        const hoyDia = new Date().getDate();
        const diaVenc = parseInt(itemFijo.diaVencimiento) || 1;
        const diff = diaVenc - hoyDia;
        if (diff === 0) return { codigo: 'vence_hoy', texto: 'VENCE HOY', color: 'rojo' };
        if (diff < 0) return { codigo: 'vencido', texto: `VENCIDO (Día ${diaVenc})`, color: 'rojo' };
        if (diff <= 5) return { codigo: 'por_vencer', texto: `Vence en ${diff} ${diff === 1 ? 'día' : 'días'}`, color: 'amarillo' };
        return { codigo: 'pendiente', texto: `Día ${diaVenc} (Faltan ${diff}d)`, color: 'neutro' };
      };

      const procesarPagoFijo = (itemFijo) => {
        if (!pagoActivo.walletId) return alert('Elegí una billetera.');
        const op = procesarDescuentoSeguro(pagoActivo.walletId, itemFijo.monto, itemFijo.moneda, db.activos);
        if (!op.success) return alert(op.msg);
        const hoy = new Date();
        const fechaHoy = hoy.toLocaleDateString('es-AR');
        const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
        const walletUsada = op.activosActualizados.find(w => w.id === parseInt(pagoActivo.walletId))?.nombre || 'Billetera';
        const nuevoRegPago = { id: Date.now(), fecha: fechaHoy, monto: itemFijo.monto, moneda: itemFijo.moneda, pagadoCon: walletUsada };
        const gastosFijosAc = db.gastosFijos.map(g => {
          if (g.id === itemFijo.id) {
            return {
              ...g,
              cuotasPagadas: g.tipo === 'cuotas' ? g.cuotasPagadas + 1 : g.cuotasPagadas,
              ultimoPago: fechaHoy,
              ultimoPagoMes: mesActual,
              ultimoPagoTs: Date.now(),
              ultimoPagoWallet: walletUsada,
              historialPagos: [nuevoRegPago, ...(g.historialPagos || [])]
            };
          }
          return g;
        });
        const log = generarLog('Efectuó Pago', `Pagó "${itemFijo.concepto}" (${itemFijo.monto} ${itemFijo.moneda}) desde ${walletUsada}.`, itemFijo);
        guardarEnNube({ ...db, activos: op.activosActualizados, gastosFijos: gastosFijosAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setPagoActivo({ idGasto: null, walletId: '' });
      };

      const agregarDeuda = (e) => {
        e.preventDefault();
        const montoNuevo = parseFloat(nuevaDeuda.monto) || 0;
        const motivoTrim = nuevaDeuda.motivo.trim();
        const fechaHoy = new Date().toLocaleDateString();
        let deudasAc = [...(db.deudas || [])];
        const idx = deudasAc.findIndex(d => d.acreedor.trim().toLowerCase() === nuevaDeuda.acreedor.trim().toLowerCase() && d.moneda === nuevaDeuda.moneda);
        const nvoMov = { id: Date.now(), fecha: fechaHoy, motivo: motivoTrim, monto: montoNuevo, moneda: nuevaDeuda.moneda, tipo: 'cargo' };

        let log;
        if (idx !== -1) {
          const movsPrevios = Array.isArray(deudasAc[idx].movimientos) && deudasAc[idx].movimientos.length > 0
            ? deudasAc[idx].movimientos
            : [{ id: deudasAc[idx].id, fecha: deudasAc[idx].fecha || fechaHoy, motivo: deudasAc[idx].motivo || 'Saldo inicial', monto: parseFloat(deudasAc[idx].monto), moneda: deudasAc[idx].moneda, tipo: 'cargo' }];
          deudasAc[idx].monto = (parseFloat(deudasAc[idx].monto) + montoNuevo).toFixed(2);
          deudasAc[idx].motivo = `${movsPrevios.filter(m => m.tipo === 'cargo').length + 1} préstamos acumulados (Últ: ${motivoTrim})`;
          deudasAc[idx].movimientos = [nvoMov, ...movsPrevios];
          log = generarLog('Aumentó Deuda', `Le sumó ${montoNuevo} ${nuevaDeuda.moneda} a la deuda con "${deudasAc[idx].acreedor}" (${motivoTrim}).`, deudasAc[idx]);
        } else {
          const item = { id: Date.now(), acreedor: nuevaDeuda.acreedor.trim(), motivo: motivoTrim, monto: montoNuevo.toFixed(2), moneda: nuevaDeuda.moneda, fecha: fechaHoy, movimientos: [nvoMov] };
          deudasAc.unshift(item);
          log = generarLog('Creó Deuda', `Deuda con "${item.acreedor}" por ${item.monto} ${item.moneda} (${motivoTrim}).`, item);
        }
        guardarEnNube({ ...db, deudas: deudasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevaDeuda({ acreedor: '', motivo: '', monto: '', moneda: 'USD' });
      };

      const procesarPagoDeudaLibre = (itemDeuda) => {
        if (!pagoDeudaActivo.walletId || !pagoDeudaActivo.montoAbono) return alert('Completá los datos.');
        const abonoFisico = parseFloat(pagoDeudaActivo.montoAbono);
        if (abonoFisico <= 0) return alert('Monto inválido.');
        let abonoConvertido = abonoFisico;
        if (pagoDeudaActivo.monedaAbono === 'ARS' && itemDeuda.moneda === 'USD') abonoConvertido = abonoFisico / db.cotizacionDolar;
        if (pagoDeudaActivo.monedaAbono === 'USD' && itemDeuda.moneda === 'ARS') abonoConvertido = abonoFisico * db.cotizacionDolar;

        if (redondear(abonoConvertido) > parseFloat(itemDeuda.monto) + 0.5) return alert(`Intento de sobrepago.`);
        const op = procesarDescuentoSeguro(pagoDeudaActivo.walletId, abonoFisico, pagoDeudaActivo.monedaAbono, db.activos);
        if (!op.success) return alert(op.msg);

        const tsNow = Date.now();
        const fechaHoy = new Date().toLocaleDateString('es-AR');
        const wUsada = op.activosActualizados.find(w => w.id === parseInt(pagoDeudaActivo.walletId))?.nombre || 'Billetera';
        const nvoMonto = parseFloat(itemDeuda.monto) - abonoConvertido;
        const movAbono = {
          id: tsNow,
          fechaTimestamp: tsNow,
          fecha: fechaHoy,
          motivo: `Abono desde ${wUsada} (${abonoFisico} ${pagoDeudaActivo.monedaAbono})`,
          monto: abonoConvertido,
          moneda: itemDeuda.moneda,
          montoOriginal: abonoFisico,
          monedaOriginal: pagoDeudaActivo.monedaAbono,
          montoUSD: aUSDBase(abonoFisico, pagoDeudaActivo.monedaAbono, db.cotizacionDolar),
          walletNombre: wUsada,
          tipo: 'abono'
        };

        const movsBase = Array.isArray(itemDeuda.movimientos) && itemDeuda.movimientos.length > 0
          ? itemDeuda.movimientos
          : [{ id: itemDeuda.id, fecha: itemDeuda.fecha || fechaHoy, motivo: itemDeuda.motivo || 'Saldo inicial', monto: parseFloat(itemDeuda.monto), moneda: itemDeuda.moneda, tipo: 'cargo' }];
        const movsActualizados = [movAbono, ...movsBase];

        const umbralCierre = itemDeuda.moneda === 'ARS' ? 10 : 0.05;
        let deudasAc = [];
        let deudasPagadasAc = [...(db.deudasPagadas || [])];

        if (nvoMonto <= umbralCierre) {
          deudasAc = (db.deudas || []).filter(d => d.id !== itemDeuda.id);
          const totalSaldado = movsActualizados
            .filter(m => m.tipo === 'abono')
            .reduce((acc, m) => acc + (parseFloat(m.monto) || 0), 0);
          deudasPagadasAc.unshift({
            ...itemDeuda,
            monto: 0,
            totalPagado: itemDeuda.moneda === 'ARS' ? Math.round(totalSaldado) : redondear(totalSaldado),
            fechaCancelacion: fechaHoy,
            fechaCancelacionTs: tsNow,
            movimientos: movsActualizados
          });
        } else {
          deudasAc = (db.deudas || []).map(d => d.id === itemDeuda.id ? {
            ...d,
            monto: itemDeuda.moneda === 'ARS' ? Math.round(nvoMonto) : nvoMonto.toFixed(4),
            movimientos: movsActualizados
          } : d);
        }

        const log = generarLog('Abonó a Deuda', `Pagó ${abonoFisico} ${pagoDeudaActivo.monedaAbono} a "${itemDeuda.acreedor}" desde ${wUsada}. Restan ${Math.max(0, nvoMonto).toFixed(2)} ${itemDeuda.moneda}.`);
        guardarEnNube({ ...db, activos: op.activosActualizados, deudas: deudasAc, deudasPagadas: deudasPagadasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setPagoDeudaActivo({ idDeuda: null, walletId: '', montoAbono: '', monedaAbono: 'ARS' });
      };

      const agregarDeudaCobrar = (e) => {
        e.preventDefault();
        if (!nuevaDeudaCobrar.walletId) return alert('Seleccioná la billetera de origen.');
        const montoPrestado = parseFloat(nuevaDeudaCobrar.monto) || 0;
        const mon = nuevaDeudaCobrar.moneda || 'USD';
        const op = procesarDescuentoSeguro(nuevaDeudaCobrar.walletId, montoPrestado, mon, db.activos);
        if (!op.success) return alert(op.msg);

        let deudasAc = [...(db.deudasCobrar || [])];
        const idx = deudasAc.findIndex(d => d.deudor.trim().toLowerCase() === nuevaDeudaCobrar.deudor.trim().toLowerCase() && d.motivo.trim().toLowerCase() === nuevaDeudaCobrar.motivo.trim().toLowerCase() && d.moneda === mon);
        const nvoMov = { id: Date.now(), fecha: new Date().toLocaleDateString(), titulo: `Préstamo manual`, detalle: `Original: ${montoPrestado} ${mon}`, monto: montoPrestado, moneda: mon, tipo: 'cargo' };

        let log;
        if (idx !== -1) {
          deudasAc[idx].monto = redondear(parseFloat(deudasAc[idx].monto) + montoPrestado);
          deudasAc[idx].movimientos = [nvoMov, ...(deudasAc[idx].movimientos || [])];
          log = generarLog('Aumentó Deuda a Favor', `Prestó ${montoPrestado} ${mon} a "${deudasAc[idx].deudor}".`, deudasAc[idx]);
        } else {
          const item = { id: Date.now(), fechaTimestamp: Date.now(), deudor: nuevaDeudaCobrar.deudor.trim(), motivo: nuevaDeudaCobrar.motivo.trim(), monto: redondear(montoPrestado), moneda: mon, fecha: new Date().toLocaleDateString(), movimientos: [nvoMov] };
          deudasAc.unshift(item);
          log = generarLog('Creó Cuenta a Cobrar', `Prestó ${montoPrestado} ${mon} a "${item.deudor}".`, item);
        }
        guardarEnNube({ ...db, activos: op.activosActualizados, deudasCobrar: deudasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevaDeudaCobrar({ deudor: '', motivo: '', monto: '', moneda: 'USD', walletId: '' });
      };

      const calcularDesgloseMovCobrar = (itemDeuda, mov) => {
        const coti = parseFloat(db.cotizacionDolar) || 1500;
        const monMov = mov.moneda || 'USD';
        const valRaw = parseFloat(mov.monto !== undefined ? mov.monto : mov.montoUSD) || 0;
        const valUSD = aUSDBase(valRaw, monMov, coti);

        if (mov.tipo === 'abono') {
          return { valUSD, repUSD: 0, ganUSD: 0, esAbono: true, imputacion: mov.imputacion || 'proporcional' };
        }

        if (mov.costoRepuestoUSD !== undefined && mov.costoRepuestoUSD !== null) {
          const repUSD = Math.min(valUSD, Math.max(0, parseFloat(mov.costoRepuestoUSD) || 0));
          return { valUSD, repUSD, ganUSD: Math.max(0, valUSD - repUSD), esAbono: false };
        }

        // Compatibilidad con movimientos cargados antes de este nivel (cruza por IMEI o título contra reparacionesFin)
        const det = mov.detalle || '';
        const tit = (mov.titulo || '').toLowerCase();
        const motLow = (itemDeuda.motivo || '').toLowerCase();
        const deudLow = (itemDeuda.deudor || '').toLowerCase();
        if (motLow.includes('venta') || motLow.includes('cargador') || motLow.includes('bonus') || deudLow.includes('ventas')) {
          return { valUSD, repUSD: 0, ganUSD: valUSD, esAbono: false };
        }
        const esCuentaTallerOGremio = motLow.includes('reparaci') || motLow.includes('50%') || motLow.includes('taller') || motLow.includes('gremio') || det.includes('Rep (');

        if (esCuentaTallerOGremio) {
          const matchImei = det.match(/\b\d{15}\b/);
          let repMatch = null;
          if (matchImei) {
            repMatch = (db.reparacionesFin || []).find(r => r.equipoOriginal?.imei === matchImei[0]);
          }
          if (!repMatch) {
            repMatch = (db.reparacionesFin || []).find(r => {
              const mod = (r.equipoOriginal?.modelo || '').toLowerCase().trim();
              const prop = (r.equipoOriginal?.origen === 'cliente' ? r.equipoOriginal?.clienteNombre : r.equipoOriginal?.gremio || '').toLowerCase().trim();
              if (!mod || !tit.includes(mod)) return false;
              const matchProp = !prop || tit.includes(prop) || (itemDeuda.deudor || '').toLowerCase().includes(prop);
              return matchProp && (!mov.fecha || r.fecha === mov.fecha);
            });
          }
          if (repMatch) {
            const costoR = parseFloat(repMatch.costoRepuestoUSD) || 0;
            if (repMatch.equipoOriginal?.origen === 'gremio') {
              const repUSD = Math.min(valUSD, costoR);
              return { valUSD, repUSD, ganUSD: Math.max(0, valUSD - repUSD), esAbono: false };
            } else {
              const totR = parseFloat(repMatch.montoCobrado) || 0;
              const ganNetaR = Math.max(0, totR - costoR);
              const miParteTotR = costoR + (ganNetaR / 2);
              const propRep = miParteTotR > 0 ? (costoR / miParteTotR) : 0;
              const repUSD = Math.min(valUSD, valUSD * propRep);
              return { valUSD, repUSD, ganUSD: Math.max(0, valUSD - repUSD), esAbono: false };
            }
          }
        }

        return { valUSD, repUSD: 0, ganUSD: valUSD, esAbono: false };
      };

      const calcularDesgloseGananciaDeuda = (itemDeuda) => {
        const coti = parseFloat(db.cotizacionDolar) || 1500;
        const saldoActualUSD = aUSDBase(itemDeuda.monto, itemDeuda.moneda || 'USD', coti);
        const movs = Array.isArray(itemDeuda.movimientos) ? itemDeuda.movimientos : [];

        let repCargos = 0;
        let ganCargos = 0;
        let abonosRep = 0;
        let abonosGan = 0;
        let abonosProp = 0;

        movs.forEach(m => {
          const info = calcularDesgloseMovCobrar(itemDeuda, m);
          if (info.esAbono) {
            if (info.imputacion === 'repuestos') abonosRep += info.valUSD;
            else if (info.imputacion === 'ganancia') abonosGan += info.valUSD;
            else abonosProp += info.valUSD;
          } else {
            repCargos += info.repUSD;
            ganCargos += info.ganUSD;
          }
        });

        let repRest = repCargos;
        let ganRest = ganCargos;

        if (abonosRep > 0) {
          const desc = Math.min(repRest, abonosRep);
          repRest -= desc;
          const sobra = abonosRep - desc;
          if (sobra > 0) ganRest = Math.max(0, ganRest - sobra);
        }
        if (abonosGan > 0) {
          const desc = Math.min(ganRest, abonosGan);
          ganRest -= desc;
          const sobra = abonosGan - desc;
          if (sobra > 0) repRest = Math.max(0, repRest - sobra);
        }
        if (abonosProp > 0 && (repRest + ganRest) > 0.001) {
          const totR = repRest + ganRest;
          const factor = Math.max(0, 1 - (abonosProp / totR));
          repRest *= factor;
          ganRest *= factor;
        }

        const sumaCalc = repRest + ganRest;
        let repFinal = 0;
        let ganFinal = saldoActualUSD;

        if (sumaCalc > 0.01) {
          if (saldoActualUSD < sumaCalc - 0.05) {
            const factor = saldoActualUSD / sumaCalc;
            repFinal = repRest * factor;
            ganFinal = ganRest * factor;
          } else {
            repFinal = Math.min(saldoActualUSD, repRest);
            ganFinal = Math.max(0, saldoActualUSD - repFinal);
          }
        }

        return {
          totalUSD: saldoActualUSD,
          repuestosUSD: redondear(repFinal),
          gananciaUSD: redondear(ganFinal),
          tieneRepuestos: repFinal > 0.01 || repCargos > 0.01
        };
      };

      const procesarCobroDeudaLibre = (itemDeuda) => {
        const dest = cobroDeudaActivo.destinoTipo || 'billetera';
        if (!cobroDeudaActivo.montoCobro) return alert('Ingresá el monto.');
        if (dest === 'billetera' && !cobroDeudaActivo.walletId) return alert('Elegí la billetera donde entra la plata.');
        if (dest === 'proveedor' && !cobroDeudaActivo.deudaProveedorId) return alert('Elegí la deuda de proveedor a descontar.');

        const cobroFisico = parseFloat(cobroDeudaActivo.montoCobro);
        if (cobroFisico <= 0) return alert('Monto inválido.');

        const monedaDeuda = itemDeuda.moneda || 'USD';
        let abonoConvertido = cobroFisico;
        if (cobroDeudaActivo.monedaCobro === 'ARS' && monedaDeuda === 'USD') abonoConvertido = cobroFisico / db.cotizacionDolar;
        if (cobroDeudaActivo.monedaCobro === 'USD' && monedaDeuda === 'ARS') abonoConvertido = cobroFisico * db.cotizacionDolar;

        if (redondear(abonoConvertido) > parseFloat(itemDeuda.monto) + 0.5) return alert('No podés cobrar más de lo que te deben.');

        let activosAc = [...(db.activos || [])];
        let deudasPagarAc = [...(db.deudas || [])];
        let deudasPagadasAc = [...(db.deudasPagadas || [])];
        let tituloDestino = '';
        let textoLogDestino = '';
        const imp = cobroDeudaActivo.imputacion || 'proporcional';
        const etqImp = imp === 'ganancia' ? ' [Ganancia]' : imp === 'repuestos' ? ' [Repuestos]' : '';

        if (dest === 'billetera') {
          activosAc = procesarReembolsoWallet(cobroDeudaActivo.walletId, cobroFisico, cobroDeudaActivo.monedaCobro, activosAc);
          const wUsada = activosAc.find(w => w.id === parseInt(cobroDeudaActivo.walletId))?.nombre || 'Billetera';
          tituloDestino = `Pago recibido a ${wUsada}${etqImp}`; textoLogDestino = `Entró a ${wUsada}`;
        } else if (dest === 'proveedor') {
          const deudaProv = deudasPagarAc.find(d => d.id === parseInt(cobroDeudaActivo.deudaProveedorId));
          if (!deudaProv) return alert('Deuda de proveedor no encontrada.');
          let abonoEnMonProv = cobroFisico;
          if (cobroDeudaActivo.monedaCobro === 'ARS' && deudaProv.moneda === 'USD') abonoEnMonProv = cobroFisico / db.cotizacionDolar;
          if (cobroDeudaActivo.monedaCobro === 'USD' && deudaProv.moneda === 'ARS') abonoEnMonProv = cobroFisico * db.cotizacionDolar;
          const nvoSaldoProv = parseFloat(deudaProv.monto) - abonoEnMonProv;
          const tsProv = Date.now() + 5;
          const fechaProv = new Date().toLocaleDateString('es-AR');
          const movProv = {
            id: tsProv,
            fechaTimestamp: tsProv,
            fecha: fechaProv,
            motivo: `Transferido directo por "${itemDeuda.deudor}" (${cobroFisico} ${cobroDeudaActivo.monedaCobro})`,
            monto: abonoEnMonProv,
            moneda: deudaProv.moneda,
            montoOriginal: cobroFisico,
            monedaOriginal: cobroDeudaActivo.monedaCobro,
            montoUSD: aUSDBase(cobroFisico, cobroDeudaActivo.monedaCobro, db.cotizacionDolar),
            viaDirecta: true,
            tipo: 'abono'
          };
          const movsBaseProv = Array.isArray(deudaProv.movimientos) && deudaProv.movimientos.length > 0
            ? deudaProv.movimientos
            : [{ id: deudaProv.id, fecha: deudaProv.fecha || fechaProv, motivo: deudaProv.motivo || 'Saldo inicial', monto: parseFloat(deudaProv.monto), moneda: deudaProv.moneda, tipo: 'cargo' }];
          const movsProvAc = [movProv, ...movsBaseProv];

          if (nvoSaldoProv <= (deudaProv.moneda === 'ARS' ? 10 : 0.05)) {
            deudasPagarAc = deudasPagarAc.filter(d => d.id !== deudaProv.id);
            const totSaldProv = movsProvAc.filter(m => m.tipo === 'abono').reduce((acc, m) => acc + (parseFloat(m.monto) || 0), 0);
            deudasPagadasAc.unshift({
              ...deudaProv,
              monto: 0,
              totalPagado: deudaProv.moneda === 'ARS' ? Math.round(totSaldProv) : redondear(totSaldProv),
              fechaCancelacion: fechaProv,
              fechaCancelacionTs: tsProv,
              movimientos: movsProvAc
            });
          } else {
            deudasPagarAc = deudasPagarAc.map(d => d.id === deudaProv.id ? {
              ...d,
              monto: deudaProv.moneda === 'ARS' ? Math.round(nvoSaldoProv) : nvoSaldoProv.toFixed(4),
              movimientos: movsProvAc
            } : d);
          }
          tituloDestino = `Enviado directo a Proveedor: ${deudaProv.acreedor}${etqImp}`;
          textoLogDestino = `Descontado directo de deuda con ${deudaProv.acreedor} (sin tocar billeteras)`;
        } else {
          tituloDestino = `Pago directo a proveedor / externo${etqImp}`;
          textoLogDestino = `Cancelado por pago directo externo (sin tocar billeteras)`;
        }

        const nvoMonto = parseFloat(itemDeuda.monto) - abonoConvertido;
        const movAbono = {
          id: Date.now(),
          fecha: new Date().toLocaleDateString(),
          titulo: tituloDestino,
          detalle: `Monto: ${cobroFisico} ${cobroDeudaActivo.monedaCobro}`,
          monto: abonoConvertido,
          moneda: monedaDeuda,
          imputacion: imp,
          tipo: 'abono'
        };

        let deudasAc = [];
        const umbralCierre = monedaDeuda === 'ARS' ? 10 : 0.05;
        if (nvoMonto <= umbralCierre) {
          deudasAc = (db.deudasCobrar || []).filter(d => d.id !== itemDeuda.id);
        } else {
          deudasAc = (db.deudasCobrar || []).map(d => d.id === itemDeuda.id ? {
            ...d,
            monto: monedaDeuda === 'ARS' ? Math.round(nvoMonto) : redondear(nvoMonto),
            movimientos: [movAbono, ...(d.movimientos || [])]
          } : d);
        }

        const log = generarLog('Registró Cobro', `Liquidó ${cobroFisico} ${cobroDeudaActivo.monedaCobro}${etqImp} de "${itemDeuda.deudor}". ${textoLogDestino}.`);
        const walletDestObj = dest === 'billetera' ? activosAc.find(w => w.id === parseInt(cobroDeudaActivo.walletId)) : null;
        const tsCobroNow = Date.now();
        const regIngresoCobro = {
          id: tsCobroNow,
          fechaTimestamp: tsCobroNow,
          fecha: new Date().toLocaleDateString('es-AR'),
          origen: itemDeuda.deudor,
          concepto: itemDeuda.motivo,
          monto: cobroFisico,
          moneda: cobroDeudaActivo.monedaCobro,
          montoUSD: aUSDBase(cobroFisico, cobroDeudaActivo.monedaCobro, db.cotizacionDolar),
          destinoTipo: dest,
          walletId: walletDestObj ? walletDestObj.id : null,
          walletNombre: walletDestObj ? walletDestObj.nombre : (dest === 'proveedor' ? 'Directo a Proveedor' : 'Pago Externo'),
          supervisadaARCA: walletDestObj ? esWalletSupervisadaARCA(walletDestObj) : false
        };
        guardarEnNube({ ...db, activos: activosAc, deudas: deudasPagarAc, deudasPagadas: deudasPagadasAc, deudasCobrar: deudasAc, registroIngresos: [regIngresoCobro, ...(db.registroIngresos || [])], actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setCobroDeudaActivo({ idDeuda: null, destinoTipo: 'billetera', walletId: '', deudaProveedorId: '', imputacion: 'proporcional', montoCobro: '', monedaCobro: 'ARS' });
      };

      const llevarACuotasPosnet = (nombreEquipo, montoVal, monedaVal = 'ARS') => {
        const mNum = parseFloat(montoVal) || 0;
        if (mNum <= 0) return alert('Ingresá un monto válido antes de pasarlo a cuotas.');
        setCalcCuotas(prev => {
          const listaActual = prev.items || [];
          if (listaActual.length > 0) {
            return {
              ...prev,
              items: [...listaActual, { id: Date.now() + Math.random(), concepto: nombreEquipo, monto: mNum, moneda: monedaVal }],
              concepto: '',
              monto: ''
            };
          }
          return { ...prev, concepto: nombreEquipo, monto: String(mNum), moneda: monedaVal };
        });
        setTabCotizador('cuotas');
        setVista('cuotas');
      };

      const copiarLiquidacionCobrar = (item) => {
        const monBase = item.moneda || 'USD';
        const saldoNum = parseFloat(item.monto) || 0;
        const fechaHoy = new Date().toLocaleDateString('es-AR');
        const coti = parseFloat(db.cotizacionDolar) || 1500;

        const fmtMoneda = (val, mon) => {
          const n = parseFloat(val) || 0;
          return mon === 'ARS'
            ? `$ ${Math.round(n).toLocaleString('es-AR')} ARS`
            : `U$D ${redondear(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        };

        const lineas = [
          `🧾 *RESUMEN DE LIQUIDACIÓN*`,
          `━━━━━━━━━━━━━━━━━━`,
          `👤 *Cuenta:* ${item.deudor}`,
          `📌 *Concepto:* ${item.motivo}`,
          `📅 *Fecha:* ${fechaHoy}${monBase === 'USD' ? ` (Dólar ref: $${coti})` : ''}`,
          `━━━━━━━━━━━━━━━━━━`
        ];

        const movs = Array.isArray(item.movimientos) && item.movimientos.length > 0 ? [...item.movimientos].reverse() : [];
        if (movs.length === 0) {
          lineas.push(`• Saldo acumulado vigente: *${fmtMoneda(saldoNum, monBase)}*`);
        } else {
          movs.forEach(m => {
            const monMov = m.moneda || 'USD';
            const valMov = m.monto !== undefined ? m.monto : m.montoUSD;
            const signo = m.tipo === 'abono' ? '➖' : '▪️';
            const prefijoMonto = m.tipo === 'abono' ? '-' : '+';
            lineas.push(`${signo} *${m.fecha || '-'}* | ${m.titulo || 'Movimiento'} — *${prefijoMonto}${fmtMoneda(valMov, monMov)}*`);
            if (m.detalle) lineas.push(`   _${m.detalle}_`);
          });
        }

        lineas.push(`━━━━━━━━━━━━━━━━━━`);
        if (monBase === 'USD') {
          const equivARS = Math.round(saldoNum * coti);
          lineas.push(`💰 *SALDO TOTAL A LIQUIDAR:* *${fmtMoneda(saldoNum, 'USD')}*`);
          lineas.push(`💵 *Equivalente en pesos (a $${coti}):* *$ ${equivARS.toLocaleString('es-AR')} ARS*`);
        } else {
          lineas.push(`💰 *SALDO TOTAL A LIQUIDAR:* *${fmtMoneda(saldoNum, 'ARS')}*`);
        }

        const desg = calcularDesgloseGananciaDeuda(item);
        if (desg.repuestosUSD > 0.01) {
          const repARS = Math.round(desg.repuestosUSD * coti);
          const ganARS = Math.round(desg.gananciaUSD * coti);
          lineas.push(`   ↳ 📦 *Repuestos (Proveedor):* U$D ${desg.repuestosUSD.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ($${repARS.toLocaleString('es-AR')})`);
          lineas.push(`   ↳ 💰 *Ganancia / Mano de obra:* U$D ${desg.gananciaUSD.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ($${ganARS.toLocaleString('es-AR')})`);
        }
        navigator.clipboard.writeText(lineas.join('\n'));
        setCopiadoId(`liq_${item.id}`);
        setTimeout(() => setCopiadoId(prev => (prev === `liq_${item.id}` ? null : prev)), 2500);
      };
      const esCuentaDeNegocio = (d) => {
        const deud = (d.deudor || '').toLowerCase();
        const mot = (d.motivo || '').toLowerCase();
        return deud.includes('local') || deud.includes('negocio') || deud.includes('iconnecture') || deud.includes('gremio') || mot.includes('ventas') || mot.includes('reparaci') || mot.includes('cargador') || mot.includes('bonus') || mot.includes('50%') || mot.includes('gremio');
      };

      const obtenerIdsSeleccionadosLiqGlobal = () => {
        const todas = db.deudasCobrar || [];
        if (Array.isArray(cuentasLiqGlobal)) {
          return cuentasLiqGlobal.filter(id => todas.some(d => d.id === id));
        }
        const delNegocio = todas.filter(esCuentaDeNegocio).map(d => d.id);
        return delNegocio.length > 0 ? delNegocio : todas.map(d => d.id);
      };

      const toggleCuentaLiqGlobal = (idCuenta) => {
        const actuales = obtenerIdsSeleccionadosLiqGlobal();
        if (actuales.includes(idCuenta)) setCuentasLiqGlobal(actuales.filter(id => id !== idCuenta));
        else setCuentasLiqGlobal([...actuales, idCuenta]);
      };

      const copiarLiquidacionGlobal = (cuentasSel) => {
        if (!cuentasSel || cuentasSel.length === 0) return alert('Seleccioná al menos una cuenta para generar la liquidación.');
        const fechaHoy = new Date().toLocaleDateString('es-AR');
        const coti = parseFloat(db.cotizacionDolar) || 1500;
        const fmtMon = (val, mon) => {
          const n = parseFloat(val) || 0;
          return mon === 'ARS'
            ? `$ ${Math.round(n).toLocaleString('es-AR')} ARS`
            : `U$D ${redondear(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        };

        let totUSD = 0; let totRepUSD = 0; let totGanUSD = 0;
        const lineas = [
          `🧾 *LIQUIDACIÓN GLOBAL DEL NEGOCIO*`,
          `━━━━━━━━━━━━━━━━━━`,
          `📅 *Fecha:* ${fechaHoy} (Dólar ref: $${coti})`,
          `📂 *Cuentas incluidas:* ${cuentasSel.length}`,
          `━━━━━━━━━━━━━━━━━━`
        ];

        cuentasSel.forEach((item, idx) => {
          const monBase = item.moneda || 'USD';
          const saldoNum = parseFloat(item.monto) || 0;
          const desg = calcularDesgloseGananciaDeuda(item);
          totUSD += desg.totalUSD;
          totRepUSD += desg.repuestosUSD;
          totGanUSD += desg.gananciaUSD;

          if (idx > 0) lineas.push('');
          lineas.push(`📌 *${item.deudor}* — _${item.motivo}_`);

          const movs = Array.isArray(item.movimientos) && item.movimientos.length > 0 ? [...item.movimientos].reverse() : [];
          if (movs.length === 0) {
            lineas.push(`   ▪️ Saldo vigente: *${fmtMon(saldoNum, monBase)}*`);
          } else {
            movs.forEach(m => {
              const monMov = m.moneda || 'USD';
              const valMov = m.monto !== undefined ? m.monto : m.montoUSD;
              const signo = m.tipo === 'abono' ? '➖' : '▪️';
              const pref = m.tipo === 'abono' ? '-' : '+';
              lineas.push(`   ${signo} *${m.fecha || '-'}* | ${m.titulo || 'Movimiento'} — *${pref}${fmtMon(valMov, monMov)}*`);
            });
          }
          const subARS = Math.round(desg.totalUSD * coti);
          lineas.push(`   ➤ *Subtotal:* ${fmtMon(saldoNum, monBase)}${monBase === 'USD' ? ` ($${subARS.toLocaleString('es-AR')})` : ` (U$D ${redondear(desg.totalUSD)})`}`);
        });

        const totARS = Math.round(totUSD * coti);
        const repARS = Math.round(totRepUSD * coti);
        const ganARS = Math.round(totGanUSD * coti);

        lineas.push(`━━━━━━━━━━━━━━━━━━`);
        lineas.push(`💰 *TOTAL GLOBAL A LIQUIDAR:*`);
        lineas.push(`💵 *U$D ${redondear(totUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD*  |  *$ ${totARS.toLocaleString('es-AR')} ARS*`);
        if (totRepUSD > 0.01) {
          lineas.push(`   ↳ 📦 *Repuestos (Proveedor):* U$D ${redondear(totRepUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ($${repARS.toLocaleString('es-AR')})`);
          lineas.push(`   ↳ 💰 *Ganancia Neta / Comisiones:* U$D ${redondear(totGanUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ($${ganARS.toLocaleString('es-AR')})`);
        }

        navigator.clipboard.writeText(lineas.join('\n'));
        setCopiadoId('liq_global');
        setTimeout(() => setCopiadoId(prev => (prev === 'liq_global' ? null : prev)), 2500);
      };

      const eliminarDeudaCobrar = (itemDeuda) => {
        if(window.confirm(`¿Estás seguro de eliminar la deuda de ${itemDeuda.deudor} sin recuperar la plata a ninguna billetera?`)){
            const log = generarLog('Eliminó Cuenta a Cobrar', `Borró la deuda de "${itemDeuda.deudor}" (Incobrable).`, itemDeuda);
            guardarEnNube({ ...db, deudasCobrar: (db.deudasCobrar || []).filter(x => x.id !== itemDeuda.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        }
      };

      const descargarPDFLiquidacion = (cuentasSel, tituloDoc = 'LIQUIDACIÓN GLOBAL DEL NEGOCIO') => generarPDFLiquidacion(cuentasSel, tituloDoc, { cotizacionDolar: db.cotizacionDolar, calcularDesgloseGananciaDeuda, calcularDesgloseMovCobrar });
      
      const eliminarMovimientoCobrar = (itemDeuda, mov, idxMov) => {
        const monDeuda = itemDeuda.moneda || 'USD';
        const monMov = mov.moneda || 'USD';
        const valMov = parseFloat(mov.monto !== undefined ? mov.monto : mov.montoUSD) || 0;
        let valEnMonDeuda = valMov;
        if (monMov === 'ARS' && monDeuda === 'USD') valEnMonDeuda = valMov / db.cotizacionDolar;
        if (monMov === 'USD' && monDeuda === 'ARS') valEnMonDeuda = valMov * db.cotizacionDolar;

        const esAbono = mov.tipo === 'abono';
        const textoEfecto = esAbono
          ? `Se volverá a SUMAR al saldo pendiente de "${itemDeuda.deudor}".`
          : `Se RESTARÁ del saldo de "${itemDeuda.deudor}" (no borra el historial del taller).`;

        if (!window.confirm(`¿Eliminar "${mov.titulo || 'este movimiento'}" del desglose?\n\n${textoEfecto}`)) return;

        const saldoActual = parseFloat(itemDeuda.monto) || 0;
        const nuevoSaldo = esAbono ? (saldoActual + valEnMonDeuda) : Math.max(0, saldoActual - valEnMonDeuda);
        const movsRestantes = (itemDeuda.movimientos || []).filter((_, i) => i !== idxMov);
        const umbralCierre = monDeuda === 'ARS' ? 10 : 0.05;

        let deudasAc;
        if (movsRestantes.length === 0 && nuevoSaldo <= umbralCierre) {
          deudasAc = (db.deudasCobrar || []).filter(d => d.id !== itemDeuda.id);
        } else {
          deudasAc = (db.deudasCobrar || []).map(d => d.id === itemDeuda.id ? {
            ...d,
            monto: monDeuda === 'ARS' ? Math.round(nuevoSaldo) : redondear(nuevoSaldo),
            movimientos: movsRestantes
          } : d);
        }

        const log = generarLog('Eliminó Movimiento en Cuentas a Cobrar', `Quitó "${mov.titulo || 'movimiento'}" (${redondear(valMov)} ${monMov}) de "${itemDeuda.deudor}".`, mov);
        guardarEnNube({ ...db, deudasCobrar: deudasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };
      
      const agregarStock = (e) => {
        e.preventDefault();
        if (!nuevoStock.concepto) return alert('Ingresá el concepto.');
        if (!nuevoStock.proveedor) return alert('Seleccioná o escribí el proveedor del repuesto.');
        const modalidad = nuevoStock.modalidadPago || 'billetera';
        if (modalidad === 'billetera' && !nuevoStock.walletId) return alert('Seleccioná de qué billetera pagaste esta compra.');

        const conceptoTrim = nuevoStock.concepto.trim();
        const proveedorTrim = nuevoStock.proveedor.trim();
        const cant = parseInt(nuevoStock.cantidad) || 1;
        const precioLista = parseFloat(nuevoStock.monto) || 0;
        const recargo = parseFloat(nuevoStock.recargoPorc) || 0;
        const cotiProv = parseFloat(nuevoStock.dolarProveedor) || 0;
        const factorRecargo = 1 + (recargo / 100);
        const fechaHoy = new Date().toLocaleDateString();

        // El stock SIEMPRE se congela en USD para que nunca se devalúe si sube el dólar mañana
        let costoUnitRealUSD = redondear(precioLista * factorRecargo);
        let monedaPagoReal = nuevoStock.moneda;
        let totalPagoReal = redondear(costoUnitRealUSD * cant);

        if (nuevoStock.moneda === 'USD' && cotiProv > 0) {
          const unitARSExacto = precioLista * cotiProv * factorRecargo;
          totalPagoReal = Math.round(unitARSExacto * cant);
          monedaPagoReal = 'ARS';
          costoUnitRealUSD = redondear(unitARSExacto / db.cotizacionDolar);
        } else if (nuevoStock.moneda === 'ARS') {
          const unitARSExacto = precioLista * factorRecargo;
          totalPagoReal = Math.round(unitARSExacto * cant);
          monedaPagoReal = 'ARS';
          const cotiRef = cotiProv > 0 ? cotiProv : db.cotizacionDolar;
          costoUnitRealUSD = redondear(unitARSExacto / cotiRef);
        }

        let activosAc = [...(db.activos || [])];
        let deudasAc = [...(db.deudas || [])];
        let notaContableLog = 'Solo ajuste de inventario';

        if (modalidad === 'billetera') {
          const op = procesarDescuentoSeguro(nuevoStock.walletId, totalPagoReal, monedaPagoReal, activosAc);
          if (!op.success) return alert(op.msg);
          activosAc = op.activosActualizados;
          const nomW = activosAc.find(w => w.id === parseInt(nuevoStock.walletId))?.nombre || 'Billetera';
          notaContableLog = `Pagado desde ${nomW} (${totalPagoReal} ${monedaPagoReal})`;
        } else if (modalidad === 'deuda') {
          const detalleCompra = `Compra Stock: ${cant}x ${conceptoTrim}${recargo > 0 ? ` (+${recargo}% rec.)` : ''}${cotiProv > 0 ? ` (Dólar ref: $${cotiProv})` : ''}`;
          const nvoMov = { id: Date.now() + 1, fecha: fechaHoy, motivo: detalleCompra, monto: totalPagoReal, moneda: monedaPagoReal, tipo: 'cargo' };
          const idxD = deudasAc.findIndex(d => d.acreedor.trim().toLowerCase() === proveedorTrim.toLowerCase() && d.moneda === monedaPagoReal);
          if (idxD !== -1) {
            const movsPrev = Array.isArray(deudasAc[idxD].movimientos) && deudasAc[idxD].movimientos.length > 0
              ? deudasAc[idxD].movimientos
              : [{ id: deudasAc[idxD].id, fecha: deudasAc[idxD].fecha || fechaHoy, motivo: deudasAc[idxD].motivo || 'Saldo inicial', monto: parseFloat(deudasAc[idxD].monto), moneda: deudasAc[idxD].moneda, tipo: 'cargo' }];
            deudasAc[idxD].monto = (parseFloat(deudasAc[idxD].monto) + totalPagoReal).toFixed(2);
            deudasAc[idxD].motivo = `${movsPrev.filter(m => m.tipo === 'cargo').length + 1} compras/préstamos (Últ: ${cant}x ${conceptoTrim})`;
            deudasAc[idxD].movimientos = [nvoMov, ...movsPrev];
          } else {
            deudasAc.unshift({ id: Date.now() + 2, acreedor: proveedorTrim, motivo: detalleCompra, monto: totalPagoReal.toFixed(2), moneda: monedaPagoReal, fecha: fechaHoy, movimientos: [nvoMov] });
          }
          notaContableLog = `Sumado a Deudas con ${proveedorTrim} (${totalPagoReal} ${monedaPagoReal})`;
        }

        let stockAc = [...(db.stock || [])];
        const idx = stockAc.findIndex(s => 
          s.concepto.toLowerCase().trim() === conceptoTrim.toLowerCase() && 
          (s.proveedor || '').toLowerCase().trim() === proveedorTrim.toLowerCase() &&
          parseFloat(s.monto) === costoUnitRealUSD &&
          s.moneda === 'USD' &&
          (s.fecha || new Date(s.id).toLocaleDateString()) === fechaHoy
        );

        if (idx !== -1) {
          stockAc[idx].cantidad = parseInt(stockAc[idx].cantidad) + cant;
        } else {
          const item = { id: Date.now(), fecha: fechaHoy, concepto: conceptoTrim, cantidad: cant, monto: costoUnitRealUSD, moneda: 'USD', proveedor: proveedorTrim };
          stockAc.unshift(item);
        }

        const log = generarLog('Ingresó Stock', `Sumó ${cant}x "${conceptoTrim}" (Prov: ${proveedorTrim}). Congelado a ${costoUnitRealUSD} USD c/u. ${notaContableLog}.`);
        const historiaNueva = [...new Set([conceptoTrim, ...(db.historiaStock || [])])];
        const historiaProvNueva = [...new Set([proveedorTrim, ...(db.historiaProveedores || ['Proveedor Principal'])])];
        guardarEnNube({ ...db, activos: activosAc, deudas: deudasAc, stock: stockAc, historiaStock: historiaNueva, historiaProveedores: historiaProvNueva, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevoStock({ ...nuevoStock, concepto: '', cantidad: '1', monto: '' });
        setMostrarInputStockLibre(false);
        setMostrarInputProveedorLibre(false);
      };

      const agregarItemAPedidoMasivo = () => {
        if (!pedidoMasivo.itemConcepto.trim()) return alert('Elegí o escribí el modelo del repuesto.');
        const cant = parseInt(pedidoMasivo.itemCantidad) || 0;
        const precio = parseFloat(pedidoMasivo.itemMonto) || 0;
        if (cant <= 0 || precio <= 0) return alert('Ingresá una cantidad y precio de lista válidos.');

        const conceptoTrim = pedidoMasivo.itemConcepto.trim();
        let nuevosItems = [...(pedidoMasivo.items || [])];
        const idxExistente = nuevosItems.findIndex(i => i.concepto.toLowerCase() === conceptoTrim.toLowerCase() && parseFloat(i.precioLista) === precio);

        if (idxExistente !== -1) {
          nuevosItems[idxExistente].cantidad = parseInt(nuevosItems[idxExistente].cantidad) + cant;
        } else {
          nuevosItems.push({ idTemp: Date.now() + Math.random(), concepto: conceptoTrim, cantidad: cant, precioLista: precio });
        }

        setPedidoMasivo({ ...pedidoMasivo, items: nuevosItems, itemConcepto: '', itemCantidad: '1', itemMonto: '', inputConceptoLibre: false });
      };

      const cambiarCantItemPedidoMasivo = (idTemp, delta) => {
        const nuevos = (pedidoMasivo.items || []).map(it => {
          if (it.idTemp === idTemp) return { ...it, cantidad: Math.max(1, parseInt(it.cantidad) + delta) };
          return it;
        });
        setPedidoMasivo({ ...pedidoMasivo, items: nuevos });
      };

      const quitarItemDePedidoMasivo = (idTemp) => {
        setPedidoMasivo({ ...pedidoMasivo, items: (pedidoMasivo.items || []).filter(i => i.idTemp !== idTemp) });
      };

      const confirmarPedidoMasivoCompleto = () => {
        if (!pedidoMasivo.proveedor.trim()) return alert('Seleccioná o escribí el proveedor del pedido.');
        if (!pedidoMasivo.items || pedidoMasivo.items.length === 0) return alert('Sumá al menos un repuesto a la lista del pedido.');
        const modalidad = pedidoMasivo.modalidadPago || 'billetera';
        if (modalidad === 'billetera' && !pedidoMasivo.walletId) return alert('Seleccioná de qué billetera sale el pago del pedido.');

        const proveedorTrim = pedidoMasivo.proveedor.trim();
        const descPorc = parseFloat(pedidoMasivo.descuentoPorc) || 0;
        const recPorc = parseFloat(pedidoMasivo.recargoPorc) || 0;
        const cotiProv = parseFloat(pedidoMasivo.dolarProveedor) || 0;
        const cotiSist = parseFloat(db.cotizacionDolar) || 1500;
        const factorDesc = Math.max(0, 1 - (descPorc / 100));
        const factorRec = 1 + (recPorc / 100);
        const factorNeto = factorDesc * factorRec;
        const fechaHoy = new Date().toLocaleDateString();

        const subtotalLista = pedidoMasivo.items.reduce((acc, it) => acc + (parseFloat(it.precioLista) * parseInt(it.cantidad)), 0);
        const totalUnidades = pedidoMasivo.items.reduce((acc, it) => acc + parseInt(it.cantidad), 0);
        const totalConDescYRec = subtotalLista * factorNeto;

        let monedaPagoReal = pedidoMasivo.moneda;
        let totalPagoReal = redondear(totalConDescYRec);

        if (pedidoMasivo.moneda === 'USD' && cotiProv > 0) {
          totalPagoReal = Math.round(totalConDescYRec * cotiProv);
          monedaPagoReal = 'ARS';
        } else if (pedidoMasivo.moneda === 'ARS') {
          totalPagoReal = Math.round(totalConDescYRec);
          monedaPagoReal = 'ARS';
        }

        let activosAc = [...(db.activos || [])];
        let deudasAc = [...(db.deudas || [])];
        let notaContable = 'Solo ajuste de inventario';

        if (modalidad === 'billetera') {
          const op = procesarDescuentoSeguro(pedidoMasivo.walletId, totalPagoReal, monedaPagoReal, activosAc);
          if (!op.success) return alert(op.msg);
          activosAc = op.activosActualizados;
          const nomW = activosAc.find(w => w.id === parseInt(pedidoMasivo.walletId))?.nombre || 'Billetera';
          notaContable = `Pagado desde ${nomW} (${totalPagoReal} ${monedaPagoReal})`;
        } else if (modalidad === 'deuda') {
          const resumenModelos = pedidoMasivo.items.map(i => `${i.cantidad}x ${i.concepto}`).join(', ');
          const detalleCompra = `Pedido (${totalUnidades} unid.): ${resumenModelos}${descPorc > 0 ? ` (-${descPorc}% desc.)` : ''}${recPorc > 0 ? ` (+${recPorc}% rec.)` : ''}${cotiProv > 0 ? ` (Dólar: $${cotiProv})` : ''}`;
          const nvoMov = { id: Date.now() + 1, fecha: fechaHoy, motivo: detalleCompra, monto: totalPagoReal, moneda: monedaPagoReal, tipo: 'cargo' };
          const idxD = deudasAc.findIndex(d => d.acreedor.trim().toLowerCase() === proveedorTrim.toLowerCase() && d.moneda === monedaPagoReal);
          if (idxD !== -1) {
            const movsPrev = Array.isArray(deudasAc[idxD].movimientos) && deudasAc[idxD].movimientos.length > 0
              ? deudasAc[idxD].movimientos
              : [{ id: deudasAc[idxD].id, fecha: deudasAc[idxD].fecha || fechaHoy, motivo: deudasAc[idxD].motivo || 'Saldo inicial', monto: parseFloat(deudasAc[idxD].monto), moneda: deudasAc[idxD].moneda, tipo: 'cargo' }];
            deudasAc[idxD].monto = (parseFloat(deudasAc[idxD].monto) + totalPagoReal).toFixed(2);
            deudasAc[idxD].motivo = `${movsPrev.filter(m => m.tipo === 'cargo').length + 1} compras/préstamos (Últ: Pedido ${totalUnidades} unid.)`;
            deudasAc[idxD].movimientos = [nvoMov, ...movsPrev];
          } else {
            deudasAc.unshift({ id: Date.now() + 2, acreedor: proveedorTrim, motivo: detalleCompra, monto: totalPagoReal.toFixed(2), moneda: monedaPagoReal, fecha: fechaHoy, movimientos: [nvoMov] });
          }
          notaContable = `Sumado a Deudas con ${proveedorTrim} (${totalPagoReal} ${monedaPagoReal})`;
        }

        let stockAc = [...(db.stock || [])];
        let nuevosNombresStock = [...(db.historiaStock || [])];

        pedidoMasivo.items.forEach((it, idxItem) => {
          const cantItem = parseInt(it.cantidad);
          const pLista = parseFloat(it.precioLista);
          let costoUnitRealUSD = redondear(pLista * factorNeto);

          if (pedidoMasivo.moneda === 'USD' && cotiProv > 0) {
            const unitARS = pLista * factorNeto * cotiProv;
            costoUnitRealUSD = redondear(unitARS / cotiSist);
          } else if (pedidoMasivo.moneda === 'ARS') {
            const unitARS = pLista * factorNeto;
            const cotiRef = cotiProv > 0 ? cotiProv : cotiSist;
            costoUnitRealUSD = redondear(unitARS / cotiRef);
          }

          const idxS = stockAc.findIndex(s => 
            s.concepto.toLowerCase().trim() === it.concepto.toLowerCase() &&
            (s.proveedor || '').toLowerCase().trim() === proveedorTrim.toLowerCase() &&
            parseFloat(s.monto) === costoUnitRealUSD &&
            s.moneda === 'USD' &&
            (s.fecha || new Date(s.id).toLocaleDateString()) === fechaHoy
          );

          if (idxS !== -1) {
            stockAc[idxS].cantidad = parseInt(stockAc[idxS].cantidad) + cantItem;
          } else {
            stockAc.unshift({
              id: Date.now() + 10 + idxItem,
              fecha: fechaHoy,
              concepto: it.concepto,
              cantidad: cantItem,
              monto: costoUnitRealUSD,
              moneda: 'USD',
              proveedor: proveedorTrim
            });
          }
          nuevosNombresStock.push(it.concepto);
        });

        const historiaNueva = [...new Set(nuevosNombresStock)];
        const historiaProvNueva = [...new Set([proveedorTrim, ...(db.historiaProveedores || ['Proveedor Principal'])])];
        const log = generarLog('Ingresó Pedido Completo', `Cargó pedido de ${totalUnidades} unid. (${pedidoMasivo.items.length} modelos) de "${proveedorTrim}" congelado en USD. ${descPorc > 0 ? `Desc: -${descPorc}%. ` : ''}${notaContable}.`, pedidoMasivo.items);

        guardarEnNube({ ...db, activos: activosAc, deudas: deudasAc, stock: stockAc, historiaStock: historiaNueva, historiaProveedores: historiaProvNueva, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setPedidoMasivo({ ...pedidoMasivo, items: [], itemConcepto: '', itemCantidad: '1', itemMonto: '' });
        setMostrarPedidoMasivo(false);
      };

      const modificarCantidadStock = (id, delta) => {
        const itemAfectado = db.stock.find(s => s.id === id);
        const nuevaCant = Math.max(0, parseInt(itemAfectado.cantidad) + delta);
        const stockActualizado = db.stock.map(s => s.id === id ? { ...s, cantidad: nuevaCant } : s);
        const accionTexto = delta > 0 ? 'Sumó +1 unidad' : 'Restó -1 unidad';
        const log = generarLog('Modificó Cantidad Stock', `${accionTexto} de "${itemAfectado.concepto}". Quedan ${nuevaCant}.`, { itemAfectado, delta });
        guardarEnNube({ ...db, stock: stockActualizado, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const calcularBonusMesARS = (cantEquipos) => {
          if (cantEquipos >= 90) return 300000;
          if (cantEquipos >= 60) return 200000;
          if (cantEquipos >= 30) return 100000;
          return 0;
      };

      const obtenerMesKeyVenta = (item) => {
          let d = null;
          if (item.fechaTimestamp) d = new Date(item.fechaTimestamp);
          else if (item.fecha) {
              const p = String(item.fecha).split('/').map(Number);
              if (p.length === 3) {
                  const anio = p[2] < 100 ? 2000 + p[2] : p[2];
                  d = new Date(anio, p[1] - 1, p[0]);
              }
          }
          if (!d || isNaN(d.getTime())) d = new Date();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      };

      const obtenerCantCargadoresVenta = (item) => {
          if (item.cantidadCargadores !== undefined && item.cantidadCargadores !== null && item.cantidadCargadores !== '') {
              return Math.max(0, parseInt(item.cantidadCargadores) || 0);
          }
          return item.vendioCargador ? 1 : 0;
      };

      const contarEquiposVenta = (v) => (v.esCargadorSuelto || v.esBonoPuntual) ? 0 : (parseInt(v.cantidad) || 1);
        
        const aplicarBonusVentasSiCorresponde = (mesKey, ventasLista, deudasCobrarLista, bonosMapOriginal) => {
          const bonosAc = { ...(bonosMapOriginal || {}) };
          const deudasAc = [...(deudasCobrarLista || [])];
          const eqMes = (ventasLista || []).reduce((acc, v) => obtenerMesKeyVenta(v) === mesKey ? acc + (contarEquiposVenta(v)) : acc, 0);
          const bonusObjetivo = calcularBonusMesARS(eqMes);
          const yaAcreditado = parseFloat(bonosAc[mesKey]) || 0;
          const diffARS = bonusObjetivo - yaAcreditado;

          if (diffARS > 0) {
              const deudor = "Local / Negocio (Ventas)";
              const motivoBonus = "Bonus Mensual por Metas de Ventas";
              const fechaHoy = new Date().toLocaleDateString('es-AR');
              const metaLbl = bonusObjetivo >= 300000 ? '90' : bonusObjetivo >= 200000 ? '60' : '30';
              const movBonus = {
                  id: Date.now() + 9,
                  fecha: fechaHoy,
                  titulo: `Bonus Meta ${metaLbl} Ventas (${mesKey})`,
                  detalle: `Alcanzó ${eqMes} equipos en el mes (Total bonus mes: $${bonusObjetivo.toLocaleString('es-AR')})`,
                  monto: diffARS,
                  moneda: 'ARS',
                  tipo: 'cargo'
              };
              const idxB = deudasAc.findIndex(d => d.deudor === deudor && d.motivo === motivoBonus && d.moneda === 'ARS');
              if (idxB !== -1) {
                  deudasAc[idxB] = {
                      ...deudasAc[idxB],
                      monto: Math.round(parseFloat(deudasAc[idxB].monto) + diffARS),
                      movimientos: [movBonus, ...(deudasAc[idxB].movimientos || [])]
                  };
              } else {
                  deudasAc.unshift({
                      id: Date.now() + 8,
                      fechaTimestamp: Date.now(),
                      deudor,
                      motivo: motivoBonus,
                      monto: Math.round(diffARS),
                      moneda: 'ARS',
                      fecha: fechaHoy,
                      movimientos: [movBonus]
                  });
              }
              bonosAc[mesKey] = bonusObjetivo;
          }

          return { deudasCobrar: deudasAc, bonosVentasAcreditados: bonosAc, bonusAcreditadoAhoraARS: Math.max(0, diffARS) };
      };

      const acreditarBonusManualMesActual = (mesObjetivo = null) => {
          const ahoraD = new Date();
          const mesKeyTarget = (typeof mesObjetivo === 'string' && mesObjetivo)
              ? mesObjetivo
              : `${ahoraD.getFullYear()}-${String(ahoraD.getMonth() + 1).padStart(2, '0')}`;
          const res = aplicarBonusVentasSiCorresponde(mesKeyTarget, db.ventas || [], db.deudasCobrar || [], db.bonosVentasAcreditados || {});
          if (res.bonusAcreditadoAhoraARS <= 0) return alert('El bonus de este mes ya está acreditado.');
          const log = generarLog('Acreditó Bonus Ventas', `Sumó $${res.bonusAcreditadoAhoraARS.toLocaleString('es-AR')} ARS por meta de ventas (${mesKeyTarget}) a Cuentas a Cobrar.`);
          guardarEnNube({ ...db, deudasCobrar: res.deudasCobrar, bonosVentasAcreditados: res.bonosVentasAcreditados, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const registrarCargadorSuelto = (e) => {
          e.preventDefault();
          const cant = parseInt(nuevoCargadorSuelto.cantidad) || 0;
          if (cant <= 0) return alert('Ingresá al menos 1 cargador.');
          const notaTrim = (nuevoCargadorSuelto.nota || 'Cargador suelto').trim();
          const comiTotalUSD = cant * 5;
          const fechaHoy = new Date().toLocaleDateString('es-AR');
          const tsNow = Date.now();

          const regCarg = {
              id: tsNow,
              fechaTimestamp: tsNow,
              fecha: fechaHoy,
              cantidad: 0,
              esCargadorSuelto: true,
              notaCargador: notaTrim,
              modelo: '',
              comisionUnitaria: 0,
              totalComision: 0,
              moneda: 'USD',
              vendioCargador: true,
              cantidadCargadores: cant,
              comisionCargadorUSD: comiTotalUSD
          };

          const ventasAc = [regCarg, ...(db.ventas || [])];
          let deudasCobrarAc = [...(db.deudasCobrar || [])];
          const deudor = "Local / Negocio (Ventas)";
          const motivoCarg = "Comisiones de Cargadores (Fijado en USD)";
          const movCarg = {
              id: tsNow + 2,
              fecha: fechaHoy,
              titulo: `${cant}x Cargador suelto (${notaTrim})`,
              detalle: `Venta sin equipo • U$D 5 fijos por unidad`,
              monto: comiTotalUSD,
              moneda: 'USD',
              tipo: 'cargo'
          };
          const idxCarg = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoCarg && d.moneda === 'USD');
          if (idxCarg !== -1) {
              deudasCobrarAc[idxCarg].monto = redondear(parseFloat(deudasCobrarAc[idxCarg].monto) + comiTotalUSD);
              deudasCobrarAc[idxCarg].movimientos = [movCarg, ...(deudasCobrarAc[idxCarg].movimientos || [])];
          } else {
              deudasCobrarAc.unshift({ id: tsNow + 1, fechaTimestamp: tsNow, deudor, motivo: motivoCarg, monto: comiTotalUSD, moneda: 'USD', fecha: fechaHoy, movimientos: [movCarg] });
          }

          const log = generarLog('Registró Cargador Suelto', `Vendió ${cant}x cargador suelto (${notaTrim}). Sumó +U$D ${comiTotalUSD} USD a Cuentas a Cobrar.`, regCarg);
          guardarEnNube({ ...db, ventas: ventasAc, deudasCobrar: deudasCobrarAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setNuevoCargadorSuelto({ cantidad: '1', nota: 'Cargador 20W USB-C' });
          setMostrarCargadorSuelto(false);
      };
      
      const registrarBonoPuntual = ({ motivo, monto, moneda, destino, walletId }) => {
          const motivoTrim = (motivo || '').trim();
          const montoNum = parseFloat(monto) || 0;
          if (!motivoTrim) return alert('Ingresá el motivo del bono.');
          if (montoNum <= 0) return alert('Ingresá un monto mayor a 0.');
          if (destino === 'billetera' && !walletId) return alert('Elegí a qué billetera ingresó el bono.');

          const monBono = moneda || 'ARS';
          const fechaHoy = new Date().toLocaleDateString('es-AR');
          const tsNow = Date.now();

          let activosAc = [...(db.activos || [])];
          let deudasCobrarAc = [...(db.deudasCobrar || [])];
          let regIngresosAc = [...(db.registroIngresos || [])];
          let destinoDetalle = 'Solo estadísticas';

          if (destino === 'cobrar') {
              const deudor = "Local / Negocio (Ventas)";
              const motivoCuenta = "Bonos Puntuales / Extras";
              const movBono = {
                  id: tsNow + 2,
                  fecha: fechaHoy,
                  titulo: `Bono: ${motivoTrim}`,
                  detalle: `Bono puntual (${montoNum.toLocaleString('es-AR')} ${monBono})`,
                  monto: montoNum,
                  moneda: monBono,
                  tipo: 'cargo'
              };
              const idxB = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoCuenta && d.moneda === monBono);
              if (idxB !== -1) {
                  deudasCobrarAc[idxB] = {
                      ...deudasCobrarAc[idxB],
                      monto: monBono === 'ARS' ? Math.round(parseFloat(deudasCobrarAc[idxB].monto) + montoNum) : redondear(parseFloat(deudasCobrarAc[idxB].monto) + montoNum),
                      movimientos: [movBono, ...(deudasCobrarAc[idxB].movimientos || [])]
                  };
              } else {
                  deudasCobrarAc.unshift({
                      id: tsNow + 1,
                      fechaTimestamp: tsNow,
                      deudor,
                      motivo: motivoCuenta,
                      monto: monBono === 'ARS' ? Math.round(montoNum) : redondear(montoNum),
                      moneda: monBono,
                      fecha: fechaHoy,
                      movimientos: [movBono]
                  });
              }
              destinoDetalle = 'Cuentas a Cobrar';
          } else if (destino === 'billetera') {
              activosAc = procesarReembolsoWallet(walletId, montoNum, monBono, activosAc);
              const walletObj = activosAc.find(w => w.id === parseInt(walletId));
              destinoDetalle = walletObj ? walletObj.nombre : 'Billetera';
              regIngresosAc = [{
                  id: tsNow + 3,
                  fechaTimestamp: tsNow,
                  fecha: fechaHoy,
                  origen: `Bono: ${motivoTrim}`,
                  concepto: 'Bono puntual',
                  monto: montoNum,
                  moneda: monBono,
                  montoUSD: aUSDBase(montoNum, monBono, db.cotizacionDolar),
                  destinoTipo: 'billetera',
                  walletId: walletObj ? walletObj.id : null,
                  walletNombre: destinoDetalle,
                  supervisadaARCA: walletObj ? esWalletSupervisadaARCA(walletObj) : false
              }, ...regIngresosAc];
          }

          const regBono = {
              id: tsNow,
              fechaTimestamp: tsNow,
              fecha: fechaHoy,
              cantidad: 0,
              esBonoPuntual: true,
              motivoBono: motivoTrim,
              destinoBono: destino,
              destinoDetalle,
              modelo: '',
              comisionUnitaria: 0,
              totalComision: montoNum,
              moneda: monBono,
              vendioCargador: false,
              cantidadCargadores: 0,
              comisionCargadorUSD: 0
          };

          const log = generarLog('Registró Bono Puntual', `Bono "${motivoTrim}" por ${montoNum} ${monBono} (${destinoDetalle}).`, regBono);
          guardarEnNube({
              ...db,
              activos: activosAc,
              deudasCobrar: deudasCobrarAc,
              registroIngresos: regIngresosAc,
              ventas: [regBono, ...(db.ventas || [])],
              actividad: [log, ...(db.actividad || [])].slice(0, 500)
          });
          return true;
      };

      const editarBonoPuntual = (idBono, { motivo, monto, moneda }) => {
          const motivoTrim = (motivo || '').trim();
          const montoNum = parseFloat(monto) || 0;
          if (!motivoTrim || montoNum <= 0) return alert('Completá motivo y monto válidos.');
          const ventasAc = (db.ventas || []).map(v => v.id === idBono ? {
              ...v,
              motivoBono: motivoTrim,
              totalComision: montoNum,
              moneda: moneda || v.moneda || 'ARS'
          } : v);
          const log = generarLog('Editó Bono Puntual', `Actualizó bono a "${motivoTrim}" (${montoNum} ${moneda}).`);
          guardarEnNube({ ...db, ventas: ventasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          return true;
      };

      const eliminarBonoPuntual = (itemBono) => {
          if (!window.confirm(`¿Seguro querés eliminar el bono "${itemBono.motivoBono}" (${itemBono.totalComision} ${itemBono.moneda})?\n\nEsto no modifica billeteras ni Cuentas a Cobrar.`)) return;
          const log = generarLog('Eliminó Bono Puntual', `Borró el bono "${itemBono.motivoBono}" (${itemBono.totalComision} ${itemBono.moneda}).`);
          guardarEnNube({ ...db, ventas: (db.ventas || []).filter(v => v.id !== itemBono.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };
        
        const registrarVenta = (e) => {
          e.preventDefault();
          if (!nuevaVenta.modelo.trim()) return alert('Ingresá el modelo del equipo vendido.');
          if (nuevaVenta.imei.length !== 15) return alert('El IMEI debe tener exactamente 15 números.');
          const comiUnit = parseFloat(nuevaVenta.comisionPorUnidad) || 0;
          const vendioCarg = !!nuevaVenta.vendioCargador;
          const cantCarg = vendioCarg ? 1 : 0;
          const comiCargUSD = cantCarg * 5;
          if (comiUnit <= 0 && !vendioCarg) return alert('La comisión debe ser mayor a cero.');

          const fechaHoy = new Date().toLocaleDateString('es-AR');
          const tsNow = Date.now();
          const monVenta = nuevaVenta.moneda || 'ARS';
          const precioVtaNum = parseFloat(nuevaVenta.precioVenta) || 0;
          const precioVtaMon = nuevaVenta.precioVentaMoneda || 'USD';

          const regVenta = {
              id: tsNow,
              fechaTimestamp: tsNow,
              fecha: fechaHoy,
              cantidad: 1,
              modelo: nuevaVenta.modelo.trim(),
              almacenamiento: (nuevaVenta.almacenamiento || '').trim(),
              color: (nuevaVenta.color || '').trim(),
              bateria: (nuevaVenta.bateria || '').trim(),
              imei: nuevaVenta.imei.trim(),
              precioVenta: precioVtaNum,
              precioVentaMoneda: precioVtaMon,
              comisionUnitaria: comiUnit,
              totalComision: comiUnit,
              moneda: monVenta,
              vendioCargador: vendioCarg,
              cantidadCargadores: cantCarg,
              comisionCargadorUSD: comiCargUSD
          };

          const ventasAc = [regVenta, ...(db.ventas || [])];
          let deudasCobrarAc = [...(db.deudasCobrar || [])];
          const deudor = "Local / Negocio (Ventas)";

          // 1. Comisión del equipo
          if (comiUnit > 0) {
              const motivoEq = "Comisiones de Venta de Equipos";
              const infoPrecio = precioVtaNum > 0
                ? (precioVtaMon === 'USD' ? ` • Venta: U$D ${precioVtaNum.toLocaleString('es-AR')}` : ` • Venta: $${Math.round(precioVtaNum).toLocaleString('es-AR')}`)
                : '';
              const movVenta = {
                  id: tsNow + 2,
                  fecha: fechaHoy,
                  titulo: `${regVenta.modelo}${regVenta.almacenamiento ? ` ${regVenta.almacenamiento}` : ''}`,
                  detalle: `Color: ${regVenta.color || '-'} • Bat: ${regVenta.bateria || '-'} • IMEI: ${regVenta.imei}${infoPrecio}`,
                  monto: comiUnit,
                  moneda: monVenta,
                  tipo: 'cargo'
              };
              const idxCobrar = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoEq && d.moneda === monVenta);
              if (idxCobrar !== -1) {
                  deudasCobrarAc[idxCobrar].monto = monVenta === 'ARS' ? Math.round(parseFloat(deudasCobrarAc[idxCobrar].monto) + comiUnit) : redondear(parseFloat(deudasCobrarAc[idxCobrar].monto) + comiUnit);
                  deudasCobrarAc[idxCobrar].movimientos = [movVenta, ...(deudasCobrarAc[idxCobrar].movimientos || [])];
              } else {
                  deudasCobrarAc.unshift({ id: tsNow + 1, fechaTimestamp: tsNow, deudor, motivo: motivoEq, monto: monVenta === 'ARS' ? Math.round(comiUnit) : redondear(comiUnit), moneda: monVenta, fecha: fechaHoy, movimientos: [movVenta] });
              }
          }

          // 2. Comisión de Cargador (FIJADA EN U$D 5 USD)
          if (cantCarg > 0) {
              const motivoCarg = "Comisiones de Cargadores (Fijado en USD)";
              const movCarg = {
                  id: tsNow + 4,
                  fecha: fechaHoy,
                  titulo: `Cargador (${regVenta.modelo})`,
                  detalle: `IMEI equipo: ${regVenta.imei} • Comisión fija en dólares`,
                  monto: comiCargUSD,
                  moneda: 'USD',
                  tipo: 'cargo'
              };
              const idxCarg = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoCarg && d.moneda === 'USD');
              if (idxCarg !== -1) {
                  deudasCobrarAc[idxCarg].monto = redondear(parseFloat(deudasCobrarAc[idxCarg].monto) + comiCargUSD);
                  deudasCobrarAc[idxCarg].movimientos = [movCarg, ...(deudasCobrarAc[idxCarg].movimientos || [])];
              } else {
                  deudasCobrarAc.unshift({ id: tsNow + 3, fechaTimestamp: tsNow, deudor, motivo: motivoCarg, monto: comiCargUSD, moneda: 'USD', fecha: fechaHoy, movimientos: [movCarg] });
              }
          }

          // 3. Verificar si esta venta destrabó un escalón de Bonus Mensual (30 / 60 / 90)
          const mesKey = obtenerMesKeyVenta(regVenta);
          const resBonus = aplicarBonusVentasSiCorresponde(mesKey, ventasAc, deudasCobrarAc, db.bonosVentasAcreditados);

          const txtBonus = resBonus.bonusAcreditadoAhoraARS > 0 ? ` + BONUS +$${resBonus.bonusAcreditadoAhoraARS.toLocaleString('es-AR')} ARS` : '';
          const log = generarLog('Registró Venta', `Vendió ${regVenta.modelo} ${regVenta.almacenamiento} (IMEI: ${regVenta.imei}). Comisión: ${comiUnit} ${monVenta}${vendioCarg ? ' + U$D 5 (Cargador)' : ''}${txtBonus}.`, regVenta);
          guardarEnNube({ ...db, ventas: ventasAc, deudasCobrar: resBonus.deudasCobrar, bonosVentasAcreditados: resBonus.bonosVentasAcreditados, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setNuevaVenta({ modelo: '', almacenamiento: '128GB', color: '', bateria: '100%', imei: '', precioVenta: '', precioVentaMoneda: 'USD', comisionPorUnidad: nuevaVenta.comisionPorUnidad, moneda: monVenta, vendioCargador: false });
      };

      const guardarEdicionVenta = (e) => {
          e.preventDefault();
          if (!editandoVenta) return;
          if (editandoVenta.imei && editandoVenta.imei.trim().length > 0 && editandoVenta.imei.trim().length !== 15) {
              return alert('Si ingresás IMEI debe tener exactamente 15 números.');
          }
          if (!window.confirm('¿Confirmás guardar los cambios en esta venta?')) return;

          const vOrig = (db.ventas || []).find(v => v.id === editandoVenta.id);
          if (!vOrig) return setEditandoVenta(null);

          const esCargSuelto = !!vOrig.esCargadorSuelto;
          const esGrupal = !esCargSuelto && !vOrig.modelo && !(editandoVenta.modelo || '').trim();
          const nvaCant = esCargSuelto ? 0 : (esGrupal ? Math.max(1, parseInt(editandoVenta.cantidad) || 1) : 1);
          const nvaComiUnit = esCargSuelto ? 0 : (parseFloat(editandoVenta.comisionUnitaria) || 0);
          const nvoTotalComi = nvaCant * nvaComiUnit;
          const nvaMon = editandoVenta.moneda || 'ARS';
          const nvoCarg = Math.max(0, parseInt(editandoVenta.cantidadCargadores) || 0);
          const nvoComiCargUSD = nvoCarg * 5;

          const ventaActualizada = {
              ...vOrig,
              cantidad: nvaCant,
              modelo: esCargSuelto ? '' : (editandoVenta.modelo || '').trim(),
              almacenamiento: esCargSuelto ? '' : (editandoVenta.almacenamiento || '').trim(),
              color: esCargSuelto ? '' : (editandoVenta.color || '').trim(),
              bateria: esCargSuelto ? '' : (editandoVenta.bateria || '').trim(),
              imei: esCargSuelto ? '' : (editandoVenta.imei || '').trim(),
              notaCargador: esCargSuelto ? (editandoVenta.notaCargador || vOrig.notaCargador || 'Cargador suelto').trim() : vOrig.notaCargador,
              precioVenta: esCargSuelto ? 0 : (parseFloat(editandoVenta.precioVenta) || 0),
              precioVentaMoneda: editandoVenta.precioVentaMoneda || 'USD',
              comisionUnitaria: nvaComiUnit,
              totalComision: nvoTotalComi,
              moneda: nvaMon,
              vendioCargador: nvoCarg > 0,
              cantidadCargadores: nvoCarg,
              comisionCargadorUSD: nvoComiCargUSD
          };

          const ventasAc = (db.ventas || []).map(v => v.id === vOrig.id ? ventaActualizada : v);
          let deudasCobrarAc = [...(db.deudasCobrar || [])];
          let bonosAc = { ...(db.bonosVentasAcreditados || {}) };

          if (editandoVenta.ajustarCobrar) {
              const deudor = "Local / Negocio (Ventas)";
              const fechaHoy = new Date().toLocaleDateString('es-AR');

              // 1. Ajustar diferencia en comisión del equipo
              const antTotalComi = parseFloat(vOrig.totalComision) || 0;
              const antMon = vOrig.moneda || 'ARS';
              const motivoEq = "Comisiones de Venta de Equipos";
              const tituloEq = ventaActualizada.esCargadorSuelto
                ? (ventaActualizada.notaCargador || 'Cargador suelto')
                : (ventaActualizada.modelo ? `${ventaActualizada.modelo} ${ventaActualizada.almacenamiento}`.trim() : `Ventas del ${vOrig.fecha}`);

              if (nvaMon === antMon) {
                  const diffComi = nvoTotalComi - antTotalComi;
                  if (Math.abs(diffComi) > 0.01) {
                      const idxEq = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoEq && d.moneda === nvaMon);
                      const movAjuste = {
                          id: Date.now() + 2,
                          fecha: fechaHoy,
                          titulo: `Ajuste venta: ${tituloEq}`,
                          detalle: `Editado de ${antTotalComi} a ${nvoTotalComi} ${nvaMon}`,
                          monto: Math.abs(diffComi),
                          moneda: nvaMon,
                          tipo: diffComi > 0 ? 'cargo' : 'abono'
                      };
                      if (idxEq !== -1) {
                          const nvoSaldo = Math.max(0, parseFloat(deudasCobrarAc[idxEq].monto) + diffComi);
                          deudasCobrarAc[idxEq] = {
                              ...deudasCobrarAc[idxEq],
                              monto: nvaMon === 'ARS' ? Math.round(nvoSaldo) : redondear(nvoSaldo),
                              movimientos: [movAjuste, ...(deudasCobrarAc[idxEq].movimientos || [])]
                          };
                      } else if (diffComi > 0) {
                          deudasCobrarAc.unshift({ id: Date.now() + 1, fechaTimestamp: Date.now(), deudor, motivo: motivoEq, monto: nvaMon === 'ARS' ? Math.round(diffComi) : redondear(diffComi), moneda: nvaMon, fecha: fechaHoy, movimientos: [movAjuste] });
                      }
                  }
              } else {
                  // Cambió de moneda: descuenta de la vieja y suma a la nueva
                  const idxAnt = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoEq && d.moneda === antMon);
                  if (idxAnt !== -1 && antTotalComi > 0) {
                      const nvoSaldoAnt = Math.max(0, parseFloat(deudasCobrarAc[idxAnt].monto) - antTotalComi);
                      deudasCobrarAc[idxAnt] = { ...deudasCobrarAc[idxAnt], monto: antMon === 'ARS' ? Math.round(nvoSaldoAnt) : redondear(nvoSaldoAnt) };
                  }
                  if (nvoTotalComi > 0) {
                      const idxNva = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoEq && d.moneda === nvaMon);
                      const movNva = { id: Date.now() + 2, fecha: fechaHoy, titulo: tituloEq, detalle: `Cambio moneda venta (${antMon} → ${nvaMon})`, monto: nvoTotalComi, moneda: nvaMon, tipo: 'cargo' };
                      if (idxNva !== -1) {
                          deudasCobrarAc[idxNva] = { ...deudasCobrarAc[idxNva], monto: nvaMon === 'ARS' ? Math.round(parseFloat(deudasCobrarAc[idxNva].monto) + nvoTotalComi) : redondear(parseFloat(deudasCobrarAc[idxNva].monto) + nvoTotalComi), movimientos: [movNva, ...(deudasCobrarAc[idxNva].movimientos || [])] };
                      } else {
                          deudasCobrarAc.unshift({ id: Date.now() + 1, fechaTimestamp: Date.now(), deudor, motivo: motivoEq, monto: nvaMon === 'ARS' ? Math.round(nvoTotalComi) : redondear(nvoTotalComi), moneda: nvaMon, fecha: fechaHoy, movimientos: [movNva] });
                      }
                  }
              }

              // 2. Ajustar diferencia de Cargadores (+5 USD fijos c/u)
              const antCarg = obtenerCantCargadoresVenta(vOrig);
              const diffCarg = nvoCarg - antCarg;
              const diffCargUSD = diffCarg * 5;
              if (diffCarg !== 0) {
                  const motivoCarg = "Comisiones de Cargadores (Fijado en USD)";
                  const idxCarg = deudasCobrarAc.findIndex(d => d.deudor === deudor && d.motivo === motivoCarg && d.moneda === 'USD');
                  const movCarg = {
                      id: Date.now() + 4,
                      fecha: fechaHoy,
                      titulo: diffCarg > 0 ? `${diffCarg}x Cargador (${tituloEq})` : `Ajuste cargador quitado (${tituloEq})`,
                      detalle: `Edición de venta (${vOrig.fecha}) • U$D 5 fijos c/u`,
                      monto: Math.abs(diffCargUSD),
                      moneda: 'USD',
                      tipo: diffCarg > 0 ? 'cargo' : 'abono'
                  };
                  if (idxCarg !== -1) {
                      const nvoSaldoCarg = Math.max(0, redondear(parseFloat(deudasCobrarAc[idxCarg].monto) + diffCargUSD));
                      deudasCobrarAc[idxCarg] = {
                          ...deudasCobrarAc[idxCarg],
                          monto: nvoSaldoCarg,
                          movimientos: [movCarg, ...(deudasCobrarAc[idxCarg].movimientos || [])]
                      };
                  } else if (diffCargUSD > 0) {
                      deudasCobrarAc.unshift({ id: Date.now() + 3, fechaTimestamp: Date.now(), deudor, motivo: motivoCarg, monto: diffCargUSD, moneda: 'USD', fecha: fechaHoy, movimientos: [movCarg] });
                  }
              }

              // 3. Chequear bonus mensual tras la edición
              const resBonus = aplicarBonusVentasSiCorresponde(obtenerMesKeyVenta(ventaActualizada), ventasAc, deudasCobrarAc, bonosAc);
              deudasCobrarAc = resBonus.deudasCobrar;
              bonosAc = resBonus.bonosVentasAcreditados;
          }

          const log = generarLog('Editó Venta', `Editó venta (${ventaActualizada.modelo || ventaActualizada.fecha}): ${nvaCant} eq., comisión ${nvoTotalComi} ${nvaMon}, ${nvoCarg} cargador(es).`, ventaActualizada);
          guardarEnNube({ ...db, ventas: ventasAc, deudasCobrar: deudasCobrarAc, bonosVentasAcreditados: bonosAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setEditandoVenta(null);
      };

      const eliminarRegistroVenta = (itemVenta) => {
          const etiqueta = itemVenta.modelo ? `${itemVenta.modelo} (${itemVenta.fecha})` : `del día ${itemVenta.fecha}`;
          if (window.confirm(`¿Seguro querés eliminar el registro de venta ${etiqueta}? Esto NO restará la plata de tus Cuentas por Cobrar.`)) {
              const log = generarLog('Eliminó Registro de Venta', `Borró el historial de venta ${etiqueta}.`);
              guardarEnNube({ ...db, ventas: db.ventas.filter(v => v.id !== itemVenta.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          }
      };

      const agregarReparacion = (e) => {
          e.preventDefault();
          if (nuevaReparacion.imei.length !== 15) return alert('El IMEI debe tener 15 números.');
          if (nuevaReparacion.origen === 'cliente') {
              if (nuevaReparacion.clienteTelefono.length !== 10) return alert('El teléfono debe tener 10 números.');
          }
          const tsNow = Date.now();
          const senaVal = nuevaReparacion.origen === 'cliente' ? (parseFloat(nuevaReparacion.sena) || 0) : 0;
          const senaMon = nuevaReparacion.origen === 'cliente' ? (nuevaReparacion.senaMoneda || 'ARS') : 'ARS';
          const senaMet = senaVal > 0 ? (nuevaReparacion.senaMetodo || 'Efectivo').trim() : '';

          const itemTaller = {
              id: tsNow, fechaTimestamp: tsNow, origen: nuevaReparacion.origen, gremio: nuevaReparacion.origen === 'gremio' ? nuevaReparacion.gremio.trim() : '',
              modelo: nuevaReparacion.modelo.trim(), imei: nuevaReparacion.imei.trim(),
              clienteNombre: nuevaReparacion.origen === 'cliente' ? nuevaReparacion.clienteNombre.trim() : '',
              clienteTelefono: nuevaReparacion.origen === 'cliente' ? nuevaReparacion.clienteTelefono.trim() : '',
              estadoVisual: nuevaReparacion.estadoVisual.trim(), falla: nuevaReparacion.falla.trim(),
              presupuesto: nuevaReparacion.origen === 'cliente' ? (parseFloat(nuevaReparacion.presupuesto) || null) : null,
              presupuestoMoneda: nuevaReparacion.origen === 'cliente' ? nuevaReparacion.presupuestoMoneda : 'ARS',
              sena: senaVal,
              senaMoneda: senaMon,
              senaMetodo: senaMet,
              reparadoAntesIngreso: nuevaReparacion.origen === 'cliente' ? (nuevaReparacion.reparadoAntesIngreso || 'no') : '',
              detalleReparadoIngreso: nuevaReparacion.origen === 'cliente' && nuevaReparacion.reparadoAntesIngreso === 'si' ? (nuevaReparacion.detalleReparadoIngreso || '').trim() : ''
          };
          let historiaGremios = db.historiaGremios || ['iConnecture'];
          if (itemTaller.origen === 'gremio' && itemTaller.gremio) historiaGremios = [...new Set([itemTaller.gremio, ...historiaGremios])];
          const propietarioLog = itemTaller.origen === 'cliente' ? itemTaller.clienteNombre : itemTaller.gremio;
          const log = generarLog('Ingresó a Taller', `Ingresó ${itemTaller.modelo} (${itemTaller.origen}: ${propietarioLog})${senaVal > 0 ? ` • Seña: ${senaVal} ${senaMon} (${senaMet})` : ''}.`, itemTaller);
          guardarEnNube({ ...db, taller: [itemTaller, ...(db.taller || [])], historiaGremios, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setNuevaReparacion({ origen: nuevaReparacion.origen, gremio: '', modelo: '', imei: '', clienteNombre: '', clienteTelefono: '', estadoVisual: '', falla: '', presupuesto: '', presupuestoMoneda: 'ARS', sena: '', senaMoneda: 'ARS', senaMetodo: 'Efectivo', reparadoAntesIngreso: 'no', detalleReparadoIngreso: '' });
          setMostrarInputGremioLibre(false);
      };

      const cambiarEstadoEquipoTaller = (idEquipo, nuevoEstado) => {
          const eq = (db.taller || []).find(e => e.id === idEquipo);
          if (!eq) return;
          const tallerAc = (db.taller || []).map(e => e.id === idEquipo ? { ...e, estadoTaller: nuevoEstado, estadoTallerTs: Date.now() } : e);
          const log = generarLog('Cambió Estado en Taller', `${eq.modelo} pasó a "${nuevoEstado}".`);
          guardarEnNube({ ...db, taller: tallerAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const abrirFichaCliente = (origen, nombre, telefono = '') => {
          const nomTrim = (nombre || '').trim();
          const telLimpio = String(telefono || '').replace(/\D/g, '');
          if (!nomTrim && !telLimpio) return;
          setClienteFicha({ origen: origen || 'cliente', nombre: nomTrim, telefono: telLimpio });
      };

      const copiarComprobanteRecepcion = (item) => {
          const fechaIng = new Date(item.fechaTimestamp || item.id).toLocaleDateString('es-AR');
          const clienteLinea = item.origen === 'cliente'
              ? `${item.clienteNombre}${item.clienteTelefono ? ` (Tel: ${item.clienteTelefono})` : ''}`
              : `${item.gremio} (Gremio)`;
          const monPres = item.presupuestoMoneda || 'ARS';
          const presLinea = item.origen === 'cliente'
              ? (item.presupuesto
                  ? (monPres === 'USD' ? `U$D ${redondear(parseFloat(item.presupuesto)).toLocaleString('es-AR')} USD` : `$ ${Math.round(parseFloat(item.presupuesto)).toLocaleString('es-AR')} ARS`)
                  : 'A confirmar tras revisión')
              : null;

          const lineas = [
              `📋 *COMPROBANTE DE RECEPCIÓN - SERVICIO TÉCNICO*`,
              `━━━━━━━━━━━━━━━━━━`,
              `📅 *Fecha de ingreso:* ${fechaIng}`,
              `👤 *Cliente:* ${clienteLinea}`,
              `📱 *Equipo:* ${item.modelo}`,
              `🔢 *IMEI:* ${item.imei}`,
              `🔧 *Trabajo / Falla declarada:* ${item.falla}`,
              `📝 *Estado visual al ingresar:* ${item.estadoVisual || 'Sin observaciones'}`
          ];
          if (item.origen === 'cliente' && item.reparadoAntesIngreso) {
              const txtAnt = item.reparadoAntesIngreso === 'si'
                  ? `Sí${item.detalleReparadoIngreso ? ` (${item.detalleReparadoIngreso})` : ''}`
                  : item.reparadoAntesIngreso === 'no_sabe' ? 'Cliente no sabe' : 'No';
              lineas.push(`🔍 *Reparación previa declarada:* ${txtAnt}`);
          }
          if (presLinea) lineas.push(`💰 *Presupuesto estimado:* ${presLinea}`);
          const senaNum = parseFloat(item.sena) || 0;
          if (item.origen === 'cliente' && senaNum > 0) {
              const monSena = item.senaMoneda || 'ARS';
              const senaTxt = monSena === 'USD' ? `U$D ${redondear(senaNum).toLocaleString('es-AR')} USD` : `$ ${Math.round(senaNum).toLocaleString('es-AR')} ARS`;
              lineas.push(`💵 *Seña recibida:* ${senaTxt}${item.senaMetodo ? ` (${item.senaMetodo})` : ''}`);
              if (item.presupuesto) {
                  const presUSD = aUSDBase(item.presupuesto, monPres, db.cotizacionDolar);
                  const senaUSD = aUSDBase(senaNum, monSena, db.cotizacionDolar);
                  const restUSD = Math.max(0, presUSD - senaUSD);
                  const restTxt = monPres === 'USD' ? `U$D ${redondear(restUSD).toLocaleString('es-AR')} USD` : `$ ${Math.round(restUSD * db.cotizacionDolar).toLocaleString('es-AR')} ARS`;
                  lineas.push(`🧾 *Saldo restante estimado al retirar:* ${restTxt}`);
              }
          }
          lineas.push(`━━━━━━━━━━━━━━━━━━`);
          lineas.push(`_Conservá este comprobante para retirar tu equipo._`);

          navigator.clipboard.writeText(lineas.join('\n'));
          setCopiadoId(`rec_${item.id}`);
          setTimeout(() => setCopiadoId(prev => (prev === `rec_${item.id}` ? null : prev)), 2500);
      };

      const copiarAvisoTaller = (item) => {
          const est = item.estadoTaller || 'En revisión';
          const esCliente = item.origen === 'cliente';
          const saludo = esCliente && item.clienteNombre ? `Hola ${item.clienteNombre.split(' ')[0]}, ¿cómo andás?` : 'Hola, ¿cómo andás?';
          const coti = parseFloat(db.cotizacionDolar) || 1500;
          const monPres = item.presupuestoMoneda || 'ARS';
          const presNum = parseFloat(item.presupuesto) || 0;
          const senaNum = parseFloat(item.sena) || 0;
          const monSena = item.senaMoneda || 'ARS';

          const fmtMonto = (val, mon) => mon === 'USD'
              ? `U$D ${redondear(val).toLocaleString('es-AR')} USD`
              : `$${Math.round(val).toLocaleString('es-AR')}`;

          let texto = '';

          if (est === 'Listo / A retirar') {
              let lineaPago = '';
              if (esCliente && presNum > 0) {
                  if (senaNum > 0) {
                      const presUSD = aUSDBase(presNum, monPres, coti);
                      const senaUSD = aUSDBase(senaNum, monSena, coti);
                      const restUSD = Math.max(0, presUSD - senaUSD);
                      const restTxt = monPres === 'USD'
                          ? fmtMonto(restUSD, 'USD')
                          : fmtMonto(restUSD * coti, 'ARS');
                      lineaPago = restUSD <= 0.05
                          ? `\nYa quedó todo cubierto con la seña.`
                          : `\nDescontando la seña de ${fmtMonto(senaNum, monSena)}, te quedaría un saldo de *${restTxt}* al retirar.`;
                  } else {
                      lineaPago = `\nEl total queda en *${fmtMonto(presNum, monPres)}*.`;
                  }
              }
              texto = `${saludo} Te aviso que tu *${item.modelo}* ya quedó listo para retirar.${lineaPago}\nCuando quieras coordinamos para que pases a buscarlo.`;
          } else if (est === 'Presupuesto pasado') {
              const presTxt = esCliente && presNum > 0
                  ? ` El presupuesto por ${item.falla} queda en *${fmtMonto(presNum, monPres)}*.`
                  : ` Quedamos a la espera para confirmar el trabajo de ${item.falla}.`;
              texto = `${saludo} Te escribo por tu *${item.modelo}*.${presTxt}\nAvisame si querés que avancemos así ya nos ponemos con eso.`;
          } else if (est === 'Esperando repuesto') {
              texto = `${saludo} Te actualizo sobre tu *${item.modelo}*: estamos esperando que llegue el repuesto para hacer el trabajo. Apenas esté listo te escribo.`;
          } else if (est === 'Sin solución') {
              texto = `${saludo} Te escribo por tu *${item.modelo}*. Ya lo revisamos completo y lamentablemente no tiene solución viable. Cuando quieras coordinamos para que lo pases a retirar.`;
          } else {
              texto = `${saludo} Te actualizo sobre tu *${item.modelo}*: actualmente está *${est.toLowerCase()}*. Cualquier novedad te aviso por acá.`;
          }

          navigator.clipboard.writeText(texto);
          setCopiadoId(`aviso_${item.id}`);
          setTimeout(() => setCopiadoId(prev => (prev === `aviso_${item.id}` ? null : prev)), 2500);
      };
        
        const copiarCertificadoGarantia = (item) => {
          const eq = item.equipoOriginal || {};
          const fechaEnt = item.fecha || new Date(item.fechaTimestamp || item.id).toLocaleDateString('es-AR');
          const esBat = esTextoBateria(eq.falla) || esTextoBateria(item.repuestoUsado);
          const diasTot = item.diasGarantia !== undefined ? parseInt(item.diasGarantia) : (esBat ? 180 : 90);
          const fechaVenc = diasTot > 0
              ? new Date((item.fechaTimestamp || item.id) + (diasTot * 24 * 60 * 60 * 1000)).toLocaleDateString('es-AR')
              : null;

          const clienteLinea = eq.origen === 'cliente'
              ? `${eq.clienteNombre}${eq.clienteTelefono ? ` (Tel: ${eq.clienteTelefono})` : ''}`
              : `${eq.gremio} (Gremio)`;

          const monOrig = item.monedaCobroOriginal || 'ARS';
          const montoOrigNum = parseFloat(item.montoCobradoOriginal) || 0;
          const totalTexto = monOrig === 'USD'
              ? `U$D ${redondear(montoOrigNum).toLocaleString('es-AR')} USD`
              : `$ ${Math.round(montoOrigNum).toLocaleString('es-AR')} ARS`;

          let textoPlazo = 'Sin garantía';
          let clausula = '';
          if (diasTot === 180 || (diasTot > 0 && esBat)) {
              textoPlazo = `${diasTot === 180 ? '6 meses (180 días)' : `${diasTot} días`} — Válida hasta el ${fechaVenc}`;
              clausula = `⚠️ *Condiciones de garantía de batería:* La cobertura aplica exclusivamente verificando el uso de *cargador original*. No cubre daños por golpes, humedad, sobrecargas ni manipulación externa.`;
          } else if (diasTot > 0) {
              const etiquetaPlazo = diasTot === 90 ? '3 meses (90 días)' : diasTot === 30 ? '1 mes (30 días)' : `${diasTot} días`;
              textoPlazo = `${etiquetaPlazo} — Válida hasta el ${fechaVenc}`;
              clausula = `⚠️ *Condiciones:* Cubre exclusivamente fallas del repuesto o trabajo realizado. No cubre daños por golpes, humedad ni manipulación por terceros.`;
          }

          const lineas = [
              `✅ *COMPROBANTE DE ENTREGA Y GARANTÍA*`,
              `━━━━━━━━━━━━━━━━━━`,
              `📅 *Fecha de entrega:* ${fechaEnt}`,
              `👤 *Cliente:* ${clienteLinea}`,
              `📱 *Equipo:* ${eq.modelo}`,
              `🔢 *IMEI:* ${eq.imei}`,
              `🔧 *Trabajo realizado:* ${eq.falla}`,
              `💰 *Importe:* ${totalTexto}`,
              `🛡️ *Garantía:* ${textoPlazo}`
          ];
          if (eq.estadoVisual) lineas.push(`📝 *Obs. de ingreso:* ${eq.estadoVisual}`);
          if (item.abiertoPreviamente === 'si') {
              lineas.push(`⚠️ *Inspección interna:* El equipo presentaba signos de apertura o reparación previa${item.detalleAbiertoPreviamente ? ` (${item.detalleAbiertoPreviamente})` : ''}.`);
          }
          if (clausula) {
              lineas.push(`━━━━━━━━━━━━━━━━━━`);
              lineas.push(clausula);
          }

          navigator.clipboard.writeText(lineas.join('\n'));
          setCopiadoId(`gtia_${item.id}`);
          setTimeout(() => setCopiadoId(prev => (prev === `gtia_${item.id}` ? null : prev)), 2500);
      };

      const descargarPDFRecepcion = (item) => generarPDFRecepcion(item, db.cotizacionDolar);
      const descargarPDFGarantia = (item) => generarPDFGarantia(item);
      
      const irAFinalizarEquipo = (equipo) => {
          if (!equipo) return;
          const autoGarantia = esTextoBateria(equipo.falla) ? '180' : '90';
          const montoAuto = (equipo.origen === 'cliente' && equipo.presupuesto) ? equipo.presupuesto : '';
          const monedaAuto = (equipo.origen === 'cliente' && equipo.presupuestoMoneda) ? equipo.presupuestoMoneda : (equipo.origen === 'gremio' ? 'USD' : 'ARS');
          setNuevaReparacionFinalizada({
              idEquipoTaller: String(equipo.id),
              montoCobrado: montoAuto,
              monedaCobro: monedaAuto,
              repuestoId: '',
              repuestosStock: [],
              diasGarantia: autoGarantia,
              mostrarExterno: false,
              extNombre: '',
              extCosto: '',
              extMoneda: 'ARS',
              extProveedor: '',
              abiertoPreviamente: equipo.reparadoAntesIngreso === 'si' ? 'si' : '',
              detalleAbiertoPreviamente: equipo.detalleReparadoIngreso || '',
              checklistEntrega: []
          });
          setVista('reparacionesFin');
      };
      const eliminarEquipoTaller = (itemEquipo) => {
          const senaVal = parseFloat(itemEquipo.sena) || 0;
          const avisoSena = senaVal > 0
              ? `\n\n⚠️ ATENCIÓN: Este equipo tiene una SEÑA registrada de ${senaVal.toLocaleString('es-AR')} ${itemEquipo.senaMoneda || 'ARS'}${itemEquipo.senaMetodo ? ` (${itemEquipo.senaMetodo})` : ''}.\nRecordá devolverla o rendirla si se cancela la reparación.`
              : '';
          if (window.confirm(`¿Estás seguro de ELIMINAR el registro de este ${itemEquipo.modelo} sin cobrar nada?${avisoSena}`)) {
              const log = generarLog('Eliminó Equipo de Taller', `Se eliminó el ${itemEquipo.modelo}${senaVal > 0 ? ` (tenía seña de ${senaVal} ${itemEquipo.senaMoneda || 'ARS'})` : ''}.`);
              guardarEnNube({ ...db, taller: (db.taller || []).filter(e => e.id !== itemEquipo.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          }
      };

      const procesarFinalizacionReparacion = (e) => {
          e.preventDefault();
          if (!nuevaReparacionFinalizada.idEquipoTaller || !nuevaReparacionFinalizada.montoCobrado) return alert('Elegí el equipo y monto.');
          if (!nuevaReparacionFinalizada.abiertoPreviamente) return alert('Indicá si al abrirlo el equipo ya había sido reparado/manipulado anteriormente.');
          const montoFin = parseFloat(nuevaReparacionFinalizada.montoCobrado);
          const equipo = db.taller.find(t => t.id === parseInt(nuevaReparacionFinalizada.idEquipoTaller));
          let stockAc = [...(db.stock || [])];
          let costoRepUSD = 0;
          let listaNombres = [];
          let listaProveedores = [];
          let repuestosDetalle = [];

          // 1. Procesar todos los repuestos seleccionados del Stock
          const idsStock = [...(nuevaReparacionFinalizada.repuestosStock || [])];
          if (nuevaReparacionFinalizada.repuestoId) idsStock.push(nuevaReparacionFinalizada.repuestoId);

          for (const idRaw of idsStock) {
              const idNum = parseInt(idRaw);
              const idxS = stockAc.findIndex(s => s.id === idNum);
              if (idxS === -1 || parseInt(stockAc[idxS].cantidad) < 1) {
                  return alert(`Sin stock suficiente del repuesto seleccionado.`);
              }
              const rep = stockAc[idxS];
              const cUSD = aUSDBase(rep.monto, rep.moneda, db.cotizacionDolar);
              costoRepUSD += cUSD;
              listaNombres.push(rep.concepto);
              listaProveedores.push(rep.proveedor || 'S/P');
              repuestosDetalle.push({ concepto: rep.concepto, proveedor: rep.proveedor || 'S/P', costoUSD: cUSD, tipo: 'stock', stockId: rep.id });
              stockAc[idxS] = { ...rep, cantidad: parseInt(rep.cantidad) - 1 };
          }

          // 2. Procesar repuesto comprado en el acto (externo) si se cargó
          if (nuevaReparacionFinalizada.mostrarExterno && (nuevaReparacionFinalizada.extNombre.trim() || parseFloat(nuevaReparacionFinalizada.extCosto) > 0)) {
              const nomExt = nuevaReparacionFinalizada.extNombre.trim() || 'Repuesto externo';
              const provExt = nuevaReparacionFinalizada.extProveedor.trim() || 'Compra en el acto';
              const costoExtNum = parseFloat(nuevaReparacionFinalizada.extCosto) || 0;
              const cExtUSD = aUSDBase(costoExtNum, nuevaReparacionFinalizada.extMoneda || 'ARS', db.cotizacionDolar);
              costoRepUSD += cExtUSD;
              listaNombres.push(`${nomExt} (En el acto)`);
              listaProveedores.push(provExt);
              repuestosDetalle.push({ concepto: nomExt, proveedor: provExt, costoUSD: cExtUSD, tipo: 'externo' });
          }

          const nomRep = listaNombres.length > 0 ? listaNombres.join(' + ') : null;
          const provRep = listaProveedores.length > 0 ? [...new Set(listaProveedores)].join(' / ') : null;
          const mUSD = aUSDBase(montoFin, nuevaReparacionFinalizada.monedaCobro, db.cotizacionDolar);
          const diasG = parseInt(nuevaReparacionFinalizada.diasGarantia !== undefined ? nuevaReparacionFinalizada.diasGarantia : 90);

          const senaOrigNum = equipo.origen === 'cliente' ? (parseFloat(equipo.sena) || 0) : 0;
          const senaOrigMon = equipo.senaMoneda || 'ARS';
          const senaUSD = senaOrigNum > 0 ? aUSDBase(senaOrigNum, senaOrigMon, db.cotizacionDolar) : 0;
          const senaAplicadaUSD = Math.min(mUSD, senaUSD);
          const restanteInicialUSD = Math.max(0, mUSD - senaAplicadaUSD);
          const cubiertoConSena = equipo.origen === 'cliente' && redondear(restanteInicialUSD) <= 0.05 && senaAplicadaUSD > 0;
          const metodoSena = equipo.senaMetodo || 'Efectivo';
          const fechaIngresoStr = new Date(equipo.fechaTimestamp || equipo.id).toLocaleDateString('es-AR');

          const pagosIniciales = senaOrigNum > 0 ? [{
              id: Date.now() - 1,
              metodo: `Seña (${metodoSena})`,
              monto: senaOrigNum,
              moneda: senaOrigMon,
              montoUSD: senaAplicadaUSD,
              fecha: fechaIngresoStr,
              esSena: true
          }] : [];

          const regFin = {
              id: Date.now(), fechaTimestamp: Date.now(), fecha: new Date().toLocaleDateString(), equipoOriginal: equipo, 
              repuestoUsado: nomRep, repuestoProveedor: provRep, costoRepuestoUSD: costoRepUSD, repuestosDetalle,
              diasGarantia: diasG, historialGarantia: [],
              abiertoPreviamente: nuevaReparacionFinalizada.abiertoPreviamente,
              detalleAbiertoPreviamente: nuevaReparacionFinalizada.abiertoPreviamente === 'si' ? (nuevaReparacionFinalizada.detalleAbiertoPreviamente || '').trim() : '',
              checklistEntrega: Array.isArray(nuevaReparacionFinalizada.checklistEntrega) ? nuevaReparacionFinalizada.checklistEntrega : [],
              montoCobradoOriginal: montoFin, monedaCobroOriginal: nuevaReparacionFinalizada.monedaCobro,
              montoCobrado: mUSD, monedaCobro: 'USD', montoAdeudadoRestante: cubiertoConSena ? 0 : restanteInicialUSD, 
              estadoCobro: equipo.origen === 'cliente' ? (cubiertoConSena ? 'cobrado' : 'pendiente') : 'enviado_cobrar',
              metodosPago: senaOrigNum > 0 ? [`Seña (${metodoSena})`] : [],
              detallePagos: pagosIniciales
          };

          const repsFin = [regFin, ...(db.reparacionesFin || [])];
          const tallerAc = (db.taller || []).filter(e => e.id !== equipo.id);
          let dbUpd = { taller: tallerAc, reparacionesFin: repsFin, stock: stockAc };
          let log;
          if (equipo.origen === 'gremio') {
              let deudasCb = [...(db.deudasCobrar || [])];
              const movGremio = { id: Date.now() + 2, fecha: new Date().toLocaleDateString(), titulo: `${equipo.modelo} (${equipo.falla})`, detalle: `IMEI: ${equipo.imei}${nomRep ? ` • Rep: ${nomRep}` : ''}`, montoUSD: mUSD, monto: mUSD, moneda: 'USD', costoRepuestoUSD: redondear(costoRepUSD), gananciaNetaUSD: redondear(Math.max(0, mUSD - costoRepUSD)), tipo: 'cargo' };
              const idx = deudasCb.findIndex(d => d.deudor === equipo.gremio && d.motivo === "Acumulado de Reparaciones Gremio");
              if (idx !== -1) {
                  deudasCb[idx].monto = (parseFloat(deudasCb[idx].monto) + mUSD).toFixed(4);
                  deudasCb[idx].movimientos = [movGremio, ...(deudasCb[idx].movimientos || [])];
              } else {
                  deudasCb.unshift({ id: Date.now()+1, fechaTimestamp: Date.now(), deudor: equipo.gremio, motivo: "Acumulado de Reparaciones Gremio", monto: mUSD.toFixed(4), moneda: 'USD', fecha: new Date().toLocaleDateString(), movimientos: [movGremio] });
              }
              dbUpd.deudasCobrar = deudasCb;
              log = generarLog('Finalizó Reparación Gremio', `Entregó ${equipo.modelo} (${diasG}d gtía). Sumó a Cobrar.`, regFin);
          } else {
              if (senaAplicadaUSD > 0) {
                  const ganNetaTot = Math.max(0, mUSD - costoRepUSD);
                  const propMiParte = mUSD > 0 ? ((costoRepUSD + (ganNetaTot / 2)) / mUSD) : 0;
                  const miParteSenaUSD = senaAplicadaUSD * propMiParte;
                  const ratioSena = mUSD > 0 ? (senaAplicadaUSD / mUSD) : 0;
                  const repRecSenaUSD = costoRepUSD * ratioSena;
                  const gna50SenaUSD = (ganNetaTot / 2) * ratioSena;

                  const movSena = {
                      id: Date.now() + 2,
                      fecha: new Date().toLocaleDateString('es-AR'),
                      titulo: `${equipo.modelo} (${equipo.clienteNombre}) [Seña]`,
                      detalle: `IMEI: ${equipo.imei} • Seña ${senaOrigNum} ${senaOrigMon} (${metodoSena}) • ${nomRep ? `Rep (${nomRep}): ${formatDinero(convertirParaMostrar(repRecSenaUSD, 'USD'))} + 50% Gna: ${formatDinero(convertirParaMostrar(gna50SenaUSD, 'USD'))}` : '50% Mano de Obra'}`,
                      montoUSD: miParteSenaUSD,
                      monto: miParteSenaUSD,
                      moneda: 'USD',
                      costoRepuestoUSD: redondear(repRecSenaUSD),
                      gananciaNetaUSD: redondear(gna50SenaUSD),
                      tipo: 'cargo'
                  };

                  let dCobrar = [...(db.deudasCobrar || [])];
                  const deud = "Local / Negocio (Taller)";
                  const mot = "Comisiones de Reparación 50%";
                  const idxC = dCobrar.findIndex(d => d.deudor === deud && d.motivo === mot);
                  if (idxC !== -1) {
                      dCobrar[idxC].monto = (parseFloat(dCobrar[idxC].monto) + miParteSenaUSD).toFixed(4);
                      dCobrar[idxC].movimientos = [movSena, ...(dCobrar[idxC].movimientos || [])];
                  } else {
                      dCobrar.unshift({ id: Date.now() + 1, fechaTimestamp: Date.now(), deudor: deud, motivo: mot, monto: miParteSenaUSD.toFixed(4), moneda: 'USD', fecha: new Date().toLocaleDateString('es-AR'), movimientos: [movSena] });
                  }
                  dbUpd.deudasCobrar = dCobrar;
              }
              log = generarLog('Finalizó Reparación Cliente', `Entregó ${equipo.modelo} a ${equipo.clienteNombre} (${diasG}d gtía).${senaOrigNum > 0 ? ` Se descontó seña de ${senaOrigNum} ${senaOrigMon}.` : ' Queda Pendiente.'}`, regFin);
          }
          guardarEnNube({ ...db, ...dbUpd, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setNuevaReparacionFinalizada({ idEquipoTaller: '', montoCobrado: '', monedaCobro: 'ARS', repuestoId: '', repuestosStock: [], diasGarantia: '90', mostrarExterno: false, extNombre: '', extCosto: '', extMoneda: 'ARS', extProveedor: '', abiertoPreviamente: '', detalleAbiertoPreviamente: '', checklistEntrega: [] });
      };

      const cobrarReparacionClienteParcial = (e, item) => {
          e.preventDefault();
          if (!panelCobroReparacion.metodoPago || !panelCobroReparacion.montoCobro) return alert('Completá método y monto.');
          const mFisico = parseFloat(panelCobroReparacion.montoCobro);
          if (mFisico <= 0) return alert('Monto inválido.');
          const aUSD = aUSDBase(mFisico, panelCobroReparacion.monedaPago, db.cotizacionDolar);
          const adeud = item.montoAdeudadoRestante !== undefined ? parseFloat(item.montoAdeudadoRestante) : parseFloat(item.montoCobrado);
          const nvoRestante = adeud - aUSD;
          if (redondear(nvoRestante) < -0.05) return alert('Cobrando de más.');
          
          const costoU = parseFloat(item.costoRepuestoUSD) || 0;
          const totU = parseFloat(item.montoCobrado);
          const ganNeta = Math.max(0, totU - costoU);
          const prop = totU > 0 ? ((costoU + (ganNeta/2)) / totU) : 0;
          const miParteAbonoUSD = aUSD * prop;

          const ratioPago = totU > 0 ? (aUSD / totU) : 0;
          const repRecuperadoUSD = costoU * ratioPago;
          const gna50USD = (ganNeta / 2) * ratioPago;
          const mtNombre = panelCobroReparacion.metodoPago.trim();
          const movTaller = {
              id: Date.now() + 2,
              fecha: new Date().toLocaleDateString(),
              titulo: `${item.equipoOriginal.modelo} (${item.equipoOriginal.clienteNombre})`,
              detalle: `IMEI: ${item.equipoOriginal.imei} • Cliente pagó ${mFisico} ${panelCobroReparacion.monedaPago} en ${mtNombre} • ${item.repuestoUsado ? `Rep (${item.repuestoUsado}): ${formatDinero(convertirParaMostrar(repRecuperadoUSD, 'USD'))} + 50% Gna: ${formatDinero(convertirParaMostrar(gna50USD, 'USD'))}` : `50% Mano de Obra`}`,
              montoUSD: miParteAbonoUSD,
              monto: miParteAbonoUSD,
              moneda: 'USD',
              costoRepuestoUSD: redondear(repRecuperadoUSD),
              gananciaNetaUSD: redondear(gna50USD),
              tipo: 'cargo'
          };

          let dCobrar = [...(db.deudasCobrar || [])];
          const deud = "Local / Negocio (Taller)"; const mot = "Comisiones de Reparación 50%";
          const idx = dCobrar.findIndex(d => d.deudor === deud && d.motivo === mot);
          if (idx !== -1) {
              dCobrar[idx].monto = (parseFloat(dCobrar[idx].monto) + miParteAbonoUSD).toFixed(4);
              dCobrar[idx].movimientos = [movTaller, ...(dCobrar[idx].movimientos || [])];
          } else {
              dCobrar.unshift({ id: Date.now()+1, fechaTimestamp: Date.now(), deudor: deud, motivo: mot, monto: miParteAbonoUSD.toFixed(4), moneda: 'USD', fecha: new Date().toLocaleDateString(), movimientos: [movTaller] });
          }

          const estadoF = redondear(nvoRestante) <= 0 ? 'cobrado' : 'pendiente';
          const repsF = (db.reparacionesFin || []).map(r => {
              if (r.id === item.id) {
                  let m = r.metodosPago || [];
                  const nMet = panelCobroReparacion.metodoPago.trim();
                  if (nMet && !m.includes(nMet)) m = [...m, nMet];
                  const nuevoPago = {
                      id: Date.now(),
                      metodo: nMet,
                      monto: mFisico,
                      moneda: panelCobroReparacion.monedaPago,
                      montoUSD: aUSD,
                      fecha: new Date().toLocaleDateString()
                  };
                  const detPagos = [...(r.detallePagos || []), nuevoPago];
                  return { ...r, montoAdeudadoRestante: nvoRestante, estadoCobro: estadoF, metodosPago: m, detallePagos: detPagos };
              }
              return r;
          });
          let hMet = db.historiaMetodosPago || ['Efectivo', 'Transferencia'];
          const mt = panelCobroReparacion.metodoPago.trim();
          if (mt) hMet = [...new Set([mt, ...hMet])];

          const log = generarLog('Cobró Rep. Local', `[${item.equipoOriginal.modelo}]: Se anotó el 50% de ${mFisico} ${panelCobroReparacion.monedaPago} vía ${mt} a tu favor.`);
          guardarEnNube({ ...db, deudasCobrar: dCobrar, reparacionesFin: repsF, historiaMetodosPago: hMet, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setPanelCobroReparacion({ idReparacion: null, metodoPago: '', montoCobro: '', monedaPago: 'ARS' });
          setMostrarInputMetodoLibre(false);
      };

      const eliminarReparacionHistorial = (itemRep) => {
          if (window.confirm("¿Seguro querés eliminar este registro histórico?")) {
              const log = generarLog('Eliminó Historial de Reparación', `Borró el historial del ${itemRep.equipoOriginal.modelo}.`);
              guardarEnNube({ ...db, reparacionesFin: db.reparacionesFin.filter(v => v.id !== itemRep.id), actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          }
      };

      // --- HANDLERS DE GARANTÍAS Y RMA ---
      const procesarReclamoGarantia = (e, itemRep) => {
          e.preventDefault();
          if (!panelReclamoGarantia.motivoFalla.trim()) return alert('Ingresá el motivo de la falla o reclamo.');

          let stockAc = [...(db.stock || [])];
          let rmaAc = [...(db.rmaProveedores || [])];
          let detalleSolucion = 'Ajuste en taller (Sin cambio de pieza)';

          if (panelReclamoGarantia.tipoSolucion === 'cambio_rma') {
              if (!panelReclamoGarantia.repuestoReemplazoId) return alert('Seleccioná qué repuesto nuevo vas a descontar del stock para hacer el cambio.');
              const repNuevo = stockAc.find(s => s.id === parseInt(panelReclamoGarantia.repuestoReemplazoId));
              if (!repNuevo || repNuevo.cantidad < 1) return alert('No hay stock disponible del repuesto seleccionado.');

              // 1. Descontamos 1 unidad del repuesto nuevo que usamos hoy
              stockAc = stockAc.map(s => s.id === repNuevo.id ? { ...s, cantidad: s.cantidad - 1 } : s);

              // 2. Mandamos el repuesto fallado a la lista de RMA para reclamar al proveedor
              const nombreFallado = itemRep.repuestoUsado || repNuevo.concepto;
              const proveedorFallado = itemRep.repuestoProveedor || repNuevo.proveedor || 'No especificado';

              const nuevoItemRMA = {
                  id: Date.now(),
                  fecha: new Date().toLocaleDateString(),
                  fechaTimestamp: Date.now(),
                  repuesto: nombreFallado,
                  proveedor: proveedorFallado,
                  modeloEquipo: itemRep.equipoOriginal.modelo,
                  imeiEquipo: itemRep.equipoOriginal.imei,
                  cliente: itemRep.equipoOriginal.origen === 'cliente' ? itemRep.equipoOriginal.clienteNombre : itemRep.equipoOriginal.gremio,
                  motivoFalla: panelReclamoGarantia.motivoFalla.trim(),
                  repuestoStockIdReferencia: repNuevo.id
              };
              rmaAc.unshift(nuevoItemRMA);
              detalleSolucion = `Cambio de pieza (${repNuevo.concepto}) -> Enviado a RMA Proveedor (${proveedorFallado})`;
          }

          const nuevoEventoGarantia = {
              id: Date.now() + 1,
              fecha: new Date().toLocaleDateString(),
              motivo: panelReclamoGarantia.motivoFalla.trim(),
              solucion: detalleSolucion
          };

          const repsActualizadas = (db.reparacionesFin || []).map(r => {
              if (r.id === itemRep.id) {
                  return { ...r, historialGarantia: [nuevoEventoGarantia, ...(r.historialGarantia || [])] };
              }
              return r;
          });

          const log = generarLog('Registró Garantía / RMA', `Equipo ${itemRep.equipoOriginal.modelo} (IMEI: ${itemRep.equipoOriginal.imei}). Motivo: ${panelReclamoGarantia.motivoFalla}. Solución: ${detalleSolucion}`);
          guardarEnNube({ ...db, stock: stockAc, rmaProveedores: rmaAc, reparacionesFin: repsActualizadas, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          setPanelReclamoGarantia({ idReparacion: null, motivoFalla: '', tipoSolucion: 'cambio_rma', repuestoReemplazoId: '' });
      };

      const resolverRMAProveedor = (itemRMA, reponerAlStock) => {
          let stockAc = [...(db.stock || [])];
          let msgLog = '';

          if (reponerAlStock) {
              const idx = stockAc.findIndex(s => s.id === itemRMA.repuestoStockIdReferencia || (s.concepto.toLowerCase() === itemRMA.repuesto.toLowerCase() && (s.proveedor || '').toLowerCase() === itemRMA.proveedor.toLowerCase()));
              if (idx !== -1) {
                  stockAc[idx].cantidad = parseInt(stockAc[idx].cantidad) + 1;
                  msgLog = `El proveedor "${itemRMA.proveedor}" repuso "${itemRMA.repuesto}". Se sumó +1 unidad al Stock.`;
              } else {
                  const nuevoItem = { id: Date.now(), concepto: itemRMA.repuesto, cantidad: 1, monto: 0, moneda: 'USD', proveedor: itemRMA.proveedor };
                  stockAc.unshift(nuevoItem);
                  msgLog = `El proveedor "${itemRMA.proveedor}" repuso "${itemRMA.repuesto}". Se creó en Stock con 1 unidad.`;
              }
          } else {
              if (!window.confirm(`¿Cerrar reclamo de "${itemRMA.repuesto}" con el proveedor "${itemRMA.proveedor}" sin sumar stock?`)) return;
              msgLog = `Se cerró el reclamo de RMA por "${itemRMA.repuesto}" (Proveedor: ${itemRMA.proveedor}) sin reposición física.`;
          }

          const rmaRestantes = (db.rmaProveedores || []).filter(r => r.id !== itemRMA.id);
          const log = generarLog('Resolvió RMA Proveedor', msgLog, itemRMA);
          guardarEnNube({ ...db, stock: stockAc, rmaProveedores: rmaRestantes, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const reparacionesFiltradas = useMemo(() => {
          return (db.reparacionesFin || []).filter(item => {
              let ok = true; const eq = item.equipoOriginal;
              if (filtroRep.imei && !eq.imei.includes(filtroRep.imei)) ok = false;
              if (filtroRep.modelo && !eq.modelo.toLowerCase().includes(filtroRep.modelo.toLowerCase())) ok = false;
              if (filtroRep.cliente) {
                  const nStr = eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio;
                  if (!nStr.toLowerCase().includes(filtroRep.cliente.toLowerCase())) ok = false;
              }
              if (filtroRep.telefono && eq.origen === 'cliente' && !eq.clienteTelefono.includes(filtroRep.telefono)) ok = false;
              if (filtroRep.origen && eq.origen !== filtroRep.origen) ok = false;
              if (filtroRep.estadoCobro && item.estadoCobro !== filtroRep.estadoCobro) ok = false;
              if (filtroRep.metodoPago && (!item.metodosPago || !item.metodosPago.includes(filtroRep.metodoPago))) ok = false;
              if (filtroRep.fechaExacta) {
                  const ini = new Date(filtroRep.fechaExacta + 'T00:00:00').getTime();
                  const fin = new Date(filtroRep.fechaExacta + 'T23:59:59').getTime();
                  if (item.fechaTimestamp < ini || item.fechaTimestamp > fin) ok = false;
              }
              if (filtroRep.desde && item.fechaTimestamp < new Date(filtroRep.desde + 'T00:00:00').getTime()) ok = false;
              if (filtroRep.hasta && item.fechaTimestamp > new Date(filtroRep.hasta + 'T23:59:59').getTime()) ok = false;
              return ok;
          });
      }, [db.reparacionesFin, filtroRep]);

      // CÁLCULO DE GARANTÍAS, SEMÁFORO Y ORDENAMIENTO POR TIEMPO
      const garantiasProcesadas = useMemo(() => {
          const procesadas = (db.reparacionesFin || []).map(item => {
              const diasPasados = calcularDiasPasados(item.fechaTimestamp);
              const esBat = esTextoBateria(item.equipoOriginal?.falla) || esTextoBateria(item.repuestoUsado);
              const diasTotales = item.diasGarantia !== undefined ? parseInt(item.diasGarantia) : (esBat ? 180 : 90);
              const diasRestantes = diasTotales - diasPasados;

              let estadoSemaforo = 'vigente'; // verde (> 15 días)
              if (diasTotales === 0 || diasRestantes <= 0) {
                  estadoSemaforo = 'vencida'; // gris
              } else if (diasRestantes <= 15) {
                  estadoSemaforo = 'por_vencer'; // rojo (<= 15 días)
              }

              return {
                  ...item,
                  diasPasados,
                  diasTotales,
                  diasRestantes,
                  esBateria: diasTotales === 180 || esBat,
                  estadoSemaforo
              };
          }).filter(item => {
              if (filtroGarantia.estado !== 'todas' && item.estadoSemaforo !== filtroGarantia.estado) return false;
              if (filtroGarantia.busqueda.trim()) {
                  const q = filtroGarantia.busqueda.toLowerCase().trim();
                  const eq = item.equipoOriginal;
                  const propietario = eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio;
                  const match = eq.imei.toLowerCase().includes(q) ||
                                eq.modelo.toLowerCase().includes(q) ||
                                propietario.toLowerCase().includes(q) ||
                                (eq.clienteTelefono && eq.clienteTelefono.includes(q)) ||
                                (item.repuestoUsado && item.repuestoUsado.toLowerCase().includes(q));
                  if (!match) return false;
              }
              return true;
          });

          return [...procesadas].sort((a, b) => {
              if (filtroGarantia.orden === 'recientes') return b.fechaTimestamp - a.fechaTimestamp;
              if (filtroGarantia.orden === 'antiguas') return a.fechaTimestamp - b.fechaTimestamp;
              
              const aActiva = a.diasTotales > 0 && a.diasRestantes > 0;
              const bActiva = b.diasTotales > 0 && b.diasRestantes > 0;

              if (filtroGarantia.orden === 'menos_tiempo') {
                  if (aActiva && !bActiva) return -1;
                  if (!aActiva && bActiva) return 1;
                  if (aActiva && bActiva) return a.diasRestantes - b.diasRestantes;
                  return b.diasRestantes - a.diasRestantes;
              }
              if (filtroGarantia.orden === 'mas_tiempo') {
                  if (aActiva && !bActiva) return -1;
                  if (!aActiva && bActiva) return 1;
                  return b.diasRestantes - a.diasRestantes;
              }
              return 0;
          });
      }, [db.reparacionesFin, filtroGarantia]);

      const stockAgrupado = useMemo(() => {
          const grupos = {};
          (db.stock || []).forEach(item => {
              const nombreLimpio = (item.concepto || 'Sin nombre').trim();
              const key = nombreLimpio.toLowerCase();
              const cant = parseInt(item.cantidad) || 0;
              const costoUSD = aUSDBase(item.monto, item.moneda, db.cotizacionDolar);
              const fechaLote = item.fecha || new Date(item.id).toLocaleDateString();

              if (!grupos[key]) {
                  grupos[key] = {
                      key,
                      concepto: nombreLimpio,
                      cantidadTotal: 0,
                      capitalTotalUSD: 0,
                      lotes: [],
                      proveedores: new Set(),
                      tsMasAntiguo: item.id,
                      tsMasReciente: item.id
                  };
              }
              grupos[key].cantidadTotal += cant;
              grupos[key].capitalTotalUSD += (costoUSD * cant);
              grupos[key].lotes.push({ ...item, fechaLote });
              if (item.proveedor) grupos[key].proveedores.add(item.proveedor);
              if (item.id < grupos[key].tsMasAntiguo) grupos[key].tsMasAntiguo = item.id;
              if (item.id > grupos[key].tsMasReciente) grupos[key].tsMasReciente = item.id;
          });

          return Object.values(grupos).map(g => ({
              ...g,
              proveedoresList: Array.from(g.proveedores),
              lotes: g.lotes.sort((a, b) => a.id - b.id) // Ordenados del más antiguo al más nuevo
          }));
      }, [db.stock, db.cotizacionDolar]);

      const stockCriticoCount = useMemo(() => stockAgrupado.filter(g => g.cantidadTotal <= 3).length, [stockAgrupado]);

      const stockFiltrado = useMemo(() => {
          const filtrados = stockAgrupado.filter(grupo => {
              if (filtroStock.soloCritico && grupo.cantidadTotal > 3) return false;
              if (filtroStock.busqueda.trim()) {
                  const q = filtroStock.busqueda.toLowerCase().trim();
                  const matchConcepto = grupo.concepto.toLowerCase().includes(q);
                  const matchProv = grupo.proveedoresList.some(p => p.toLowerCase().includes(q));
                  const matchFecha = grupo.lotes.some(l => (l.fechaLote || '').toLowerCase().includes(q));
                  if (!matchConcepto && !matchProv && !matchFecha) return false;
              }
              return true;
          });

          return [...filtrados].sort((a, b) => {
              if (filtroStock.orden === 'antiguos') return a.tsMasAntiguo - b.tsMasAntiguo;
              if (filtroStock.orden === 'recientes') return b.tsMasReciente - a.tsMasReciente;
              if (filtroStock.orden === 'menor_stock') return a.cantidadTotal - b.cantidadTotal;
              if (filtroStock.orden === 'mayor_stock') return b.cantidadTotal - a.cantidadTotal;
              return a.concepto.localeCompare(b.concepto, 'es', { numeric: true });
          });
      }, [stockAgrupado, filtroStock]);

      const [filtroStats, setFiltroStats] = useState({ tipo: 'baterias', dias: 'todos', simuladorCompra: '20' });

      const estadisticasConsumo = useMemo(() => {
          const mapa = {};
          let totalUnidades = 0;
          let totalCliente = 0;
          let totalGremio = 0;
          const ahora = Date.now();
          const limiteTs = filtroStats.dias === 'todos' ? 0 : ahora - (parseInt(filtroStats.dias) * 24 * 60 * 60 * 1000);

          (db.reparacionesFin || []).forEach(rep => {
              if (limiteTs > 0 && rep.fechaTimestamp < limiteTs) return;
              const eq = rep.equipoOriginal || {};
              const piezasUsadas = Array.isArray(rep.repuestosDetalle) && rep.repuestosDetalle.length > 0
                  ? rep.repuestosDetalle.map(d => d.concepto)
                  : (rep.repuestoUsado ? rep.repuestoUsado.split(' + ') : (esTextoBateria(eq.falla) ? [`Bateria ${eq.modelo || 'Sin modelo'}`] : []));

              piezasUsadas.forEach(piezaRaw => {
                  const nombreLimpio = (piezaRaw || '').trim();
                  if (!nombreLimpio) return;

                  // Es batería si lo dice el repuesto O si el motivo de la reparación fue "bateria"
                  const esBat = esTextoBateria(nombreLimpio) || esTextoBateria(eq.falla);
                  if (filtroStats.tipo === 'baterias' && !esBat) return;

                  // Si es una reparación histórica donde el repuesto decía solo "15 Pro" y la falla era "bateria", lo busca como "Bateria 15 Pro"
                  const lowSinTilde = nombreLimpio.toLowerCase().replace(/batería/g, 'bateria').replace(/^iphone\s+/i, '').trim();
                  const grupoStock = stockAgrupado.find(g => {
                      const gKey = g.key.replace(/batería/g, 'bateria');
                      if (gKey === lowSinTilde) return true;
                      if (esBat && !lowSinTilde.includes('bateria')) {
                          if (gKey === `bateria ${lowSinTilde}`) return true;
                          if (gKey === `bateria ${lowSinTilde} base`) return true;
                      }
                      return false;
                  });

                  const key = grupoStock ? grupoStock.key : (esBat && !lowSinTilde.includes('bateria') ? `bateria ${lowSinTilde}` : lowSinTilde);
                  const nombreMostrar = grupoStock ? grupoStock.concepto : (esBat && !esTextoBateria(nombreLimpio) ? `Bateria ${nombreLimpio}` : nombreLimpio);

                  if (!mapa[key]) {
                      mapa[key] = {
                          nombre: nombreMostrar,
                          key,
                          total: 0,
                          cliente: 0,
                          gremio: 0,
                          stockActual: grupoStock ? grupoStock.cantidadTotal : 0
                      };
                  }
                  mapa[key].total += 1;
                  totalUnidades += 1;

                  if (eq.origen === 'gremio') {
                      mapa[key].gremio += 1;
                      totalGremio += 1;
                  } else {
                      mapa[key].cliente += 1;
                      totalCliente += 1;
                  }
              });
          });

          const listaBase = Object.values(mapa).sort((a, b) => b.total - a.total);
          const totalStockAnalizado = listaBase.reduce((acc, it) => acc + it.stockActual, 0);
          const lote = Math.max(0, parseInt(filtroStats.simuladorCompra) || 0);
          const stockFuturoTotal = totalStockAnalizado + lote;

          // Calculamos el stock ideal (Stock Actual + Pedido) según el % de rotación y restamos lo que ya hay en stock
          const preCalculo = listaBase.map(it => {
              const porcentaje = totalUnidades > 0 ? (it.total / totalUnidades) * 100 : 0;
              const stockIdeal = (porcentaje / 100) * stockFuturoTotal;
              const faltanteBruto = Math.max(0, stockIdeal - it.stockActual);
              return { ...it, porcentaje, stockIdeal, faltanteBruto };
          });

          const sumaFaltantes = preCalculo.reduce((acc, it) => acc + it.faltanteBruto, 0);

          const items = preCalculo.map(it => {
              const sugerenciaCompra = sumaFaltantes > 0 ? Math.round((it.faltanteBruto / sumaFaltantes) * lote) : 0;
              return { ...it, sugerenciaCompra };
          });

          return {
              items,
              totalUnidades,
              totalCliente,
              totalGremio,
              totalStockAnalizado,
              porcentajeCliente: totalUnidades > 0 ? (totalCliente / totalUnidades) * 100 : 0,
              porcentajeGremio: totalUnidades > 0 ? (totalGremio / totalUnidades) * 100 : 0
          };
      }, [db.reparacionesFin, filtroStats, stockAgrupado]);

      const [tabStats, setTabStats] = useState('balance');
      const [periodoBalance, setPeriodoBalance] = useState('mes_actual');
      const [modoComparativaMes, setModoComparativaMes] = useState('finanzas');

      const obtenerPagosDeudasEnRango = (desdeTs = 0, hastaTs = Infinity) => {
          const coti = parseFloat(db.cotizacionDolar) || 1500;
          const items = [];
          const tsRegistrados = [];

          const obtenerTsMov = (m) => {
              if (m.fechaTimestamp) return m.fechaTimestamp;
              if (typeof m.id === 'number' && m.id > 1000000000000) return m.id;
              if (m.fecha) {
                  const p = String(m.fecha).split('/').map(Number);
                  if (p.length === 3) {
                      const anio = p[2] < 100 ? 2000 + p[2] : p[2];
                      return new Date(anio, p[1] - 1, p[0]).getTime();
                  }
              }
              return 0;
          };

          const procesarFuente = (lista, esCancelada) => {
              (lista || []).forEach(d => {
                  (d.movimientos || []).forEach(m => {
                      if (m.tipo !== 'abono') return;
                      const ts = obtenerTsMov(m);
                      tsRegistrados.push(ts);
                      if (ts >= desdeTs && ts <= hastaTs) {
                          const valUSD = m.montoUSD !== undefined
                              ? parseFloat(m.montoUSD)
                              : aUSDBase(m.monto, m.moneda || d.moneda || 'USD', coti);
                          items.push({
                              id: m.id || `${d.id}_${ts}`,
                              ts,
                              fecha: m.fecha || new Date(ts).toLocaleDateString('es-AR'),
                              acreedor: d.acreedor,
                              detalle: m.motivo || 'Pago a deuda',
                              montoUSD: valUSD,
                              viaDirecta: !!m.viaDirecta,
                              esCancelada
                          });
                      }
                  });
              });
          };

          procesarFuente(db.deudas, false);
          procesarFuente(db.deudasPagadas, true);

          // Recupera automáticamente pagos a deudas hechos ANTES de este nivel desde los Logs (sin duplicar)
          (db.actividad || []).forEach(l => {
              if (l.accion !== 'Abonó a Deuda') return;
              const tsLog = new Date(l.fecha).getTime();
              if (isNaN(tsLog)) return;
              const yaContado = tsRegistrados.some(tsM => Math.abs(tsM - tsLog) < 15000);
              if (yaContado) return;
              if (tsLog < desdeTs || tsLog > hastaTs) return;

              const match = (l.detalle || '').match(/Pagó\s+([\d.]+)\s+(USD|ARS)\s+a\s+"([^"]+)"\s+desde\s+([^.]+)\./i);
              if (match) {
                  const val = parseFloat(match[1]) || 0;
                  const mon = match[2].toUpperCase();
                  const acreedor = match[3];
                  const origen = match[4].trim();
                  if (val > 0) {
                      items.push({
                          id: `log_${l.id}`,
                          logId: l.id,
                          ts: tsLog,
                          fecha: new Date(tsLog).toLocaleDateString('es-AR'),
                          acreedor,
                          origen,
                          montoRaw: val,
                          monedaRaw: mon,
                          detalle: `Abono desde ${origen} (${val} ${mon})`,
                          montoUSD: aUSDBase(val, mon, coti),
                          viaDirecta: false,
                          esRecuperadoLog: true
                      });
                  }
              }
          });

          items.sort((a, b) => b.ts - a.ts);
          const totalUSD = items.reduce((acc, it) => acc + it.montoUSD, 0);
          return { totalUSD, items };
      };

      const eliminarPagoLogDeuda = (pagoLog) => {
          if (!window.confirm(`¿Eliminar el pago de "${pagoLog.acreedor}" (${pagoLog.montoRaw} ${pagoLog.monedaRaw} del ${pagoLog.fecha})?\n\nDejará de restar de tu Liquidez Libre del Mes.`)) return;
          const actividadLimpia = (db.actividad || []).filter(l => l.id !== pagoLog.logId);
          const log = generarLog('Eliminó Pago de Deuda (Historial)', `Borró el pago recuperado de "${pagoLog.acreedor}" (${pagoLog.montoRaw} ${pagoLog.monedaRaw}).`);
          guardarEnNube({ ...db, actividad: [log, ...actividadLimpia].slice(0, 500) });
      };

      const eliminarMovimientoDeuda = (itemDeuda, mov, idxMov) => {
          const monDeuda = itemDeuda.moneda || 'USD';
          const monMov = mov.moneda || monDeuda;
          const valMov = parseFloat(mov.monto) || 0;
          let valEnMonDeuda = valMov;
          if (monMov === 'ARS' && monDeuda === 'USD') valEnMonDeuda = valMov / db.cotizacionDolar;
          if (monMov === 'USD' && monDeuda === 'ARS') valEnMonDeuda = valMov * db.cotizacionDolar;

          const esAbono = mov.tipo === 'abono';
          const aviso = esAbono
              ? `Se volverá a SUMAR al saldo pendiente con "${itemDeuda.acreedor}" (no modifica billeteras).`
              : `Se RESTARÁ del saldo pendiente con "${itemDeuda.acreedor}".`;
          if (!window.confirm(`¿Eliminar "${mov.motivo || 'este movimiento'}" del desglose?\n\n${aviso}`)) return;

          const saldoActual = parseFloat(itemDeuda.monto) || 0;
          const nuevoSaldo = esAbono ? (saldoActual + valEnMonDeuda) : Math.max(0, saldoActual - valEnMonDeuda);
          const movsRestantes = (itemDeuda.movimientos || []).filter((_, i) => i !== idxMov);

          const deudasAc = (db.deudas || []).map(d => d.id === itemDeuda.id ? {
              ...d,
              monto: monDeuda === 'ARS' ? Math.round(nuevoSaldo) : redondear(nuevoSaldo),
              movimientos: movsRestantes
          } : d);
          const log = generarLog('Eliminó Movimiento en Deuda', `Quitó "${mov.motivo}" (${redondear(valMov)} ${monMov}) de la deuda con "${itemDeuda.acreedor}".`);
          guardarEnNube({ ...db, deudas: deudasAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
      };

      const guardarEdicionDeudaPagada = (e) => {
          e.preventDefault();
          if (!editandoDeudaPagada) return;
          const nvoMonto = parseFloat(editandoDeudaPagada.monto);
          if (isNaN(nvoMonto) || nvoMonto <= 0) return alert('Ingresá un monto mayor a 0.');
          if (!window.confirm(`¿Confirmás guardar los cambios en el pago a "${editandoDeudaPagada.acreedor}"?`)) return;

          const acreedorLimpio = (editandoDeudaPagada.acreedor || '').trim();
          const nvaMon = editandoDeudaPagada.moneda || 'ARS';
          const nvoUSD = aUSDBase(nvoMonto, nvaMon, db.cotizacionDolar);

          if (editandoDeudaPagada.tipoRegistro === 'log') {
              const origenLimpio = ((editandoDeudaPagada.origen || 'Billetera').trim()).replace(/\./g, '') || 'Billetera';
              const actividadAc = (db.actividad || []).map(l => {
                  if (l.id === editandoDeudaPagada.logId) {
                      return {
                          ...l,
                          detalle: `Pagó ${nvoMonto} ${nvaMon} a "${acreedorLimpio}" desde ${origenLimpio}. Restan 0.00 ${nvaMon}.`
                      };
                  }
                  return l;
              });
              const log = generarLog('Editó Pago de Deuda (Historial)', `Ajustó pago recuperado a "${acreedorLimpio}": ${nvoMonto} ${nvaMon}.`);
              guardarEnNube({ ...db, actividad: [log, ...actividadAc].slice(0, 500) });
          } else {
              const motivoLimpio = (editandoDeudaPagada.motivo || '').trim();
              const deudasPagAc = (db.deudasPagadas || []).map(d => {
                  if (d.id !== editandoDeudaPagada.id) return d;
                  const movsOrig = Array.isArray(d.movimientos) ? d.movimientos : [];
                  const abonos = movsOrig.filter(m => m.tipo === 'abono');
                  let movsAc;

                  if (abonos.length === 1) {
                      movsAc = movsOrig.map(m => m.tipo === 'abono' ? {
                          ...m,
                          monto: nvaMon === 'ARS' ? Math.round(nvoMonto) : redondear(nvoMonto),
                          moneda: nvaMon,
                          montoOriginal: nvoMonto,
                          monedaOriginal: nvaMon,
                          montoUSD: nvoUSD
                      } : m);
                  } else if (abonos.length > 1) {
                      const sumaAntUSD = abonos.reduce((acc, m) => acc + (m.montoUSD !== undefined ? parseFloat(m.montoUSD) : aUSDBase(m.monto, m.moneda || d.moneda || 'USD', db.cotizacionDolar)), 0);
                      const factor = sumaAntUSD > 0 ? (nvoUSD / sumaAntUSD) : 1;
                      movsAc = movsOrig.map(m => {
                          if (m.tipo !== 'abono') return m;
                          const antMUSD = m.montoUSD !== undefined ? parseFloat(m.montoUSD) : aUSDBase(m.monto, m.moneda || d.moneda || 'USD', db.cotizacionDolar);
                          const nvoMUSD = antMUSD * factor;
                          const nvoMMon = nvaMon === 'ARS' ? Math.round(nvoMUSD * db.cotizacionDolar) : redondear(nvoMUSD);
                          return { ...m, monto: nvoMMon, moneda: nvaMon, montoUSD: nvoMUSD };
                      });
                  } else {
                      movsAc = [{ id: Date.now(), fechaTimestamp: d.fechaCancelacionTs || Date.now(), fecha: d.fechaCancelacion || new Date().toLocaleDateString('es-AR'), motivo: 'Pago registrado (editado)', monto: nvoMonto, moneda: nvaMon, montoUSD: nvoUSD, tipo: 'abono' }, ...movsOrig];
                  }

                  return {
                      ...d,
                      acreedor: acreedorLimpio,
                      motivo: motivoLimpio,
                      moneda: nvaMon,
                      totalPagado: nvaMon === 'ARS' ? Math.round(nvoMonto) : redondear(nvoMonto),
                      movimientos: movsAc
                  };
              });
              const log = generarLog('Editó Deuda Cancelada', `Editó "${acreedorLimpio}" en el historial de deudas pagadas a ${nvoMonto} ${nvaMon}.`);
              guardarEnNube({ ...db, deudasPagadas: deudasPagAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
          }

          setEditandoDeudaPagada(null);
      };
      
      const obtenerTrazabilidadARCA = (desdeTs = 0, hastaTs = Infinity) => {
          const coti = parseFloat(db.cotizacionDolar) || 1500;
          const items = [];
          const tsRegistrados = [];

          (db.registroIngresos || []).forEach(r => {
              const ts = r.fechaTimestamp || r.id || 0;
              tsRegistrados.push(ts);
              if (ts < desdeTs || ts > hastaTs) return;
              let esArca = !!r.supervisadaARCA;
              if (r.destinoTipo === 'billetera') {
                  const wLive = (db.activos || []).find(a => (r.walletId && a.id === r.walletId) || (r.walletNombre && a.nombre.toLowerCase() === r.walletNombre.toLowerCase()));
                  if (wLive) esArca = esWalletSupervisadaARCA(wLive);
              } else {
                  esArca = false;
              }
              const valUSD = r.montoUSD !== undefined ? parseFloat(r.montoUSD) : aUSDBase(r.monto, r.moneda || 'USD', coti);
              items.push({
                  id: r.id,
                  ts,
                  fecha: r.fecha || new Date(ts).toLocaleDateString('es-AR'),
                  origen: r.origen || 'Ingreso',
                  detalle: r.walletNombre || r.concepto || '',
                  montoUSD: valUSD,
                  categoria: r.destinoTipo !== 'billetera' ? 'pasamano' : (esArca ? 'arca' : 'no_arca')
              });
          });

          // Rescata cobros realizados antes de este nivel desde los Logs (sin duplicar)
          (db.actividad || []).forEach(l => {
              if (l.accion !== 'Registró Cobro') return;
              const tsLog = new Date(l.fecha).getTime();
              if (isNaN(tsLog) || tsLog < desdeTs || tsLog > hastaTs) return;
              if (tsRegistrados.some(tsR => Math.abs(tsR - tsLog) < 15000)) return;

              const match = (l.detalle || '').match(/Liquidó\s+([\d.]+)\s+(USD|ARS)(?:\s+\[[^\]]+\])?\s+de\s+"([^"]+)"\.\s*(.+)/i);
              if (!match) return;
              const val = parseFloat(match[1]) || 0;
              const mon = match[2].toUpperCase();
              const deudor = match[3];
              const resto = match[4] || '';
              if (val <= 0) return;

              let categoria = 'no_arca';
              let detalle = resto.replace(/\.$/, '');
              const matchWallet = resto.match(/Entró a\s+([^.]+)/i);
              if (matchWallet) {
                  const nomW = matchWallet[1].trim();
                  detalle = nomW;
                  const wLive = (db.activos || []).find(a => a.nombre.trim().toLowerCase() === nomW.toLowerCase());
                  categoria = esWalletSupervisadaARCA(wLive || { nombre: nomW, tipo: 'billetera' }) ? 'arca' : 'no_arca';
              } else if (/proveedor|externo/i.test(resto)) {
                  categoria = 'pasamano';
                  detalle = 'Pasamano directo a proveedor';
              }

              items.push({
                  id: `log_ing_${l.id}`,
                  ts: tsLog,
                  fecha: new Date(tsLog).toLocaleDateString('es-AR'),
                  origen: deudor,
                  detalle,
                  montoUSD: aUSDBase(val, mon, coti),
                  categoria
              });
          });

          items.sort((a, b) => b.ts - a.ts);
          const arcaItems = items.filter(i => i.categoria === 'arca');
          const noArcaItems = items.filter(i => i.categoria === 'no_arca');
          const pasamanoItems = items.filter(i => i.categoria === 'pasamano');

          return {
              arcaUSD: redondear(arcaItems.reduce((a, b) => a + b.montoUSD, 0)),
              noArcaUSD: redondear(noArcaItems.reduce((a, b) => a + b.montoUSD, 0)),
              pasamanoUSD: redondear(pasamanoItems.reduce((a, b) => a + b.montoUSD, 0)),
              cantArca: arcaItems.length,
              cantNoArca: noArcaItems.length,
              cantPasamano: pasamanoItems.length,
              items
          };
      };
      
      const balanceFinanciero = useMemo(() => {
          const ahora = new Date();
          let desdeTs = 0;
          let hastaTs = Infinity;

          if (periodoBalance === 'mes_actual') {
              desdeTs = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime();
          } else if (periodoBalance === 'mes_anterior') {
              desdeTs = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1).getTime();
              hastaTs = new Date(ahora.getFullYear(), ahora.getMonth(), 0, 23, 59, 59, 999).getTime();
          } else if (periodoBalance === 'ultimos_30') {
              desdeTs = Date.now() - (30 * 24 * 60 * 60 * 1000);
          }

          const obtenerTs = (item) => {
              if (item.fechaTimestamp) return item.fechaTimestamp;
              if (typeof item.id === 'number' && item.id > 1000000000000) return item.id;
              if (item.fecha) {
                  const p = item.fecha.split('/');
                  if (p.length === 3) return new Date(p[2], p[1] - 1, p[0]).getTime();
              }
              return 0;
          };

          // Etiqueta legible del período elegido (para pantalla y PDF de cierre)
          const nombresMesBal = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
          let nombrePeriodoTexto = 'Histórico Completo';
          if (periodoBalance === 'mes_actual') {
              nombrePeriodoTexto = `${nombresMesBal[ahora.getMonth()]} ${ahora.getFullYear()}`;
          } else if (periodoBalance === 'mes_anterior') {
              const dAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
              nombrePeriodoTexto = `${nombresMesBal[dAnt.getMonth()]} ${dAnt.getFullYear()}`;
          } else if (periodoBalance === 'ultimos_30') {
              nombrePeriodoTexto = 'Últimos 30 Días';
          }

          // 1. Comisiones por Ventas de Equipos + Cargadores + Bonus Mensuales (30/60/90)
          let ganVentasUSD = 0;
          let cantEquiposVendidos = 0;
          let cantCargadoresVendidos = 0;
          let bonusVentasARS = 0;
          const eqPorMesPeriodo = {};
          (db.ventas || []).forEach(v => {
              const ts = obtenerTs(v);
              if (ts >= desdeTs && ts <= hastaTs) {
                  const cargV = obtenerCantCargadoresVenta(v);
                  const comiCargUSD = cargV * 5;
                  ganVentasUSD += aUSDBase(v.totalComision, v.moneda, db.cotizacionDolar) + comiCargUSD;
                  const cantV = contarEquiposVenta(v);
                  cantEquiposVendidos += cantV;
                  cantCargadoresVendidos += cargV;
                  const mKey = obtenerMesKeyVenta(v);
                  eqPorMesPeriodo[mKey] = (eqPorMesPeriodo[mKey] || 0) + cantV;
              }
          });
          Object.values(eqPorMesPeriodo).forEach(cantMes => {
              const bMes = calcularBonusMesARS(cantMes);
              bonusVentasARS += bMes;
              ganVentasUSD += (bMes / db.cotizacionDolar);
          });

          // 2. Ganancia Limpia de Taller (Particular 50% vs Gremio 100% + Recupero de Repuestos + Medios de Pago)
          let ganTallerClienteUSD = 0;
          let ganTallerGremioUSD = 0;
          let recuperoRepuestosUSD = 0;
          let cantRepCliente = 0;
          let cantRepGremio = 0;
          const mapaMetodos = {};

          (db.reparacionesFin || []).forEach(r => {
              const ts = obtenerTs(r);
              if (ts >= desdeTs && ts <= hastaTs) {
                  const totUSD = parseFloat(r.montoCobrado) || 0;
                  const costoRepUSD = parseFloat(r.costoRepuestoUSD) || 0;
                  const netaOrdenUSD = Math.max(0, totUSD - costoRepUSD);

                  if (r.equipoOriginal?.origen === 'gremio') {
                      ganTallerGremioUSD += netaOrdenUSD;
                      recuperoRepuestosUSD += costoRepUSD;
                      cantRepGremio += 1;
                  } else {
                      ganTallerClienteUSD += (netaOrdenUSD / 2);
                      recuperoRepuestosUSD += costoRepUSD;
                      cantRepCliente += 1;
                  }

                  if (Array.isArray(r.detallePagos) && r.detallePagos.length > 0) {
                      r.detallePagos.forEach(p => {
                          const met = p.metodo || 'Otro';
                          const valUSD = p.montoUSD !== undefined ? parseFloat(p.montoUSD) : aUSDBase(p.monto, p.moneda, db.cotizacionDolar);
                          mapaMetodos[met] = (mapaMetodos[met] || 0) + valUSD;
                      });
                  }
              }
          });

          // 3. Gastos Sueltos y Carga Fija SEPARADOS EN 2 ESCALONES (Trabajo/Taller vs Personal)
          let gastosTrabajoSueltosUSD = 0;
          let gastosPersonalSueltosUSD = 0;
          (db.gastosPuntuales || []).forEach(g => {
              const ts = obtenerTs(g);
              if (ts >= desdeTs && ts <= hastaTs) {
                  const u = aUSDBase(g.monto, g.moneda, db.cotizacionDolar);
                  if ((g.ambito || 'personal') === 'trabajo') gastosTrabajoSueltosUSD += u;
                  else gastosPersonalSueltosUSD += u;
              }
          });

          let gastosTrabajoFijosUSD = 0;
          let gastosPersonalFijosUSD = 0;
          (db.gastosFijos || []).filter(esGastoFijoActivo).forEach(g => {
              const u = aUSDBase(g.monto, g.moneda, db.cotizacionDolar);
              if ((g.ambito || 'personal') === 'trabajo') gastosTrabajoFijosUSD += u;
              else gastosPersonalFijosUSD += u;
          });

          const gastosSueltosUSD = gastosTrabajoSueltosUSD + gastosPersonalSueltosUSD;
          const gastosFijosMesUSD = gastosTrabajoFijosUSD + gastosPersonalFijosUSD;
          const gastosTrabajoTotalUSD = gastosTrabajoSueltosUSD + gastosTrabajoFijosUSD;
          const gastosPersonalTotalUSD = gastosPersonalSueltosUSD + gastosPersonalFijosUSD;

          const totalIngresosLimpiosUSD = ganVentasUSD + ganTallerClienteUSD + ganTallerGremioUSD;
          const totalGastosUSD = gastosTrabajoTotalUSD + gastosPersonalTotalUSD;
          const rentabilidadNegocioUSD = totalIngresosLimpiosUSD - gastosTrabajoTotalUSD;
          const margenNegocio = totalIngresosLimpiosUSD > 0 ? (rentabilidadNegocioUSD / totalIngresosLimpiosUSD) * 100 : 0;
          const resultadoNetoUSD = rentabilidadNegocioUSD - gastosPersonalTotalUSD;
          const margenAhorro = totalIngresosLimpiosUSD > 0 ? (resultadoNetoUSD / totalIngresosLimpiosUSD) * 100 : 0;

          const pagosDeudasInfo = obtenerPagosDeudasEnRango(desdeTs, hastaTs);
          const pagosDeudasUSD = pagosDeudasInfo.totalUSD;
          const detallePagosDeudas = pagosDeudasInfo.items;
          const liquidezLibreUSD = resultadoNetoUSD - pagosDeudasUSD;

          // 4. Cobertura de Gastos Fijos en Tiempo Real
          const porcCoberturaFijos = gastosFijosMesUSD > 0 ? Math.min(100, (totalIngresosLimpiosUSD / gastosFijosMesUSD) * 100) : 100;
          const faltanteFijosUSD = Math.max(0, gastosFijosMesUSD - totalIngresosLimpiosUSD);
          const excedenteSobreFijosUSD = Math.max(0, totalIngresosLimpiosUSD - gastosFijosMesUSD);

          // 5. Ratio Ganancia / Gasto (X a 1) y Blindaje Patrimonial (Regla 60 a 1)
          const ratioGananciaGasto = totalGastosUSD > 0 ? (totalIngresosLimpiosUSD / totalGastosUSD) : (totalIngresosLimpiosUSD > 0 ? totalIngresosLimpiosUSD : 0);
          const porcRatio60 = Math.min(100, (ratioGananciaGasto / 60) * 100);

          const billUSD = (db.activos || []).reduce((acc, a) => acc + aUSDBase(a.monto, a.moneda, db.cotizacionDolar), 0);
          const stockUSD = (db.stock || []).reduce((acc, s) => acc + (aUSDBase(s.monto, s.moneda, db.cotizacionDolar) * (parseInt(s.cantidad) || 0)), 0);
          const cobrarUSD = (db.deudasCobrar || []).reduce((acc, d) => acc + aUSDBase(d.monto, d.moneda || 'USD', db.cotizacionDolar), 0);
          const tallerPendUSD = (db.reparacionesFin || []).reduce((acc, r) => r.estadoCobro === 'pendiente' ? acc + (parseFloat(r.montoAdeudadoRestante) || 0) : acc, 0);
          const deudasUSD = (db.deudas || []).reduce((acc, d) => acc + aUSDBase(d.monto, d.moneda, db.cotizacionDolar), 0);
          const patrimonioNetoUSD = Math.max(0, billUSD + stockUSD + cobrarUSD + tallerPendUSD - deudasUSD);

          const gastoBaseMensualUSD = totalGastosUSD > 0 ? totalGastosUSD : gastosFijosMesUSD;
          const mesesBlindaje = gastoBaseMensualUSD > 0 ? (patrimonioNetoUSD / gastoBaseMensualUSD) : 0;
          const metaBlindaje60USD = gastoBaseMensualUSD * 60;
          const porcBlindaje60 = metaBlindaje60USD > 0 ? Math.min(100, (patrimonioNetoUSD / metaBlindaje60USD) * 100) : 0;

          const desgloseMetodos = Object.entries(mapaMetodos)
              .map(([metodo, montoUSD]) => ({ metodo, montoUSD }))
              .sort((a, b) => b.montoUSD - a.montoUSD);

          return {
              nombrePeriodoTexto,
              ganVentasUSD,
              cantEquiposVendidos,
              cantCargadoresVendidos,
              bonusVentasARS,
              ganTallerClienteUSD,
              ganTallerGremioUSD,
              recuperoRepuestosUSD,
              cantRepCliente,
              cantRepGremio,
              gastosSueltosUSD,
              gastosFijosMesUSD,
              gastosTrabajoSueltosUSD,
              gastosPersonalSueltosUSD,
              gastosTrabajoFijosUSD,
              gastosPersonalFijosUSD,
              gastosTrabajoTotalUSD,
              gastosPersonalTotalUSD,
              rentabilidadNegocioUSD,
              margenNegocio,
              totalIngresosLimpiosUSD,
              totalGastosUSD,
              resultadoNetoUSD,
              margenAhorro,
              porcCoberturaFijos,
              faltanteFijosUSD,
              excedenteSobreFijosUSD,
              ratioGananciaGasto,
              porcRatio60,
              patrimonioNetoUSD,
              mesesBlindaje,
              metaBlindaje60USD,
              porcBlindaje60,
              desgloseMetodos,
              pagosDeudasUSD,
              detallePagosDeudas,
              liquidezLibreUSD,
              trazabilidadARCA: obtenerTrazabilidadARCA(desdeTs, hastaTs)
          };
      }, [db.ventas, db.reparacionesFin, db.gastosPuntuales, db.gastosFijos, db.activos, db.stock, db.deudasCobrar, db.deudas, db.deudasPagadas, db.registroIngresos, db.actividad, db.cotizacionDolar, periodoBalance]);

      // CÁLCULOS GLOBALES
      const tBillUSD = (db.activos || []).filter(a => a.tipo === 'billetera' || !a.tipo).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tBillArcaUSD = (db.activos || []).filter(a => (a.tipo === 'billetera' || !a.tipo) && esWalletSupervisadaARCA(a)).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tBillNoArcaUSD = (db.activos || []).filter(a => (a.tipo === 'billetera' || !a.tipo) && !esWalletSupervisadaARCA(a)).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tActFisUSD = (db.activos || []).filter(a => a.tipo === 'activo').reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tStkUSD = (db.stock || []).reduce((acc, item) => acc + ((item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar) * parseInt(item.cantidad)), 0);
      const tDeudPenUSD = (db.deudas || []).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tDeudCobUSD = (db.deudasCobrar || []).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0); 
      
      const tGastFijUSD = (db.gastosFijos || []).filter(esGastoFijoActivo).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      const tGastPuntUSD = (db.gastosPuntuales || []).reduce((acc, item) => acc + (item.moneda==='USD'?parseFloat(item.monto):parseFloat(item.monto)/db.cotizacionDolar), 0);
      
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      const dayOfWeek = now.getDay() || 7;
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek + 1).getTime();

      const mesActualKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      let tVtasHistUSD = 0; let tVtasMesUSD = 0; let tVtasSemUSD = 0; let tEqVend = 0; let tEqMesActual = 0; let tCargVend = 0;
      const eqPorMesGlobal = {};
      (db.ventas || []).forEach(item => {
          const cantV = contarEquiposVenta(item);
          const cargV = obtenerCantCargadoresVenta(item);
          const baseUSD = item.moneda === 'USD' ? parseFloat(item.totalComision) : parseFloat(item.totalComision) / db.cotizacionDolar;
          const usd = baseUSD + (cargV * 5);
          tVtasHistUSD += usd;
          tEqVend += cantV;
          tCargVend += cargV;
          const mKey = obtenerMesKeyVenta(item);
          eqPorMesGlobal[mKey] = (eqPorMesGlobal[mKey] || 0) + cantV;
          let ts = item.fechaTimestamp;
          if (!ts && item.fecha) { const p = item.fecha.split('/'); if(p.length===3) ts = new Date(p[2], p[1]-1, p[0]).getTime(); }
          if (mKey === mesActualKey) { tVtasMesUSD += usd; tEqMesActual += cantV; }
          if (ts >= startOfWeek) tVtasSemUSD += usd;
      });
      const bonusMesActualARS = calcularBonusMesARS(tEqMesActual);
      const bonusMesYaAcreditadoARS = parseFloat((db.bonosVentasAcreditados || {})[mesActualKey]) || 0;
      const bonusHistARS = Object.values(eqPorMesGlobal).reduce((acc, c) => acc + calcularBonusMesARS(c), 0);
      tVtasMesUSD += (bonusMesActualARS / db.cotizacionDolar);
      tVtasHistUSD += (bonusHistARS / db.cotizacionDolar);
      
      const tGanNetRepUSD = (db.reparacionesFin || []).reduce((acc, item) => {
          const adeudado = item.montoAdeudadoRestante !== undefined ? parseFloat(item.montoAdeudadoRestante) : 0;
          const cobradoTotalUSD = parseFloat(item.montoCobrado) - adeudado; 
          const costoRepUSD = parseFloat(item.costoRepuestoUSD) || 0;
          if (item.equipoOriginal.origen === 'gremio') return acc + (cobradoTotalUSD > 0 ? cobradoTotalUSD - costoRepUSD : 0);
          else {
              const ganNetaUSD = Math.max(0, parseFloat(item.montoCobrado) - costoRepUSD);
              const miParteTotUSD = costoRepUSD + (ganNetaUSD / 2);
              const prop = parseFloat(item.montoCobrado) > 0 ? (miParteTotUSD / parseFloat(item.montoCobrado)) : 0;
              const miParteReal = cobradoTotalUSD * prop;
              return acc + (miParteReal > 0 ? miParteReal : 0);
          }
      }, 0);

      const tCobPendTallUSD = (db.reparacionesFin || []).reduce((acc, item) => item.estadoCobro === 'pendiente' ? acc + (parseFloat(item.montoAdeudadoRestante) || 0) : acc, 0);
      const patrimonioNetoRealUSD = tBillUSD + tActFisUSD + tStkUSD + tDeudCobUSD + tCobPendTallUSD - tDeudPenUSD;

      const obtenerMesKeyGasto = (g) => {
        if (g.mesKey) return g.mesKey;
        let d = null;
        if (g.fechaTimestamp) d = new Date(g.fechaTimestamp);
        else if (typeof g.id === 'number' && g.id > 1000000000000) d = new Date(g.id);
        else if (g.fecha) {
          const p = String(g.fecha).split('/').map(Number);
          if (p.length === 3) {
            const anio = p[2] < 100 ? 2000 + p[2] : p[2];
            d = new Date(anio, p[1] - 1, p[0]);
          }
        }
        if (!d || isNaN(d.getTime())) d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      };

      const formatearNombreMes = (mesKey) => {
        if (!mesKey || mesKey === 'todos') return 'Todos los meses';
        const [anio, mes] = mesKey.split('-').map(Number);
        const nombres = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
        return `${nombres[(mes || 1) - 1] || mes} ${anio}`;
      };

      const mesesDisponiblesGastos = useMemo(() => {
        const setM = new Set([mesActualKey]);
        (db.gastosPuntuales || []).forEach(g => setM.add(obtenerMesKeyGasto(g)));
        return Array.from(setM).sort((a, b) => b.localeCompare(a));
      }, [db.gastosPuntuales, mesActualKey]);

      const gastosSueltosFiltrados = useMemo(() => {
        return (db.gastosPuntuales || []).filter(g => {
          const amb = g.ambito || 'personal';
          if (filtroMesGastos !== 'todos' && obtenerMesKeyGasto(g) !== filtroMesGastos) return false;
          if (filtroAmbitoGastos !== 'todos' && amb !== filtroAmbitoGastos) return false;
          return true;
        });
      }, [db.gastosPuntuales, filtroMesGastos, filtroAmbitoGastos]);

      const gastosFijosFiltrados = useMemo(() => {
        return (db.gastosFijos || []).filter(f => {
          const amb = f.ambito || 'personal';
          if (filtroAmbitoGastos !== 'todos' && amb !== filtroAmbitoGastos) return false;
          return true;
        });
      }, [db.gastosFijos, filtroAmbitoGastos]);

      const resumenGastosVista = useMemo(() => {
        const sueltosMes = (db.gastosPuntuales || []).filter(g => filtroMesGastos === 'todos' || obtenerMesKeyGasto(g) === filtroMesGastos);
        const fijosTodos = (db.gastosFijos || []).filter(esGastoFijoActivo);
        const coti = parseFloat(db.cotizacionDolar) || 1500;

        let fijosUSD = 0; let sueltosUSD = 0; let personalUSD = 0; let trabajoUSD = 0;
        fijosTodos.forEach(f => {
          const u = aUSDBase(f.monto, f.moneda, coti);
          const amb = f.ambito || 'personal';
          if (filtroAmbitoGastos === 'todos' || amb === filtroAmbitoGastos) fijosUSD += u;
          if (amb === 'trabajo') trabajoUSD += u; else personalUSD += u;
        });
        sueltosMes.forEach(g => {
          const u = aUSDBase(g.monto, g.moneda, coti);
          const amb = g.ambito || 'personal';
          if (filtroAmbitoGastos === 'todos' || amb === filtroAmbitoGastos) sueltosUSD += u;
          if (amb === 'trabajo') trabajoUSD += u; else personalUSD += u;
        });
        return { fijosUSD, sueltosUSD, personalUSD, trabajoUSD };
      }, [db.gastosPuntuales, db.gastosFijos, filtroMesGastos, filtroAmbitoGastos, db.cotizacionDolar]);

      const gastosPorCat = useMemo(() => {
        const mapa = {};
        if (filtroGraficoGastos === 'todos' || filtroGraficoGastos === 'sueltos') {
          gastosSueltosFiltrados.forEach(g => {
            const val = convertirParaMostrar(g.monto, g.moneda);
            const cat = (g.concepto || 'Otros').trim();
            const amb = g.ambito || 'personal';
            if (!mapa[cat]) mapa[cat] = { categoria: cat, montoGrafico: 0, tieneFijo: false, tieneSuelto: false, estadoFijo: null, ambitos: new Set(), items: [] };
            mapa[cat].montoGrafico += val;
            mapa[cat].tieneSuelto = true;
            mapa[cat].ambitos.add(amb);
            mapa[cat].items.push({ ...g, ambito: amb, esFijo: false });
          });
        }
        if (filtroGraficoGastos === 'todos' || filtroGraficoGastos === 'fijos') {
          gastosFijosFiltrados.filter(esGastoFijoActivo).forEach(f => {
            const val = convertirParaMostrar(f.monto, f.moneda);
            const cat = (f.concepto || 'Gasto Fijo').trim();
            const amb = f.ambito || 'personal';
            const est = obtenerEstadoGastoFijo(f);
            if (!mapa[cat]) mapa[cat] = { categoria: cat, montoGrafico: 0, tieneFijo: false, tieneSuelto: false, estadoFijo: null, ambitos: new Set(), items: [] };
            mapa[cat].montoGrafico += val;
            mapa[cat].tieneFijo = true;
            mapa[cat].estadoFijo = est;
            mapa[cat].ambitos.add(amb);
            mapa[cat].items.push({
              id: `fijo_${f.id}`,
              esFijo: true,
              ambito: amb,
              estadoFijo: est,
              detalle: est.color === 'verde' ? `Gasto Fijo • ${est.texto}` : `Gasto Fijo • Pendiente (${est.texto})`,
              fecha: f.ultimoPago ? `Últ. pago: ${f.ultimoPago}` : `Vence día ${f.diaVencimiento || 1}`,
              pagadoCon: f.ultimoPagoWallet || (est.color === 'verde' ? 'Pagado' : 'Sin pagar este mes'),
              monto: f.monto,
              moneda: f.moneda
            });
          });
        }
        const total = Object.values(mapa).reduce((a, b) => a + b.montoGrafico, 0);
        return Object.values(mapa)
          .map(c => ({ ...c, ambitosList: Array.from(c.ambitos), porcentaje: total ? (c.montoGrafico / total) * 100 : 0 }))
          .sort((a, b) => b.montoGrafico - a.montoGrafico);
      }, [gastosSueltosFiltrados, gastosFijosFiltrados, filtroGraficoGastos, db.cotizacionDolar, monedaVisual]);

      const agregarPuntoHistorialPatrimonio = (e) => {
        e.preventDefault();
        if (!nuevoPuntoPat.mes) return alert('Elegí el mes.');
        const valUSD = parseFloat(nuevoPuntoPat.patrimonioUSD);
        if (isNaN(valUSD) || valUSD < 0) return alert('Ingresá un monto válido en USD.');
        const lista = [...(db.historialPatrimonio || [])];
        const idx = lista.findIndex(h => h.mes === nuevoPuntoPat.mes);
        const punto = { mes: nuevoPuntoPat.mes, patrimonioUSD: redondear(valUSD), cotizacion: db.cotizacionDolar, manual: true, actualizadoTs: Date.now() };
        if (idx !== -1) lista[idx] = punto;
        else lista.push(punto);
        lista.sort((a, b) => a.mes.localeCompare(b.mes));
        const log = generarLog('Cargó Historial Patrimonio', `Registró patrimonio de ${formatearNombreMes(nuevoPuntoPat.mes)}: U$D ${redondear(valUSD)}.`);
        guardarEnNube({ ...db, historialPatrimonio: lista, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
        setNuevoPuntoPat({ mes: '', patrimonioUSD: '' });
        setMostrarCargaHistPat(false);
      };

      const eliminarPuntoHistorialPatrimonio = (mesKey) => {
        if (mesKey === mesActualKey) return alert('El mes actual se actualiza automáticamente con tu patrimonio en vivo.');
        if (!window.confirm(`¿Eliminar el registro histórico de ${formatearNombreMes(mesKey)}?`)) return;
        const lista = (db.historialPatrimonio || []).filter(h => h.mes !== mesKey);
        guardarEnNube({ ...db, historialPatrimonio: lista });
      };

      const comparativaMensual = useMemo(() => {
        const coti = parseFloat(db.cotizacionDolar) || 1500;
        const mapa = {};

        const asegurarMes = (mKey) => {
          if (!mapa[mKey]) {
            const [y, m] = mKey.split('-').map(Number);
            const cortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
            mapa[mKey] = {
              mesKey: mKey,
              etiquetaCorta: `${cortos[(m || 1) - 1] || m} ${String(y || '').slice(2)}`,
              nombreLargo: formatearNombreMes(mKey),
              ventasUSD: 0,
              tallerUSD: 0,
              ingresosUSD: 0,
              gastosTrabajoUSD: 0,
              gastosPersonalUSD: 0,
              gastosTotalUSD: 0,
              netoUSD: 0,
              equiposVendidos: 0,
              cargadoresVendidos: 0,
              reparaciones: 0
            };
          }
          return mapa[mKey];
        };

        const obtenerMesKeyRep = (r) => {
          let d = null;
          if (r.fechaTimestamp) d = new Date(r.fechaTimestamp);
          else if (typeof r.id === 'number' && r.id > 1000000000000) d = new Date(r.id);
          else if (r.fecha) {
            const p = String(r.fecha).split('/').map(Number);
            if (p.length === 3) {
              const anio = p[2] < 100 ? 2000 + p[2] : p[2];
              d = new Date(anio, p[1] - 1, p[0]);
            }
          }
          if (!d || isNaN(d.getTime())) d = new Date();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        };

        asegurarMes(mesActualKey);

        // 1. Ventas, Cargadores y Bonus por mes
        (db.ventas || []).forEach(v => {
          const mKey = obtenerMesKeyVenta(v);
          const reg = asegurarMes(mKey);
          const cantV = contarEquiposVenta(v);
          const cargV = obtenerCantCargadoresVenta(v);
          reg.equiposVendidos += cantV;
          reg.cargadoresVendidos += cargV;
          reg.ventasUSD += aUSDBase(v.totalComision, v.moneda, coti) + (cargV * 5);
        });
        Object.values(mapa).forEach(reg => {
          reg.ventasUSD += (calcularBonusMesARS(reg.equiposVendidos) / coti);
        });

        // 2. Reparaciones por mes
        (db.reparacionesFin || []).forEach(r => {
          const mKey = obtenerMesKeyRep(r);
          const reg = asegurarMes(mKey);
          const neta = Math.max(0, (parseFloat(r.montoCobrado) || 0) - (parseFloat(r.costoRepuestoUSD) || 0));
          reg.tallerUSD += r.equipoOriginal?.origen === 'gremio' ? neta : (neta / 2);
          reg.reparaciones += 1;
        });

        // 3. Gastos Sueltos por mes
        (db.gastosPuntuales || []).forEach(g => {
          const mKey = obtenerMesKeyGasto(g);
          const reg = asegurarMes(mKey);
          const u = aUSDBase(g.monto, g.moneda, coti);
          if ((g.ambito || 'personal') === 'trabajo') reg.gastosTrabajoUSD += u;
          else reg.gastosPersonalUSD += u;
        });

        // 4. Carga Fija activa mensual
        let fijosTrabUSD = 0;
        let fijosPersUSD = 0;
        (db.gastosFijos || []).filter(esGastoFijoActivo).forEach(f => {
          const u = aUSDBase(f.monto, f.moneda, coti);
          if ((f.ambito || 'personal') === 'trabajo') fijosTrabUSD += u;
          else fijosPersUSD += u;
        });

        const lista = Object.values(mapa)
          .sort((a, b) => a.mesKey.localeCompare(b.mesKey))
          .map(reg => {
            const gTrab = reg.gastosTrabajoUSD + fijosTrabUSD;
            const gPers = reg.gastosPersonalUSD + fijosPersUSD;
            const ing = reg.ventasUSD + reg.tallerUSD;
            const gast = gTrab + gPers;
            return {
              ...reg,
              gastosTrabajoUSD: redondear(gTrab),
              gastosPersonalUSD: redondear(gPers),
              ingresosUSD: redondear(ing),
              gastosTotalUSD: redondear(gast),
              netoUSD: redondear(ing - gast)
            };
          });

        return lista.map((reg, idx) => {
          const ant = idx > 0 ? lista[idx - 1] : null;
          const diffIngUSD = ant ? redondear(reg.ingresosUSD - ant.ingresosUSD) : null;
          const porcIng = ant && ant.ingresosUSD > 0 ? ((reg.ingresosUSD - ant.ingresosUSD) / ant.ingresosUSD) * 100 : null;
          return { ...reg, diffIngUSD, porcIng };
        });
      }, [db.ventas, db.reparacionesFin, db.gastosPuntuales, db.gastosFijos, db.cotizacionDolar, mesActualKey]);

      const descargarPDFCierreMensual = () => generarPDFCierreMensual({ balanceFinanciero, cotizacionDolar: db.cotizacionDolar, patrimonioNetoRealUSD, tBillUSD, tBillArcaUSD, tBillNoArcaUSD, tStkUSD, tActFisUSD, tDeudCobUSD, tCobPendTallUSD, tDeudPenUSD });
      
      const logsFiltrados = (db.actividad || []).filter(l => {
          if (filtroUsuario && !l.usuario.toLowerCase().includes(filtroUsuario.toLowerCase())) return false;
          if (filtroFechaExacta) {
              const dLog = new Date(l.fecha);
              if (dLog < new Date(filtroFechaExacta + 'T00:00:00') || dLog > new Date(filtroFechaExacta + 'T23:59:59')) return false;
          }
          if (filtroDesde && new Date(l.fecha) < new Date(filtroDesde + 'T00:00:00')) return false;
          if (filtroHasta && new Date(l.fecha) > new Date(filtroHasta + 'T23:59:59')) return false;
          return true;
      });

      const alertasUrgentes = useMemo(() => {
          const lista = [];

          // 1. Gastos Fijos vencidos / vence hoy (Crítico) y próximos a vencer <= 5 días (Alerta)
          const fijosVencidos = [];
          const fijosPorVencer = [];
          (db.gastosFijos || []).forEach(g => {
              const est = obtenerEstadoGastoFijo(g);
              if (est.color === 'rojo') fijosVencidos.push({ ...g, est });
              else if (est.color === 'amarillo') fijosPorVencer.push({ ...g, est });
          });

          if (fijosVencidos.length > 0) {
              lista.push({
                  id: 'fijos_rojos',
                  nivel: 'critico',
                  icono: 'fa-calendar-xmark',
                  titulo: `${fijosVencidos.length} ${fijosVencidos.length === 1 ? 'Gasto Fijo vencido o vence hoy' : 'Gastos Fijos vencidos / vencen hoy'}`,
                  detalle: fijosVencidos.map(g => `${g.concepto} (${g.est.texto})`).join(' • '),
                  accionLabel: 'Ir a pagar',
                  onClick: () => setVista('gastos')
              });
          }

          if (fijosPorVencer.length > 0) {
              lista.push({
                  id: 'fijos_amarillos',
                  nivel: 'alerta',
                  icono: 'fa-clock',
                  titulo: `${fijosPorVencer.length} ${fijosPorVencer.length === 1 ? 'Gasto Fijo vence pronto (≤ 5d)' : 'Gastos Fijos vencen pronto (≤ 5d)'}`,
                  detalle: fijosPorVencer.map(g => `${g.concepto} (${g.est.texto})`).join(' • '),
                  accionLabel: 'Ver gastos',
                  onClick: () => setVista('gastos')
              });
          }

          // 2. Equipos en Taller hace más de 7 días
          const tallerDemorados = (db.taller || []).filter(t => calcularDiasPasados(t.fechaTimestamp || t.id) > 7);
          if (tallerDemorados.length > 0) {
              lista.push({
                  id: 'taller_demorado',
                  nivel: 'critico',
                  icono: 'fa-screwdriver-wrench',
                  titulo: `${tallerDemorados.length} ${tallerDemorados.length === 1 ? 'equipo lleva +7 días en taller' : 'equipos llevan +7 días en taller'}`,
                  detalle: tallerDemorados.slice(0, 3).map(t => `${t.modelo} (${calcularDiasPasados(t.fechaTimestamp || t.id)}d)`).join(' • ') + (tallerDemorados.length > 3 ? ` y ${tallerDemorados.length - 3} más` : ''),
                  accionLabel: 'Revisar taller',
                  onClick: () => setVista('taller')
              });
          }

        // 2B. Equipos "Listo / A retirar" hace 3 o más días (Plata frenada)
          const tallerListos = (db.taller || []).filter(t => t.estadoTaller === 'Listo / A retirar' && calcularDiasPasados(t.estadoTallerTs || t.fechaTimestamp || t.id) >= 3);
          if (tallerListos.length > 0) {
              lista.push({
                  id: 'taller_listos_sin_retirar',
                  nivel: 'critico',
                  icono: 'fa-box-open',
                  titulo: `${tallerListos.length} ${tallerListos.length === 1 ? 'equipo listo sin retirar (+3d)' : 'equipos listos sin retirar (+3d)'}`,
                  detalle: tallerListos.slice(0, 3).map(t => `${t.modelo} — ${t.origen === 'cliente' ? t.clienteNombre : t.gremio} (${calcularDiasPasados(t.estadoTallerTs || t.fechaTimestamp || t.id)}d)`).join(' • ') + (tallerListos.length > 3 ? ` y ${tallerListos.length - 3} más` : ''),
                  accionLabel: 'Avisar / Cobrar',
                  onClick: () => setVista('taller')
              });
          }

          // 2C. Equipos en "Presupuesto pasado" hace 3 o más días (Sin respuesta)
          const tallerPresup = (db.taller || []).filter(t => t.estadoTaller === 'Presupuesto pasado' && calcularDiasPasados(t.estadoTallerTs || t.fechaTimestamp || t.id) >= 3);
          if (tallerPresup.length > 0) {
              lista.push({
                  id: 'taller_presupuesto_colgado',
                  nivel: 'alerta',
                  icono: 'fa-comment-dots',
                  titulo: `${tallerPresup.length} ${tallerPresup.length === 1 ? 'presupuesto sin respuesta (+3d)' : 'presupuestos sin respuesta (+3d)'}`,
                  detalle: tallerPresup.slice(0, 3).map(t => `${t.modelo} — ${t.origen === 'cliente' ? t.clienteNombre : t.gremio} (${calcularDiasPasados(t.estadoTallerTs || t.fechaTimestamp || t.id)}d)`).join(' • ') + (tallerPresup.length > 3 ? ` y ${tallerPresup.length - 3} más` : ''),
                  accionLabel: 'Hacer seguimiento',
                  onClick: () => setVista('taller')
              });
          }  
        
        // 3. Reparaciones finalizadas pendientes de cobro
          const repsSinCobrar = (db.reparacionesFin || []).filter(r => r.estadoCobro === 'pendiente');
          if (repsSinCobrar.length > 0) {
              const totalPendUSD = repsSinCobrar.reduce((acc, r) => acc + (parseFloat(r.montoAdeudadoRestante !== undefined ? r.montoAdeudadoRestante : r.montoCobrado) || 0), 0);
              lista.push({
                  id: 'taller_sin_cobrar',
                  nivel: 'alerta',
                  icono: 'fa-hand-holding-dollar',
                  titulo: `${repsSinCobrar.length} ${repsSinCobrar.length === 1 ? 'reparación entregada sin cobrar' : 'reparaciones entregadas sin cobrar'}`,
                  detalle: `Pendiente total: ${formatDinero(convertirParaMostrar(totalPendUSD, 'USD'))}`,
                  accionLabel: 'Cobrar',
                  onClick: () => {
                      setFiltroRep({ cliente: '', telefono: '', modelo: '', imei: '', origen: '', estadoCobro: 'pendiente', metodoPago: '', fechaExacta: '', desde: '', hasta: '' });
                      setVista('reparacionesFin');
                  }
              });
          }

          // 4. RMA pendientes de reclamo con proveedores
          const rmas = db.rmaProveedores || [];
          if (rmas.length > 0) {
              lista.push({
                  id: 'rma_pendientes',
                  nivel: 'alerta',
                  icono: 'fa-truck-ramp-box',
                  titulo: `${rmas.length} ${rmas.length === 1 ? 'repuesto RMA por reclamar' : 'repuestos RMA por reclamar'}`,
                  detalle: rmas.slice(0, 3).map(r => `${r.repuesto} (${r.proveedor})`).join(' • ') + (rmas.length > 3 ? ` y ${rmas.length - 3} más` : ''),
                  accionLabel: 'Gestionar RMA',
                  onClick: () => setVista('garantias')
              });
          }

          // 5. Stock agotado (0) o crítico (<= 3)
          const sinStock = stockAgrupado.filter(g => g.cantidadTotal === 0);
          const stockBajo = stockAgrupado.filter(g => g.cantidadTotal > 0 && g.cantidadTotal <= 3);
          if (sinStock.length > 0 || stockBajo.length > 0) {
              lista.push({
                  id: 'stock_critico',
                  nivel: sinStock.length > 0 ? 'critico' : 'alerta',
                  icono: 'fa-boxes-stacked',
                  titulo: sinStock.length > 0
                      ? `${sinStock.length} sin stock${stockBajo.length > 0 ? ` y ${stockBajo.length} con stock bajo` : ''}`
                      : `${stockBajo.length} ${stockBajo.length === 1 ? 'modelo en stock crítico (≤ 3)' : 'modelos en stock crítico (≤ 3)'}`,
                  detalle: [...sinStock, ...stockBajo].slice(0, 3).map(g => `${g.concepto} (${g.cantidadTotal})`).join(' • ') + ((sinStock.length + stockBajo.length) > 3 ? ` y ${(sinStock.length + stockBajo.length) - 3} más` : ''),
                  accionLabel: 'Ver faltantes',
                  onClick: () => {
                      setFiltroStock(prev => ({ ...prev, soloCritico: true }));
                      setVista('stock');
                  }
              });
          }

          // 6. Cuentas a Cobrar con más de 30 días de antigüedad
          const cobrarViejas = (db.deudasCobrar || []).filter(d => calcularDiasPasados(d.fechaTimestamp || d.id) > 30);
          if (cobrarViejas.length > 0) {
              lista.push({
                  id: 'cobrar_antiguas',
                  nivel: 'alerta',
                  icono: 'fa-hourglass-end',
                  titulo: `${cobrarViejas.length} ${cobrarViejas.length === 1 ? 'cuenta a cobrar con +30 días' : 'cuentas a cobrar con +30 días'}`,
                  detalle: cobrarViejas.slice(0, 3).map(d => `${d.deudor} (${calcularDiasPasados(d.fechaTimestamp || d.id)}d)`).join(' • '),
                  accionLabel: 'Ver cuentas',
                  onClick: () => setVista('cobrar')
              });
          }

          // 7. Consultas CRM vencidas o listas para seguimiento
          const hoyCrm = new Date();
          const hoyCrmMid = new Date(hoyCrm.getFullYear(), hoyCrm.getMonth(), hoyCrm.getDate());
          const consultasPend = (db.consultas || []).filter(c => {
              if ((c.estado || 'activa') !== 'activa') return false;
              if (c.fechaRecordatorio) {
                  const [y, m, d] = String(c.fechaRecordatorio).split('-').map(Number);
                  if (y && m && d) return new Date(y, m - 1, d) <= hoyCrmMid;
              }
              return calcularDiasPasados(c.ultimoContactoTs || c.fechaTimestamp || c.id) >= 2;
          });
          if (consultasPend.length > 0) {
              const hayCalientes = consultasPend.some(c => c.interes === 'alto');
              lista.push({
                  id: 'crm_consultas_pend',
                  nivel: hayCalientes ? 'critico' : 'alerta',
                  icono: 'fa-fire',
                  titulo: `${consultasPend.length} ${consultasPend.length === 1 ? 'consulta caliente para hacer seguimiento' : 'consultas calientes para hacer seguimiento'}`,
                  detalle: consultasPend.slice(0, 3).map(c => `${c.cliente} (${c.equipoBuscado})`).join(' • ') + (consultasPend.length > 3 ? ` y ${consultasPend.length - 3} más` : ''),
                  accionLabel: 'Escribir ahora',
                  onClick: () => setVista('consultas')
              });
          }

          return lista;
      }, [db.gastosFijos, db.taller, db.reparacionesFin, db.rmaProveedores, db.deudasCobrar, db.consultas, stockAgrupado, db.cotizacionDolar, monedaVisual, modoPrivado]);
      const resultadosBusquedaGlobal = useMemo(() => {
          const q = (busquedaGlobal || '').toLowerCase().trim();
          if (q.length < 2) return { total: 0, clientes: [], taller: [], historial: [], ventas: [], stock: [], cobrar: [] };

          // Unificar clientes y gremios que coincidan por nombre o teléfono
          const mapaClientes = {};
          const registrarClienteBusq = (origen, nombre, telefono, tipoRegistro) => {
              const nom = (nombre || '').trim();
              const tel = String(telefono || '').replace(/\D/g, '');
              if (!nom && !tel) return;
              if (!nom.toLowerCase().includes(q) && !tel.includes(q)) return;
              const clave = origen === 'gremio'
                  ? `gremio_${nom.toLowerCase()}`
                  : (tel ? `cli_tel_${tel}` : `cli_nom_${nom.toLowerCase()}`);
              if (!mapaClientes[clave]) {
                  mapaClientes[clave] = { clave, origen, nombre: nom || tel, telefono: tel, enTaller: 0, historial: 0 };
              } else {
                  if (!mapaClientes[clave].telefono && tel) mapaClientes[clave].telefono = tel;
                  if (nom.length > mapaClientes[clave].nombre.length) mapaClientes[clave].nombre = nom;
              }
              if (tipoRegistro === 'taller') mapaClientes[clave].enTaller += 1;
              else mapaClientes[clave].historial += 1;
          };

          (db.taller || []).forEach(t => registrarClienteBusq(t.origen, t.origen === 'cliente' ? t.clienteNombre : t.gremio, t.clienteTelefono, 'taller'));
          (db.reparacionesFin || []).forEach(r => {
              const eq = r.equipoOriginal || {};
              registrarClienteBusq(eq.origen, eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio, eq.clienteTelefono, 'historial');
          });
          const clientes = Object.values(mapaClientes).slice(0, 6);

          const taller = (db.taller || []).filter(t =>
              (t.modelo || '').toLowerCase().includes(q) ||
              (t.imei || '').includes(q) ||
              (t.clienteNombre || '').toLowerCase().includes(q) ||
              (t.clienteTelefono || '').includes(q) ||
              (t.gremio || '').toLowerCase().includes(q) ||
              (t.falla || '').toLowerCase().includes(q)
          ).slice(0, 6);

          const historial = (db.reparacionesFin || []).filter(r => {
              const eq = r.equipoOriginal || {};
              return (eq.modelo || '').toLowerCase().includes(q) ||
                     (eq.imei || '').includes(q) ||
                     (eq.clienteNombre || '').toLowerCase().includes(q) ||
                     (eq.clienteTelefono || '').includes(q) ||
                     (eq.gremio || '').toLowerCase().includes(q) ||
                     (eq.falla || '').toLowerCase().includes(q) ||
                     (r.repuestoUsado || '').toLowerCase().includes(q);
          }).slice(0, 6);

          const ventas = (db.ventas || []).filter(v =>
              (v.modelo || '').toLowerCase().includes(q) ||
              (v.imei || '').includes(q) ||
              (v.color || '').toLowerCase().includes(q) ||
              (v.fecha || '').includes(q)
          ).slice(0, 6);

          const stock = stockAgrupado.filter(g =>
              (g.concepto || '').toLowerCase().includes(q) ||
              g.proveedoresList.some(p => p.toLowerCase().includes(q))
          ).slice(0, 6);

          const cobrar = (db.deudasCobrar || []).filter(d =>
              (d.deudor || '').toLowerCase().includes(q) ||
              (d.motivo || '').toLowerCase().includes(q)
          ).slice(0, 6);

          return {
              total: clientes.length + taller.length + historial.length + ventas.length + stock.length + cobrar.length,
              clientes, taller, historial, ventas, stock, cobrar
          };
      }, [busquedaGlobal, db.taller, db.reparacionesFin, db.ventas, db.deudasCobrar, stockAgrupado]);
      
      const dividirEnPartesIG = (bloques, { encabezado = '', pie = '', limite = 990 } = {}) => {
        if (!Array.isArray(bloques) || bloques.length === 0) return [];

        const armarTextoParte = (grupo, idxParte, totalPartes) => {
          const cab = encabezado
            ? (totalPartes > 1 && idxParte > 0 ? `*${encabezado} (Parte ${idxParte + 1}/${totalPartes})*\n\n` : `*${encabezado}*\n\n`)
            : '';
          const cuerpo = grupo.join('\n\n');
          const finalPie = (pie && idxParte === totalPartes - 1) ? `\n\n${pie}` : '';
          return `${cab}${cuerpo}${finalPie}`;
        };

        const textoUnico = armarTextoParte(bloques, 0, 1);
        if (textoUnico.length <= limite || bloques.length === 1) {
          return [{ indice: 0, cantidad: bloques.length, texto: textoUnico, chars: textoUnico.length }];
        }

        const n = bloques.length;
        for (let k = 2; k <= n; k++) {
          const dp = Array.from({ length: k + 1 }, () => Array(n + 1).fill(null));
          dp[0][0] = { costo: 0, prev: [] };

          for (let p = 1; p <= k; p++) {
            for (let i = p; i <= n - (k - p); i++) {
              let mejor = null;
              for (let j = i - 1; j >= p - 1; j--) {
                const grupo = bloques.slice(j, i);
                const txt = armarTextoParte(grupo, p - 1, k);
                if (txt.length > limite) break;
                if (!dp[p - 1][j]) continue;
                const costo = dp[p - 1][j].costo + (txt.length * txt.length);
                if (!mejor || costo < mejor.costo) {
                  mejor = { costo, prev: [...dp[p - 1][j].prev, j] };
                }
              }
              dp[p][i] = mejor;
            }
          }

          if (dp[k][n]) {
            const cortes = [...dp[k][n].prev, n];
            const partes = [];
            for (let p = 0; p < k; p++) {
              const grupo = bloques.slice(cortes[p], cortes[p + 1]);
              const txt = armarTextoParte(grupo, p, k);
              partes.push({ indice: p, cantidad: grupo.length, texto: txt, chars: txt.length });
            }
            return partes;
          }
        }

        return bloques.map((b, idx) => {
          const txt = armarTextoParte([b], idx, bloques.length);
          return { indice: idx, cantidad: 1, texto: txt, chars: txt.length };
        });
      };
      
      // ==========================================
      // UI RENDER 
      // ==========================================
      if (authChecking) return <div className="flex altura-dinamica items-center justify-center font-bold text-blue-400 animate-pulse text-lg">Verificando sesión...</div>;

      if (!sesion) {
        return (
          <div className="flex items-center justify-center altura-dinamica bg-slate-950 p-4 w-full">
            <form onSubmit={login} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-xs w-full space-y-4 shadow-2xl fade-in">
              <div className="text-center space-y-1.5">
                <i className="fa-solid fa-shield-halved text-4xl text-blue-500 mb-2"></i>
                <h1 className="text-2xl font-black text-white">Patrimonio</h1>
                <p className="text-slate-400 text-[10px] font-bold tracking-widest uppercase">Acceso Protegido • Supabase Auth</p>
              </div>
              <div className="space-y-2.5">
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  placeholder="Tu email..."
                  value={emailInput}
                  onChange={e => { setEmailInput(e.target.value); setErrorLogin(''); }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  placeholder="Tu contraseña..."
                  value={passInput}
                  onChange={e => { setPassInput(e.target.value); setErrorLogin(''); }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              {errorLogin && <p className="text-rose-400 text-xs font-bold text-center">{errorLogin}</p>}
              <button type="submit" disabled={cargandoLogin} className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition text-sm shadow-lg">
                {cargandoLogin ? 'Ingresando...' : 'Iniciar Sesión'}
              </button>
            </form>
          </div>
        );
      }

      if (!isLoaded) return <div className="flex altura-dinamica items-center justify-center font-bold text-blue-400 animate-pulse text-lg">Conectando a tu Nube...</div>;

      if (bloqueoCotizacion) {
          return (
            <div className="flex items-center justify-center altura-dinamica bg-slate-950 p-4 w-full">
              <form onSubmit={procesarBloqueoCotizacion} className="bg-slate-900 border border-indigo-500/50 rounded-2xl p-6 max-w-xs w-full space-y-5 shadow-2xl fade-in text-center">
                <div className="space-y-1.5">
                  <i className="fa-solid fa-clock-rotate-left text-4xl text-emerald-400 mb-1"></i>
                  <h1 className="text-xl font-black text-white">Control de Dólar (6 hs)</h1>
                  <p className="text-slate-400 text-xs">Pasaron más de 6 horas. Confirmá o actualizá la cotización actual.</p>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">Cotización Dólar ARS Actual</label>
                  <input type="number" step="any" required autoFocus value={cotizacionDiariaInput} onChange={e => setCotizacionDiariaInput(e.target.value)} className="w-full bg-slate-950 border border-emerald-500 rounded-xl px-4 py-3 text-center text-2xl font-black text-emerald-400 focus:outline-none focus:border-emerald-400" />
                </div>
                <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition text-sm">Confirmar por 6 horas</button>
              </form>
            </div>
          );
      }

      if (bloqueoBackup) {
          const diasSinBackup = db.tsUltimoBackup ? calcularDiasPasados(db.tsUltimoBackup) : 'más de 7';
          return (
            <div className="flex items-center justify-center altura-dinamica bg-slate-950 p-4 w-full">
              <div className="bg-slate-900 border border-amber-500/50 rounded-2xl p-6 max-w-xs w-full space-y-5 shadow-2xl fade-in text-center">
                <div className="space-y-1.5">
                  <i className="fa-solid fa-cloud-arrow-down text-4xl text-amber-400 mb-1"></i>
                  <h1 className="text-xl font-black text-white">Backup Semanal Obligatorio</h1>
                  <p className="text-slate-400 text-xs">Llevás <strong>{diasSinBackup} días</strong> sin descargar una copia local de tu base de datos.</p>
                </div>
                <button onClick={ejecutarDescargaBackup} className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 rounded-xl transition text-sm shadow-lg">
                  <i className="fa-solid fa-download mr-2"></i>Descargar Backup y Entrar
                </button>
              </div>
            </div>
          );
      }

      if (revisionTnaCola.length > 0) {
          const wRev = revisionTnaCola[0];
          const tnaActual = parseFloat(wRev.tna) || 0;
          const ganDiariaEst = ((parseFloat(wRev.monto) || 0) * ((tnaActual / 100) / 365));
          return (
            <div className="flex items-center justify-center altura-dinamica bg-slate-950 p-4 w-full">
              <div className="bg-slate-900 border border-emerald-500/50 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl fade-in">
                <div className="text-center space-y-1.5">
                  <i className="fa-solid fa-percent text-3xl text-emerald-400 mb-1"></i>
                  <h1 className="text-lg font-black text-white">Control Semanal de Intereses</h1>
                  <p className="text-slate-400 text-xs">Pasó 1 semana desde tu último chequeo de <strong className="text-white">{wRev.nombre}</strong>.</p>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Saldo estimado hoy</span>
                    <span className="font-mono font-black text-white text-sm">{parseFloat(wRev.monto).toLocaleString('es-AR')} {wRev.moneda}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-emerald-400 uppercase font-bold block">TNA Actual</span>
                    <span className="font-mono font-black text-emerald-400 text-sm">{tnaActual}% anual</span>
                    <span className="text-[9px] text-slate-500 font-mono block">(~+{ganDiariaEst.toFixed(0)} {wRev.moneda}/día)</span>
                  </div>
                </div>

                {!revisionTnaForm.cambio ? (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-xs text-center text-slate-300 font-bold">¿Cambió el porcentaje de interés anual de {wRev.nombre}?</p>
                    <button type="button" onClick={() => confirmarRevisionTnaSemanal(null, false)} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl transition text-xs">
                      <i className="fa-solid fa-check mr-1.5"></i>No cambió (Sigue en {tnaActual}%)
                    </button>
                    <button type="button" onClick={() => setRevisionTnaForm({ cambio: true, nuevaTna: String(tnaActual), saldoReal: String(wRev.monto) })} className="w-full bg-slate-800 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40 font-bold py-2.5 rounded-xl transition text-xs">
                      <i className="fa-solid fa-pen mr-1.5"></i>Sí, cambió la tasa (y actualizar saldo)
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => confirmarRevisionTnaSemanal(e, true)} className="space-y-3 pt-1 fade-in">
                    <div>
                      <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">1. Nueva Tasa Anual (% TNA)</label>
                      <input type="number" step="any" min="0" required autoFocus placeholder="Ej: 34.5 (0 para desactivar)" value={revisionTnaForm.nuevaTna} onChange={e => setRevisionTnaForm({...revisionTnaForm, nuevaTna: e.target.value})} className="w-full bg-slate-950 border border-amber-500 rounded-xl px-3 py-2 text-white font-mono text-sm focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">2. ¿Cuánto tenés hoy realmente en {wRev.nombre} ({wRev.moneda})?</label>
                      <input type="number" step="any" min="0" required placeholder="Saldo exacto en la app" value={revisionTnaForm.saldoReal} onChange={e => setRevisionTnaForm({...revisionTnaForm, saldoReal: e.target.value})} className="w-full bg-slate-950 border border-emerald-500 rounded-xl px-3 py-2 text-emerald-400 font-mono font-black text-sm focus:outline-none" />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar Tasa y Saldo</button>
                      <button type="button" onClick={() => setRevisionTnaForm({ cambio: false, nuevaTna: '', saldoReal: '' })} className="bg-slate-800 text-white font-bold px-3 py-2.5 rounded-xl text-xs">Volver</button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          );
      }
      return (
        <div className="flex altura-dinamica bg-slate-950 text-slate-100 overflow-hidden font-sans text-sm w-full">
          
          {menuAbierto && <div className="md:hidden fixed inset-0 bg-slate-950/80 z-40 backdrop-blur-xs" onClick={() => setMenuAbierto(false)}></div>}

          {/* BARRA LATERAL COMPACTA Y AUTO-AJUSTABLE */}
          <aside className={`fixed md:static inset-y-0 left-0 z-50 w-56 altura-dinamica bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transform transition-transform duration-200 ease-in-out ${menuAbierto ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-sm shadow-md"><i className="fa-solid fa-bolt"></i></div>
                <div>
                  <h1 className="font-black text-sm text-white leading-tight">Bruno</h1>
                  <p className="text-[9px] text-blue-400 font-bold uppercase tracking-widest">Nube Activa</p>
                </div>
              </div>
              <button onClick={() => setMenuAbierto(false)} className="md:hidden text-slate-400 hover:text-white text-xl px-1"><i className="fa-solid fa-xmark"></i></button>
            </div>
            
            <nav className="flex-1 p-3 space-y-3 overflow-y-auto hide-scrollbar">
              {/* BLOQUE 1: MI PATRIMONIO */}
              <div className="space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest px-3 pb-0.5">Mi Patrimonio</p>
                <button onClick={() => {setVista('patrimonio'); setMenuAbierto(false);}} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'patrimonio' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="flex items-center gap-2.5"><i className="fa-solid fa-scale-balanced w-4 text-center"></i> Patrimonio Real</span>
                  {alertasUrgentes.length > 0 && <span className="bg-rose-600 text-white font-black px-1.5 py-0.2 rounded-full text-[10px]">{alertasUrgentes.length}</span>}
                </button>
                <button onClick={() => {setVista('movimientos'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'movimientos' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-building-columns w-4 text-center"></i> Movimientos de Caja</button>
                <button onClick={() => {setVista('gastos'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'gastos' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-chart-pie w-4 text-center"></i> Gastos y Análisis</button>
                <button onClick={() => {setVista('cobrar'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'cobrar' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-hand-holding-dollar w-4 text-center"></i> Cuentas a Cobrar</button>
                <button onClick={() => {setVista('deudas'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'deudas' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-handshake w-4 text-center"></i> Deudas a Otros</button>
              </div>

              {/* BLOQUE 2: VENTAS Y COTIZACIÓN */}
              <div className="pt-2 border-t border-slate-800/60 space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest px-3 pb-0.5">Ventas y Cotización</p>
                <button onClick={() => {setVista('ventas'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'ventas' ? 'bg-emerald-500 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-cash-register w-4 text-center"></i> Ventas de Equipos</button>
                <button onClick={() => {setVista('cuotas'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'cuotas' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-calculator w-4 text-center"></i> Cotizador Comercial</button>
                <button onClick={() => {setVista('consultas'); setMenuAbierto(false);}} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'consultas' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="flex items-center gap-2.5"><i className="fa-solid fa-users-viewfinder w-4 text-center"></i> Consultas (CRM)</span>
                  {(db.consultas || []).filter(c => (c.estado || 'activa') === 'activa').length > 0 && (
                    <span className="bg-purple-500/25 border border-purple-400/50 text-purple-200 font-black px-1.5 py-0.2 rounded-full text-[10px]">
                      {(db.consultas || []).filter(c => (c.estado || 'activa') === 'activa').length}
                    </span>
                  )}
                </button> 
              </div>

              {/* BLOQUE 3: TALLER Y STOCK */}
              <div className="pt-2 border-t border-slate-800/60 space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest px-3 pb-0.5">Taller y Stock</p>
                <button onClick={() => {setVista('taller'); setMenuAbierto(false);}} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'taller' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="flex items-center gap-2.5"><i className="fa-solid fa-microchip w-4 text-center"></i> Taller Activo</span>
                  {(db.taller || []).length > 0 && <span className="bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-black px-1.5 py-0.2 rounded-full text-[10px]">{(db.taller || []).length}</span>}
                </button>
                <button onClick={() => {setVista('reparacionesFin'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'reparacionesFin' ? 'bg-cyan-700 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-clipboard-check w-4 text-center"></i> Historial de Taller</button>
                <button onClick={() => {setVista('garantias'); setMenuAbierto(false);}} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'garantias' ? 'bg-teal-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="flex items-center gap-2.5"><i className="fa-solid fa-shield-virus w-4 text-center"></i> Garantías y RMA</span>
                  {(db.rmaProveedores || []).length > 0 && <span className="bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full text-[10px]">{(db.rmaProveedores || []).length}</span>}
                </button>
                <button onClick={() => {setVista('stock'); setMenuAbierto(false);}} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'stock' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="flex items-center gap-2.5"><i className="fa-solid fa-boxes-stacked w-4 text-center"></i> Stock Repuestos</span>
                  {stockCriticoCount > 0 && <span className="bg-rose-600 text-white font-black px-1.5 py-0.2 rounded-full text-[10px]">{stockCriticoCount}</span>}
                </button>
              </div>

              {/* BLOQUE 4: CONTROL */}
              <div className="pt-2 border-t border-slate-800/60 space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest px-3 pb-0.5">Control</p>
                <button onClick={() => {setVista('estadisticas'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${vista === 'estadisticas' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-chart-simple w-4 text-center"></i> Estadísticas</button>
                <button onClick={() => {setVista('actividad'); setMenuAbierto(false);}} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border border-indigo-500/30 ${vista === 'actividad' ? 'bg-slate-800 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}><i className="fa-solid fa-shield-halved w-4 text-center text-indigo-400"></i> Auditoría (Logs)</button>
              </div>
            </nav>

            <div className="p-3 pb-6 md:pb-3 border-t border-slate-800 text-center shrink-0 space-y-2">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Cotización Dólar (6hs)</p>
                {!editandoDolar ? (
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-base font-black text-emerald-400">${db.cotizacionDolar}</span>
                    <button onClick={() => { setDolarInput(db.cotizacionDolar); setEditandoDolar(true); }} className="text-slate-500 hover:text-white"><i className="fa-solid fa-pen text-[10px]"></i></button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 mt-1 justify-center">
                    <input type="number" value={dolarInput} onChange={e => setDolarInput(e.target.value)} className="w-16 bg-slate-900 border border-emerald-500 rounded px-1.5 py-0.5 text-white font-mono text-xs focus:outline-none text-center" />
                    <button onClick={() => { 
                      const val = parseFloat(dolarInput) || 1500;
                      const log = generarLog('Actualizó Cotización Manual', `Cambió la cotización a $${val}`);
                      guardarEnNube({...db, cotizacionDolar: val, fechaUltimaCotizacion: new Date().toLocaleDateString(), tsUltimaCotizacion: Date.now(), actividad: [log, ...(db.actividad || [])].slice(0, 500)}); 
                      setEditandoDolar(false); 
                    }} className="bg-emerald-600 text-white px-2 py-0.5 rounded font-bold text-xs">Ok</button>
                  </div>
                )}
              </div>
              <button onClick={ejecutarDescargaBackup} className="w-full bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-amber-400 border border-slate-800 rounded-xl py-1.5 px-2 text-[10px] font-bold transition flex items-center justify-center gap-1.5">
                <i className="fa-solid fa-download text-amber-400"></i> Descargar Backup ({db.tsUltimoBackup ? `hace ${calcularDiasPasados(db.tsUltimoBackup)}d` : 'Pendiente'})
              </button>
              <input ref={inputBackupRef} type="file" accept=".json,application/json" onChange={leerArchivoBackup} className="hidden" />
              <button type="button" onClick={() => inputBackupRef.current?.click()} className="w-full bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-cyan-400 border border-slate-800 rounded-xl py-1.5 px-2 text-[10px] font-bold transition flex items-center justify-center gap-1.5">
                <i className="fa-solid fa-upload text-cyan-400"></i> Restaurar Backup (.json)
              </button>
              <button type="button" onClick={cerrarSesion} className="w-full bg-rose-950/40 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-xl py-1.5 px-2 text-[10px] font-bold transition flex items-center justify-center gap-1.5">
                <i className="fa-solid fa-right-from-bracket"></i> Cerrar Sesión
              </button>
            </div>
          </aside>

          {/* CONTENEDOR PRINCIPAL */}
          <div className="flex-1 flex flex-col min-w-0 altura-dinamica overflow-hidden">
            
            {/* BARRA SUPERIOR INTEGRADA */}
            <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-4 py-2.5 flex justify-between items-center z-30 shrink-0">
               <div className="flex items-center gap-3 min-w-0">
                 <button onClick={() => setMenuAbierto(true)} className="md:hidden text-slate-300 hover:text-white text-lg focus:outline-none p-1">
                   <i className="fa-solid fa-bars"></i>
                 </button>
                 <h2 className="font-black text-white text-sm sm:text-base truncate">{TITULOS_VISTAS[vista]}</h2>
               </div>

               <div className="flex items-center gap-2 shrink-0">
                 <button type="button" onClick={() => setBuscadorGlobalAbierto(true)} className="flex items-center gap-2 px-2.5 sm:px-3 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs transition" title="Buscador Global (IMEI, Cliente, Modelo, Stock)">
                   <i className="fa-solid fa-magnifying-glass text-cyan-400"></i>
                   <span className="hidden md:inline text-[11px] text-slate-400">Buscar... <kbd className="ml-1 px-1 py-0.2 bg-slate-900 border border-slate-700 rounded text-[9px] font-mono text-slate-500">Ctrl+K</kbd></span>
                 </button>
                 <button type="button" onClick={() => sincronizarDesdeNube(true)} className={`flex items-center gap-1.5 px-2.5 h-8 rounded-full text-[10px] font-bold border transition ${estadoSync === 'guardando' ? 'bg-amber-950/70 text-amber-300 border-amber-500/50' : estadoSync === 'actualizado' ? 'bg-cyan-950/80 text-cyan-300 border-cyan-400' : estadoSync === 'error' ? 'bg-rose-950 text-rose-300 border-rose-500' : 'bg-slate-800/90 hover:bg-slate-700 text-emerald-400 border-slate-700'}`} title="Estado de sincronización (Tocá para sincronizar ahora)">
                   <span className={`w-2 h-2 rounded-full ${estadoSync === 'guardando' ? 'bg-amber-400 animate-ping' : estadoSync === 'actualizado' ? 'bg-cyan-400 animate-pulse' : estadoSync === 'error' ? 'bg-rose-500' : 'bg-emerald-400'}`}></span>
                   <span className="hidden sm:inline">{estadoSync === 'guardando' ? 'Guardando...' : estadoSync === 'actualizado' ? 'Actualizado' : estadoSync === 'error' ? 'Sin red' : 'En vivo'}</span>
                 </button>
                 <button onClick={() => setModoPrivado(!modoPrivado)} className={`flex items-center justify-center w-8 h-8 rounded-full transition-all text-xs ${modoPrivado ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'}`} title="Ocultar Números">
                     <i className={`fa-solid ${modoPrivado ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                 </button>
                 <div className="bg-slate-800 border border-slate-700 rounded-full p-0.5 flex">
                   <button onClick={() => setMonedaVisual('ARS')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${monedaVisual === 'ARS' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>ARS</button>
                   <button onClick={() => setMonedaVisual('USD')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${monedaVisual === 'USD' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}>USD</button>
                 </div>
               </div>
            </header>

            {/* ÁREA SCROLLEABLE */}
            <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6 relative fade-in hide-scrollbar espacio-inferior-seguro">

              {/* VISTA 1: PATRIMONIO */}
              {vista === 'patrimonio' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  {/* CENTRO DE ALERTAS URGENTES */}
                  {alertasUrgentes.length > 0 && (() => {
                    const hayCriticas = alertasUrgentes.some(a => a.nivel === 'critico');
                    return (
                      <div className={`rounded-2xl p-4 border-2 shadow-xl space-y-3 fade-in ${hayCriticas ? 'bg-gradient-to-r from-rose-950/60 via-slate-900 to-amber-950/30 border-rose-500/70' : 'bg-gradient-to-r from-amber-950/50 via-slate-900 to-slate-900 border-amber-500/60'}`}>
                        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/10 pb-2">
                          <div className="flex items-center gap-2">
                            <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs ${hayCriticas ? 'bg-rose-600 text-white animate-pulse' : 'bg-amber-500 text-slate-950'}`}>
                              <i className="fa-solid fa-bell"></i>
                            </span>
                            <div>
                              <h3 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider">
                                Centro de Alertas Urgentes ({alertasUrgentes.length})
                              </h3>
                              <p className="text-[10px] text-slate-300">Tocá cualquier alerta para ir directo a resolverla.</p>
                            </div>
                          </div>
                          {hayCriticas && (
                            <span className="bg-rose-600 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                              Atención requerida
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {alertasUrgentes.map(al => (
                            <button key={al.id} type="button" onClick={al.onClick} className={`text-left rounded-xl p-3 border transition flex items-center justify-between gap-3 group ${al.nivel === 'critico' ? 'bg-rose-950/40 hover:bg-rose-950/70 border-rose-500/50 hover:border-rose-400' : 'bg-amber-950/30 hover:bg-amber-950/60 border-amber-500/40 hover:border-amber-400'}`}>
                              <div className="flex items-start gap-2.5 min-w-0">
                                <i className={`fa-solid ${al.icono} text-sm mt-0.5 shrink-0 ${al.nivel === 'critico' ? 'text-rose-400' : 'text-amber-400'}`}></i>
                                <div className="min-w-0">
                                  <p className="font-black text-white text-xs truncate">{al.titulo}</p>
                                  <p className="text-[11px] text-slate-300 truncate mt-0.5">{al.detalle}</p>
                                </div>
                              </div>
                              <span className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition ${al.nivel === 'critico' ? 'bg-rose-600 group-hover:bg-rose-500 text-white' : 'bg-amber-500/20 group-hover:bg-amber-500 text-amber-300 group-hover:text-slate-950 border border-amber-500/40'}`}>
                                {al.accionLabel} <i className="fa-solid fa-arrow-right ml-1 text-[9px]"></i>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="col-span-2 lg:col-span-1 bg-gradient-to-br from-blue-900/40 to-slate-900 border border-blue-500/30 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-scale-balanced mr-1.5"></i>Patrimonio Neto</p>
                      <h2 className={`text-xl sm:text-2xl font-black truncate ${patrimonioNetoRealUSD >= 0 ? 'text-white' : 'text-rose-400'}`}>{patrimonioNetoRealUSD < 0 ? '-' : ''}{formatDinero(Math.abs(convertirParaMostrar(patrimonioNetoRealUSD, 'USD')))}</h2>
                      <p className="text-slate-400 text-[9px] uppercase font-bold mt-1">Total libre de deuda</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider mb-1"><i className="fa-solid fa-money-bill-wave mr-1.5"></i>Líquido</p>
                      <h2 className="text-lg sm:text-xl font-black text-emerald-400 truncate">{formatDinero(convertirParaMostrar(tBillUSD, 'USD'))}</h2>
                      <p className="text-slate-500 text-[9px] uppercase font-bold mt-1">Billeteras / Cash</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wider mb-1"><i className="fa-solid fa-boxes-stacked mr-1.5"></i>En Stock</p>
                      <h2 className="text-lg sm:text-xl font-black text-amber-400 truncate">{formatDinero(convertirParaMostrar(tStkUSD, 'USD'))}</h2>
                      <p className="text-slate-500 text-[9px] uppercase font-bold mt-1">Repuestos</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-cube mr-1.5"></i>Activos Físicos</p>
                      <h2 className="text-lg sm:text-xl font-black text-slate-300 truncate">{formatDinero(convertirParaMostrar(tActFisUSD, 'USD'))}</h2>
                      <p className="text-slate-500 text-[9px] uppercase font-bold mt-1">Bienes / Equipos</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-hand-holding-dollar mr-1.5"></i>En la calle</p>
                      <h2 className="text-lg sm:text-xl font-black text-indigo-400 truncate">{formatDinero(convertirParaMostrar(tDeudCobUSD + tCobPendTallUSD, 'USD'))}</h2>
                      <p className="text-slate-500 text-[9px] uppercase font-bold mt-1">A cobrar + Taller</p>
                    </div>
                  </div>

                  <div className="bg-gradient-to-r from-slate-900 to-indigo-950/20 border border-indigo-500/20 rounded-2xl p-4 sm:p-5 shadow-lg">
                    <div className="border-b border-indigo-500/20 pb-2.5 mb-3">
                      <h3 className="text-sm font-bold text-white"><i className="fa-solid fa-arrow-right-arrow-left text-indigo-400 mr-2"></i>Movimiento Interno</h3>
                      <p className="text-[11px] text-slate-400">Transferir plata entre tus billeteras.</p>
                    </div>
                    <form onSubmit={procesarTransferenciaInterna} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Origen (Sale)</label>
                        <select required value={nuevaTransferencia.origenId} onChange={e => setNuevaTransferencia({...nuevaTransferencia, origenId: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-indigo-500">
                          <option value="">Elegí billetera...</option>
                          {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre} ({a.monto} {a.moneda})</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Destino (Entra)</label>
                        <select required value={nuevaTransferencia.destinoId} onChange={e => setNuevaTransferencia({...nuevaTransferencia, destinoId: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-indigo-500">
                          <option value="">Elegí billetera...</option>
                          {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Monto a mover</label>
                        <div className="flex">
                          <input type="number" step="any" required placeholder="0.00" value={nuevaTransferencia.monto} onChange={e => setNuevaTransferencia({...nuevaTransferencia, monto: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-indigo-500" />
                          <select value={nuevaTransferencia.moneda} onChange={e => setNuevaTransferencia({...nuevaTransferencia, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-r-xl px-2 py-2 text-white text-xs font-bold border-l-0 focus:outline-none focus:border-indigo-500"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                        </div>
                      </div>
                      <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2 rounded-xl transition text-xs h-[34px]">Mover Plata</button>
                    </form>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5 flex flex-wrap justify-between items-center gap-2">
                      <h3 className="text-sm font-bold text-white"><i className="fa-solid fa-wallet text-blue-400 mr-2"></i>Gestión de Cuentas y Activos</h3>
                      {billeterasDisponibles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => { setAbrirIngresoExterno(true); setVista('movimientos'); }} className="bg-cyan-950/70 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/40 px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-sm">
                            <i className="fa-solid fa-plus"></i> Ingreso Personal / Extra
                          </button>
                          <button type="button" onClick={abrirArqueoBilleteras} className="bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-sm">
                            <i className="fa-solid fa-scale-balanced"></i> Cuadrar Billeteras (Arqueo)
                          </button>
                        </div>
                      )}
                    </div>
                    <form onSubmit={agregarActivo} className="bg-slate-950 p-3 rounded-xl border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <select value={nuevoActivo.tipo} onChange={e => setNuevoActivo({...nuevoActivo, tipo: e.target.value})} className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs font-bold focus:outline-none focus:border-blue-500"><option value="billetera">Líquido</option><option value="activo">Físico</option></select>
                      <input type="text" required placeholder="Nombre (Ej: Mercado Pago)" value={nuevoActivo.nombre} onChange={e => setNuevoActivo({...nuevoActivo, nombre: e.target.value})} className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-xs" />
                      <div className="sm:col-span-3 flex">
                        <input type="number" step="any" required placeholder="Saldo Inicial" value={nuevoActivo.monto} onChange={e => setNuevoActivo({...nuevoActivo, monto: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-blue-500 text-xs" />
                        <select value={nuevoActivo.moneda} onChange={e => setNuevoActivo({...nuevoActivo, moneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-xl px-2 py-2 text-white text-xs font-bold focus:outline-none focus:border-blue-500"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                      </div>
                      <input type="number" step="any" min="0" disabled={nuevoActivo.tipo === 'activo'} placeholder={nuevoActivo.tipo === 'activo' ? 'No aplica' : '% TNA Anual (Opc.)'} value={nuevoActivo.tna || ''} onChange={e => setNuevoActivo({...nuevoActivo, tna: e.target.value})} className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-emerald-400 font-mono text-xs disabled:opacity-40 focus:outline-none focus:border-emerald-500" />
                      <button type="submit" className="sm:col-span-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-2 rounded-xl transition text-xs"><i className="fa-solid fa-plus mr-1"></i> Sumar</button>
                      {nuevoActivo.tipo === 'billetera' && (
                        <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                          <span className="text-[10px] font-bold text-slate-400 uppercase"><i className="fa-solid fa-landmark text-blue-400 mr-1.5"></i>Control Fiscal / ARCA:</span>
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => setNuevoActivo({...nuevoActivo, supervisadaARCA: true})} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${nuevoActivo.supervisadaARCA ? 'bg-blue-600 text-white border-blue-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🏛️ Supervisada ARCA (Banco / MP)</button>
                            <button type="button" onClick={() => setNuevoActivo({...nuevoActivo, supervisadaARCA: false})} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${!nuevoActivo.supervisadaARCA ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>💵 No supervisada (Efectivo)</button>
                          </div>
                        </div>
                      )}
                    {nuevoActivo.tipo === 'activo' && (
                        <div className="sm:col-span-12 space-y-2 pt-1.5 border-t border-slate-800/80">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-amber-400 uppercase"><i className="fa-solid fa-cube mr-1.5"></i>¿Cómo adquiriste este activo?</span>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => setNuevoActivo({...nuevoActivo, origenCompra: 'propio', walletPagoId: ''})} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${(nuevoActivo.origenCompra || 'propio') === 'propio' ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>📦 Ya lo tenía (Solo cargar)</button>
                              <button type="button" onClick={() => setNuevoActivo({...nuevoActivo, origenCompra: 'billetera'})} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${nuevoActivo.origenCompra === 'billetera' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>💳 Comprado con una billetera</button>
                            </div>
                          </div>
                          {nuevoActivo.origenCompra === 'billetera' && (
                            <select required value={nuevoActivo.walletPagoId || ''} onChange={e => setNuevoActivo({...nuevoActivo, walletPagoId: e.target.value})} className="w-full bg-slate-900 border border-amber-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold fade-in">
                              <option value="">-- ¿De qué billetera salió el dinero? --</option>
                              {billeterasDisponibles.map(w => <option key={w.id} value={w.id}>💳 {w.nombre} ({w.monto} {w.moneda})</option>)}
                            </select>
                          )}
                        </div>
                      )}
                    </form>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {db.activos.length === 0 ? <p className="col-span-full text-center text-slate-500 py-6 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">No tenés cuentas ni activos registrados.</p> : db.activos.map(item => (
                        <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex justify-between items-center gap-3 hover:border-slate-700 transition">
                          <div className="min-w-0">
                            <p className="font-bold text-white text-sm flex items-center gap-2 truncate">
                              {item.nombre} 
                              {(!item.tipo || item.tipo === 'billetera') ? <i className="fa-solid fa-money-bill-1-wave text-[10px] text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded shrink-0"></i> : <i className="fa-solid fa-cube text-[10px] text-amber-400 bg-amber-950 px-1.5 py-0.5 rounded shrink-0"></i>}
                              {(!item.tipo || item.tipo === 'billetera') && (
                                esWalletSupervisadaARCA(item)
                                  ? <span className="bg-blue-950/80 border border-blue-500/40 text-blue-300 px-1.5 py-0.2 rounded text-[9px] font-black uppercase shrink-0" title="Billetera supervisada por ARCA">🏛️ ARCA</span>
                                  : <span className="bg-slate-900 border border-slate-700 text-slate-400 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase shrink-0" title="Efectivo / No supervisada por ARCA">💵 No sup.</span>
                              )}
                            </p>
                            {!modoPrivado && <p className="text-[11px] text-slate-500 font-mono mt-0.5">Base: {item.monto} {item.moneda}</p>}
                            {parseFloat(item.tna) > 0 && (!item.tipo || item.tipo === 'billetera') && (
                              <p className="text-[10px] text-emerald-400 font-mono font-bold mt-0.5">
                                <i className="fa-solid fa-arrow-trend-up mr-1"></i>TNA {item.tna}% {!modoPrivado && `(~+${redondear((parseFloat(item.monto) || 0) * ((parseFloat(item.tna) / 100) / 365)).toLocaleString('es-AR')} ${item.moneda}/día)`}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-black text-blue-400 text-base">{formatDinero(convertirParaMostrar(item.monto, item.moneda))}</span>
                            <div className="flex gap-1">
                              {item.tipo === 'activo' && (
                                <button type="button" onClick={() => setLiquidandoActivo({ ...item, montoReal: String(item.monto), monedaReal: item.moneda, walletDestinoId: '' })} className="bg-emerald-950 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/40 px-2 h-7 rounded-lg text-[10px] font-bold transition-colors flex items-center gap-1" title="Vender / Pasar a dinero líquido">
                                  <i className="fa-solid fa-money-bill-transfer"></i><span>Liquidar</span>
                                </button>
                              )}
                              <button onClick={() => setEditandoActivo({...item, tipo: item.tipo || 'billetera', supervisadaARCA: esWalletSupervisadaARCA(item), tna: item.tna || '', tnaOriginal: item.tna || ''})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-7 h-7 rounded-lg text-xs transition-colors"><i className="fa-solid fa-pen"></i></button>
                              <button onClick={() => {
                                  if (!window.confirm(`¿Seguro querés ELIMINAR "${item.nombre}" (${item.monto} ${item.moneda})?`)) return;
                                  const log = generarLog('Eliminó Billetera/Activo', `Eliminó "${item.nombre}" (${item.monto} ${item.moneda}).`, item);
                                  guardarEnNube({...db, activos: db.activos.filter(x => x.id !== item.id), actividad: [log, ...(db.actividad || [])].slice(0, 500)});
                              }} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-xs transition-colors"><i className="fa-solid fa-trash"></i></button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            {/* VISTA MOVIMIENTOS DE CAJA (HOMEBANKING UNIFICADO) */}
              {vista === 'movimientos' && (
                <MovimientosCaja
                  db={db}
                  billeteras={billeterasDisponibles}
                  esWalletSupervisadaARCA={esWalletSupervisadaARCA}
                  formatDinero={formatDinero}
                  convertirParaMostrar={convertirParaMostrar}
                  modoPrivado={modoPrivado}
                  abrirFormInicial={abrirIngresoExterno}
                  onConsumirAbrirForm={() => setAbrirIngresoExterno(false)}
                  onRegistrarIngresoExterno={registrarIngresoExterno}
                  onEliminarIngresoExterno={eliminarIngresoExterno}
                />
              )}
                
              {/* VISTA 2: GASTOS Y ANÁLISIS */}
              {vista === 'gastos' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  {/* BARRA DE FILTROS: MES + PERSONAL / TRABAJO */}
                  <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-lg">
                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                      <span className="text-[10px] font-black text-indigo-300 uppercase tracking-wider"><i className="fa-solid fa-calendar-days mr-1"></i>Mes:</span>
                      <select value={filtroMesGastos} onChange={e => setFiltroMesGastos(e.target.value)} className="flex-1 sm:flex-initial bg-slate-950 border border-indigo-500/50 rounded-xl px-3 py-1.5 text-white text-xs font-black focus:outline-none">
                        {mesesDisponiblesGastos.map(m => (
                          <option key={m} value={m}>{formatearNombreMes(m)}{m === mesActualKey ? ' (Actual)' : ''}</option>
                        ))}
                        <option value="todos">📅 Todos los meses (Histórico)</option>
                      </select>
                        <button type="button" onClick={() => exportarGastosCSV(gastosSueltosFiltrados, gastosFijosFiltrados.filter(esGastoFijoActivo), formatearNombreMes(filtroMesGastos), db.cotizacionDolar)} className="bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1.5" title="Exportar gastos filtrados a Excel (.csv)">
                        <i className="fa-solid fa-file-excel"></i> CSV
                      </button>
                    </div>

                    <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex gap-1 w-full sm:w-auto">
                      {[
                        { id: 'todos', label: 'Todos' },
                        { id: 'personal', label: '🏠 Personal' },
                        { id: 'trabajo', label: '🔧 Trabajo / Taller' }
                      ].map(amb => (
                        <button key={amb.id} type="button" onClick={() => setFiltroAmbitoGastos(amb.id)} className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[11px] font-black transition ${filtroAmbitoGastos === amb.id ? (amb.id === 'trabajo' ? 'bg-cyan-600 text-white shadow' : amb.id === 'personal' ? 'bg-purple-600 text-white shadow' : 'bg-indigo-600 text-white shadow') : 'text-slate-400 hover:text-white'}`}>
                          {amb.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4 TARJETAS RESUMEN DEL MES Y SEPARACIÓN PERSONAL vs TRABAJO */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-calendar-days mr-1.5"></i>Carga Fija Mensual</p>
                      <h2 className="text-lg sm:text-xl font-black text-amber-400 truncate">{formatDinero(convertirParaMostrar(resumenGastosVista.fijosUSD, 'USD'))}</h2>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-cart-shopping mr-1.5"></i>Sueltos ({filtroMesGastos === 'todos' ? 'Hist.' : formatearNombreMes(filtroMesGastos).split(' ')[0]})</p>
                      <h2 className="text-lg sm:text-xl font-black text-indigo-400 truncate">{formatDinero(convertirParaMostrar(resumenGastosVista.sueltosUSD, 'USD'))}</h2>
                    </div>
                    <div className="bg-slate-900 border border-purple-500/30 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-house-user mr-1.5"></i>Gastos Personales</p>
                      <h2 className="text-lg sm:text-xl font-black text-purple-300 truncate">{formatDinero(convertirParaMostrar(resumenGastosVista.personalUSD, 'USD'))}</h2>
                      <p className="text-[9px] text-slate-500 mt-0.5">Costo de vida</p>
                    </div>
                    <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 shadow-lg">
                      <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-screwdriver-wrench mr-1.5"></i>Gastos Trabajo / Taller</p>
                      <h2 className="text-lg sm:text-xl font-black text-cyan-300 truncate">{formatDinero(convertirParaMostrar(resumenGastosVista.trabajoUSD, 'USD'))}</h2>
                      <p className="text-[9px] text-slate-500 mt-0.5">Insumos y operación</p>
                    </div>
                  </div>

                  {/* GRÁFICO UNIFICADO DE DISTRIBUCIÓN */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
                      <div>
                        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                          <i className="fa-solid fa-chart-pie mr-2 text-indigo-400"></i>Distribución de Gastos — {formatearNombreMes(filtroMesGastos)}
                        </h3>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Total en vista: <strong className="text-white font-mono">{formatDinero(gastosPorCat.reduce((acc, c) => acc + c.montoGrafico, 0))}</strong> • Tocá una barra para ver el desglose
                        </p>
                      </div>
                      <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex gap-1 w-full sm:w-auto">
                        {[
                          { id: 'todos', label: 'Todos (Fijos + Sueltos)' },
                          { id: 'fijos', label: 'Solo Fijos' },
                          { id: 'sueltos', label: 'Solo Sueltos' }
                        ].map(tab => (
                          <button key={tab.id} type="button" onClick={() => setFiltroGraficoGastos(tab.id)} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${filtroGraficoGastos === tab.id ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-3">
                      {gastosPorCat.length === 0 ? <p className="text-xs text-slate-500 text-center py-3">No hay gastos registrados en este filtro.</p> : gastosPorCat.map((cat, i) => {
                          const abierto = categoriaGastoAbierta === cat.categoria;
                          const colorBarra = cat.tieneFijo && !cat.tieneSuelto
                            ? (cat.estadoFijo?.color === 'verde' ? 'bg-emerald-500' : cat.estadoFijo?.color === 'rojo' ? 'bg-rose-500' : 'bg-amber-500')
                            : COLORES_GRAFICO[i % COLORES_GRAFICO.length];
                          return (
                            <div key={cat.categoria} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5 transition hover:border-indigo-500/40">
                              <button type="button" onClick={() => setCategoriaGastoAbierta(abierto ? null : cat.categoria)} className="w-full text-left">
                                <div className="flex justify-between items-end mb-1.5 gap-2">
                                  <span className="font-bold text-white text-xs flex items-center gap-1.5 flex-wrap">
                                    <i className={`fa-solid ${abierto ? 'fa-chevron-down text-indigo-400' : 'fa-chevron-right text-slate-500'} text-[9px]`}></i>
                                    {cat.categoria}
                                    {cat.ambitosList?.includes('trabajo') && <span className="bg-cyan-950 text-cyan-300 border border-cyan-600/40 px-1.5 py-0.2 rounded text-[9px] font-black uppercase">Trabajo</span>}
                                    {cat.ambitosList?.includes('personal') && <span className="bg-purple-950 text-purple-300 border border-purple-600/40 px-1.5 py-0.2 rounded text-[9px] font-black uppercase">Personal</span>}
                                    {cat.tieneFijo && (
                                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase border ${cat.estadoFijo?.color === 'verde' ? 'bg-emerald-950 text-emerald-400 border-emerald-600/50' : cat.estadoFijo?.color === 'rojo' ? 'bg-rose-950 text-rose-400 border-rose-600/50' : 'bg-amber-950 text-amber-400 border-amber-600/50'}`}>
                                        Fijo • {cat.estadoFijo?.color === 'verde' ? 'Pagado' : cat.estadoFijo?.color === 'rojo' ? 'Vencido/Hoy' : 'Pendiente'}
                                      </span>
                                    )}
                                    <span className="text-[10px] font-mono text-slate-500 font-normal">({cat.items.length})</span>
                                  </span>
                                  <div className="text-right shrink-0">
                                    <span className="font-mono text-xs text-slate-300 mr-2">{formatDinero(cat.montoGrafico)}</span>
                                    {!modoPrivado && <span className="font-black text-white bg-slate-800 px-1.5 py-0.5 rounded text-[10px]">{cat.porcentaje.toFixed(1)}%</span>}
                                  </div>
                                </div>
                                <div className="w-full bg-slate-950 rounded-full h-2 border border-slate-800 overflow-hidden"><div className={`h-full rounded-full ${colorBarra}`} style={{width: modoPrivado ? '0%' : `${cat.porcentaje}%`}}></div></div>
                              </button>

                              {abierto && (
                                <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1.5 max-h-52 overflow-y-auto pr-1 fade-in">
                                  {cat.items.map(gItem => (
                                    <div key={gItem.id} className="bg-slate-900 border border-slate-800/80 rounded-lg px-2.5 py-1.5 flex justify-between items-center gap-2 text-xs">
                                      <div className="min-w-0">
                                        <p className={`font-bold truncate ${gItem.esFijo ? (gItem.estadoFijo?.color === 'verde' ? 'text-emerald-400' : gItem.estadoFijo?.color === 'rojo' ? 'text-rose-400' : 'text-amber-400') : 'text-slate-200'}`}>
                                          {gItem.detalle ? gItem.detalle : <span className="text-slate-500 italic font-normal">Sin detalle específico</span>}
                                        </p>
                                        <p className="text-[10px] text-slate-500">{gItem.fecha} • {gItem.pagadoCon} • {gItem.ambito === 'trabajo' ? '🔧 Trabajo' : '🏠 Personal'}</p>
                                      </div>
                                      <span className={`font-mono font-black shrink-0 ${gItem.esFijo ? 'text-amber-400' : 'text-indigo-400'}`}>-{formatDinero(convertirParaMostrar(gItem.monto, gItem.moneda))}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Fijos */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                      <div className="border-b border-slate-800 pb-2.5"><h3 className="text-sm font-bold text-white"><i className="fa-solid fa-calendar-check text-amber-400 mr-2"></i>Gastos Fijos y Cuotas</h3></div>
                      <form onSubmit={agregarGastoFijo} className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => setNuevoGastoFijo({...nuevoGastoFijo, ambito: 'personal'})} className={`py-1 rounded-lg text-[11px] font-black border transition ${(nuevoGastoFijo.ambito || 'personal') === 'personal' ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🏠 Personal</button>
                          <button type="button" onClick={() => setNuevoGastoFijo({...nuevoGastoFijo, ambito: 'trabajo'})} className={`py-1 rounded-lg text-[11px] font-black border transition ${nuevoGastoFijo.ambito === 'trabajo' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🔧 Trabajo / Taller</button>
                        </div>
                        <div className="flex gap-2">
                          <input type="text" required placeholder="Concepto (Ej: Gimnasio / Alquiler)" value={nuevoGastoFijo.concepto} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, concepto: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
                          <select value={nuevoGastoFijo.tipo} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, tipo: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white text-xs font-bold"><option value="fijo">Fijo</option><option value="cuotas">Cuotas</option></select>
                        </div>
                        <div className="flex gap-2">
                          <div className="flex-1 flex border border-slate-700 rounded-xl overflow-hidden bg-slate-900">
                            <input type="number" step="any" required placeholder="Monto" value={nuevoGastoFijo.monto} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, monto: e.target.value})} className="w-full min-w-0 px-3 py-2 bg-transparent text-white font-mono text-xs" />
                            <select value={nuevoGastoFijo.moneda} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, moneda: e.target.value})} className="bg-slate-800 px-2 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                          </div>
                          {nuevoGastoFijo.tipo === 'cuotas' ? (
                            <input type="number" required placeholder="Cuotas" value={nuevoGastoFijo.cuotasTotales} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, cuotasTotales: e.target.value})} className="w-16 bg-slate-900 border border-amber-500 rounded-xl px-2 py-2 text-white text-xs font-mono text-center" />
                          ) : (
                            <input type="number" required min="1" max="31" placeholder="Día" value={nuevoGastoFijo.diaVencimiento} onChange={e => setNuevoGastoFijo({...nuevoGastoFijo, diaVencimiento: e.target.value})} className="w-16 bg-slate-900 border border-amber-500 rounded-xl px-2 py-2 text-white font-mono text-center text-xs" />
                          )}
                          <button type="submit" className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-3.5 py-2 rounded-xl transition text-xs"><i className="fa-solid fa-plus"></i></button>
                        </div>
                      </form>
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {gastosFijosFiltrados.length === 0 ? <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">Sin gastos fijos en este filtro.</p> : gastosFijosFiltrados.map(item => {
                          const est = obtenerEstadoGastoFijo(item);
                          const cardClase = est.color === 'verde'
                            ? 'bg-emerald-950/25 border-emerald-500/60'
                            : est.color === 'rojo'
                              ? 'bg-rose-950/30 border-rose-500/80'
                              : est.color === 'amarillo'
                                ? 'bg-amber-950/25 border-amber-400/70'
                                : 'bg-slate-950 border-slate-800';
                          const badgeClase = est.color === 'verde'
                            ? 'bg-emerald-950 border border-emerald-500/50 text-emerald-300'
                            : est.color === 'rojo'
                              ? 'bg-rose-950 border border-rose-500/70 text-rose-300 animate-pulse'
                              : est.color === 'amarillo'
                                ? 'bg-amber-950 border border-amber-400/60 text-amber-300'
                                : 'bg-slate-800 text-slate-300';
                          const botonPagarClase = est.color === 'rojo'
                            ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 shadow-md'
                            : est.color === 'amarillo'
                              ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-400'
                              : 'bg-emerald-950 hover:bg-emerald-900 text-emerald-400 border-emerald-800/80';

                          return (
                            <div key={item.id} className={`border rounded-xl p-3 flex flex-col gap-2 transition ${cardClase}`}>
                              <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="font-bold text-white text-xs sm:text-sm truncate">{item.concepto}</p>
                                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase border ${item.ambito === 'trabajo' ? 'bg-cyan-950 text-cyan-300 border-cyan-600/40' : 'bg-purple-950 text-purple-300 border-purple-600/40'}`}>
                                      {item.ambito === 'trabajo' ? '🔧 Trabajo' : '🏠 Personal'}
                                    </span>
                                    {item.tipo === 'cuotas' && (
                                      <span className="bg-amber-950 text-amber-400 px-1.5 py-0.5 rounded text-[10px] font-bold">Cuota {item.cuotasPagadas}/{item.cuotasTotales}</span>
                                    )}
                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${badgeClase}`}>
                                      {est.color === 'verde' && <i className="fa-solid fa-circle-check mr-1"></i>}
                                      {est.color === 'amarillo' && <i className="fa-solid fa-clock mr-1"></i>}
                                      {est.color === 'rojo' && <i className="fa-solid fa-triangle-exclamation mr-1"></i>}
                                      {est.texto}
                                    </span>
                                  </div>
                                  {!modoPrivado && (
                                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                      Base: {item.monto} {item.moneda} • Día {item.diaVencimiento || 1}
                                      {item.ultimoPagoWallet && est.color === 'verde' ? ` • Vía ${item.ultimoPagoWallet}` : ''}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`font-mono font-black text-sm ${est.color === 'verde' ? 'text-emerald-400' : est.color === 'rojo' ? 'text-rose-400' : 'text-amber-400'}`}>
                                    -{formatDinero(convertirParaMostrar(item.monto, item.moneda))}
                                  </span>
                                  <button onClick={() => setEditandoFijo({...item, ambito: item.ambito || 'personal', diaVencimiento: item.diaVencimiento || '1'})} className="bg-slate-800 text-slate-400 hover:text-white w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-pen"></i></button>
                                  <button onClick={() => {
                                      if (!window.confirm(`¿Seguro querés ELIMINAR el gasto fijo "${item.concepto}"?`)) return;
                                      const log = generarLog('Eliminó Gasto Fijo', `Eliminó "${item.concepto}" del sistema.`, item);
                                      guardarEnNube({...db, gastosFijos: db.gastosFijos.filter(x => x.id !== item.id), actividad: [log, ...(db.actividad || [])].slice(0, 500)});
                                  }} className="bg-rose-950 text-rose-400 hover:bg-rose-900 w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-trash"></i></button>
                                </div>
                              </div>

                              {pagoActivo.idGasto === item.id ? (
                                <div className="bg-slate-900 p-2.5 rounded-lg border border-amber-500/50 flex flex-col gap-2 fade-in">
                                  <select value={pagoActivo.walletId} onChange={e => setPagoActivo({...pagoActivo, walletId: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                                    <option value="">¿De qué billetera pagás?</option>
                                    {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                                  </select>
                                  <div className="flex gap-2">
                                    <button onClick={() => procesarPagoFijo(item)} className="flex-1 bg-emerald-600 text-white font-bold px-2 py-1.5 rounded-lg text-xs">Confirmar Pago</button>
                                    <button onClick={() => setPagoActivo({idGasto: null, walletId: ''})} className="bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-xs">Cancelar</button>
                                  </div>
                                </div>
                              ) : est.color === 'verde' ? (
                                <div className="flex justify-between items-center bg-emerald-950/50 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 text-[11px]">
                                  <span className="text-emerald-300 font-bold">
                                    <i className="fa-solid fa-check-double mr-1.5"></i>
                                    {est.codigo === 'completado' ? 'Todas las cuotas pagas' : `Pagado este mes (${item.ultimoPago})`}
                                  </span>
                                  {est.codigo !== 'completado' && (
                                    <button onClick={() => setPagoActivo({ idGasto: item.id, walletId: '' })} className="text-[10px] text-slate-400 hover:text-white underline font-bold">Pagar otro</button>
                                  )}
                                </div>
                              ) : (
                                (!item.cuotasTotales || item.cuotasPagadas < item.cuotasTotales) && (
                                  <button onClick={() => setPagoActivo({ idGasto: item.id, walletId: '' })} className={`w-full border py-1.5 rounded-lg text-[11px] font-bold transition ${botonPagarClase}`}>
                                    {est.color === 'rojo' ? `Pagar ahora (${est.texto})` : est.color === 'amarillo' ? `Pagar (${est.texto})` : 'Pagar'}
                                  </button>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sueltos */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                      <div className="border-b border-slate-800 pb-2.5 flex justify-between items-center">
                        <h3 className="text-sm font-bold text-white"><i className="fa-solid fa-cart-shopping text-indigo-400 mr-2"></i>Gastos Sueltos ({gastosSueltosFiltrados.length})</h3>
                        {opcionesConcepto.length > 0 && <button onClick={limpiarHistoriaConceptos} title="Limpiar categorías" className="text-slate-500 hover:text-indigo-400 bg-slate-950 px-2 py-1 rounded border border-slate-800 text-[10px]"><i className="fa-solid fa-eraser"></i></button>}
                      </div>
                      <form onSubmit={agregarGastoPuntual} className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => setNuevoGastoPuntual({...nuevoGastoPuntual, ambito: 'personal'})} className={`py-1 rounded-lg text-[11px] font-black border transition ${(nuevoGastoPuntual.ambito || 'personal') === 'personal' ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🏠 Personal</button>
                          <button type="button" onClick={() => setNuevoGastoPuntual({...nuevoGastoPuntual, ambito: 'trabajo'})} className={`py-1 rounded-lg text-[11px] font-black border transition ${nuevoGastoPuntual.ambito === 'trabajo' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🔧 Trabajo / Taller</button>
                        </div>
                        <div className="flex gap-2">
                          {!mostrarInputConceptoLibre ? (
                            <select value={nuevoGastoPuntual.concepto} onChange={e => {
                                if (e.target.value === 'OTRO') { setMostrarInputConceptoLibre(true); setNuevoGastoPuntual({...nuevoGastoPuntual, concepto: ''}); }
                                else setNuevoGastoPuntual({...nuevoGastoPuntual, concepto: e.target.value});
                            }} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs">
                              <option value="">-- Elegir categoría (Ej: Kinesiología / Insumos) --</option>
                              {opcionesConcepto.map(op => <option key={op} value={op}>{op}</option>)}
                              <option value="OTRO" className="font-bold text-indigo-400">➕ Crear nueva categoría...</option>
                            </select>
                          ) : (
                            <div className="w-full flex gap-2 fade-in">
                              <input type="text" required autoFocus placeholder="Nombre de la categoría..." value={nuevoGastoPuntual.concepto} onChange={e => setNuevoGastoPuntual({...nuevoGastoPuntual, concepto: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-indigo-500 rounded-xl px-3 py-2 text-white text-xs" />
                              <button type="button" onClick={() => {setMostrarInputConceptoLibre(false); setNuevoGastoPuntual({...nuevoGastoPuntual, concepto: ''});}} className="bg-slate-800 text-white px-3 py-2 rounded-xl text-xs"><i className="fa-solid fa-xmark"></i></button>
                            </div>
                          )}
                        </div>
                        <input type="text" placeholder="Detalle / Subconcepto (Opcional — Ej: Bonos, Alcohol isopropílico...)" value={nuevoGastoPuntual.detalle || ''} onChange={e => setNuevoGastoPuntual({...nuevoGastoPuntual, detalle: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500" />
                        <div className="flex gap-2">
                          <div className="flex-1 flex border border-slate-700 rounded-xl overflow-hidden bg-slate-900">
                            <input type="number" step="any" required placeholder="Monto" value={nuevoGastoPuntual.monto} onChange={e => setNuevoGastoPuntual({...nuevoGastoPuntual, monto: e.target.value})} className="w-full min-w-0 px-3 py-2 bg-transparent text-white font-mono text-xs" />
                            <select value={nuevoGastoPuntual.moneda} onChange={e => setNuevoGastoPuntual({...nuevoGastoPuntual, moneda: e.target.value})} className="bg-slate-800 px-2 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                          </div>
                          <select required value={nuevoGastoPuntual.walletId} onChange={e => setNuevoGastoPuntual({...nuevoGastoPuntual, walletId: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs font-bold">
                            <option value="">¿Billetera?</option>
                            {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>💳 {a.nombre}</option>)}
                          </select>
                          <button type="submit" className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3.5 py-2 rounded-xl transition text-xs"><i className="fa-solid fa-plus"></i></button>
                        </div>
                      </form>
                      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                        {gastosSueltosFiltrados.length === 0 ? <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">Sin gastos sueltos en este mes/filtro.</p> : gastosSueltosFiltrados.map(item => (
                          <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-bold text-white text-xs sm:text-sm truncate">{item.concepto}</p>
                                <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase border ${item.ambito === 'trabajo' ? 'bg-cyan-950 text-cyan-300 border-cyan-600/40' : 'bg-purple-950 text-purple-300 border-purple-600/40'}`}>
                                  {item.ambito === 'trabajo' ? '🔧 Trabajo' : '🏠 Personal'}
                                </span>
                                {item.detalle && <span className="bg-indigo-950/70 border border-indigo-500/30 text-indigo-300 px-1.5 py-0.2 rounded text-[10px] font-medium truncate max-w-[160px]">{item.detalle}</span>}
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5">{item.fecha} • {item.pagadoCon} {!modoPrivado && `(${item.monto} ${item.moneda})`}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono font-black text-indigo-400 text-sm mr-1">-{formatDinero(convertirParaMostrar(item.monto, item.moneda))}</span>
                              <button onClick={() => setEditandoGastoPuntual({...item, ambito: item.ambito || 'personal', detalle: item.detalle || ''})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-pen"></i></button>
                              <button onClick={() => eliminarGastoPuntual(item)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-trash"></i></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA 3: VENTAS Y COMISIONES (CON SELECTOR DE MES) */}
              {vista === 'ventas' && (() => {
                const setMesV = new Set([mesActualKey]);
                (db.ventas || []).forEach(v => setMesV.add(obtenerMesKeyVenta(v)));
                const mesesDisponiblesVentas = Array.from(setMesV).sort((a, b) => b.localeCompare(a));

                const mesBonusKey = filtroMesVentas === 'todos' ? mesActualKey : filtroMesVentas;
                const nombreMesBonus = formatearNombreMes(mesBonusKey);
                let eqMesSel = 0; let cargMesSel = 0; let comiMesSelUSD = 0;

                (db.ventas || []).forEach(v => {
                  if (obtenerMesKeyVenta(v) !== mesBonusKey) return;
                  const cantV = contarEquiposVenta(v);
                  const cargV = obtenerCantCargadoresVenta(v);
                  eqMesSel += cantV;
                  cargMesSel += cargV;
                  comiMesSelUSD += aUSDBase(v.totalComision, v.moneda, db.cotizacionDolar) + (cargV * 5);
                });

                const bonusMesSelARS = calcularBonusMesARS(eqMesSel);
                const bonusMesSelYaAcreditadoARS = parseFloat((db.bonosVentasAcreditados || {})[mesBonusKey]) || 0;
                const totalMesSelConBonusUSD = comiMesSelUSD + (bonusMesSelARS / db.cotizacionDolar);

                return (
                <div className="max-w-4xl mx-auto space-y-5 fade-in">
                  {/* BARRA DE SELECTOR DE MES */}
                  <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 shadow-lg">
                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                      <span className="text-[10px] font-black text-emerald-300 uppercase tracking-wider"><i className="fa-solid fa-calendar-days mr-1"></i>Período Ventas:</span>
                      <select value={filtroMesVentas} onChange={e => setFiltroMesVentas(e.target.value)} className="flex-1 sm:flex-initial bg-slate-950 border border-emerald-500/50 rounded-xl px-3 py-1.5 text-white text-xs font-black focus:outline-none">
                        {mesesDisponiblesVentas.map(m => (
                          <option key={m} value={m}>{formatearNombreMes(m)}{m === mesActualKey ? ' (Actual)' : ''}</option>
                        ))}
                        <option value="todos">📅 Todos los meses (Histórico)</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <p className="text-[11px] text-slate-400">
                        Viendo: <strong className="text-white">{filtroMesVentas === 'todos' ? 'Histórico completo' : nombreMesBonus}</strong> • <span className="text-emerald-400 font-mono font-bold">{eqMesSel} eq.</span>{cargMesSel > 0 ? <span className="text-amber-300 font-mono font-bold"> • {cargMesSel} carg.</span> : ''}
                      </p>
                      <button type="button" onClick={() => exportarVentasCSV((db.ventas || []).filter(v => filtroMesVentas === 'todos' || obtenerMesKeyVenta(v) === filtroMesVentas), formatearNombreMes(filtroMesVentas), db.cotizacionDolar)} className="bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 px-2.5 py-1 rounded-xl text-[11px] font-bold transition flex items-center gap-1.5" title="Exportar ventas del período a Excel (.csv)">
                        <i className="fa-solid fa-file-excel"></i> CSV
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-gradient-to-br from-emerald-900/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-calendar-week mr-1"></i>Semana Actual</p>
                      <h2 className="text-base sm:text-2xl font-black text-white truncate">{formatDinero(convertirParaMostrar(tVtasSemUSD, 'USD'))}</h2>
                    </div>
                    <div className="bg-gradient-to-br from-emerald-900/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1 truncate"><i className="fa-solid fa-calendar-days mr-1"></i>{mesBonusKey === mesActualKey ? 'Este Mes' : nombreMesBonus}</p>
                      <h2 className="text-base sm:text-2xl font-black text-white truncate">{formatDinero(convertirParaMostrar(totalMesSelConBonusUSD, 'USD'))}</h2>
                      <p className="text-slate-400 text-[9px] font-mono mt-0.5">{eqMesSel} eq.{bonusMesSelARS > 0 ? ` • +$${(bonusMesSelARS/1000).toFixed(0)}k bonus` : ''}</p>
                    </div>
                    <div className="bg-gradient-to-br from-emerald-900/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-sack-dollar mr-1"></i>Histórico</p>
                      <h2 className="text-base sm:text-2xl font-black text-white truncate">{formatDinero(convertirParaMostrar(tVtasHistUSD, 'USD'))}</h2>
                      <p className="text-slate-400 text-[9px] font-mono mt-0.5">({tEqVend} eq.{tCargVend > 0 ? ` • ${tCargVend} carg.` : ''})</p>
                    </div>
                  </div>

                  {/* TRACKER DE BONUS MENSUAL (CONECTADO AL MES SELECCIONADO) */}
                  <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 space-y-3 shadow-lg">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                      <div>
                        <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                          <i className="fa-solid fa-trophy text-amber-400"></i> Bonus Mensual — {nombreMesBonus}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Total en {nombreMesBonus}: <strong className="text-white font-mono">{eqMesSel}</strong> ventas •{' '}
                          {eqMesSel < 30
                            ? <>Faltan <strong className="text-amber-400">{30 - eqMesSel}</strong> para desbloquear <strong>$100.000 ARS</strong></>
                            : eqMesSel < 60
                              ? <>Faltan <strong className="text-amber-400">{60 - eqMesSel}</strong> para llegar a <strong>$200.000 ARS</strong> (+$100k extra)</>
                              : eqMesSel < 90
                                ? <>Faltan <strong className="text-amber-400">{90 - eqMesSel}</strong> para el tope de <strong>$300.000 ARS</strong> (+$100k extra)</>
                                : <strong className="text-emerald-400">¡Meta máxima alcanzada ($300.000 ARS)!</strong>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-3 py-1 rounded-xl text-xs font-mono font-black border ${bonusMesSelARS > 0 ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-400' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                          Bonus: $ {bonusMesSelARS.toLocaleString('es-AR')} ARS
                        </span>
                        {bonusMesSelARS > bonusMesSelYaAcreditadoARS && (
                          <button type="button" onClick={() => acreditarBonusManualMesActual(mesBonusKey)} className="bg-amber-600 hover:bg-amber-500 text-white font-black px-3 py-1.5 rounded-xl text-xs transition shadow-md animate-pulse">
                            <i className="fa-solid fa-gift mr-1.5"></i>Acreditar +${(bonusMesSelARS - bonusMesSelYaAcreditadoARS).toLocaleString('es-AR')} a "Por Cobrar"
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="w-full bg-slate-950 rounded-full h-3.5 border border-slate-800 overflow-hidden p-0.5">
                        <div className="h-full rounded-full bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-400 transition-all duration-500" style={{width: `${Math.min(100, (eqMesSel / 90) * 100)}%`}}></div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center pt-0.5">
                        {[
                          { meta: 30, monto: '$100.000', sub: '1er Escalón' },
                          { meta: 60, monto: '$200.000', sub: '+$100k extra' },
                          { meta: 90, monto: '$300.000', sub: '+$100k extra' }
                        ].map(h => {
                          const cumplido = eqMesSel >= h.meta;
                          return (
                            <div key={h.meta} className={`rounded-xl p-2 border text-[10px] transition ${cumplido ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'}`}>
                              <p className="font-black text-xs">{cumplido ? '✅' : '🎯'} {h.meta} Ventas</p>
                              <p className={`font-mono font-bold ${cumplido ? 'text-white' : 'text-slate-400'}`}>{h.monto} ARS</p>
                              <p className="text-[9px] opacity-80">{h.sub}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <BonosPuntuales
                    bonos={(db.ventas || []).filter(v => v.esBonoPuntual && (filtroMesVentas === 'todos' || obtenerMesKeyVenta(v) === filtroMesVentas))}
                    nombrePeriodo={filtroMesVentas === 'todos' ? 'Histórico completo' : nombreMesBonus}
                    billeteras={billeterasDisponibles}
                    cotizacionDolar={db.cotizacionDolar}
                    formatDinero={formatDinero}
                    convertirParaMostrar={convertirParaMostrar}
                    onRegistrarBono={registrarBonoPuntual}
                    onEditarBono={editarBonoPuntual}
                    onEliminarBono={eliminarBonoPuntual}
                  />
                    
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5 flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">Registrar Venta de Equipo</h3>
                        <p className="text-[11px] text-slate-400">Cargá los datos del equipo vendido y si incluiste cargador (+U$D 5 fijos).</p>
                      </div>
                      <button type="button" onClick={() => setMostrarCargadorSuelto(!mostrarCargadorSuelto)} className={`px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${mostrarCargadorSuelto ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-950 text-amber-300 border-amber-500/50 hover:bg-slate-800'}`}>
                        <i className={`fa-solid ${mostrarCargadorSuelto ? 'fa-chevron-up' : 'fa-plug-circle-bolt'}`}></i>
                        {mostrarCargadorSuelto ? 'Ocultar' : '⚡ Cargador Suelto (+U$D 5)'}
                      </button>
                    </div>

                    {mostrarCargadorSuelto && (
                      <form onSubmit={registrarCargadorSuelto} className="bg-amber-950/25 border-2 border-amber-500/50 rounded-xl p-3.5 space-y-3 fade-in">
                        <div>
                          <h4 className="text-xs font-black text-amber-300 uppercase"><i className="fa-solid fa-plug-circle-bolt mr-1.5"></i>Registrar Venta de Cargador Suelto (Sin equipo)</h4>
                          <p className="text-[11px] text-slate-400">Suma <strong className="text-amber-300">U$D 5,00 USD</strong> por unidad directo a Cuentas a Cobrar (no modifica el contador mensual de iPhones).</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-3">
                            <label className="text-[10px] font-bold text-amber-300 uppercase block mb-1">Cantidad</label>
                            <input type="number" min="1" required value={nuevoCargadorSuelto.cantidad} onChange={e => setNuevoCargadorSuelto({...nuevoCargadorSuelto, cantidad: e.target.value})} className="w-full bg-slate-950 border border-amber-500/50 rounded-xl px-3 py-2 text-amber-300 font-mono font-black text-center text-xs" />
                          </div>
                          <div className="sm:col-span-6">
                            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Detalle / Tipo (Opcional)</label>
                            <input type="text" placeholder="Ej: Cargador 20W USB-C / Cable" value={nuevoCargadorSuelto.nota} onChange={e => setNuevoCargadorSuelto({...nuevoCargadorSuelto, nota: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
                          </div>
                          <button type="submit" className="sm:col-span-3 bg-amber-600 hover:bg-amber-500 text-white font-black py-2 px-3 rounded-xl text-xs transition h-[36px] shadow">
                            Sumar +U$D {(parseInt(nuevoCargadorSuelto.cantidad) || 0) * 5}
                          </button>
                        </div>
                      </form>
                    )}

                    <form onSubmit={registrarVenta} className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-5">
                          <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Modelo del Equipo *</label>
                          <input type="text" required placeholder="Ej: iPhone 15 Pro" value={nuevaVenta.modelo} onChange={e => setNuevaVenta({...nuevaVenta, modelo: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-emerald-500" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Capacidad</label>
                          <select value={nuevaVenta.almacenamiento} onChange={e => setNuevaVenta({...nuevaVenta, almacenamiento: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs font-bold focus:outline-none focus:border-emerald-500">
                            <option value="64GB">64GB</option>
                            <option value="128GB">128GB</option>
                            <option value="256GB">256GB</option>
                            <option value="512GB">512GB</option>
                            <option value="1TB">1TB</option>
                            <option value="2TB">2TB</option>
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Color</label>
                          <input type="text" required placeholder="Ej: Titanio Natural" value={nuevaVenta.color} onChange={e => setNuevaVenta({...nuevaVenta, color: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-emerald-500" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Batería</label>
                          <input type="text" required placeholder="100% / Sellado" value={nuevaVenta.bateria} onChange={e => setNuevaVenta({...nuevaVenta, bateria: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-xs text-center focus:outline-none focus:border-emerald-500" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-4">
                          <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">IMEI (15 números) *</label>
                          <input type="text" maxLength="15" required placeholder="15 dígitos" value={nuevaVenta.imei} onChange={e => setNuevaVenta({...nuevaVenta, imei: e.target.value.replace(/\D/g, '')})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-emerald-500" />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="text-[10px] text-cyan-400 font-bold uppercase block mb-1">Precio de Venta al Cliente</label>
                          <div className="flex">
                            <input type="number" step="any" required placeholder="Ej: 750" value={nuevaVenta.precioVenta} onChange={e => setNuevaVenta({...nuevaVenta, precioVenta: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-cyan-500" />
                            <select value={nuevaVenta.precioVentaMoneda} onChange={e => setNuevaVenta({...nuevaVenta, precioVentaMoneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <label className="text-[10px] text-emerald-400 font-bold uppercase block mb-1">Tu Comisión por el Equipo</label>
                          <div className="flex">
                            <input type="number" step="any" required value={nuevaVenta.comisionPorUnidad} onChange={e => setNuevaVenta({...nuevaVenta, comisionPorUnidad: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-emerald-500/40 rounded-l-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-emerald-500" />
                            <select value={nuevaVenta.moneda} onChange={e => setNuevaVenta({...nuevaVenta, moneda: e.target.value})} className="bg-slate-900 border border-emerald-500/40 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                          </div>
                        </div>
                      </div>

                      {/* PREGUNTA DE VENTA DE CARGADOR (+5 USD FIJOS) */}
                      <div className={`rounded-xl p-3 border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 transition ${nuevaVenta.vendioCargador ? 'bg-amber-950/30 border-amber-500/60' : 'bg-slate-900 border-slate-800'}`}>
                        <div>
                          <p className="text-xs font-black text-white flex items-center gap-1.5">
                            <i className="fa-solid fa-plug-circle-bolt text-amber-400"></i>¿Vendiste cargador con este equipo?
                          </p>
                          <p className="text-[10px] text-slate-400">Suma comisión extra fija de <strong className="text-amber-400">U$D 5,00 USD</strong> en Cuentas a Cobrar.</p>
                        </div>
                        <div className="flex gap-2 w-full sm:w-auto">
                          <button type="button" onClick={() => setNuevaVenta({...nuevaVenta, vendioCargador: false})} className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${!nuevaVenta.vendioCargador ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}`}>
                            No
                          </button>
                          <button type="button" onClick={() => setNuevaVenta({...nuevaVenta, vendioCargador: true})} className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-black border transition ${nuevaVenta.vendioCargador ? 'bg-amber-600 text-white border-amber-400 shadow-md' : 'bg-slate-950 text-amber-400 border-amber-500/40 hover:bg-slate-800'}`}>
                            ⚡ Sí, con cargador (+U$D 5)
                          </button>
                        </div>
                      </div>

                      <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 px-4 rounded-xl transition text-xs shadow-md">
                        Registrar Venta y Sumar a "Por Cobrar" {nuevaVenta.vendioCargador ? '(Equipo + U$D 5 Cargador)' : ''}
                      </button>
                    </form>

                    {/* HISTÓRICO AGRUPADO POR DÍA FILTRADO POR MES */}
                    <div className="space-y-2.5 pt-2">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Registro por Día — {formatearNombreMes(filtroMesVentas)}</h4>
                        <input type="text" placeholder="Buscar por modelo, IMEI, color, fecha..." value={filtroVentas} onChange={e => setFiltroVentas(e.target.value)} className="w-full sm:w-64 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-emerald-500" />
                      </div>
                      {(() => {
                        const q = filtroVentas.toLowerCase().trim();
                        const ventasVisibles = (db.ventas || []).filter(v => {
                          if (filtroMesVentas !== 'todos' && obtenerMesKeyVenta(v) !== filtroMesVentas) return false;
                          return !q || (v.modelo || '').toLowerCase().includes(q) || (v.imei || '').includes(q) || (v.color || '').toLowerCase().includes(q) || (v.fecha || '').includes(q) || (v.notaCargador || '').toLowerCase().includes(q) || (v.motivoBono || '').toLowerCase().includes(q) || (q.includes('bono') && v.esBonoPuntual) || (q.includes('carg') && obtenerCantCargadoresVenta(v) > 0);
                        });
                        if (ventasVisibles.length === 0) return <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">Sin registros en {formatearNombreMes(filtroMesVentas)}.</p>;

                        const mapaDias = {};
                        ventasVisibles.forEach(v => {
                          const fKey = (v.fecha || new Date(v.fechaTimestamp || v.id).toLocaleDateString('es-AR')).trim();
                          const tsRef = v.fechaTimestamp || v.id || 0;
                          const cantV = contarEquiposVenta(v);
                          const cargV = obtenerCantCargadoresVenta(v);
                          const comiTotalUSD = aUSDBase(v.totalComision, v.moneda, db.cotizacionDolar) + (cargV * 5);

                          if (!mapaDias[fKey]) {
                            mapaDias[fKey] = { fecha: fKey, tsOrden: tsRef, totalEquipos: 0, totalCargadores: 0, totalComisionUSD: 0, items: [] };
                          }
                          mapaDias[fKey].totalEquipos += cantV;
                          mapaDias[fKey].totalCargadores += cargV;
                          mapaDias[fKey].totalComisionUSD += comiTotalUSD;
                          if (tsRef > mapaDias[fKey].tsOrden) mapaDias[fKey].tsOrden = tsRef;
                          mapaDias[fKey].items.push(v);
                        });

                        const diasOrdenados = Object.values(mapaDias).sort((a, b) => b.tsOrden - a.tsOrden);

                        return diasOrdenados.map(dia => {
                          const abierto = q.length > 0 || desgloseVentaFecha === dia.fecha;
                          return (
                            <div key={dia.fecha} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3 hover:border-slate-700 transition">
                              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-black text-white text-sm sm:text-base">{dia.fecha}</p>
                                    {dia.totalEquipos > 0 && (
                                      <span className="bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-black">
                                        {dia.totalEquipos} {dia.totalEquipos === 1 ? 'equipo' : 'equipos'}
                                      </span>
                                    )}
                                    {dia.totalCargadores > 0 && (
                                      <span className="bg-amber-950/80 border border-amber-500/50 text-amber-300 px-2 py-0.5 rounded text-[10px] font-black">
                                        <i className="fa-solid fa-bolt mr-1"></i>{dia.totalCargadores} {dia.totalCargadores === 1 ? 'cargador' : 'cargadores'} (+U$D {dia.totalCargadores * 5})
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {dia.items.length === 1 && !dia.items[0].modelo && !dia.items[0].esCargadorSuelto ? 'Registro grupal (podés editarlo para sumar cargadores)' : `${dia.items.length} ${dia.items.length === 1 ? 'operación registrada' : 'operaciones registradas'} este día`}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto border-t sm:border-t-0 border-slate-800/60 pt-2 sm:pt-0 shrink-0">
                                  <button type="button" onClick={() => setDesgloseVentaFecha(desgloseVentaFecha === dia.fecha ? null : dia.fecha)} className="bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-emerald-500/30 px-2.5 py-1.5 rounded-lg text-xs font-bold transition">
                                    <i className={`fa-solid ${abierto ? 'fa-chevron-up' : 'fa-list-ul'} mr-1.5`}></i>
                                    {abierto ? 'Ocultar desglose' : `Ver desglose (${dia.items.length})`}
                                  </button>
                                  <div className="text-right">
                                    <p className="text-[9px] text-slate-500 font-bold uppercase">Total del día</p>
                                    <span className="font-mono font-black text-emerald-400 text-base sm:text-lg">+{formatDinero(convertirParaMostrar(dia.totalComisionUSD, 'USD'))}</span>
                                  </div>
                                </div>
                              </div>

                              {abierto && (
                                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-2 fade-in">
                                  {dia.items.map(item => {
                                    const cantCarg = obtenerCantCargadoresVenta(item);
                                    const comiItemUSD = aUSDBase(item.totalComision, item.moneda, db.cotizacionDolar) + (cantCarg * 5);
                                    return (
                                      <div key={item.id} className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 text-xs">
                                        <div className="min-w-0 flex-1">
                                          {item.modelo ? (
                                            <>
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                <p className="font-black text-white text-xs sm:text-sm">{item.modelo} {item.almacenamiento}</p>
                                                {item.color && <span className="bg-slate-900 border border-slate-700 text-slate-300 px-1.5 py-0.2 rounded text-[10px] font-bold">{item.color}</span>}
                                                {item.bateria && <span className="bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 px-1.5 py-0.2 rounded text-[10px] font-mono font-bold"><i className="fa-solid fa-battery-full mr-1"></i>{item.bateria}</span>}
                                                {cantCarg > 0 && <span className="bg-amber-950 border border-amber-500/50 text-amber-300 px-1.5 py-0.2 rounded text-[10px] font-black"><i className="fa-solid fa-bolt mr-1"></i>+{cantCarg} Carg. (U$D {cantCarg * 5})</span>}
                                              </div>
                                              <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-1 flex-wrap">
                                                {item.imei && <span>IMEI: <strong className="text-slate-300">{item.imei}</strong></span>}
                                                {item.precioVenta > 0 && <span>• Venta: <strong className="text-cyan-400">{item.precioVentaMoneda === 'USD' ? `U$D ${parseFloat(item.precioVenta).toLocaleString('es-AR')}` : `$ ${Math.round(parseFloat(item.precioVenta)).toLocaleString('es-AR')} ARS`}</strong></span>}
                                              </div>
                                            </>
                                          ) : (
                                            <div className="flex items-center gap-2 flex-wrap">
                                              {item.esBonoPuntual ? (
                                                <p className="font-bold text-purple-300">
                                                  <i className="fa-solid fa-gift mr-1.5"></i>Bono puntual: <span className="text-white">{item.motivoBono || 'Extra'}</span> <span className="text-[10px] text-slate-400 font-normal">({item.destinoDetalle || 'Cuentas a Cobrar'})</span>
                                                </p>
                                              ) : item.esCargadorSuelto ? (
                                                <p className="font-bold text-amber-300">
                                                  <i className="fa-solid fa-plug-circle-bolt mr-1.5"></i>Venta suelta: <span className="text-white">{item.notaCargador || 'Cargador'}</span> <span className="text-[10px] text-slate-400 font-normal">(Sin equipo)</span>
                                                </p>
                                              ) : item.esFantasma ? (
                                                <p className="font-bold text-purple-300">
                                                  <i className="fa-solid fa-ghost mr-1.5"></i>{item.notaFantasma || 'Ventas previas al sistema'}: <span className="text-white font-mono">+{item.cantidad} eq.</span> <span className="text-[10px] text-slate-400 font-normal">(Solo contador)</span>
                                                </p>
                                              ) : (
                                                <p className="font-bold text-white">Carga grupal histórica: <span className="text-emerald-400">{item.cantidad} equipos</span></p>
                                              )}
                                              {cantCarg > 0 && <span className="bg-amber-950 border border-amber-500/50 text-amber-300 px-1.5 py-0.2 rounded text-[10px] font-black"><i className="fa-solid fa-bolt mr-1"></i>+{cantCarg} Carg. (U$D {cantCarg * 5})</span>}
                                            </div>
                                          )}
                                        </div>

                                        <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto border-t sm:border-t-0 border-slate-800/60 pt-2 sm:pt-0 shrink-0">
                                          <div className="text-left sm:text-right">
                                            <span className="font-mono font-black text-emerald-400 text-sm">+{formatDinero(convertirParaMostrar(comiItemUSD, 'USD'))}</span>
                                            {cantCarg > 0 && !item.esCargadorSuelto && !modoPrivado && (
                                              <p className="text-[9px] text-amber-400 font-mono">Eq: {item.totalComision} {item.moneda} + U$D {cantCarg * 5}</p>
                                            )}
                                          </div>
                                          <div className="flex gap-1">
                                            <button type="button" onClick={() => setEditandoVenta({
                                              ...item,
                                              modelo: item.modelo || '',
                                              almacenamiento: item.almacenamiento || '128GB',
                                              color: item.color || '',
                                              bateria: item.bateria || '',
                                              imei: item.imei || '',
                                              notaCargador: item.notaCargador || 'Cargador suelto',
                                              precioVenta: item.precioVenta || '',
                                              precioVentaMoneda: item.precioVentaMoneda || 'USD',
                                              cantidad: item.esCargadorSuelto ? 0 : (item.cantidad || 1),
                                              comisionUnitaria: item.esCargadorSuelto ? 0 : (item.comisionUnitaria || ((parseFloat(item.totalComision) || 0) / (parseInt(item.cantidad) || 1))),
                                              moneda: item.moneda || 'ARS',
                                              cantidadCargadores: obtenerCantCargadoresVenta(item),
                                              ajustarCobrar: true
                                            })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-7 h-7 rounded-lg text-[11px] transition" title="Editar">
                                              <i className="fa-solid fa-pen"></i>
                                            </button>
                                            <button type="button" onClick={() => item.esBonoPuntual ? eliminarBonoPuntual(item) : eliminarRegistroVenta(item)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-[11px] transition" title="Eliminar">
                                              <i className="fa-solid fa-trash"></i>
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
                );
              })()}
              
              {/* VISTA 4: TALLER INGRESOS */}
              {vista === 'taller' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  <div className="bg-gradient-to-br from-cyan-900/40 to-slate-900 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 shadow-lg flex justify-between items-center">
                    <div>
                        <p className="text-xs font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-microchip mr-1.5"></i>Equipos en Taller</p>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">{(db.taller || []).length} <span className="text-sm text-slate-400 font-normal">equipos activos</span></h2>
                    </div>
                    <i className="fa-solid fa-screwdriver-wrench text-3xl sm:text-4xl text-cyan-500/20"></i>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg lg:col-span-5 h-fit">
                      <div className="border-b border-slate-800 pb-2.5 mb-3">
                        <h3 className="text-sm font-bold text-white">Ingresar Equipo</h3>
                      </div>
                      <form onSubmit={agregarReparacion} className="space-y-3">
                        <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex">
                           <button type="button" onClick={() => setNuevaReparacion({...nuevaReparacion, origen: 'cliente'})} className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition ${nuevaReparacion.origen === 'cliente' ? 'bg-cyan-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>Cliente Particular</button>
                           <button type="button" onClick={() => setNuevaReparacion({...nuevaReparacion, origen: 'gremio'})} className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition ${nuevaReparacion.origen === 'gremio' ? 'bg-cyan-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>Mayorista / Gremio</button>
                        </div>
                        <div className="space-y-2.5 bg-slate-950 p-3 rounded-xl border border-slate-800">
                            {nuevaReparacion.origen === 'cliente' ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nombre Cliente</label><input type="text" required value={nuevaReparacion.clienteNombre} onChange={e => setNuevaReparacion({...nuevaReparacion, clienteNombre: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500 text-xs" /></div>
                                  <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Teléfono (10 núm.)</label><input type="text" maxLength="10" required placeholder="3412345678" value={nuevaReparacion.clienteTelefono} onChange={e => {const val = e.target.value.replace(/\D/g, ''); setNuevaReparacion({...nuevaReparacion, clienteTelefono: val});}} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500 text-xs font-mono" /></div>
                                </div>
                            ) : (
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Gremio / Mayorista</label>
                                    {!mostrarInputGremioLibre ? (
                                        <select required value={nuevaReparacion.gremio} onChange={e => {
                                            if(e.target.value === 'OTRO') { setMostrarInputGremioLibre(true); setNuevaReparacion({...nuevaReparacion, gremio: ''}); }
                                            else setNuevaReparacion({...nuevaReparacion, gremio: e.target.value});
                                        }} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs">
                                            <option value="">-- Seleccionar --</option>
                                            {opcionesGremios.map(g => <option key={g} value={g}>{g}</option>)}
                                            <option value="OTRO" className="font-bold text-cyan-400">➕ Agregar nuevo...</option>
                                        </select>
                                    ) : (
                                        <div className="flex gap-2">
                                            <input type="text" required autoFocus placeholder="Nombre gremio..." value={nuevaReparacion.gremio} onChange={e => setNuevaReparacion({...nuevaReparacion, gremio: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-cyan-500 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                                            <button type="button" onClick={() => {setMostrarInputGremioLibre(false); setNuevaReparacion({...nuevaReparacion, gremio: ''});}} className="bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-xs"><i className="fa-solid fa-xmark"></i></button>
                                        </div>
                                    )}
                                </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                                <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Modelo</label><input type="text" required placeholder="Ej: iPhone 13 Pro" value={nuevaReparacion.modelo} onChange={e => setNuevaReparacion({...nuevaReparacion, modelo: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" /></div>
                                <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">IMEI (15 núm.)</label><input type="text" maxLength="15" required placeholder="15 dígitos" value={nuevaReparacion.imei} onChange={e => {const val = e.target.value.replace(/\D/g, ''); setNuevaReparacion({...nuevaReparacion, imei: val});}} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]" /></div>
                            </div>
                            <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Estado Visual / Observaciones</label><textarea required rows="2" placeholder="(Ej: Pantalla rota)" value={nuevaReparacion.estadoVisual} onChange={e => setNuevaReparacion({...nuevaReparacion, estadoVisual: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs resize-none"></textarea></div>
                            <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Falla Declarada</label><input type="text" required placeholder="¿Qué hay que hacerle?" value={nuevaReparacion.falla} onChange={e => setNuevaReparacion({...nuevaReparacion, falla: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" /></div>
                          {nuevaReparacion.origen === 'cliente' && (
                                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
                                    <label className="text-[10px] font-bold text-amber-400 uppercase block">¿Fue reparado o abierto anteriormente?</label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[
                                            { val: 'no', lbl: 'No' },
                                            { val: 'si', lbl: 'Sí, ya fue' },
                                            { val: 'no_sabe', lbl: 'No sabe' }
                                        ].map(op => (
                                            <button key={op.val} type="button" onClick={() => setNuevaReparacion({...nuevaReparacion, reparadoAntesIngreso: op.val, detalleReparadoIngreso: op.val === 'si' ? nuevaReparacion.detalleReparadoIngreso : ''})} className={`py-1.5 rounded-lg text-[11px] font-bold border transition ${nuevaReparacion.reparadoAntesIngreso === op.val ? (op.val === 'si' ? 'bg-amber-600 text-white border-amber-400' : 'bg-cyan-600 text-white border-cyan-400') : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'}`}>
                                                {op.lbl}
                                            </button>
                                        ))}
                                    </div>
                                    {nuevaReparacion.reparadoAntesIngreso === 'si' && (
                                        <input type="text" placeholder="¿Qué se le hizo antes? (Ej: Cambio de módulo / batería)" value={nuevaReparacion.detalleReparadoIngreso || ''} onChange={e => setNuevaReparacion({...nuevaReparacion, detalleReparadoIngreso: e.target.value})} className="w-full bg-slate-950 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-white text-xs fade-in" />
                                    )}
                                </div>
                            )}  
                          {nuevaReparacion.origen === 'cliente' && (
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Presupuesto Estimado</label>
                                    <div className="flex gap-2">
                                        <input type="number" step="any" placeholder="Vacío = A confirmar" value={nuevaReparacion.presupuesto} onChange={e => setNuevaReparacion({...nuevaReparacion, presupuesto: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs" />
                                        <select value={nuevaReparacion.presupuestoMoneda} onChange={e => setNuevaReparacion({...nuevaReparacion, presupuestoMoneda: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                                    </div>
                                </div>
                            )}
                          {nuevaReparacion.origen === 'cliente' && (
                                <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-lg p-2.5 space-y-2">
                                    <label className="text-[10px] font-bold text-emerald-400 uppercase block">Seña dejada por el cliente (Opcional)</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <div className="sm:col-span-7 flex">
                                            <input type="number" step="any" placeholder="Vacío = Sin seña" value={nuevaReparacion.sena || ''} onChange={e => setNuevaReparacion({...nuevaReparacion, sena: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-lg px-2.5 py-1.5 text-emerald-300 font-mono text-xs" />
                                            <select value={nuevaReparacion.senaMoneda || 'ARS'} onChange={e => setNuevaReparacion({...nuevaReparacion, senaMoneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-lg px-2 py-1.5 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                                        </div>
                                        <select value={nuevaReparacion.senaMetodo || 'Efectivo'} onChange={e => setNuevaReparacion({...nuevaReparacion, senaMetodo: e.target.value})} className="sm:col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs font-bold">
                                            {(db.historiaMetodosPago || ['Efectivo', 'Transferencia']).map(m => <option key={m} value={m}>{m}</option>)}
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>
                        <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-xl transition text-xs shadow-md">Ingresar Equipo</button>
                      </form>
                    </div>

                    <div className="lg:col-span-7 space-y-3">
                        {(db.taller || []).length === 0 ? (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center"><i className="fa-solid fa-box-open text-4xl text-slate-700 mb-2"></i><h3 className="text-base font-bold text-slate-400">Taller Vacío</h3></div>
                        ) : (db.taller || []).map(item => {
                                const diasPasados = calcularDiasPasados(item.fechaTimestamp);
                                const colorDias = diasPasados > 7 ? 'bg-rose-950 text-rose-400 border-rose-800' : 'bg-emerald-950 text-emerald-400 border-emerald-800';
                                const iconoOrigen = item.origen === 'cliente' ? 'fa-user' : 'fa-building';
                                const estActual = item.estadoTaller || 'En revisión';
                                const colorEstado = estActual === 'Esperando repuesto' ? 'border-amber-500/50 text-amber-400 bg-amber-950/40' :
                                                    estActual === 'Presupuesto pasado' ? 'border-purple-500/50 text-purple-300 bg-purple-950/40' :
                                                    estActual === 'En reparación' ? 'border-cyan-500/50 text-cyan-300 bg-cyan-950/40' :
                                                    estActual === 'Listo / A retirar' ? 'border-emerald-500/50 text-emerald-400 bg-emerald-950/40' :
                                                    estActual === 'Sin solución' ? 'border-rose-500/50 text-rose-400 bg-rose-950/40' :
                                                    'border-slate-700 text-slate-300 bg-slate-950';
                                return (
                                    <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row justify-between gap-4 shadow-md hover:border-slate-700 transition">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                              <h4 className="text-base font-black text-white">{item.modelo}</h4>
                                              <span className="bg-slate-950 border border-slate-700 text-slate-400 px-2 py-0.5 rounded text-[10px] font-mono">IMEI: {item.imei}</span>
                                              <select value={estActual} onChange={e => cambiarEstadoEquipoTaller(item.id, e.target.value)} className={`border rounded-lg px-2 py-0.5 text-[10px] font-bold focus:outline-none cursor-pointer ${colorEstado}`}>
                                                <option value="En revisión" className="bg-slate-900 text-slate-200">🔍 En revisión</option>
                                                <option value="Esperando repuesto" className="bg-slate-900 text-amber-400">⏳ Esperando repuesto</option>
                                                <option value="Presupuesto pasado" className="bg-slate-900 text-purple-300">💬 Presupuesto pasado</option>
                                                <option value="En reparación" className="bg-slate-900 text-cyan-300">🔧 En reparación</option>
                                                <option value="Listo / A retirar" className="bg-slate-900 text-emerald-400">✅ Listo / A retirar</option>
                                                <option value="Sin solución" className="bg-slate-900 text-rose-400">❌ Sin solución</option>
                                              </select>
                                            </div>
                                            <div className="flex items-center gap-2 text-xs font-bold text-cyan-400 mb-2.5 flex-wrap">
                                              <button type="button" onClick={() => abrirFichaCliente(item.origen, item.origen === 'cliente' ? item.clienteNombre : item.gremio, item.clienteTelefono)} className="flex items-center gap-1.5 hover:text-white hover:underline transition text-left" title="Abrir ficha e historial completo de este cliente">
                                                <i className={`fa-solid ${iconoOrigen}`}></i>
                                                <span>{item.origen === 'cliente' ? item.clienteNombre : item.gremio}</span>
                                                <span className="bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 px-1.5 py-0.2 rounded text-[9px] font-black uppercase no-underline">Ficha</span>
                                              </button>
                                              {item.origen === 'cliente' && <span className="text-slate-500 font-normal text-[11px] border-l border-slate-700 pl-2 font-mono">{item.clienteTelefono}</span>}
                                            </div>
                                            <div className="space-y-1.5 bg-slate-950 p-2.5 rounded-lg border border-slate-800/50 text-xs">
                                                <p className="text-slate-300"><strong className="text-slate-500 uppercase text-[9px] mr-1">Falla:</strong> {item.falla}</p>
                                                <p className="text-slate-400"><strong className="text-slate-500 uppercase text-[9px] mr-1">Estado:</strong> {item.estadoVisual}</p>
                                              {item.origen === 'cliente' && item.reparadoAntesIngreso === 'si' && (
                                                    <p className="text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-2 py-1 text-[11px]">
                                                      <i className="fa-solid fa-triangle-exclamation text-amber-400 mr-1"></i>
                                                      <strong>Reparación previa declarada:</strong> {item.detalleReparadoIngreso || 'El cliente informó intervención anterior.'}
                                                    </p>
                                                )}
                                                {item.origen === 'cliente' && item.reparadoAntesIngreso === 'no_sabe' && (
                                                    <p className="text-slate-400 text-[11px]"><i className="fa-solid fa-circle-question text-slate-500 mr-1"></i>Antecedentes: Cliente no sabe si fue abierto antes.</p>
                                                )}
                                                {item.origen === 'cliente' && (
                                                    <div className="pt-1.5 border-t border-slate-800">
                                                      {item.presupuesto ? <p className="text-emerald-400 font-mono text-xs">Presupuesto: {formatDinero(convertirParaMostrar(item.presupuesto, item.presupuestoMoneda || 'ARS'))}</p> : <p className="text-amber-400 font-mono text-xs">Presupuesto: A confirmar</p>}
                                                      {parseFloat(item.sena) > 0 && (
                                                        <p className="text-cyan-300 font-mono text-xs mt-1 font-bold">
                                                          <i className="fa-solid fa-hand-holding-dollar mr-1 text-emerald-400"></i>
                                                          Seña recibida: {formatDinero(convertirParaMostrar(item.sena, item.senaMoneda || 'ARS'))}{item.senaMetodo ? ` (${item.senaMetodo})` : ''}
                                                        </p>
                                                      )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex flex-row sm:flex-col justify-between items-center sm:items-end gap-2 shrink-0">
                                            <div className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] flex items-center gap-1.5 ${colorDias}`}><i className="fa-regular fa-clock"></i> {diasPasados}d</div>
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                              <button type="button" onClick={() => irAFinalizarEquipo(item)} className="px-2.5 h-8 rounded-lg transition-colors text-xs font-black flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white shadow" title="Finalizar y dar de baja este equipo">
                                                <i className="fa-solid fa-check-double"></i>
                                                <span>Finalizar</span>
                                              </button>
                                              <button type="button" onClick={() => copiarAvisoTaller(item)} className={`px-2.5 h-8 rounded-lg transition-colors text-xs font-bold flex items-center gap-1 ${copiadoId === `aviso_${item.id}` ? 'bg-emerald-600 text-white' : estActual === 'Listo / A retirar' ? 'bg-emerald-950 hover:bg-emerald-700 text-emerald-300 border border-emerald-500/60' : estActual === 'Presupuesto pasado' ? 'bg-purple-950 hover:bg-purple-700 text-purple-200 border border-purple-500/60' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'}`} title="Copiar aviso rápido para mandar por WhatsApp">
                                                <i className={`fa-solid ${copiadoId === `aviso_${item.id}` ? 'fa-check' : 'fa-paper-plane'}`}></i>
                                                <span>{copiadoId === `aviso_${item.id}` ? '¡Copiado!' : estActual === 'Listo / A retirar' ? 'Aviso Retiro' : estActual === 'Presupuesto pasado' ? 'Aviso Presup.' : 'Aviso'}</span>
                                              </button>
                                                <button type="button" onClick={() => copiarComprobanteRecepcion(item)} className={`px-2.5 h-8 rounded-lg transition-colors text-xs font-bold flex items-center gap-1 ${copiadoId === `rec_${item.id}` ? 'bg-emerald-600 text-white' : 'bg-cyan-950 hover:bg-cyan-800 text-cyan-300 border border-cyan-500/40'}`} title="Copiar Comprobante de Recepción">
                                                <i className={`fa-solid ${copiadoId === `rec_${item.id}` ? 'fa-check' : 'fa-receipt'}`}></i>
                                                <span>{copiadoId === `rec_${item.id}` ? '¡Copiado!' : 'Recibo'}</span>
                                              </button>
                                              <button type="button" onClick={() => descargarPDFRecepcion(item)} className="px-2.5 h-8 rounded-lg transition-colors text-xs font-bold flex items-center gap-1 bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-500/50" title="Descargar Comprobante en PDF">
                                                <i className="fa-solid fa-file-pdf text-rose-400"></i>
                                                <span>PDF</span>
                                              </button>
                                              <button onClick={() => setEditandoTaller({ ...item, presupuesto: item.presupuesto || '', presupuestoMoneda: item.presupuestoMoneda || 'ARS', sena: item.sena || '', senaMoneda: item.senaMoneda || 'ARS', senaMetodo: item.senaMetodo || 'Efectivo', estadoTaller: item.estadoTaller || 'En revisión' })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-8 h-8 rounded-lg transition-colors text-xs" title="Editar equipo"><i className="fa-solid fa-pen"></i></button>
                                              <button onClick={() => eliminarEquipoTaller(item)} className="bg-slate-800 hover:bg-rose-900 text-slate-400 hover:text-rose-400 w-8 h-8 rounded-lg transition-colors text-xs" title="Eliminar"><i className="fa-solid fa-trash"></i></button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        }
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA 5: REPARACIONES FINALIZADAS Y FILTROS */}
              {vista === 'reparacionesFin' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  <div className="bg-gradient-to-br from-cyan-900/40 to-slate-900 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 shadow-lg text-center">
                    <p className="text-xs font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-clipboard-check mr-1.5"></i>Mi Ganancia Taller (50%)</p>
                    <h2 className="text-2xl sm:text-3xl font-black text-white">{formatDinero(convertirParaMostrar(tGanNetRepUSD, 'USD'))}</h2>
                    <p className="text-slate-400 text-[10px] font-mono mt-1">Tu comisión neta + repuestos que invertiste de toda la historia.</p>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5 mb-3">
                      <h3 className="text-sm font-bold text-white">Finalizar Equipo (Dar de baja del taller)</h3>
                    </div>
                    <form onSubmit={procesarFinalizacionReparacion} className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                        <div className="md:col-span-3">
                            <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Equipo Listo</label>
                            <select required value={nuevaReparacionFinalizada.idEquipoTaller} onChange={e => {
                                const idTaller = e.target.value;
                                if (!idTaller) return setNuevaReparacionFinalizada({ idEquipoTaller: '', montoCobrado: '', monedaCobro: 'ARS', repuestoId: '', repuestosStock: [], diasGarantia: '90', mostrarExterno: false, extNombre: '', extCosto: '', extMoneda: 'ARS', extProveedor: '' });
                                const equipo = (db.taller || []).find(t => t.id === parseInt(idTaller));
                                const autoGarantia = esTextoBateria(equipo?.falla) ? '180' : '90';
                                const repsActuales = nuevaReparacionFinalizada.repuestosStock || [];
                                let montoAuto = (equipo && equipo.origen === 'cliente' && equipo.presupuesto) ? equipo.presupuesto : '';
                                let monedaAuto = (equipo && equipo.origen === 'cliente' && equipo.presupuestoMoneda) ? equipo.presupuestoMoneda : (equipo?.origen === 'gremio' ? 'USD' : 'ARS');

                                if (equipo && equipo.origen === 'gremio' && repsActuales.length > 0) {
                                    const sumaRepUSD = repsActuales.reduce((acc, idR) => {
                                        const itemS = (db.stock || []).find(st => st.id === parseInt(idR));
                                        return acc + (itemS ? aUSDBase(itemS.monto, itemS.moneda, db.cotizacionDolar) : 0);
                                    }, 0);
                                    montoAuto = redondear(sumaRepUSD + 10);
                                    monedaAuto = 'USD';
                                }

                                setNuevaReparacionFinalizada({
                                    ...nuevaReparacionFinalizada,
                                    idEquipoTaller: idTaller,
                                    montoCobrado: montoAuto,
                                    monedaCobro: monedaAuto,
                                    diasGarantia: autoGarantia,
                                    abiertoPreviamente: equipo?.reparadoAntesIngreso === 'si' ? 'si' : '',
                                    detalleAbiertoPreviamente: equipo?.detalleReparadoIngreso || ''
                                });
                            }} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-cyan-500">
                                <option value="">-- Seleccionar Equipo --</option>
                                {(db.taller || []).map(t => <option key={t.id} value={t.id}>{t.modelo} - {t.origen === 'cliente' ? t.clienteNombre : t.gremio}</option>)}
                            </select>
                        </div>

                        <div className="md:col-span-3 relative">
                            <label className="text-[10px] text-amber-400 font-bold uppercase block mb-1">Sumar Repuesto de Stock</label>
                            <button type="button" onClick={() => setMenuRepFinAbierto(!menuRepFinAbierto)} className="w-full bg-slate-900 hover:bg-slate-800 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-left text-white text-xs flex justify-between items-center transition">
                              <span className="truncate text-slate-300">
                                {(nuevaReparacionFinalizada.repuestosStock || []).length > 0
                                  ? `${(nuevaReparacionFinalizada.repuestosStock || []).length} repuesto(s) elegido(s)`
                                  : '+ Buscar en mi Stock...'}
                              </span>
                              <i className={`fa-solid ${menuRepFinAbierto ? 'fa-chevron-up text-amber-400' : 'fa-magnifying-glass text-slate-400'} text-[10px] ml-1.5`}></i>
                            </button>

                            {menuRepFinAbierto && (
                              <div className="absolute left-0 right-0 md:w-80 mt-1.5 bg-slate-900 border-2 border-amber-500/60 rounded-xl shadow-2xl z-40 p-2.5 space-y-2 fade-in">
                                <div className="flex gap-1.5 items-center">
                                  <div className="relative flex-1">
                                    <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-2 text-slate-500 text-[10px]"></i>
                                    <input type="text" autoFocus placeholder="Buscar modelo, batería, módulo, prov..." value={busquedaRepFin} onChange={e => setBusquedaRepFin(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-7 pr-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500" />
                                  </div>
                                  <button type="button" onClick={() => { setMenuRepFinAbierto(false); setBusquedaRepFin(''); }} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1.5 rounded-lg text-xs"><i className="fa-solid fa-xmark"></i></button>
                                </div>

                                <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                                  {(() => {
                                    const q = busquedaRepFin.toLowerCase().trim();
                                    const disponibles = (db.stock || []).filter(s => parseInt(s.cantidad) > 0 && (!q || (s.concepto || '').toLowerCase().includes(q) || (s.proveedor || '').toLowerCase().includes(q)));
                                    if (disponibles.length === 0) {
                                      return <p className="text-[11px] text-slate-500 text-center py-3">No se encontraron repuestos con stock.</p>;
                                    }
                                    return disponibles.map(s => {
                                      const actuales = nuevaReparacionFinalizada.repuestosStock || [];
                                      const usadosLote = actuales.filter(id => parseInt(id) === s.id).length;
                                      const dispReal = parseInt(s.cantidad) - usadosLote;
                                      return (
                                        <button key={s.id} type="button" disabled={dispReal <= 0} onClick={() => {
                                          if (dispReal <= 0) return;
                                          const esBat = esTextoBateria(s.concepto);
                                          const nuevosReps = [...actuales, String(s.id)];
                                          const eqSel = (db.taller || []).find(t => t.id === parseInt(nuevaReparacionFinalizada.idEquipoTaller));
                                          let nvoMonto = nuevaReparacionFinalizada.montoCobrado;
                                          let nvaMoneda = nuevaReparacionFinalizada.monedaCobro;

                                          if (eqSel && eqSel.origen === 'gremio') {
                                            const sumaRepUSD = nuevosReps.reduce((acc, idR) => {
                                              const itemS = (db.stock || []).find(st => st.id === parseInt(idR));
                                              return acc + (itemS ? aUSDBase(itemS.monto, itemS.moneda, db.cotizacionDolar) : 0);
                                            }, 0);
                                            nvaMoneda = 'USD';
                                            nvoMonto = redondear(sumaRepUSD + 10);
                                          }

                                          setNuevaReparacionFinalizada({
                                            ...nuevaReparacionFinalizada,
                                            repuestosStock: nuevosReps,
                                            montoCobrado: nvoMonto,
                                            monedaCobro: nvaMoneda,
                                            diasGarantia: esBat ? '180' : nuevaReparacionFinalizada.diasGarantia
                                          });
                                          setMenuRepFinAbierto(false);
                                          setBusquedaRepFin('');
                                        }} className="w-full text-left bg-slate-950 hover:bg-slate-800/90 disabled:opacity-40 border border-slate-800 hover:border-amber-500/40 rounded-lg p-2 transition flex justify-between items-center gap-2">
                                          <div className="min-w-0">
                                            <p className="font-bold text-white text-xs truncate">{s.concepto}</p>
                                            <p className="text-[10px] text-slate-400 truncate">Prov: <span className="text-amber-400">{s.proveedor || 'S/P'}</span> • Disp: <strong className="text-white">{dispReal}</strong></p>
                                          </div>
                                          <div className="text-right shrink-0">
                                            <span className="font-mono font-black text-emerald-400 text-xs block">{s.monto} {s.moneda}</span>
                                            <span className="font-mono text-[9px] text-slate-500">{formatDinero(convertirParaMostrar(s.monto, s.moneda))}</span>
                                          </div>
                                        </button>
                                      );
                                    });
                                  })()}
                                </div>
                              </div>
                            )}
                        </div>

                        <div className="md:col-span-3">
                            <label className="text-[10px] text-teal-400 font-bold uppercase block mb-1">Plazo de Garantía</label>
                            <select value={nuevaReparacionFinalizada.diasGarantia} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, diasGarantia: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-teal-500">
                                <option value="90">3 Meses (90 días - Estándar)</option>
                                <option value="180">6 Meses (180 días - Batería)</option>
                                <option value="30">1 Mes (30 días)</option>
                                <option value="0">Sin Garantía</option>
                            </select>
                        </div>

                        <div className="md:col-span-3">
                            <div className="flex justify-between items-center mb-1">
                              <label className="text-[10px] text-slate-400 font-bold uppercase">Precio Final a Cobrar</label>
                              {(() => {
                                const eqSel = (db.taller || []).find(t => t.id === parseInt(nuevaReparacionFinalizada.idEquipoTaller));
                                if (eqSel && eqSel.origen === 'gremio' && (nuevaReparacionFinalizada.repuestosStock || []).length > 0) {
                                  return <span className="text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-700/60 px-1.5 py-0.2 rounded font-bold">Rep + 10 USD <i className="fa-solid fa-pen ml-0.5 text-[8px]"></i></span>;
                                }
                                return null;
                              })()}
                            </div>
                            <div className="flex">
                                <input type="number" step="any" required placeholder="0.00" value={nuevaReparacionFinalizada.montoCobrado} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, montoCobrado: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-500 text-xs" />
                                <select value={nuevaReparacionFinalizada.monedaCobro} onChange={e => {
                                    const nuevaMoneda = e.target.value;
                                    const monedaActual = nuevaReparacionFinalizada.monedaCobro;
                                    let nuevoMonto = nuevaReparacionFinalizada.montoCobrado;
                                    if(nuevoMonto) {
                                        if(nuevaMoneda === 'ARS' && monedaActual === 'USD') nuevoMonto = Math.round(parseFloat(nuevoMonto) * db.cotizacionDolar);
                                        if(nuevaMoneda === 'USD' && monedaActual === 'ARS') nuevoMonto = redondear(parseFloat(nuevoMonto) / db.cotizacionDolar);
                                    }
                                    setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, monedaCobro: nuevaMoneda, montoCobrado: nuevoMonto});
                                }} className="bg-slate-900 border border-slate-700 rounded-r-xl px-2.5 py-2 text-white text-xs font-bold border-l-0"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                            </div>
                        </div>
                      </div>

                      {/* ETIQUETAS DE REPUESTOS DE STOCK SELECCIONADOS CON SU VALOR Y BOTÓN EXTERNO */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(nuevaReparacionFinalizada.repuestosStock || []).length === 0 ? (
                            <span className="text-[11px] text-slate-500">Sin repuestos de stock seleccionados.</span>
                          ) : (nuevaReparacionFinalizada.repuestosStock || []).map((idRep, idxR) => {
                            const rObj = (db.stock || []).find(s => s.id === parseInt(idRep));
                            if (!rObj) return null;
                            return (
                              <span key={`${idRep}-${idxR}`} className="bg-amber-950/60 border border-amber-500/40 text-amber-300 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5">
                                <i className="fa-solid fa-microchip text-[10px]"></i>
                                <span>{rObj.concepto} <span className="text-amber-400/80 font-normal">({rObj.proveedor || 'S/P'})</span></span>
                                <span className="bg-slate-950 border border-amber-500/30 text-emerald-400 font-mono px-1.5 py-0.2 rounded text-[10px]">
                                  {rObj.monto} {rObj.moneda} ({formatDinero(convertirParaMostrar(rObj.monto, rObj.moneda, nuevaReparacionFinalizada.monedaCobro), nuevaReparacionFinalizada.monedaCobro)})
                                </span>
                                <button type="button" onClick={() => {
                                  const copia = [...(nuevaReparacionFinalizada.repuestosStock || [])];
                                  copia.splice(idxR, 1);
                                  const eqSel = (db.taller || []).find(t => t.id === parseInt(nuevaReparacionFinalizada.idEquipoTaller));
                                  let nvoMonto = nuevaReparacionFinalizada.montoCobrado;
                                  if (eqSel && eqSel.origen === 'gremio') {
                                    if (copia.length > 0) {
                                      const sumaRepUSD = copia.reduce((acc, idR) => {
                                        const itemS = (db.stock || []).find(st => st.id === parseInt(idR));
                                        return acc + (itemS ? aUSDBase(itemS.monto, itemS.moneda, db.cotizacionDolar) : 0);
                                      }, 0);
                                      nvoMonto = redondear(sumaRepUSD + 10);
                                    } else {
                                      nvoMonto = '';
                                    }
                                  }
                                  setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, repuestosStock: copia, montoCobrado: nvoMonto});
                                }} className="text-amber-400 hover:text-white ml-1"><i className="fa-solid fa-xmark"></i></button>
                              </span>
                            );
                          })}
                        </div>

                        <button type="button" onClick={() => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, mostrarExterno: !nuevaReparacionFinalizada.mostrarExterno})} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${nuevaReparacionFinalizada.mostrarExterno ? 'bg-amber-600 text-white border-amber-500' : 'bg-slate-900 text-amber-400 border-amber-500/30 hover:bg-slate-800'}`}>
                          <i className={`fa-solid ${nuevaReparacionFinalizada.mostrarExterno ? 'fa-minus' : 'fa-plus'} mr-1`}></i>
                          Repuesto comprado en el acto (Externo)
                        </button>
                      </div>

                      {/* PANEL DESPLEGABLE PARA REPUESTO COMPRADO EN EL ACTO */}
                      {nuevaReparacionFinalizada.mostrarExterno && (
                        <div className="bg-slate-900 border border-amber-500/40 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 fade-in">
                          <div>
                            <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">Repuesto Externo (Nombre)</label>
                            <input type="text" placeholder="Ej: Módulo iPhone 13 / Pin de carga" value={nuevaReparacionFinalizada.extNombre} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, extNombre: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                          </div>
                          <div>
                            <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">Costo que pagaste</label>
                            <div className="flex">
                              <input type="number" step="any" placeholder="Costo" value={nuevaReparacionFinalizada.extCosto} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, extCosto: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-lg px-2.5 py-1.5 text-white font-mono text-xs" />
                              <select value={nuevaReparacionFinalizada.extMoneda} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, extMoneda: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-lg px-2 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                            </div>
                          </div>
                          <div>
                            <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Proveedor (Opcional)</label>
                            <input type="text" placeholder="Ej: Fiorito / Local vecino" value={nuevaReparacionFinalizada.extProveedor} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, extProveedor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                          </div>
                        </div>
                      )}

                      {/* VERIFICACIÓN TÉCNICA INTERNA AL FINALIZAR (MINORISTA Y GREMIO) */}
                      <div className={`p-3 rounded-xl border space-y-2 transition ${nuevaReparacionFinalizada.abiertoPreviamente === 'si' ? 'bg-amber-950/30 border-amber-500/60' : nuevaReparacionFinalizada.abiertoPreviamente === 'no' ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-slate-900 border-slate-700'}`}>
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                          <label className="text-[10px] font-black text-amber-300 uppercase tracking-wider">
                            <i className="fa-solid fa-magnifying-glass-plus mr-1.5"></i>Al abrirlo: ¿Notaste que ya fue abierto, manipulado o reparado antes? *
                          </label>
                          <div className="flex gap-2 w-full sm:w-auto">
                            <button type="button" onClick={() => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, abiertoPreviamente: 'no', detalleAbiertoPreviamente: ''})} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold border transition ${nuevaReparacionFinalizada.abiertoPreviamente === 'no' ? 'bg-emerald-600 text-white border-emerald-400 shadow' : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'}`}>
                              ✅ No, intacto
                            </button>
                            <button type="button" onClick={() => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, abiertoPreviamente: 'si'})} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold border transition ${nuevaReparacionFinalizada.abiertoPreviamente === 'si' ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'}`}>
                              ⚠️ Sí, ya fue abierto / manipulado
                            </button>
                          </div>
                        </div>
                        {nuevaReparacionFinalizada.abiertoPreviamente === 'si' && (
                          <input type="text" placeholder="Observación interna (Opcional — Ej: Faltaban tornillos / sellos rotos / pantalla o batería ya cambiada)" value={nuevaReparacionFinalizada.detalleAbiertoPreviamente || ''} onChange={e => setNuevaReparacionFinalizada({...nuevaReparacionFinalizada, detalleAbiertoPreviamente: e.target.value})} className="w-full bg-slate-950 border border-amber-500/50 rounded-lg px-3 py-1.5 text-white text-xs fade-in focus:outline-none" />
                        )}
                      </div>
                      {/* CHECKLIST TÉCNICO PRE-ENTREGA (OPCIONAL — SALE EN EL PDF DE GARANTÍA) */}
                      <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                        <div className="flex justify-between items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider">
                            <i className="fa-solid fa-list-check mr-1.5"></i>Checklist Pre-Entrega (Opcional — Se imprime en PDF Garantía)
                          </span>
                          <button type="button" onClick={() => {
                            const actuales = nuevaReparacionFinalizada.checklistEntrega || [];
                            const todosMarcados = actuales.length === ITEMS_CHECKLIST_TALLER.length;
                            setNuevaReparacionFinalizada({ ...nuevaReparacionFinalizada, checklistEntrega: todosMarcados ? [] : [...ITEMS_CHECKLIST_TALLER] });
                          }} className="text-[10px] font-bold text-emerald-300 hover:text-white bg-emerald-950/70 border border-emerald-500/40 px-2 py-0.5 rounded-lg transition">
                            {(nuevaReparacionFinalizada.checklistEntrega || []).length === ITEMS_CHECKLIST_TALLER.length ? 'Desmarcar todos' : '✓ Marcar todos OK'}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ITEMS_CHECKLIST_TALLER.map(chk => {
                            const listaChk = nuevaReparacionFinalizada.checklistEntrega || [];
                            const activo = listaChk.includes(chk);
                            return (
                              <button key={chk} type="button" onClick={() => {
                                const nuevaLista = activo ? listaChk.filter(x => x !== chk) : [...listaChk, chk];
                                setNuevaReparacionFinalizada({ ...nuevaReparacionFinalizada, checklistEntrega: nuevaLista });
                              }} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition flex items-center gap-1.5 ${activo ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}`}>
                                <i className={`fa-solid ${activo ? 'fa-square-check' : 'fa-regular fa-square'} text-[10px]`}></i>
                                <span>{chk}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                        <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-xl transition text-xs shadow-md">Finalizar Reparación</button>
                    </form>
                  </div>

                  {/* PANEL DE FILTROS AVANZADOS */}
                  <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 sm:p-5 shadow-lg">
                      <div className="flex justify-between items-center mb-3 border-b border-slate-800 pb-2">
                        <h3 className="text-xs font-bold text-white uppercase tracking-wider"><i className="fa-solid fa-filter text-cyan-400 mr-1.5"></i>Buscador de Reparaciones</h3>
                        <button onClick={() => setFiltroRep({cliente: '', telefono: '', modelo: '', imei: '', origen: '', estadoCobro: '', metodoPago: '', fechaExacta: '', desde: '', hasta: ''})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-2.5 py-1 rounded-lg text-[10px] transition">
                            <i className="fa-solid fa-eraser mr-1"></i> Limpiar
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Cliente / Gremio</label>
                              <input type="text" placeholder="Ej: Juan" value={filtroRep.cliente} onChange={e => setFiltroRep({...filtroRep, cliente: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500" />
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Teléfono</label>
                              <input type="text" placeholder="Ej: 341..." value={filtroRep.telefono} onChange={e => setFiltroRep({...filtroRep, telefono: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-cyan-500" />
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Modelo</label>
                              <input type="text" placeholder="Ej: iPhone 13" value={filtroRep.modelo} onChange={e => setFiltroRep({...filtroRep, modelo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500" />
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">IMEI</label>
                              <input type="text" placeholder="Dígitos" value={filtroRep.imei} onChange={e => setFiltroRep({...filtroRep, imei: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-cyan-500" />
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Origen</label>
                              <select value={filtroRep.origen} onChange={e => setFiltroRep({...filtroRep, origen: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs">
                                  <option value="">Todos</option>
                                  <option value="cliente">Cliente</option>
                                  <option value="gremio">Gremio</option>
                              </select>
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Estado</label>
                              <select value={filtroRep.estadoCobro} onChange={e => setFiltroRep({...filtroRep, estadoCobro: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs">
                                  <option value="">Todos</option>
                                  <option value="cobrado">Cobrado</option>
                                  <option value="pendiente">Pendiente</option>
                                  <option value="enviado_cobrar">A Cobrar (Gremio)</option>
                              </select>
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Medio de Pago</label>
                              <select value={filtroRep.metodoPago} onChange={e => setFiltroRep({...filtroRep, metodoPago: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs">
                                  <option value="">Cualquiera</option>
                                  {(db.historiaMetodosPago || []).map(m => <option key={m} value={m}>{m}</option>)}
                              </select>
                          </div>
                          <div>
                              <label className="text-[9px] font-bold text-cyan-400 uppercase block mb-1">Fecha Exacta</label>
                              <input type="date" value={filtroRep.fechaExacta} onChange={e => setFiltroRep({...filtroRep, fechaExacta: e.target.value, desde: '', hasta: ''})} className="w-full bg-slate-950 border border-cyan-500/40 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500" />
                          </div>
                          <div className="col-span-2 lg:col-span-2 grid grid-cols-2 gap-2">
                              <div>
                                  <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">O Rango Desde</label>
                                  <input type="date" value={filtroRep.desde} onChange={e => setFiltroRep({...filtroRep, desde: e.target.value, fechaExacta: ''})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs" />
                              </div>
                              <div>
                                  <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Hasta</label>
                                  <input type="date" value={filtroRep.hasta} onChange={e => setFiltroRep({...filtroRep, hasta: e.target.value, fechaExacta: ''})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs" />
                              </div>
                          </div>
                      </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg">
                    <div className="flex justify-between items-center gap-2 border-b border-slate-800 pb-2.5 mb-4">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Historial de Reparaciones <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded ml-1.5">{reparacionesFiltradas.length}</span>
                      </h4>
                      <button type="button" onClick={() => exportarHistorialTallerCSV(reparacionesFiltradas, db.cotizacionDolar)} className="bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5" title="Exportar reparaciones filtradas a Excel (.csv)">
                        <i className="fa-solid fa-file-excel"></i> Exportar CSV
                      </button>
                    </div>
                    <div className="space-y-3">
                      {reparacionesFiltradas.length === 0 ? <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">No hay resultados.</p> : reparacionesFiltradas.map(item => {
                          const esPendiente = item.estadoCobro === 'pendiente';
                          const mCobradoUSD = parseFloat(item.montoCobrado) || 0;
                          const cRepUSD = parseFloat(item.costoRepuestoUSD) || 0;
                          const gNetaUSD = Math.max(0, mCobradoUSD - cRepUSD);
                          const miParteUSD = cRepUSD + (gNetaUSD / 2);
                          
                          return (
                            <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:border-slate-700 transition">
                              <div className="flex-1 min-w-0 w-full">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-black text-white text-sm sm:text-base">{item.equipoOriginal.modelo}</h4>
                                    <span className="bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded text-[10px] font-mono">IMEI: {item.equipoOriginal.imei}</span>
                                </div>
                                <p className="text-xs text-slate-400 mt-1">Reparación: <strong className="text-slate-300">{item.equipoOriginal.falla}</strong></p>
                                {item.repuestoUsado && <p className="text-[11px] text-amber-400 mt-0.5"><i className="fa-solid fa-box mr-1"></i> Repuesto: {item.repuestoUsado} {item.repuestoProveedor && `[Prov: ${item.repuestoProveedor}]`} (Costo: {formatDinero(convertirParaMostrar(item.costoRepuestoUSD, 'USD', item.monedaCobroOriginal), item.monedaCobroOriginal)})</p>}
                                {Array.isArray(item.checklistEntrega) && item.checklistEntrega.length > 0 && (
                                  <p className="text-[10px] text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded px-2 py-0.5 mt-1 inline-block mr-1.5">
                                    <i className="fa-solid fa-list-check text-emerald-400 mr-1"></i>
                                    <strong>Control OK:</strong> {item.checklistEntrega.join(' • ')}
                                  </p>
                                )}
                                  {item.abiertoPreviamente === 'si' && (
                                  <p className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded px-2 py-0.5 mt-1 inline-block">
                                    <i className="fa-solid fa-triangle-exclamation text-amber-400 mr-1"></i>
                                    <strong>Previamente abierto/manipulado:</strong> {item.detalleAbiertoPreviamente || 'Detectado al abrir el equipo.'}
                                  </p>
                                )}
                                <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                  <span>Cliente:</span>
                                  <button type="button" onClick={() => abrirFichaCliente(item.equipoOriginal.origen, item.equipoOriginal.origen === 'cliente' ? item.equipoOriginal.clienteNombre : item.equipoOriginal.gremio, item.equipoOriginal.clienteTelefono)} className="text-cyan-400 hover:text-white font-bold hover:underline transition" title="Ver ficha e historial completo">
                                    {item.equipoOriginal.origen === 'cliente' ? item.equipoOriginal.clienteNombre : item.equipoOriginal.gremio}
                                  </button>
                                  <span>• Fin: {item.fecha}</span>
                                </p>
                                
                                <div className="mt-2 flex gap-1.5 items-center flex-wrap">
                                    {esPendiente ? (
                                        <span className="bg-rose-950 border border-rose-800 text-rose-400 px-2 py-0.5 rounded text-[10px] font-bold">PENDIENTE DE PAGO</span>
                                    ) : item.estadoCobro === 'enviado_cobrar' ? (
                                        <span className="bg-slate-900 border border-slate-700 text-slate-400 px-2 py-0.5 rounded text-[10px] font-bold">GREMIO (A COBRAR)</span>
                                    ) : (
                                        <span className="bg-emerald-950 border border-emerald-800 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-bold"><i className="fa-solid fa-check mr-1"></i> COBRADO</span>
                                    )}
                                    {item.detallePagos && item.detallePagos.length > 0 ? (
                                        item.detallePagos.map((p, idxP) => (
                                            <span key={p.id || idxP} className="text-[10px] text-cyan-300 border border-cyan-500/30 bg-cyan-950/40 px-2 py-0.5 rounded font-mono">
                                                {p.metodo}: {formatDinero(p.monto, p.moneda)}
                                            </span>
                                        ))
                                    ) : (
                                        item.metodosPago && item.metodosPago.length > 0 && (
                                            <span className="text-[10px] text-slate-400 border border-slate-800 bg-slate-900 px-2 py-0.5 rounded">Vía: {item.metodosPago.join(', ')}</span>
                                        )
                                    )}
                                </div>
                              </div>
                              
                              <div className="flex flex-col items-end gap-2 w-full sm:w-auto sm:min-w-[160px] border-t sm:border-t-0 border-slate-800/60 pt-2.5 sm:pt-0">
                                <div className="text-right w-full flex sm:block justify-between items-center">
                                  <p className="text-[9px] text-slate-500 font-bold uppercase">Total Cobrado</p>
                                  <span className="font-mono font-black text-cyan-400 text-base sm:text-lg">{formatDinero(convertirParaMostrar(item.montoCobradoOriginal, item.monedaCobroOriginal, item.monedaCobroOriginal), item.monedaCobroOriginal)}</span>
                                </div>
                                
                                {item.equipoOriginal.origen === 'cliente' && (
                                    <div className="text-right w-full flex sm:block justify-between items-center border-t border-slate-800/50 pt-1">
                                      <p className="text-[9px] text-slate-400 font-bold uppercase">Tu Parte (Rep + 50%)</p>
                                      <span className="font-mono font-bold text-white text-xs">
                                          {formatDinero(convertirParaMostrar(miParteUSD, 'USD', item.monedaCobroOriginal), item.monedaCobroOriginal)}
                                      </span>
                                    </div>
                                )}

                                {esPendiente && (
                                    <div className="text-right w-full flex sm:block justify-between items-center border-t border-slate-800/50 pt-1">
                                        <p className="text-[9px] text-rose-400 font-bold uppercase">Falta pagar</p>
                                        <span className="font-mono font-bold text-rose-400 text-sm">
                                            {formatDinero(convertirParaMostrar(item.montoAdeudadoRestante !== undefined ? item.montoAdeudadoRestante : item.montoCobrado, 'USD', item.monedaCobroOriginal), item.monedaCobroOriginal)}
                                        </span>
                                    </div>
                                )}

                                {esPendiente && panelCobroReparacion.idReparacion !== item.id && (
                                    <button onClick={() => setPanelCobroReparacion({ idReparacion: item.id, metodoPago: '', montoCobro: '', monedaPago: item.monedaCobroOriginal })} className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-1.5 px-3 rounded-lg transition text-xs mt-1">Ingresar Pago</button>
                                )}

                                {panelCobroReparacion.idReparacion === item.id && (
                                    <div className="bg-slate-900 p-3 rounded-xl border border-cyan-500/50 flex flex-col gap-2 fade-in w-full sm:w-56 mt-1">
                                      <p className="text-[9px] text-cyan-400 font-bold uppercase">Monto entregado al local:</p>
                                      <div className="flex gap-1.5">
                                        <input type="number" step="any" placeholder="Ej: 50000" value={panelCobroReparacion.montoCobro} onChange={e => setPanelCobroReparacion({...panelCobroReparacion, montoCobro: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono" />
                                        <select value={panelCobroReparacion.monedaPago} onChange={e => setPanelCobroReparacion({...panelCobroReparacion, monedaPago: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-lg px-2 text-xs text-white font-bold">
                                          <option value="ARS">ARS</option><option value="USD">USD</option>
                                        </select>
                                      </div>
                                      
                                      {!mostrarInputMetodoLibre ? (
                                          <select value={panelCobroReparacion.metodoPago} onChange={e => {
                                              if (e.target.value === 'OTRO') { setMostrarInputMetodoLibre(true); setPanelCobroReparacion({...panelCobroReparacion, metodoPago: ''}); }
                                              else setPanelCobroReparacion({...panelCobroReparacion, metodoPago: e.target.value});
                                          }} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                                              <option value="">¿Método de pago?</option>
                                              {(db.historiaMetodosPago || []).map(m => <option key={m} value={m}>{m}</option>)}
                                              <option value="OTRO" className="font-bold text-cyan-400">➕ Nuevo método...</option>
                                          </select>
                                      ) : (
                                          <div className="flex gap-1.5">
                                              <input type="text" autoFocus placeholder="Ej: Tarjeta" value={panelCobroReparacion.metodoPago} onChange={e => setPanelCobroReparacion({...panelCobroReparacion, metodoPago: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs text-white" />
                                              <button type="button" onClick={() => {setMostrarInputMetodoLibre(false); setPanelCobroReparacion({...panelCobroReparacion, metodoPago: ''});}} className="bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-xs">X</button>
                                          </div>
                                      )}
                                      <div className="flex gap-1.5 pt-1">
                                        <button onClick={(e) => cobrarReparacionClienteParcial(e, item)} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1.5 rounded-lg text-xs transition">Confirmar</button>
                                        <button onClick={() => { setPanelCobroReparacion({idReparacion: null, metodoPago: '', montoCobro: '', monedaPago: 'ARS'}); setMostrarInputMetodoLibre(false); }} className="bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold">X</button>
                                      </div>
                                    </div>
                                )}
                                <div className="flex flex-wrap justify-end gap-1.5 mt-1">
                                  <button type="button" onClick={() => copiarCertificadoGarantia(item)} className={`px-2.5 py-1 rounded-lg transition-colors text-[11px] font-bold ${copiadoId === `gtia_${item.id}` ? 'bg-emerald-600 text-white' : 'bg-teal-950 hover:bg-teal-800 text-teal-300 border border-teal-500/40'}`} title="Copiar Certificado de Entrega y Garantía">
                                    <i className={`fa-solid ${copiadoId === `gtia_${item.id}` ? 'fa-check' : 'fa-shield-halved'} mr-1`}></i>
                                    {copiadoId === `gtia_${item.id}` ? '¡Copiado!' : 'Certificado'}
                                  </button>
                                  <button type="button" onClick={() => descargarPDFGarantia(item)} className="px-2.5 py-1 rounded-lg transition-colors text-[11px] font-bold bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-500/50" title="Descargar Certificado de Garantía en PDF">
                                    <i className="fa-solid fa-file-pdf text-rose-400 mr-1"></i>PDF
                                  </button>
                                  <button onClick={() => setEditandoRepHist({
                                    ...item,
                                    nuevoMonto: item.montoCobradoOriginal,
                                    nuevaMoneda: item.monedaCobroOriginal || 'USD',
                                    nuevaFalla: item.equipoOriginal?.falla || '',
                                    nuevosDiasGarantia: item.diasGarantia !== undefined ? String(item.diasGarantia) : '90'
                                  })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1 rounded-lg transition-colors text-[11px]" title="Editar precio o datos">
                                    <i className="fa-solid fa-pen mr-1"></i> Editar
                                  </button>
                                  {!esPendiente && (
                                    <button onClick={() => eliminarReparacionHistorial(item)} className="bg-slate-800 hover:bg-rose-900 text-slate-400 hover:text-rose-400 px-2.5 py-1 rounded-lg transition-colors text-[11px]">
                                      <i className="fa-solid fa-trash mr-1"></i> Borrar
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA NUEVA: GARANTÍAS Y RMA PROVEEDORES */}
              {vista === 'garantias' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  
                  {/* TARJETAS RESUMEN GARANTÍAS */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-circle-check mr-1"></i>Garantías Vigentes</p>
                      <h2 className="text-xl sm:text-2xl font-black text-emerald-400">{(db.reparacionesFin || []).filter(r => {
                          const dTot = r.diasGarantia !== undefined ? parseInt(r.diasGarantia) : (esTextoBateria(r.equipoOriginal?.falla) || esTextoBateria(r.repuestoUsado) ? 180 : 90);
                          return dTot > 0 && (dTot - calcularDiasPasados(r.fechaTimestamp)) > 15;
                      }).length}</h2>
                    </div>
                    <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-clock mr-1"></i>Por Vencer (≤15d)</p>
                      <h2 className="text-xl sm:text-2xl font-black text-rose-400">{(db.reparacionesFin || []).filter(r => {
                          const dTot = r.diasGarantia !== undefined ? parseInt(r.diasGarantia) : (esTextoBateria(r.equipoOriginal?.falla) || esTextoBateria(r.repuestoUsado) ? 180 : 90);
                          const rest = dTot - calcularDiasPasados(r.fechaTimestamp);
                          return dTot > 0 && rest > 0 && rest <= 15;
                      }).length}</h2>
                    </div>
                    <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg text-center">
                      <p className="text-[9px] sm:text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-truck-ramp-box mr-1"></i>RMA a Reclamar</p>
                      <h2 className="text-xl sm:text-2xl font-black text-amber-400">{(db.rmaProveedores || []).length}</h2>
                    </div>
                  </div>

                  {/* SECCIÓN 1: LISTA DE REPUESTOS FALLADOS PARA DEVOLVER AL PROVEEDOR (RMA) */}
                  <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 sm:p-5 shadow-lg space-y-3">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2.5">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <i className="fa-solid fa-box-archive text-amber-400"></i> Repuestos para Reclamar al Proveedor (RMA)
                        </h3>
                        <p className="text-[11px] text-slate-400">Piezas que fallaron en garantía y tenés pendientes de cambio o nota de crédito.</p>
                      </div>
                      <span className="bg-amber-950 border border-amber-700 text-amber-400 font-black px-2.5 py-1 rounded-lg text-xs">{(db.rmaProveedores || []).length} pendientes</span>
                    </div>

                    {(db.rmaProveedores || []).length === 0 ? (
                      <p className="text-center text-slate-500 py-4 text-xs font-bold border border-dashed border-slate-800 rounded-xl">No tenés repuestos fallados pendientes de reclamo.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(db.rmaProveedores || []).map(rma => (
                          <div key={rma.id} className="bg-slate-950 border border-amber-500/30 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex justify-between items-start gap-2">
                                <span className="bg-amber-950 text-amber-300 border border-amber-700/60 px-2 py-0.5 rounded text-[10px] font-black uppercase">
                                  <i className="fa-solid fa-truck-field mr-1"></i> Proveedor: {rma.proveedor}
                                </span>
                                <span className="text-[10px] text-slate-500 font-mono">{rma.fecha}</span>
                              </div>
                              <h4 className="font-black text-white text-sm mt-2">{rma.repuesto}</h4>
                              <p className="text-xs text-rose-300 mt-0.5">Falla: "{rma.motivoFalla}"</p>
                              <p className="text-[10px] text-slate-500 mt-1 font-mono">Equipo: {rma.modeloEquipo} (IMEI: {rma.imeiEquipo}) • {rma.cliente}</p>
                            </div>
                            <div className="flex gap-2 pt-2 border-t border-slate-800/80">
                              <button onClick={() => resolverRMAProveedor(rma, true)} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1.5 px-2.5 rounded-lg text-[11px] transition">
                                <i className="fa-solid fa-rotate-left mr-1"></i> Me lo repusieron (+1 Stock)
                              </button>
                              <button onClick={() => resolverRMAProveedor(rma, false)} className="bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-400 font-bold py-1.5 px-2.5 rounded-lg text-[11px] transition" title="Cerrar sin sumar stock">
                                Cerrar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECCIÓN 2: BUSCADOR Y SEMÁFORO DE GARANTÍAS DE REPARACIONES */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-white"><i className="fa-solid fa-traffic-light text-teal-400 mr-2"></i>Semáforo de Garantías de Taller</h3>
                        <p className="text-[11px] text-slate-400">3 meses general • 6 meses en baterías (verificando cargador original).</p>
                      </div>
                      <div className="flex gap-1.5 flex-wrap">
                        <button onClick={() => setFiltroGarantia({...filtroGarantia, estado: 'todas'})} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${filtroGarantia.estado === 'todas' ? 'bg-slate-700 text-white' : 'bg-slate-950 text-slate-400'}`}>Todas</button>
                        <button onClick={() => setFiltroGarantia({...filtroGarantia, estado: 'vigente'})} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${filtroGarantia.estado === 'vigente' ? 'bg-emerald-600 text-white' : 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/50'}`}>Vigentes</button>
                        <button onClick={() => setFiltroGarantia({...filtroGarantia, estado: 'por_vencer'})} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${filtroGarantia.estado === 'por_vencer' ? 'bg-rose-600 text-white' : 'bg-rose-950/60 text-rose-400 border border-rose-800/50'}`}>Por Vencer</button>
                        <button onClick={() => setFiltroGarantia({...filtroGarantia, estado: 'vencida'})} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${filtroGarantia.estado === 'vencida' ? 'bg-slate-600 text-white' : 'bg-slate-950 text-slate-500 border border-slate-800'}`}>Vencidas</button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-2.5 text-slate-500 text-xs"></i>
                        <input type="text" placeholder="Buscar por IMEI, Nombre de Cliente, Teléfono, Modelo o Repuesto..." value={filtroGarantia.busqueda} onChange={e => setFiltroGarantia({...filtroGarantia, busqueda: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-white text-xs focus:outline-none focus:border-teal-500" />
                      </div>
                      <select value={filtroGarantia.orden || 'menos_tiempo'} onChange={e => setFiltroGarantia({...filtroGarantia, orden: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-teal-500">
                        <option value="menos_tiempo">Ordenar: Menos tiempo restante</option>
                        <option value="mas_tiempo">Ordenar: Más tiempo restante</option>
                        <option value="recientes">Ordenar: Más recientes primero</option>
                        <option value="antiguas">Ordenar: Más antiguas primero</option>
                      </select>
                    </div>

                    <div className="space-y-3">
                      {garantiasProcesadas.length === 0 ? (
                        <p className="text-center text-slate-500 py-6 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">No se encontraron equipos con ese criterio.</p>
                      ) : garantiasProcesadas.map(item => {
                          const eq = item.equipoOriginal;
                          let badgeSemaforo;
                          let bordeTarjeta = 'border-slate-800';

                          if (item.diasTotales === 0) {
                              badgeSemaforo = <span className="bg-slate-800 border border-slate-700 text-slate-400 px-2.5 py-1 rounded-lg text-xs font-bold">SIN GARANTÍA</span>;
                          } else if (item.estadoSemaforo === 'vigente') {
                              bordeTarjeta = 'border-emerald-500/30';
                              badgeSemaforo = <span className="bg-emerald-950 border border-emerald-700 text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-black"><i className="fa-solid fa-circle text-[8px] mr-1.5 align-middle"></i>VIGENTE • Quedan {item.diasRestantes} días (Día {item.diasPasados}/{item.diasTotales})</span>;
                          } else if (item.estadoSemaforo === 'por_vencer') {
                              bordeTarjeta = 'border-rose-500/50';
                              badgeSemaforo = <span className="bg-rose-950 border border-rose-700 text-rose-400 px-2.5 py-1 rounded-lg text-xs font-black animate-pulse"><i className="fa-solid fa-triangle-exclamation mr-1.5"></i>QUEDA POCO • {item.diasRestantes} {item.diasRestantes === 1 ? 'día' : 'días'} (Día {item.diasPasados}/{item.diasTotales})</span>;
                          } else {
                              badgeSemaforo = <span className="bg-slate-900 border border-slate-700 text-slate-500 px-2.5 py-1 rounded-lg text-xs font-bold"><i className="fa-solid fa-ban mr-1.5"></i>GARANTÍA VENCIDA (Pasaron {item.diasPasados} de {item.diasTotales} días)</span>;
                          }

                          return (
                            <div key={item.id} className={`bg-slate-950 border ${bordeTarjeta} rounded-xl p-4 space-y-3 transition`}>
                              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-black text-white text-sm sm:text-base">{eq.modelo}</h4>
                                    <span className="bg-slate-900 border border-slate-700 text-slate-300 px-2 py-0.5 rounded text-[10px] font-mono">IMEI: {eq.imei}</span>
                                    <button type="button" onClick={() => abrirFichaCliente(eq.origen, eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio, eq.clienteTelefono)} className="text-xs font-bold text-cyan-400 hover:text-white hover:underline transition flex items-center gap-1" title="Ver historial completo de este cliente">
                                      <span>{eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio}</span>
                                      <i className="fa-solid fa-address-card text-[10px] opacity-80"></i>
                                    </button>
                                    {eq.clienteTelefono && <span className="text-[11px] text-slate-500 font-mono">({eq.clienteTelefono})</span>}
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">Entregado el {item.fecha} • Arreglo: <strong className="text-slate-300">{eq.falla}</strong></p>
                                </div>
                                {badgeSemaforo}
                              </div>

                              {/* ALERTA OBLIGATORIA DE BATERÍA (6 MESES + CARGADOR ORIGINAL) */}
                              {item.esBateria && (
                                <div className="bg-amber-950/50 border border-amber-500/40 rounded-lg px-3 py-2 flex items-center gap-2 text-amber-300 text-xs">
                                  <i className="fa-solid fa-plug-circle-exclamation text-amber-400 text-sm shrink-0"></i>
                                  <span><strong>GARANTÍA DE BATERÍA (6 MESES):</strong> Verificar sin excepción que el cliente utilice cargador original antes de cubrir la garantía.</span>
                                </div>
                              )}

                              {/* ESCUDO DE RECEPCIÓN (ESTADO VISUAL ORIGINAL Y REPUESTO) */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800/80 text-xs">
                                <div>
                                  <span className="text-[9px] font-bold text-slate-500 uppercase block">Estado Visual cuando ingresó al taller:</span>
                                  <span className="text-slate-300">{eq.estadoVisual || 'Sin observaciones'}</span>
                                  {(item.abiertoPreviamente === 'si' || eq.reparadoAntesIngreso === 'si') && (
                                    <p className="text-[11px] text-amber-300 font-bold mt-1">
                                      <i className="fa-solid fa-triangle-exclamation text-amber-400 mr-1"></i>
                                      Equipo ya abierto/manipulado previamente{item.detalleAbiertoPreviamente || eq.detalleReparadoIngreso ? `: ${item.detalleAbiertoPreviamente || eq.detalleReparadoIngreso}` : ''}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <span className="text-[9px] font-bold text-slate-500 uppercase block">Repuesto utilizado y Proveedor:</span>
                                  <span className="text-amber-400 font-bold">{item.repuestoUsado ? `${item.repuestoUsado} (Prov: ${item.repuestoProveedor || 'No especificado'})` : 'No se registró repuesto de stock'}</span>
                                </div>
                              </div>

                              {/* HISTORIAL DE VISITAS POR GARANTÍA SI TUVO */}
                              {item.historialGarantia && item.historialGarantia.length > 0 && (
                                <div className="bg-slate-900 border border-teal-500/30 rounded-lg p-2.5 space-y-1">
                                  <p className="text-[10px] font-bold text-teal-400 uppercase"><i className="fa-solid fa-clock-rotate-left mr-1"></i>Reclamos de garantía registrados en este equipo:</p>
                                  {item.historialGarantia.map(h => (
                                    <p key={h.id} className="text-[11px] text-slate-300">• <strong>{h.fecha}:</strong> "{h.motivo}" — <span className="text-slate-400">{h.solucion}</span></p>
                                  ))}
                                </div>
                              )}

                              {/* BOTÓN Y PANEL PARA INGRESAR RECLAMO DE GARANTÍA */}
                              <div className="flex flex-wrap justify-end gap-2 pt-1">
                                {panelReclamoGarantia.idReparacion !== item.id ? (
                                  <>
                                    <button type="button" onClick={() => copiarCertificadoGarantia(item)} className={`font-bold px-3 py-1.5 rounded-lg text-xs transition ${copiadoId === `gtia_${item.id}` ? 'bg-emerald-600 text-white' : 'bg-teal-950 hover:bg-teal-800 text-teal-300 border border-teal-500/40'}`}>
                                      <i className={`fa-solid ${copiadoId === `gtia_${item.id}` ? 'fa-check' : 'fa-file-shield'} mr-1.5`}></i>
                                      {copiadoId === `gtia_${item.id}` ? '¡Certificado Copiado!' : 'Copiar Certificado de Garantía'}
                                    </button>
                                    <button type="button" onClick={() => descargarPDFGarantia(item)} className="bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-500/50 font-bold px-3 py-1.5 rounded-lg text-xs transition">
                                      <i className="fa-solid fa-file-pdf text-rose-400 mr-1.5"></i>Descargar PDF
                                    </button>
                                    <button onClick={() => {
                                        const matchStock = (db.stock || []).find(s => s.cantidad > 0 && item.repuestoUsado && s.concepto.toLowerCase() === item.repuestoUsado.toLowerCase());
                                        setPanelReclamoGarantia({
                                            idReparacion: item.id,
                                            motivoFalla: '',
                                            tipoSolucion: matchStock ? 'cambio_rma' : 'ajuste',
                                            repuestoReemplazoId: matchStock ? String(matchStock.id) : ''
                                        });
                                    }} className="bg-slate-800 hover:bg-teal-700 text-slate-200 hover:text-white font-bold px-3 py-1.5 rounded-lg text-xs transition">
                                      <i className="fa-solid fa-screwdriver-wrench mr-1.5"></i>Registrar Ingreso por Garantía
                                    </button>
                                  </>
                                ) : (
                              
                                  <form onSubmit={(e) => procesarReclamoGarantia(e, item)} className="w-full bg-slate-900 border border-teal-500/50 rounded-xl p-3.5 space-y-3 fade-in">
                                    <p className="text-xs font-bold text-teal-400">Registrar atención en Garantía</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">¿Por qué falla volvió?</label>
                                        <input type="text" required placeholder="Ej: Batería se descarga / Falla táctil" value={panelReclamoGarantia.motivoFalla} onChange={e => setPanelReclamoGarantia({...panelReclamoGarantia, motivoFalla: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Acción tomada</label>
                                        <select value={panelReclamoGarantia.tipoSolucion} onChange={e => setPanelReclamoGarantia({...panelReclamoGarantia, tipoSolucion: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs font-bold">
                                          <option value="cambio_rma">Cambiar repuesto y mandar fallado a RMA Proveedor</option>
                                          <option value="ajuste">Ajuste / Limpieza en taller (Sin gastar repuesto)</option>
                                        </select>
                                      </div>
                                    </div>

                                    {panelReclamoGarantia.tipoSolucion === 'cambio_rma' && (
                                      <div>
                                        <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">Repuesto nuevo a descontar de tu Stock hoy</label>
                                        <select required value={panelReclamoGarantia.repuestoReemplazoId} onChange={e => setPanelReclamoGarantia({...panelReclamoGarantia, repuestoReemplazoId: e.target.value})} className="w-full bg-slate-950 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-white text-xs">
                                          <option value="">-- Elegí repuesto disponible en Stock --</option>
                                          {(db.stock || []).filter(s => s.cantidad > 0).map(s => (
                                            <option key={s.id} value={s.id}>{s.concepto} (Prov: {s.proveedor || 'S/P'} • Disp: {s.cantidad})</option>
                                          ))}
                                        </select>
                                      </div>
                                    )}

                                    <div className="flex gap-2 justify-end">
                                      <button type="submit" className="bg-teal-600 hover:bg-teal-500 text-white font-bold px-4 py-1.5 rounded-lg text-xs transition">Confirmar Garantía</button>
                                      <button type="button" onClick={() => setPanelReclamoGarantia({idReparacion: null, motivoFalla: '', tipoSolucion: 'cambio_rma', repuestoReemplazoId: ''})} className="bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold">Cancelar</button>
                                    </div>
                                  </form>
                                )}
                              </div>
                            </div>
                          );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA 6: DEUDAS A OTROS */}
              {vista === 'deudas' && (
                <div className="max-w-4xl mx-auto space-y-5 fade-in">
                  {(() => {
                    const pagosMes = obtenerPagosDeudasEnRango(startOfMonth, Infinity);
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-gradient-to-br from-rose-900/40 to-slate-900 border border-rose-500/30 rounded-2xl p-4 sm:p-5 shadow-lg text-center">
                          <p className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-handshake mr-1.5"></i>Total Deudas Pendientes</p>
                          <h2 className="text-2xl sm:text-3xl font-black text-white">{formatDinero(convertirParaMostrar(tDeudPenUSD, 'USD'))}</h2>
                        </div>
                        <div className="bg-gradient-to-br from-emerald-900/30 to-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 shadow-lg text-center">
                          <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-circle-check mr-1.5"></i>Pagado a Deudas (Este Mes)</p>
                          <h2 className="text-2xl sm:text-3xl font-black text-emerald-400">{formatDinero(convertirParaMostrar(pagosMes.totalUSD, 'USD'))}</h2>
                          <p className="text-[10px] text-slate-400 mt-0.5">{pagosMes.items.length} {pagosMes.items.length === 1 ? 'pago registrado' : 'pagos registrados'} este mes</p>
                        </div>
                      </div>
                    );
                  })()}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5">
                      <h3 className="text-sm font-bold text-white">Cargar Nueva Deuda / Pedir Prestado</h3>
                    </div>
                    <form onSubmit={agregarDeuda} className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input type="text" required placeholder="Acreedor (Ej: Juan)" value={nuevaDeuda.acreedor} onChange={e => setNuevaDeuda({...nuevaDeuda, acreedor: e.target.value})} className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none" />
                      <input type="text" required placeholder="Motivo (Obligatorio)" value={nuevaDeuda.motivo} onChange={e => setNuevaDeuda({...nuevaDeuda, motivo: e.target.value})} className="sm:col-span-4 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none text-xs" />
                      <div className="sm:col-span-3 flex">
                        <input type="number" step="any" required placeholder="Monto" value={nuevaDeuda.monto} onChange={e => setNuevaDeuda({...nuevaDeuda, monto: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono focus:outline-none text-xs" />
                        <select value={nuevaDeuda.moneda} onChange={e => setNuevaDeuda({...nuevaDeuda, moneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-xl px-2 py-2 text-white text-xs font-bold focus:outline-none"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                      </div>
                      <button type="submit" className="sm:col-span-2 bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-2 rounded-xl transition text-xs">Cargar</button>
                    </form>
                    <div className="space-y-3 pt-2">
                      {(db.deudas || []).length === 0 ? <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">Al día.</p> : db.deudas.map(item => (
                        <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <p className="font-black text-white text-sm sm:text-base">{item.acreedor}</p>
                              <p className="text-xs text-slate-400 italic">"{item.motivo}"</p>
                            </div>
                            <span className="font-mono font-black text-rose-500 text-lg">-{formatDinero(convertirParaMostrar(item.monto, item.moneda, monedaVisual), monedaVisual)}</span>
                          </div>

                          {pagoDeudaActivo.idDeuda === item.id ? (
                            <div className="bg-slate-900 p-3 rounded-xl border border-emerald-500/50 flex flex-col gap-2.5 fade-in">
                              <div className="flex flex-col sm:flex-row gap-2">
                                <div className="flex flex-1">
                                  <input type="number" step="any" placeholder="Monto entregado" value={pagoDeudaActivo.montoAbono} onChange={e => setPagoDeudaActivo({...pagoDeudaActivo, montoAbono: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-lg px-3 py-1.5 text-white font-mono text-xs" />
                                  <select value={pagoDeudaActivo.monedaAbono} onChange={e => setPagoDeudaActivo({...pagoDeudaActivo, monedaAbono: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-lg px-2 text-xs text-white font-bold">
                                    <option value="ARS">ARS</option><option value="USD">USD</option>
                                  </select>
                                </div>
                                <select value={pagoDeudaActivo.walletId} onChange={e => setPagoDeudaActivo({...pagoDeudaActivo, walletId: e.target.value})} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                                  <option value="">¿De qué billetera sale?</option>
                                  {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                                </select>
                              </div>
                              <div className="flex gap-2">
                                <button onClick={() => procesarPagoDeudaLibre(item)} className="flex-1 bg-emerald-600 text-white font-bold py-1.5 rounded-lg text-xs">Confirmar Pago</button>
                                <button onClick={() => setPagoDeudaActivo({idDeuda: null, walletId: '', montoAbono: '', monedaAbono: 'ARS'})} className="bg-slate-800 text-white px-3 py-1.5 rounded-lg font-bold text-xs">Cancelar</button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-between items-center border-t border-slate-800/50 pt-2.5 flex-wrap gap-2">
                              <div className="flex gap-1.5 items-center">
                                <button onClick={() => setEditandoDeuda({...item})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg text-xs"><i className="fa-solid fa-pen"></i></button>
                                <button onClick={() => {
                                    if (!window.confirm(`¿Seguro querés ELIMINAR la deuda con "${item.acreedor}" (${item.monto} ${item.moneda})?`)) return;
                                    const log = generarLog('Eliminó Deuda', `Borró la deuda de "${item.acreedor}".`, item);
                                    guardarEnNube({...db, deudas: db.deudas.filter(x => x.id !== item.id), actividad: [log, ...(db.actividad || [])].slice(0, 500)});
                                }} className="bg-rose-950 hover:bg-rose-900 text-rose-400 px-2.5 py-1 rounded-lg text-xs"><i className="fa-solid fa-trash"></i></button>
                                <button onClick={() => setDesgloseDeudaId(desgloseDeudaId === item.id ? null : item.id)} className="bg-slate-900 hover:bg-slate-800 text-rose-400 border border-rose-500/30 px-2.5 py-1 rounded-lg text-xs font-bold transition">
                                  <i className={`fa-solid ${desgloseDeudaId === item.id ? 'fa-chevron-up' : 'fa-list-ul'} mr-1.5`}></i>
                                  {desgloseDeudaId === item.id ? 'Ocultar desglose' : `Ver desglose (${(item.movimientos || []).length || 1})`}
                                </button>
                              </div>
                              <button onClick={() => setPagoDeudaActivo({ idDeuda: item.id, walletId: '', montoAbono: '', monedaAbono: monedaVisual })} className="bg-emerald-950 hover:bg-emerald-900 text-emerald-400 border border-emerald-800 px-3 py-1.5 rounded-lg text-xs font-bold transition">Abonar</button>
                            </div>
                          )}

                          {desgloseDeudaId === item.id && (
                            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 fade-in">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-1.5">
                                <i className="fa-solid fa-receipt text-rose-400 mr-1.5"></i>Historial de préstamos y abonos con {item.acreedor}
                              </p>
                              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                {(item.movimientos && item.movimientos.length > 0 ? item.movimientos : [{ id: item.id, fecha: item.fecha || '-', motivo: item.motivo, monto: item.monto, moneda: item.moneda, tipo: 'cargo' }]).map((m, idxM) => (
                                  <div key={m.id || idxM} className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 flex justify-between items-center gap-2 text-xs">
                                    <div className="min-w-0">
                                      <p className="font-bold text-white truncate">{m.motivo}</p>
                                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">{m.fecha} {!modoPrivado && `• Base: ${redondear(parseFloat(m.monto))} ${m.moneda}`}</p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className={`font-mono font-black ${m.tipo === 'abono' ? 'text-emerald-400' : 'text-rose-400'}`}>
                                        {m.tipo === 'abono' ? '-' : '+'}{formatDinero(convertirParaMostrar(m.monto, m.moneda, monedaVisual), monedaVisual)}
                                      </span>
                                      {item.movimientos && item.movimientos.length > 0 && (
                                        <button type="button" onClick={() => eliminarMovimientoDeuda(item, m, idxM)} className="bg-rose-950/80 hover:bg-rose-800 text-rose-400 hover:text-white w-6 h-6 rounded text-[10px] transition" title="Eliminar este movimiento y ajustar saldo">
                                          <i className="fa-solid fa-trash"></i>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                {/* HISTORIAL DE DEUDAS CANCELADAS Y PAGOS REALIZADOS */}
                  {(() => {
                    const archivadas = db.deudasPagadas || [];
                    const pagosTodos = obtenerPagosDeudasEnRango(0, Infinity).items;
                    const recuperadosLogs = pagosTodos.filter(p => p.esRecuperadoLog);
                    const cantTotal = archivadas.length + recuperadosLogs.length;

                    return (
                      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 shadow-lg space-y-3">
                        <button type="button" onClick={() => setMostrarDeudasPagadas(!mostrarDeudasPagadas)} className="w-full flex justify-between items-center gap-2 text-left">
                          <div>
                            <h3 className="text-sm font-bold text-white flex items-center gap-2">
                              <i className="fa-solid fa-clock-rotate-left text-emerald-400"></i> Historial de Deudas Canceladas y Pagos ({cantTotal})
                            </h3>
                            <p className="text-[11px] text-slate-400">Todas las deudas que ya saldaste quedan guardadas acá para control.</p>
                          </div>
                          <span className="bg-slate-950 border border-slate-700 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0">
                            <i className={`fa-solid ${mostrarDeudasPagadas ? 'fa-chevron-up' : 'fa-chevron-down'} mr-1.5`}></i>
                            {mostrarDeudasPagadas ? 'Ocultar' : 'Ver historial'}
                          </span>
                        </button>

                        {mostrarDeudasPagadas && (
                          <div className="space-y-2.5 pt-2 border-t border-slate-800 fade-in">
                            {cantTotal === 0 ? (
                              <p className="text-center text-slate-500 py-4 text-xs font-bold border border-dashed border-slate-800 rounded-xl">Todavía no hay deudas canceladas registradas.</p>
                            ) : (
                              <>
                                {archivadas.map(item => (
                                  <div key={item.id} className="bg-slate-950 border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                                    <div className="flex justify-between items-start gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <p className="font-black text-white text-sm">{item.acreedor}</p>
                                          <span className="bg-emerald-950 border border-emerald-500/50 text-emerald-300 px-2 py-0.5 rounded text-[9px] font-black uppercase">
                                            <i className="fa-solid fa-check mr-1"></i>SALDADA ({item.fechaCancelacion || '-'})
                                          </span>
                                        </div>
                                        <p className="text-xs text-slate-400 italic mt-0.5">"{item.motivo}"</p>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="font-mono font-black text-emerald-400 text-sm">
                                          {formatDinero(convertirParaMostrar(item.totalPagado || 0, item.moneda || 'USD', monedaVisual), monedaVisual)}
                                        </span>
                                        <button type="button" onClick={() => setDesgloseDeudaId(desgloseDeudaId === `pag_${item.id}` ? null : `pag_${item.id}`)} className="bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-emerald-500/30 px-2 py-1 rounded-lg text-[10px] font-bold">
                                          <i className={`fa-solid ${desgloseDeudaId === `pag_${item.id}` ? 'fa-chevron-up' : 'fa-list-ul'}`}></i>
                                        </button>
                                        <button type="button" onClick={() => setEditandoDeudaPagada({ tipoRegistro: 'archivada', id: item.id, acreedor: item.acreedor || '', motivo: item.motivo || '', monto: String(item.totalPagado || 0), moneda: item.moneda || 'USD' })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-6 h-6 rounded-lg text-[10px]" title="Editar deuda cancelada">
                                          <i className="fa-solid fa-pen"></i>
                                        </button>
                                        <button type="button" onClick={() => {
                                          if (!window.confirm(`¿Eliminar "${item.acreedor}" del historial de deudas canceladas?`)) return;
                                          guardarEnNube({ ...db, deudasPagadas: (db.deudasPagadas || []).filter(x => x.id !== item.id) });
                                        }} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded-lg text-[10px]" title="Quitar del historial">
                                          <i className="fa-solid fa-trash"></i>
                                        </button>
                                      </div>
                                    </div>

                                    {desgloseDeudaId === `pag_${item.id}` && (
                                      <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 space-y-1.5 fade-in">
                                        {(item.movimientos || []).map((m, idxM) => (
                                          <div key={m.id || idxM} className="bg-slate-950 border border-slate-800/80 rounded-lg p-2 flex justify-between items-center gap-2 text-xs">
                                            <div className="min-w-0">
                                              <p className="font-bold text-slate-200 truncate">{m.motivo}</p>
                                              <p className="text-[10px] text-slate-500 font-mono">{m.fecha}</p>
                                            </div>
                                            <span className={`font-mono font-black shrink-0 ${m.tipo === 'abono' ? 'text-emerald-400' : 'text-rose-400'}`}>
                                              {m.tipo === 'abono' ? '-' : '+'}{formatDinero(convertirParaMostrar(m.monto, m.moneda || item.moneda, monedaVisual), monedaVisual)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}

                                {recuperadosLogs.length > 0 && (
                                  <div className="pt-2 space-y-1.5">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                                      Pagos anteriores recuperados de Auditoría ({recuperadosLogs.length}):
                                    </p>
                                    {recuperadosLogs.map(p => (
                                      <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                                        <div className="min-w-0">
                                          <p className="font-bold text-white truncate">{p.acreedor} <span className="text-[10px] text-slate-500 font-mono ml-1">({p.fecha})</span></p>
                                          <p className="text-[11px] text-slate-400 truncate">{p.detalle}</p>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="font-mono font-black text-emerald-400 mr-1">
                                            {formatDinero(convertirParaMostrar(p.montoUSD, 'USD', monedaVisual), monedaVisual)}
                                          </span>
                                          <button type="button" onClick={() => setEditandoDeudaPagada({ tipoRegistro: 'log', logId: p.logId, acreedor: p.acreedor || '', origen: p.origen || 'Billetera', monto: String(p.montoRaw || 0), moneda: p.monedaRaw || 'ARS' })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-6 h-6 rounded-lg text-[10px]" title="Editar pago recuperado">
                                            <i className="fa-solid fa-pen"></i>
                                          </button>
                                          <button type="button" onClick={() => eliminarPagoLogDeuda(p)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded-lg text-[10px]" title="Eliminar pago del historial">
                                            <i className="fa-solid fa-trash"></i>
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* VISTA 7: DEUDAS A COBRAR */}
              {vista === 'cobrar' && (
                <div className="max-w-4xl mx-auto space-y-5 fade-in">
                  {(() => {
                    const totDesg = (db.deudasCobrar || []).reduce((acc, d) => {
                      const dg = calcularDesgloseGananciaDeuda(d);
                      acc.repUSD += dg.repuestosUSD;
                      acc.ganUSD += dg.gananciaUSD;
                      return acc;
                    }, { repUSD: 0, ganUSD: 0 });
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-gradient-to-br from-emerald-900/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-hand-holding-dollar mr-1.5"></i>Total a Cobrar</p>
                          <h2 className="text-xl sm:text-2xl font-black text-white">{formatDinero(convertirParaMostrar(tDeudCobUSD, 'USD'))}</h2>
                        </div>
                        <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-sack-dollar mr-1.5"></i>Tu Ganancia Neta / Libre</p>
                          <h2 className="text-xl sm:text-2xl font-black text-cyan-400">{formatDinero(convertirParaMostrar(totDesg.ganUSD, 'USD'))}</h2>
                          <p className="text-[9px] text-slate-500 mt-0.5">Para ingresar a tu cuenta</p>
                        </div>
                        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-microchip mr-1.5"></i>Repuestos (No es ganancia)</p>
                          <h2 className="text-xl sm:text-2xl font-black text-amber-400">{formatDinero(convertirParaMostrar(totDesg.repUSD, 'USD'))}</h2>
                          <p className="text-[9px] text-slate-500 mt-0.5">Para reponer / pagar proveedor</p>
                        </div>
                      </div>
                    );
                  })()}
                  {/* PANEL DE LIQUIDACIÓN GLOBAL DEL NEGOCIO (WA + PDF) */}
                  {(db.deudasCobrar || []).length > 0 && (() => {
                    const idsSel = obtenerIdsSeleccionadosLiqGlobal();
                    const cuentasSel = (db.deudasCobrar || []).filter(d => idsSel.includes(d.id));
                    const totGlobal = cuentasSel.reduce((acc, d) => {
                      const dg = calcularDesgloseGananciaDeuda(d);
                      acc.totUSD += dg.totalUSD;
                      acc.repUSD += dg.repuestosUSD;
                      acc.ganUSD += dg.gananciaUSD;
                      return acc;
                    }, { totUSD: 0, repUSD: 0, ganUSD: 0 });

                    return (
                      <div className="bg-slate-900 border border-purple-500/40 rounded-2xl p-4 space-y-3 shadow-lg">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
                          <div>
                            <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                              <i className="fa-solid fa-file-invoice-dollar text-purple-400"></i> Liquidación Global del Negocio ({cuentasSel.length} cuentas)
                            </h3>
                            <p className="text-[11px] text-slate-400">
                              Total seleccionado: <strong className="text-emerald-400 font-mono">{formatDinero(convertirParaMostrar(totGlobal.totUSD, 'USD'))}</strong>
                              {totGlobal.repUSD > 0.01 && (
                                <span className="ml-2 text-[10px] font-mono">
                                  (💰 Gna: <strong className="text-cyan-300">{formatDinero(convertirParaMostrar(totGlobal.ganUSD, 'USD'))}</strong> • 📦 Rep: <strong className="text-amber-300">{formatDinero(convertirParaMostrar(totGlobal.repUSD, 'USD'))}</strong>)
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
                            <button type="button" onClick={() => setMostrarPanelLiqGlobal(!mostrarPanelLiqGlobal)} className="bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-1.5 rounded-xl text-xs font-bold transition">
                              <i className={`fa-solid ${mostrarPanelLiqGlobal ? 'fa-chevron-up' : 'fa-sliders'} mr-1`}></i>Elegir cuentas
                            </button>
                            <button type="button" onClick={() => copiarLiquidacionGlobal(cuentasSel)} disabled={cuentasSel.length === 0} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-black border transition disabled:opacity-40 ${copiadoId === 'liq_global' ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-emerald-950/70 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/40'}`}>
                              <i className={`fa-solid ${copiadoId === 'liq_global' ? 'fa-check' : 'fa-copy'} mr-1.5`}></i>
                              {copiadoId === 'liq_global' ? '¡Global Copiada!' : 'Copiar Global (WA)'}
                            </button>
                            <button type="button" onClick={() => descargarPDFLiquidacion(cuentasSel, 'Liquidacion_Global_Negocio')} disabled={cuentasSel.length === 0} className="flex-1 sm:flex-initial bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-black px-3 py-1.5 rounded-xl text-xs transition shadow-md">
                              <i className="fa-solid fa-file-pdf text-rose-200 mr-1.5"></i>Descargar PDF Global
                            </button>
                          </div>
                        </div>

                        {mostrarPanelLiqGlobal && (
                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 fade-in">
                            <div className="flex justify-between items-center text-[10px]">
                              <span className="text-slate-400 font-bold uppercase">Tildá las cuentas a incluir en la liquidación global:</span>
                              <div className="flex gap-2">
                                <button type="button" onClick={() => setCuentasLiqGlobal(null)} className="text-purple-400 hover:underline font-bold">Solo Negocio</button>
                                <button type="button" onClick={() => setCuentasLiqGlobal((db.deudasCobrar || []).map(d => d.id))} className="text-cyan-400 hover:underline font-bold">Todas</button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(db.deudasCobrar || []).map(d => {
                                const activa = idsSel.includes(d.id);
                                return (
                                  <button key={d.id} type="button" onClick={() => toggleCuentaLiqGlobal(d.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition flex items-center gap-1.5 ${activa ? 'bg-purple-950/70 border-purple-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-500'}`}>
                                    <i className={`fa-solid ${activa ? 'fa-square-check text-purple-400' : 'fa-regular fa-square'}`}></i>
                                    <span>{d.deudor}</span>
                                    <span className="font-mono text-[10px] text-emerald-400">({formatDinero(convertirParaMostrar(d.monto, d.moneda, monedaVisual), monedaVisual)})</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5">
                      <h3 className="text-sm font-bold text-white">Prestar Plata Manualmente</h3>
                    </div>
                    <form onSubmit={agregarDeudaCobrar} className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input type="text" required placeholder="Deudor (Ej: Cliente X)" value={nuevaDeudaCobrar.deudor} onChange={e => setNuevaDeudaCobrar({...nuevaDeudaCobrar, deudor: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none" />
                          <input type="text" required placeholder="Motivo (Obligatorio)" value={nuevaDeudaCobrar.motivo} onChange={e => setNuevaDeudaCobrar({...nuevaDeudaCobrar, motivo: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none" />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-5 flex">
                          <input type="number" step="any" required placeholder="Monto" value={nuevaDeudaCobrar.monto} onChange={e => setNuevaDeudaCobrar({...nuevaDeudaCobrar, monto: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono text-xs focus:outline-none" />
                          <select value={nuevaDeudaCobrar.moneda} onChange={e => setNuevaDeudaCobrar({...nuevaDeudaCobrar, moneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-bold focus:outline-none"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                        </div>
                        <select required value={nuevaDeudaCobrar.walletId} onChange={e => setNuevaDeudaCobrar({...nuevaDeudaCobrar, walletId: e.target.value})} className="sm:col-span-5 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none">
                          <option value="">¿De qué billetera salió?</option>
                          {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>💳 {a.nombre} ({a.monto} {a.moneda})</option>)}
                        </select>
                        <button type="submit" className="sm:col-span-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2 rounded-xl transition text-xs">Prestar</button>
                      </div>
                    </form>
                    <div className="space-y-3 pt-2">
                      {(db.deudasCobrar || []).length === 0 ? <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">No hay cuentas por cobrar.</p> : db.deudasCobrar.map(item => {
                        const diasPasados = item.fechaTimestamp ? calcularDiasPasados(item.fechaTimestamp) : calcularDiasPasados(item.id);
                        const colorDias = diasPasados > 30 ? 'text-rose-400' : 'text-emerald-400';
                        const desg = calcularDesgloseGananciaDeuda(item);
                        const monPanel = cobroDeudaActivo.monedaCobro || monedaVisual;

                        const completarMontoCobro = (montoUSD, impTipo, destSugerido = null) => {
                          const val = monPanel === 'ARS' ? Math.round(montoUSD * db.cotizacionDolar) : redondear(montoUSD);
                          setCobroDeudaActivo(prev => ({
                            ...prev,
                            montoCobro: String(val),
                            imputacion: impTipo,
                            destinoTipo: destSugerido || prev.destinoTipo
                          }));
                        };

                        return (
                        <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <p className="font-black text-white text-sm sm:text-base">{item.deudor}</p>
                              <p className="text-xs text-slate-400 italic">"{item.motivo}"</p>
                              {!modoPrivado && <p className="text-[10px] text-slate-500 font-mono mt-0.5">Fijado en: {item.moneda === 'ARS' ? `$ ${Math.round(parseFloat(item.monto)).toLocaleString('es-AR')} ARS` : `U$D ${redondear(parseFloat(item.monto))} USD`}</p>}
                            </div>
                            <div className="text-right">
                              <span className="font-mono font-black text-emerald-400 text-lg">+{formatDinero(convertirParaMostrar(item.monto, item.moneda, monedaVisual), monedaVisual)}</span>
                              <div className="mt-1"><span className={`font-mono font-bold text-[10px] border border-slate-700 rounded px-1.5 py-0.5 ${colorDias}`}>Hace {diasPasados}d</span></div>
                            </div>
                          </div>

                          {/* SEPARACIÓN VISUAL: GANANCIA NETA vs REPUESTOS */}
                          {desg.tieneRepuestos && (
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl px-3 py-2 flex justify-between items-center gap-2">
                                <div>
                                  <span className="text-[9px] font-black text-amber-400 uppercase block">📦 Repuestos (Proveedor)</span>
                                  <span className="text-[10px] text-slate-400">No es ganancia</span>
                                </div>
                                <span className="font-mono font-black text-amber-300 text-xs sm:text-sm shrink-0">
                                  {formatDinero(convertirParaMostrar(desg.repuestosUSD, 'USD', monedaVisual), monedaVisual)}
                                </span>
                              </div>
                              <div className="bg-cyan-950/30 border border-cyan-500/40 rounded-xl px-3 py-2 flex justify-between items-center gap-2">
                                <div>
                                  <span className="text-[9px] font-black text-cyan-400 uppercase block">💰 Tu Ganancia Neta</span>
                                  <span className="text-[10px] text-slate-400">Comisión limpia</span>
                                </div>
                                <span className="font-mono font-black text-cyan-300 text-xs sm:text-sm shrink-0">
                                  {formatDinero(convertirParaMostrar(desg.gananciaUSD, 'USD', monedaVisual), monedaVisual)}
                                </span>
                              </div>
                            </div>
                          )}

                          {cobroDeudaActivo.idDeuda === item.id ? (
                            <div className="bg-slate-900 p-3.5 rounded-xl border border-indigo-500/50 flex flex-col gap-2.5 fade-in">
                              {/* ATAJOS RÁPIDOS DE MONTO (SOLO GANANCIA / SOLO REPUESTOS / TODO) */}
                              {desg.tieneRepuestos && (
                                <div className="flex flex-wrap gap-1.5 pb-1 border-b border-slate-800">
                                  {desg.gananciaUSD > 0.01 && (
                                    <button type="button" onClick={() => completarMontoCobro(desg.gananciaUSD, 'ganancia', 'billetera')} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cobroDeudaActivo.imputacion === 'ganancia' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-950 text-cyan-300 border-cyan-500/40 hover:bg-slate-800'}`}>
                                      💰 Solo Ganancia ({formatDinero(convertirParaMostrar(desg.gananciaUSD, 'USD', monPanel), monPanel)})
                                    </button>
                                  )}
                                  {desg.repuestosUSD > 0.01 && (
                                    <button type="button" onClick={() => completarMontoCobro(desg.repuestosUSD, 'repuestos')} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cobroDeudaActivo.imputacion === 'repuestos' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-950 text-amber-300 border-amber-500/40 hover:bg-slate-800'}`}>
                                      📦 Solo Repuestos ({formatDinero(convertirParaMostrar(desg.repuestosUSD, 'USD', monPanel), monPanel)})
                                    </button>
                                  )}
                                  <button type="button" onClick={() => completarMontoCobro(desg.totalUSD, 'proporcional')} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cobroDeudaActivo.imputacion === 'proporcional' ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'}`}>
                                    ✅ Todo ({formatDinero(convertirParaMostrar(desg.totalUSD, 'USD', monPanel), monPanel)})
                                  </button>
                                </div>
                              )}

                              {/* SELECTOR DE DESTINO DEL DINERO */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                <button type="button" onClick={() => setCobroDeudaActivo({...cobroDeudaActivo, destinoTipo: 'billetera'})} className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${(cobroDeudaActivo.destinoTipo || 'billetera') === 'billetera' ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                                  💳 A mi Billetera
                                </button>
                                <button type="button" onClick={() => setCobroDeudaActivo({...cobroDeudaActivo, destinoTipo: 'proveedor'})} className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${cobroDeudaActivo.destinoTipo === 'proveedor' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                                  🤝 Directo a Deuda Prov.
                                </button>
                                <button type="button" onClick={() => setCobroDeudaActivo({...cobroDeudaActivo, destinoTipo: 'externo'})} className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${cobroDeudaActivo.destinoTipo === 'externo' ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                                  📦 Pago externo (Sin bill.)
                                </button>
                              </div>

                              <div className="flex flex-col sm:flex-row gap-2">
                                <div className="flex flex-1">
                                  <input type="number" step="any" placeholder="Monto" value={cobroDeudaActivo.montoCobro} onChange={e => setCobroDeudaActivo({...cobroDeudaActivo, montoCobro: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-lg px-3 py-1.5 text-white font-mono text-xs" />
                                  <select value={cobroDeudaActivo.monedaCobro} onChange={e => setCobroDeudaActivo({...cobroDeudaActivo, monedaCobro: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-lg px-2 text-xs text-white font-bold">
                                    <option value="ARS">ARS</option><option value="USD">USD</option>
                                  </select>
                                </div>

                                {(cobroDeudaActivo.destinoTipo || 'billetera') === 'billetera' && (
                                  <select value={cobroDeudaActivo.walletId} onChange={e => setCobroDeudaActivo({...cobroDeudaActivo, walletId: e.target.value})} className="flex-1 bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white">
                                    <option value="">¿A qué billetera entró?</option>
                                    {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                                  </select>
                                )}

                                {cobroDeudaActivo.destinoTipo === 'proveedor' && (
                                  <select value={cobroDeudaActivo.deudaProveedorId || ''} onChange={e => setCobroDeudaActivo({...cobroDeudaActivo, deudaProveedorId: e.target.value})} className="flex-1 bg-slate-950 border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white">
                                    <option value="">¿A qué deuda de proveedor se descontó?</option>
                                    {(db.deudas || []).map(d => <option key={d.id} value={d.id}>{d.acreedor} (Debés: {redondear(parseFloat(d.monto))} {d.moneda})</option>)}
                                  </select>
                                )}

                                {cobroDeudaActivo.destinoTipo === 'externo' && (
                                  <div className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-400 flex items-center">
                                    Se descuenta de acá sin sumar saldo a tus billeteras.
                                  </div>
                                )}
                              </div>

                              <div className="flex gap-2">
                                <button onClick={() => procesarCobroDeudaLibre(item)} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 rounded-lg text-xs transition">Confirmar Liquidación</button>
                                <button onClick={() => setCobroDeudaActivo({idDeuda: null, destinoTipo: 'billetera', walletId: '', deudaProveedorId: '', imputacion: 'proporcional', montoCobro: '', monedaCobro: 'ARS'})} className="bg-slate-800 text-white px-3 py-1.5 rounded-lg font-bold text-xs">Cancelar</button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-between items-center border-t border-slate-800/50 pt-2.5 flex-wrap gap-2">
                              <div className="flex gap-1.5 items-center flex-wrap">
                                <button onClick={() => setEditandoDeudaCobrar({...item})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg text-xs"><i className="fa-solid fa-pen"></i></button>
                                <button onClick={() => eliminarDeudaCobrar(item)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 px-2.5 py-1 rounded-lg text-xs"><i className="fa-solid fa-trash"></i></button>
                                <button onClick={() => setDesgloseCobrarId(desgloseCobrarId === item.id ? null : item.id)} className="bg-slate-900 hover:bg-slate-800 text-cyan-400 border border-cyan-500/30 px-2.5 py-1 rounded-lg text-xs font-bold transition">
                                  <i className={`fa-solid ${desgloseCobrarId === item.id ? 'fa-chevron-up' : 'fa-list-ul'} mr-1.5`}></i>
                                  {desgloseCobrarId === item.id ? 'Ocultar desglose' : `Ver desglose (${(item.movimientos || []).length})`}
                                </button>
                                <button type="button" onClick={() => copiarLiquidacionCobrar(item)} className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${copiadoId === `liq_${item.id}` ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-900 hover:bg-slate-800 text-emerald-400 border-emerald-500/30'}`} title="Copiar detalle de liquidación para WhatsApp">
                                  <i className={`fa-solid ${copiadoId === `liq_${item.id}` ? 'fa-check' : 'fa-file-invoice-dollar'} mr-1.5`}></i>
                                  {copiadoId === `liq_${item.id}` ? '¡Copiado!' : 'Liquidación'}
                                </button>
                                <button type="button" onClick={() => descargarPDFLiquidacion([item], item.deudor)} className="px-2.5 py-1 rounded-lg text-xs font-bold border transition bg-purple-950 hover:bg-purple-800 text-purple-200 border-purple-500/50" title="Descargar Liquidación en PDF">
                                  <i className="fa-solid fa-file-pdf text-rose-400 mr-1"></i>PDF
                                </button>
                              </div>
                              <button onClick={() => setCobroDeudaActivo({ idDeuda: item.id, destinoTipo: 'billetera', walletId: '', deudaProveedorId: '', imputacion: 'proporcional', montoCobro: '', monedaCobro: item.moneda || monedaVisual })} className="bg-indigo-950 hover:bg-indigo-900 text-indigo-400 border border-indigo-800 px-3 py-1.5 rounded-lg text-xs font-bold transition">Cobrar / Abonar</button>
                            </div>
                          )}

                          {desgloseCobrarId === item.id && (
                            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 fade-in">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-1.5">
                                <i className="fa-solid fa-receipt text-cyan-400 mr-1.5"></i>Detalle de movimientos que componen este saldo
                              </p>
                              {(!item.movimientos || item.movimientos.length === 0) ? (
                                <p className="text-xs text-slate-500 py-2 text-center">Los próximos equipos o ventas que sumes a esta cuenta aparecerán detallados acá.</p>
                              ) : (
                                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                  {item.movimientos.map((m, idxM) => {
                                    const infoM = calcularDesgloseMovCobrar(item, m);
                                    return (
                                      <div key={m.id || idxM} className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 flex justify-between items-center gap-2 text-xs">
                                        <div className="min-w-0">
                                          <p className="font-bold text-white truncate">{m.titulo} <span className="text-[10px] text-slate-500 font-mono ml-1">({m.fecha})</span></p>
                                          <p className="text-[11px] text-slate-400 mt-0.5">{m.detalle}</p>
                                          {!infoM.esAbono && infoM.repUSD > 0.01 && (
                                            <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] font-mono">
                                              <span className="bg-amber-950/60 border border-amber-500/30 text-amber-300 px-1.5 py-0.2 rounded">
                                                📦 Rep: {formatDinero(convertirParaMostrar(infoM.repUSD, 'USD', monedaVisual), monedaVisual)}
                                              </span>
                                              <span className="bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 px-1.5 py-0.2 rounded">
                                                💰 Gna: {formatDinero(convertirParaMostrar(infoM.ganUSD, 'USD', monedaVisual), monedaVisual)}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className={`font-mono font-black ${m.tipo === 'abono' ? 'text-rose-400' : 'text-emerald-400'}`}>
                                            {m.tipo === 'abono' ? '-' : '+'}{formatDinero(convertirParaMostrar(m.monto !== undefined ? m.monto : m.montoUSD, m.moneda || 'USD', monedaVisual), monedaVisual)}
                                          </span>
                                          <button type="button" onClick={() => eliminarMovimientoCobrar(item, m, idxM)} className="bg-rose-950/80 hover:bg-rose-800 text-rose-400 hover:text-white w-6 h-6 rounded text-[10px] transition" title="Eliminar este movimiento y ajustar saldo">
                                            <i className="fa-solid fa-trash"></i>
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )})}
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA 8: STOCK CON PROVEEDORES, ALERTAS Y FILTRO POR LÍNEA/MODELO */}
              {vista === 'stock' && (
                <div className="max-w-4xl mx-auto space-y-5 fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-gradient-to-br from-amber-900/40 to-slate-900 border border-amber-500/30 rounded-2xl p-4 shadow-lg text-center">
                      <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-boxes-stacked mr-1.5"></i>Capital Físico en Stock</p>
                      <h2 className="text-2xl font-black text-white">{formatDinero(convertirParaMostrar(tStkUSD, 'USD'))}</h2>
                    </div>
                    <button onClick={() => setFiltroStock({...filtroStock, soloCritico: !filtroStock.soloCritico})} className={`rounded-2xl p-4 shadow-lg text-center border transition-all ${filtroStock.soloCritico ? 'bg-rose-950/80 border-rose-500 ring-2 ring-rose-500/30' : 'bg-slate-900 border-rose-500/30 hover:border-rose-500/60'}`}>
                      <p className="text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-triangle-exclamation mr-1.5"></i>Stock Crítico / A Comprar (≤ 3 unid.)</p>
                      <h2 className="text-2xl font-black text-rose-400">{stockCriticoCount} <span className="text-xs font-normal text-slate-400">{filtroStock.soloCritico ? '(Mostrando faltantes)' : '(Tocá para filtrar)'}</span></h2>
                    </button>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="border-b border-slate-800 pb-2.5 flex justify-between items-center flex-wrap gap-2">
                      <h3 className="text-sm font-bold text-white">Ingresar Repuestos y Herramientas</h3>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button type="button" onClick={() => { setTabCotizador('baterias'); setVista('cuotas'); }} className="px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 bg-slate-950 text-cyan-400 border-cyan-500/40 hover:bg-cyan-600 hover:text-white">
                          <i className="fa-solid fa-calculator"></i> Abrir Cotizador Baterías (50/50)
                        </button>
                        <button type="button" onClick={() => { setMostrarPedidoMasivo(!mostrarPedidoMasivo); }} className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${mostrarPedidoMasivo ? 'bg-amber-600 text-white border-amber-500 shadow-md' : 'bg-slate-950 text-amber-400 border-amber-500/40 hover:bg-slate-800'}`}>
                          <i className={`fa-solid ${mostrarPedidoMasivo ? 'fa-chevron-up' : 'fa-boxes-packing'}`}></i>
                          {mostrarPedidoMasivo ? 'Ocultar Pedido Completo' : '📦 Cargar Pedido Completo'}
                        </button>
                        {opcionesStock.length > 0 && <button onClick={limpiarHistoriaStock} className="text-slate-500 hover:text-amber-400 bg-slate-950 px-2 py-1 rounded border border-slate-800 text-xs" title="Limpiar memoria de nombres"><i className="fa-solid fa-eraser"></i></button>}
                      </div>
                    </div>
  
                    {/* DESPLEGABLE DE PEDIDO COMPLETO / MAYORISTA CON % DESCUENTO Y RESUMEN EN VIVO */}
                    {mostrarPedidoMasivo && (
                      <div className="bg-slate-950 border-2 border-amber-500/50 rounded-2xl p-4 space-y-4 shadow-xl fade-in">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                          <div>
                            <h4 className="text-xs font-black text-amber-400 uppercase tracking-wider"><i className="fa-solid fa-clipboard-list mr-1.5"></i>Armador de Pedido Completo / Mayorista</h4>
                            <p className="text-[11px] text-slate-400">Cargá todos los modelos con su precio de lista: el sistema calcula el descuento y recargo batería por batería.</p>
                          </div>
                          {pedidoMasivo.items.length > 0 && (
                            <button type="button" onClick={() => { if(window.confirm('¿Vaciar la lista del pedido actual?')) setPedidoMasivo({...pedidoMasivo, items: []}); }} className="text-[10px] text-rose-400 hover:underline font-bold">Vaciar lista</button>
                          )}
                        </div>

                        {/* PASO 1: CONDICIONES GENERALES DEL PROVEEDOR */}
                        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                          <div className="col-span-2 sm:col-span-4">
                            <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">1. Proveedor del Pedido</label>
                            {!pedidoMasivo.inputProvLibre ? (
                              <select value={pedidoMasivo.proveedor} onChange={e => {
                                if (e.target.value === 'OTRO') setPedidoMasivo({...pedidoMasivo, inputProvLibre: true, proveedor: ''});
                                else setPedidoMasivo({...pedidoMasivo, proveedor: e.target.value});
                              }} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs">
                                <option value="">-- Seleccionar Proveedor --</option>
                                {opcionesProveedores.map(pr => <option key={pr} value={pr}>{pr}</option>)}
                                <option value="OTRO" className="font-bold text-amber-400">➕ Nuevo proveedor...</option>
                              </select>
                            ) : (
                              <div className="flex gap-1">
                                <input type="text" placeholder="Nombre proveedor..." value={pedidoMasivo.proveedor} onChange={e => setPedidoMasivo({...pedidoMasivo, proveedor: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-amber-500 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                                <button type="button" onClick={() => setPedidoMasivo({...pedidoMasivo, inputProvLibre: false, proveedor: ''})} className="bg-slate-800 text-white px-2 rounded-lg text-xs">X</button>
                              </div>
                            )}
                          </div>

                          <div className="col-span-1 sm:col-span-2">
                            <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Moneda Lista</label>
                            <select value={pedidoMasivo.moneda} onChange={e => setPedidoMasivo({...pedidoMasivo, moneda: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs font-bold">
                              <option value="USD">USD</option>
                              <option value="ARS">ARS</option>
                            </select>
                          </div>

                          <div className="col-span-1 sm:col-span-2">
                            <label className="text-[9px] font-bold text-emerald-400 uppercase block mb-1">% Descuento</label>
                            <input type="number" step="any" placeholder="Ej: 10 (10%)" value={pedidoMasivo.descuentoPorc} onChange={e => setPedidoMasivo({...pedidoMasivo, descuentoPorc: e.target.value})} className="w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-emerald-400 font-mono font-bold text-xs" />
                          </div>

                          <div className="col-span-1 sm:col-span-2">
                            <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">Dólar Prov. (Opc.)</label>
                            <input type="number" step="any" placeholder={`Vacío = $${db.cotizacionDolar}`} value={pedidoMasivo.dolarProveedor} onChange={e => setPedidoMasivo({...pedidoMasivo, dolarProveedor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs" />
                          </div>

                          <div className="col-span-1 sm:col-span-2">
                            <label className="text-[9px] font-bold text-rose-400 uppercase block mb-1">% Recargo Transf.</label>
                            <input type="number" step="any" placeholder="Ej: 2 (2%)" value={pedidoMasivo.recargoPorc} onChange={e => setPedidoMasivo({...pedidoMasivo, recargoPorc: e.target.value})} className="w-full bg-slate-950 border border-rose-500/40 rounded-lg px-2.5 py-1.5 text-rose-300 font-mono text-xs" />
                          </div>
                        </div>

                        {/* PASO 2: AGREGAR FILAS DE REPUESTOS AL PEDIDO */}
                        <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-5">
                            <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">2. Modelo / Repuesto a sumar</label>
                            {!pedidoMasivo.inputConceptoLibre ? (
                              <select value={pedidoMasivo.itemConcepto} onChange={e => {
                                if (e.target.value === 'OTRO') setPedidoMasivo({...pedidoMasivo, inputConceptoLibre: true, itemConcepto: ''});
                                else setPedidoMasivo({...pedidoMasivo, itemConcepto: e.target.value});
                              }} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs">
                                <option value="">-- Elegir de memoria --</option>
                                {opcionesStock.map(op => <option key={op} value={op}>{op}</option>)}
                                <option value="OTRO" className="font-bold text-amber-400">➕ Escribir modelo nuevo...</option>
                              </select>
                            ) : (
                              <div className="flex gap-1">
                                <input type="text" placeholder="Ej: Batería iPhone 13 Pro" value={pedidoMasivo.itemConcepto} onChange={e => setPedidoMasivo({...pedidoMasivo, itemConcepto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-amber-500 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                                <button type="button" onClick={() => setPedidoMasivo({...pedidoMasivo, inputConceptoLibre: false, itemConcepto: ''})} className="bg-slate-800 text-white px-2 rounded-lg text-xs">X</button>
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-2">
                            <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Unidades</label>
                            <input type="number" min="1" value={pedidoMasivo.itemCantidad} onChange={e => setPedidoMasivo({...pedidoMasivo, itemCantidad: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-center text-xs" />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Precio Lista Unit. ({pedidoMasivo.moneda})</label>
                            <input type="number" step="any" placeholder="Precio sin desc." value={pedidoMasivo.itemMonto} onChange={e => setPedidoMasivo({...pedidoMasivo, itemMonto: e.target.value})} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarItemAPedidoMasivo(); } }} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs" />
                          </div>

                          <button type="button" onClick={agregarItemAPedidoMasivo} className="sm:col-span-2 bg-amber-600 hover:bg-amber-500 text-white font-bold py-1.5 px-3 rounded-lg text-xs transition h-[32px]">
                            <i className="fa-solid fa-plus mr-1"></i> Sumar
                          </button>
                        </div>

                        {/* PASO 3: RESUMEN EN VIVO Y PRECIO REAL BATERÍA POR BATERÍA */}
                        {pedidoMasivo.items.length > 0 && (() => {
                          const descP = parseFloat(pedidoMasivo.descuentoPorc) || 0;
                          const recP = parseFloat(pedidoMasivo.recargoPorc) || 0;
                          const dProv = parseFloat(pedidoMasivo.dolarProveedor) || 0;
                          const dSist = parseFloat(db.cotizacionDolar) || 1500;
                          const dUsado = dProv > 0 ? dProv : dSist;
                          const fDesc = Math.max(0, 1 - (descP / 100));
                          const fRec = 1 + (recP / 100);

                          const totalUnid = pedidoMasivo.items.reduce((acc, i) => acc + parseInt(i.cantidad), 0);
                          const subLista = pedidoMasivo.items.reduce((acc, i) => acc + (parseFloat(i.precioLista) * parseInt(i.cantidad)), 0);
                          const montoAhorrado = subLista * (1 - fDesc);
                          const subConDesc = subLista * fDesc;

                          // Paso a paso real: (Subtotal con descuento * Dólar Proveedor) + % Recargo en ARS -> dividido Dólar Sistema
                          const subEnARS = pedidoMasivo.moneda === 'USD' ? (subConDesc * dUsado) : subConDesc;
                          const montoRecargoARS = subEnARS * (fRec - 1);
                          const totalFinalARS = Math.round(subEnARS * fRec);
                          const totalFinalSistemaUSD = pedidoMasivo.moneda === 'USD'
                            ? redondear((subEnARS * fRec) / dSist)
                            : Math.round(subEnARS * fRec);

                          return (
                            <div className="space-y-3 pt-1">
                              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                {pedidoMasivo.items.map(it => {
                                  const pLista = parseFloat(it.precioLista);
                                  const pConDesc = pLista * fDesc;
                                  const pEnARS = pedidoMasivo.moneda === 'USD' ? (pConDesc * dUsado * fRec) : (pConDesc * fRec);
                                  const pFinalARS = Math.round(pEnARS);
                                  const pFinalSistema = pedidoMasivo.moneda === 'USD' ? redondear(pEnARS / dSist) : Math.round(pEnARS);
                                  return (
                                    <div key={it.idTemp} className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs">
                                      <div className="min-w-0">
                                        <p className="font-bold text-white">{it.concepto}</p>
                                        <p className="text-[11px] text-slate-400 font-mono">
                                          Lista: {pLista} {pedidoMasivo.moneda} {descP > 0 ? `(-${descP}% = ${redondear(pConDesc)} ${pedidoMasivo.moneda})` : ''}
                                          <span className="text-emerald-400 font-bold ml-2">
                                            ➔ Real Sistema: {pFinalSistema} {pedidoMasivo.moneda} c/u (${pFinalARS.toLocaleString('es-AR')} ARS)
                                          </span>
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                        <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg overflow-hidden">
                                          <button type="button" onClick={() => cambiarCantItemPedidoMasivo(it.idTemp, -1)} className="px-2 py-0.5 hover:bg-slate-800 text-slate-300 font-bold">-</button>
                                          <span className="px-2.5 py-0.5 font-mono font-black text-amber-400 text-xs border-x border-slate-700">{it.cantidad}</span>
                                          <button type="button" onClick={() => cambiarCantItemPedidoMasivo(it.idTemp, 1)} className="px-2 py-0.5 hover:bg-slate-800 text-slate-300 font-bold">+</button>
                                        </div>
                                        <button type="button" onClick={() => quitarItemDePedidoMasivo(it.idTemp)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded-lg text-xs"><i className="fa-solid fa-trash"></i></button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* TABLERO DE VERIFICACIÓN DE TOTALES */}
                              <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Total Unidades</span>
                                  <span className="font-mono font-black text-white text-sm">{totalUnid} unid.</span>
                                </div>
                                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Subtotal Lista</span>
                                  <span className="font-mono font-bold text-slate-300 text-xs">{redondear(subLista)} {pedidoMasivo.moneda}</span>
                                </div>
                                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                                  <span className="text-[9px] font-bold text-emerald-400 uppercase block">Con Desc. (-{descP || 0}%)</span>
                                  <span className="font-mono font-bold text-emerald-400 text-xs">{redondear(subConDesc)} {pedidoMasivo.moneda}</span>
                                  <span className="text-[9px] text-slate-500 font-mono block">Ahorro: {redondear(montoAhorrado)}</span>
                                </div>
                                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                                  <span className="text-[9px] font-bold text-rose-400 uppercase block">Recargo (+{recP || 0}%)</span>
                                  <span className="font-mono font-bold text-rose-400 text-xs">+${Math.round(montoRecargoARS).toLocaleString('es-AR')} ARS</span>
                                  <span className="text-[9px] text-slate-500 font-mono block">Dólar Prov: ${dUsado}</span>
                                </div>
                                <div className="col-span-2 sm:col-span-1 bg-amber-950/40 p-2 rounded-lg border border-amber-500/50">
                                  <span className="text-[9px] font-black text-amber-300 uppercase block">Costo Real (Dólar ${dSist})</span>
                                  <span className="font-mono font-black text-amber-400 text-xs block">{totalFinalSistemaUSD} {pedidoMasivo.moneda}</span>
                                  <span className="font-mono font-bold text-white text-[10px]">$ {totalFinalARS.toLocaleString('es-AR')} ARS</span>
                                </div>
                              </div>

                              {/* PASO 4: FORMA DE PAGO Y CONFIRMAR PEDIDO COMPLETO */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <button type="button" onClick={() => setPedidoMasivo({...pedidoMasivo, modalidadPago: 'billetera'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${pedidoMasivo.modalidadPago === 'billetera' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>
                                  💳 Pagar desde Billetera
                                </button>
                                <button type="button" onClick={() => setPedidoMasivo({...pedidoMasivo, modalidadPago: 'deuda'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${pedidoMasivo.modalidadPago === 'deuda' ? 'bg-rose-600 text-white border-rose-500' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>
                                  🤝 Anotar en Deudas a Otros
                                </button>
                                <button type="button" onClick={() => setPedidoMasivo({...pedidoMasivo, modalidadPago: 'solo_stock'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${pedidoMasivo.modalidadPago === 'solo_stock' ? 'bg-slate-700 text-white border-slate-600' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>
                                  📦 Solo sumar Stock
                                </button>
                              </div>

                              <div className="flex flex-col sm:flex-row gap-2.5">
                                {pedidoMasivo.modalidadPago === 'billetera' && (
                                  <select value={pedidoMasivo.walletId} onChange={e => setPedidoMasivo({...pedidoMasivo, walletId: e.target.value})} className="flex-1 bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold">
                                    <option value="">-- ¿De qué billetera sale el pago total? --</option>
                                    {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>💳 {a.nombre} ({a.monto} {a.moneda})</option>)}
                                  </select>
                                )}
                                <button type="button" onClick={confirmarPedidoMasivoCompleto} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 px-4 rounded-xl text-xs transition shadow-lg">
                                  <i className="fa-solid fa-check-double mr-1.5"></i>Confirmar e Ingresar Pedido ({totalUnid} unid.)
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                    
                    <form onSubmit={agregarStock} className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Repuesto</label>
                          {!mostrarInputStockLibre ? (
                            <select value={nuevoStock.concepto} onChange={e => {
                                if (e.target.value === 'OTRO') { setMostrarInputStockLibre(true); setNuevoStock({...nuevoStock, concepto: ''}); }
                                else setNuevoStock({...nuevoStock, concepto: e.target.value});
                            }} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500">
                              <option value="">-- Buscar en memoria --</option>
                              {opcionesStock.map(op => <option key={op} value={op}>{op}</option>)}
                              <option value="OTRO" className="font-bold text-amber-400">➕ Escribir nuevo...</option>
                            </select>
                          ) : (
                            <div className="flex gap-1.5 fade-in">
                              <input type="text" required autoFocus placeholder="Ej: Batería iPhone 15 Pro" value={nuevoStock.concepto} onChange={e => setNuevoStock({...nuevoStock, concepto: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-amber-500 rounded-xl px-3 py-2 text-white text-xs focus:outline-none" />
                              <button type="button" onClick={() => {setMostrarInputStockLibre(false); setNuevoStock({...nuevoStock, concepto: ''});}} className="bg-slate-800 text-white px-2.5 py-2 rounded-xl text-xs"><i className="fa-solid fa-xmark"></i></button>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">Proveedor de origen</label>
                          {!mostrarInputProveedorLibre ? (
                            <select required value={nuevoStock.proveedor} onChange={e => {
                                if (e.target.value === 'OTRO') { setMostrarInputProveedorLibre(true); setNuevoStock({...nuevoStock, proveedor: ''}); }
                                else setNuevoStock({...nuevoStock, proveedor: e.target.value});
                            }} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500">
                              <option value="">-- Seleccionar Proveedor --</option>
                              {opcionesProveedores.map(pr => <option key={pr} value={pr}>{pr}</option>)}
                              <option value="OTRO" className="font-bold text-amber-400">➕ Agregar proveedor...</option>
                            </select>
                          ) : (
                            <div className="flex gap-1.5 fade-in">
                              <input type="text" required autoFocus placeholder="Nombre del proveedor..." value={nuevoStock.proveedor} onChange={e => setNuevoStock({...nuevoStock, proveedor: e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-amber-500 rounded-xl px-3 py-2 text-white text-xs focus:outline-none" />
                              <button type="button" onClick={() => {setMostrarInputProveedorLibre(false); setNuevoStock({...nuevoStock, proveedor: ''});}} className="bg-slate-800 text-white px-2.5 py-2 rounded-xl text-xs"><i className="fa-solid fa-xmark"></i></button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="col-span-1 sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Cantidad</label>
                          <input type="number" min="1" required placeholder="Cant." value={nuevoStock.cantidad} onChange={e => setNuevoStock({...nuevoStock, cantidad: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-center text-xs" />
                        </div>
                        <div className="col-span-1 sm:col-span-4">
                          <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Costo Unitario Lista</label>
                          <div className="flex">
                            <input type="number" step="any" required placeholder="Costo Unit." value={nuevoStock.monto} onChange={e => setNuevoStock({...nuevoStock, monto: e.target.value})} className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-l-xl px-3 py-2 text-white font-mono text-xs" />
                            <select value={nuevoStock.moneda} onChange={e => setNuevoStock({...nuevoStock, moneda: e.target.value})} className="bg-slate-900 border border-slate-700 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                          </div>
                        </div>
                        <div className="col-span-1 sm:col-span-3">
                          <label className="text-[10px] font-bold text-amber-400/90 uppercase block mb-1">Dólar Proveedor (Opc.)</label>
                          <input type="number" step="any" placeholder={`Vacío = $${db.cotizacionDolar}`} value={nuevoStock.dolarProveedor || ''} onChange={e => setNuevoStock({...nuevoStock, dolarProveedor: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-xs" />
                        </div>
                        <div className="col-span-1 sm:col-span-3">
                          <label className="text-[10px] font-bold text-amber-400/90 uppercase block mb-1">% Recargo Transf. (Opc.)</label>
                          <input type="number" step="any" placeholder="Ej: 2 (para 2%)" value={nuevoStock.recargoPorc || ''} onChange={e => setNuevoStock({...nuevoStock, recargoPorc: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-xs" />
                        </div>
                      </div>

                      {/* MODALIDAD DE PAGO Y VISTA PREVIA DEL DESCUENTO EXACTO */}
                      <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button type="button" onClick={() => setNuevoStock({...nuevoStock, modalidadPago: 'billetera'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${(!nuevoStock.modalidadPago || nuevoStock.modalidadPago === 'billetera') ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}`}>
                            💳 Pagar desde Billetera
                          </button>
                          <button type="button" onClick={() => setNuevoStock({...nuevoStock, modalidadPago: 'deuda'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${nuevoStock.modalidadPago === 'deuda' ? 'bg-rose-600 text-white border-rose-500' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}`}>
                            🤝 Anotar en Deudas a Otros
                          </button>
                          <button type="button" onClick={() => setNuevoStock({...nuevoStock, modalidadPago: 'solo_stock'})} className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${nuevoStock.modalidadPago === 'solo_stock' ? 'bg-slate-700 text-white border-slate-600' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}`}>
                            📦 Solo sumar Stock (Sin mover $)
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                          {(!nuevoStock.modalidadPago || nuevoStock.modalidadPago === 'billetera') && (
                            <div className="sm:col-span-5">
                              <select required value={nuevoStock.walletId || ''} onChange={e => setNuevoStock({...nuevoStock, walletId: e.target.value})} className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none">
                                <option value="">-- ¿De qué billetera sale el pago? --</option>
                                {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>💳 {a.nombre} ({a.monto} {a.moneda})</option>)}
                              </select>
                            </div>
                          )}

                          <div className={`${(!nuevoStock.modalidadPago || nuevoStock.modalidadPago === 'billetera') ? 'sm:col-span-4' : 'sm:col-span-9'} bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-1.5 flex justify-between items-center text-xs`}>
                            <span className="text-[10px] font-bold text-slate-400 uppercase">Total real compra:</span>
                            <span className="font-mono font-black text-amber-400">
                              {(() => {
                                const c = parseInt(nuevoStock.cantidad) || 1;
                                const p = parseFloat(nuevoStock.monto) || 0;
                                const r = 1 + ((parseFloat(nuevoStock.recargoPorc) || 0) / 100);
                                const dProv = parseFloat(nuevoStock.dolarProveedor) || 0;
                                if (nuevoStock.moneda === 'USD' && dProv > 0) {
                                  return `$ ${Math.round(c * p * dProv * r).toLocaleString('es-AR')} ARS`;
                                }
                                if (nuevoStock.moneda === 'ARS') {
                                  return `$ ${Math.round(c * p * r).toLocaleString('es-AR')} ARS`;
                                }
                                return `U$D ${redondear(c * p * r).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
                              })()}
                            </span>
                          </div>

                          <button type="submit" className="sm:col-span-3 bg-amber-600 hover:bg-amber-500 text-white font-bold px-3 py-2 rounded-xl transition text-xs h-[36px] shadow-md"><i className="fa-solid fa-plus mr-1"></i> Ingresar Stock</button>
                        </div>
                      </div>
                    </form>

                    {/* BUSCADOR POR LÍNEA / MODELO, ORDENAMIENTO Y LISTA DE COMPRAS */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-500 text-xs"></i>
                          <input type="text" placeholder="Filtrar por modelo, proveedor o fecha (Ej: 13 Pro, 14 Pro Max...)" value={filtroStock.busqueda} onChange={e => setFiltroStock({...filtroStock, busqueda: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500" />
                        </div>
                        <select value={filtroStock.orden || 'modelo_az'} onChange={e => setFiltroStock({...filtroStock, orden: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs font-bold focus:outline-none focus:border-amber-500">
                          <option value="modelo_az">Ordenar: Por Modelo (A-Z)</option>
                          <option value="antiguos">Ordenar: Más antiguos primero</option>
                          <option value="recientes">Ordenar: Más recientes primero</option>
                          <option value="menor_stock">Ordenar: Menor stock primero</option>
                          <option value="mayor_stock">Ordenar: Mayor stock primero</option>
                        </select>
                        <button type="button" onClick={() => setFiltroStock({...filtroStock, soloCritico: !filtroStock.soloCritico})} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 ${filtroStock.soloCritico ? 'bg-rose-600 text-white' : 'bg-rose-950/60 text-rose-400 border border-rose-800/60 hover:bg-rose-900/60'}`}>
                          <i className="fa-solid fa-cart-plus mr-1.5"></i>Lista de Compras ({stockCriticoCount})
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">Línea rápida:</span>
                        {['Todos', '11', '12', '13', '14', '15', '16'].map(linea => {
                          const activo = (linea === 'Todos' && filtroStock.busqueda === '') || filtroStock.busqueda === linea;
                          return (
                            <button key={linea} type="button" onClick={() => setFiltroStock({...filtroStock, busqueda: linea === 'Todos' ? '' : linea})} className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${activo ? 'bg-amber-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                              {linea === 'Todos' ? 'Todos' : `iPhone ${linea}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      {stockFiltrado.length === 0 ? (
                        <p className="text-center text-slate-500 py-5 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">
                          {filtroStock.soloCritico ? '¡Excelente! No tenés modelos en stock crítico.' : 'No hay repuestos que coincidan con ese filtro.'}
                        </p>
                      ) : stockFiltrado.map(grupo => {
                        const cantTotal = grupo.cantidadTotal;
                        const esAgotado = cantTotal === 0;
                        const esBajo = cantTotal > 0 && cantTotal <= 3;
                        const loteParaRestar = grupo.lotes.find(l => parseInt(l.cantidad) > 0) || grupo.lotes[0];
                        const loteParaSumar = grupo.lotes[grupo.lotes.length - 1];
                        const abierto = desgloseStockKey === grupo.key;

                        return (
                        <div key={grupo.key} className={`bg-slate-950 border rounded-xl p-3.5 space-y-3 transition ${esAgotado ? 'border-rose-500/70' : esBajo ? 'border-rose-500/40' : 'border-slate-800'}`}>
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-black text-white text-sm sm:text-base">{grupo.concepto}</p>
                                <span className="bg-slate-900 border border-slate-700 text-slate-300 px-2 py-0.5 rounded text-[10px] font-bold">
                                  {grupo.lotes.length} {grupo.lotes.length === 1 ? 'ingreso' : 'ingresos / lotes'}
                                </span>
                                {(() => {
                                  const ord = [...grupo.lotes].sort((a, b) => a.id - b.id);
                                  const ult = ord[ord.length - 1];
                                  if (!ult) return null;
                                  const cUltUSD = aUSDBase(ult.monto, ult.moneda, db.cotizacionDolar);
                                  let badgeInflacion = null;
                                  if (ord.length >= 2) {
                                    const ant = ord[ord.length - 2];
                                    const cAntUSD = aUSDBase(ant.monto, ant.moneda, db.cotizacionDolar);
                                    const diffUSD = cUltUSD - cAntUSD;
                                    const porc = cAntUSD > 0 ? (diffUSD / cAntUSD) * 100 : 0;
                                    if (diffUSD > 0.01) {
                                      badgeInflacion = (
                                        <span className="bg-rose-950/80 border border-rose-500/50 text-rose-300 px-2 py-0.5 rounded text-[10px] font-mono font-bold" title={`Lote anterior: U$D ${redondear(cAntUSD)} → Último lote: U$D ${redondear(cUltUSD)}`}>
                                          📈 +U$D {redondear(diffUSD)} (+{porc.toFixed(1)}%) vs ant.
                                        </span>
                                      );
                                    } else if (diffUSD < -0.01) {
                                      badgeInflacion = (
                                        <span className="bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-mono font-bold" title={`Lote anterior: U$D ${redondear(cAntUSD)} → Último lote: U$D ${redondear(cUltUSD)}`}>
                                          📉 -U$D {redondear(Math.abs(diffUSD))} ({porc.toFixed(1)}%) vs ant.
                                        </span>
                                      );
                                    } else {
                                      badgeInflacion = (
                                        <span className="bg-slate-900 border border-slate-700 text-slate-400 px-2 py-0.5 rounded text-[10px] font-mono">
                                          = Mismo costo ant.
                                        </span>
                                      );
                                    }
                                  }
                                  return (
                                    <>
                                      <span className="bg-slate-900 border border-emerald-500/30 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-mono font-bold">
                                        Últ: U$D {redondear(cUltUSD)}
                                      </span>
                                      {badgeInflacion}
                                    </>
                                  );
                                })()}
                                {esAgotado && <span className="bg-rose-600 text-white px-2 py-0.5 rounded text-[10px] font-black uppercase animate-pulse">SIN STOCK</span>}
                                {esBajo && <span className="bg-rose-950 border border-rose-700 text-rose-400 px-2 py-0.5 rounded text-[10px] font-black uppercase">STOCK BAJO</span>}
                              </div>
                              <p className="text-[11px] text-amber-400/90 mt-0.5">
                                <i className="fa-solid fa-truck-field mr-1"></i>Proveedores: {grupo.proveedoresList.join(' • ') || 'Sin especificar'}
                              </p>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-2.5">
                              <button type="button" onClick={() => setDesgloseStockKey(abierto ? null : grupo.key)} className="bg-slate-900 hover:bg-slate-800 text-amber-400 border border-amber-500/30 px-2.5 py-1 rounded-lg text-xs font-bold transition">
                                <i className={`fa-solid ${abierto ? 'fa-chevron-up' : 'fa-layer-group'} mr-1.5`}></i>
                                {abierto ? 'Ocultar lotes' : `Ver lotes (${grupo.lotes.length})`}
                              </button>

                              <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden shrink-0" title="Descuenta del lote más antiguo / Suma al más reciente">
                                <button onClick={() => modificarCantidadStock(loteParaRestar.id, -1)} className="px-2.5 py-1 hover:bg-slate-800 text-slate-300 font-bold"><i className="fa-solid fa-minus text-[10px]"></i></button>
                                <span className={`px-3 py-1 font-mono font-black border-x border-slate-700 bg-slate-950 text-xs min-w-[38px] text-center ${cantTotal <= 3 ? 'text-rose-400' : 'text-amber-400'}`}>{cantTotal}</span>
                                <button onClick={() => modificarCantidadStock(loteParaSumar.id, 1)} className="px-2.5 py-1 hover:bg-slate-800 text-slate-300 font-bold"><i className="fa-solid fa-plus text-[10px]"></i></button>
                              </div>
                            </div>
                          </div>

                          {abierto && (
                            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 fade-in">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-1.5">
                                <i className="fa-solid fa-boxes-packing text-amber-400 mr-1.5"></i>Desglose de ingresos por proveedor y fecha
                              </p>
                              <div className="space-y-1.5">
                                {grupo.lotes.map(lote => (
                                  <div key={lote.id} className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs">
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-amber-400"><i className="fa-solid fa-truck-field mr-1"></i>{lote.proveedor || 'Sin proveedor'}</span>
                                        <span className="bg-slate-900 border border-slate-800 text-slate-400 px-2 py-0.5 rounded text-[10px] font-mono">Ingreso: {lote.fechaLote}</span>
                                      </div>
                                      {!modoPrivado && <p className="text-[10px] text-slate-500 font-mono mt-0.5">Costo: {lote.monto} {lote.moneda} (Eq: {formatDinero(convertirParaMostrar(lote.monto, lote.moneda))} c/u)</p>}
                                    </div>
                                    <div className="flex items-center gap-2 self-end sm:self-center">
                                      <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden">
                                        <button onClick={() => modificarCantidadStock(lote.id, -1)} className="px-2 py-0.5 hover:bg-slate-800 text-slate-300 font-bold"><i className="fa-solid fa-minus text-[9px]"></i></button>
                                        <span className="px-2.5 py-0.5 font-mono font-bold text-white border-x border-slate-700 bg-slate-950 text-xs">{lote.cantidad}</span>
                                        <button onClick={() => modificarCantidadStock(lote.id, 1)} className="px-2 py-0.5 hover:bg-slate-800 text-slate-300 font-bold"><i className="fa-solid fa-plus text-[9px]"></i></button>
                                      </div>
                                      <button onClick={() => setEditandoStock({...lote, proveedor: lote.proveedor || ''})} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-pen"></i></button>
                                      <button onClick={() => {
                                          if (window.confirm(`¿Eliminar este lote de "${lote.concepto}" (${lote.proveedor})?`)) {
                                              const log = generarLog('Eliminó Lote de Stock', `Eliminó lote de "${lote.concepto}" (${lote.proveedor}).`, lote);
                                              guardarEnNube({...db, stock: db.stock.filter(x => x.id !== lote.id), actividad: [log, ...(db.actividad || [])].slice(0, 500)});
                                          }
                                      }} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded text-[10px]"><i className="fa-solid fa-trash"></i></button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )})}
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA NUEVA: CENTRO DE ESTADÍSTICAS Y BALANCE MENSUAL */}
              {vista === 'estadisticas' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">

                  {/* SELECTOR DE PESTAÑA SUPERIOR */}
                  <div className="bg-slate-900 border border-slate-800 p-1.5 rounded-2xl grid grid-cols-3 gap-1.5 shadow-lg">
                    <button type="button" onClick={() => setTabStats('balance')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabStats === 'balance' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-sack-dollar"></i> <span>Balance Mensual</span>
                    </button>
                    <button type="button" onClick={() => setTabStats('proyeccion')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabStats === 'proyeccion' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>Patrimonio y Proyección</span>
                    </button>
                    <button type="button" onClick={() => setTabStats('baterias')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabStats === 'baterias' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-battery-full"></i> <span>Rotación Baterías</span>
                    </button>
                  </div>

                  {/* PESTAÑA 1: BALANCE MENSUAL Y ESTADÍSTICAS DEL NEGOCIO */}
                  {tabStats === 'balance' && (
                    <div className="space-y-5 fade-in">
                      {/* FILTRO DE PERÍODO + BOTÓN PDF CIERRE MENSUAL */}
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-lg">
                        <div>
                          <h3 className="text-xs font-black text-white uppercase tracking-wider"><i className="fa-solid fa-scale-unbalanced-flip text-purple-400 mr-1.5"></i>Rendimiento Real — {balanceFinanciero.nombrePeriodoTexto}</h3>
                          <p className="text-[11px] text-slate-400">Escalón 1: Rentabilidad del negocio • Escalón 2: Ahorro personal neto.</p>
                        </div>
                        <div className="flex gap-1.5 flex-wrap w-full sm:w-auto items-center">
                          {[
                            { id: 'mes_actual', label: 'Este Mes' },
                            { id: 'mes_anterior', label: 'Mes Anterior' },
                            { id: 'ultimos_30', label: 'Últ. 30 Días' },
                            { id: 'historico', label: 'Histórico' }
                          ].map(p => (
                            <button key={p.id} type="button" onClick={() => setPeriodoBalance(p.id)} className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${periodoBalance === p.id ? 'bg-purple-600 text-white shadow' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'}`}>
                              {p.label}
                            </button>
                          ))}
                          <button type="button" onClick={descargarPDFCierreMensual} className="w-full sm:w-auto bg-purple-950 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/50 px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md" title="Descargar resumen ejecutivo del período en PDF (1 hoja)">
                            <i className="fa-solid fa-file-pdf text-rose-400"></i> PDF Cierre
                          </button>
                            <button type="button" onClick={() => exportarResumenContableCSV({ balanceFinanciero, cotizacionDolar: db.cotizacionDolar, patrimonioNetoRealUSD, tBillUSD, tBillArcaUSD, tBillNoArcaUSD, tStkUSD, tActFisUSD, tDeudCobUSD, tCobPendTallUSD, tDeudPenUSD })} className="w-full sm:w-auto bg-emerald-950 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/50 px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md" title="Exportar resumen contable y trazabilidad ARCA a Excel (.csv)">
                            <i className="fa-solid fa-file-excel"></i> Excel / CSV
                          </button>
                        </div>
                      </div>

                      {/* BALANCE EN 2 ESCALONES: ESCALÓN 1 (NEGOCIO) → ESCALÓN 2 (PERSONAL) */}
                      <div className="space-y-3">
                        {/* ESCALÓN 1: RENTABILIDAD REAL DEL NEGOCIO */}
                        <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-3.5 sm:p-4 space-y-2.5 shadow-lg">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider"><i className="fa-solid fa-briefcase mr-1.5"></i>Escalón 1 — Rentabilidad del Negocio</span>
                            <span className="text-[10px] text-slate-400 font-mono">Ingresos − Costo Operativo Taller</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="bg-gradient-to-br from-emerald-900/35 to-slate-950 border border-emerald-500/30 rounded-xl p-3.5">
                              <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-arrow-trend-up mr-1"></i>Ganancia Limpia Generada</p>
                              <h2 className="text-xl font-black text-white truncate">{formatDinero(convertirParaMostrar(balanceFinanciero.totalIngresosLimpiosUSD, 'USD'))}</h2>
                              <p className="text-[10px] text-slate-400 mt-0.5">Taller (50% + Gremio) + Ventas</p>
                            </div>

                            <div className="bg-slate-950 border border-cyan-500/30 rounded-xl p-3.5">
                              <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-screwdriver-wrench mr-1"></i>Gastos Trabajo / Taller</p>
                              <h2 className="text-xl font-black text-cyan-300 truncate">-{formatDinero(convertirParaMostrar(balanceFinanciero.gastosTrabajoTotalUSD, 'USD'))}</h2>
                              <p className="text-[10px] text-slate-500 mt-0.5">Fijos: {formatDinero(convertirParaMostrar(balanceFinanciero.gastosTrabajoFijosUSD, 'USD'))} • Sueltos: {formatDinero(convertirParaMostrar(balanceFinanciero.gastosTrabajoSueltosUSD, 'USD'))}</p>
                            </div>

                            <div className={`rounded-xl p-3.5 border ${balanceFinanciero.rentabilidadNegocioUSD >= 0 ? 'bg-cyan-950/35 border-cyan-400/50' : 'bg-rose-950/40 border-rose-500/50'}`}>
                              <p className="text-[10px] font-black text-cyan-300 uppercase tracking-wider mb-1"><i className="fa-solid fa-chart-line mr-1"></i>Rentabilidad Real Negocio</p>
                              <h2 className={`text-xl font-black truncate ${balanceFinanciero.rentabilidadNegocioUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {balanceFinanciero.rentabilidadNegocioUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(balanceFinanciero.rentabilidadNegocioUSD, 'USD')))}
                              </h2>
                              <p className="text-[10px] text-slate-300 mt-0.5 font-mono">
                                {balanceFinanciero.totalIngresosLimpiosUSD > 0 ? `Margen operativo: ${balanceFinanciero.margenNegocio.toFixed(1)}%` : 'Sin ingresos en el período'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* ESCALÓN 2: AHORRO PERSONAL NETO */}
                        <div className="bg-slate-900 border border-purple-500/30 rounded-2xl p-3.5 sm:p-4 space-y-2.5 shadow-lg">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-black text-purple-300 uppercase tracking-wider"><i className="fa-solid fa-house-user mr-1.5"></i>Escalón 2 — Tu Economía Personal</span>
                            <span className="text-[10px] text-slate-400 font-mono">Rentabilidad Negocio − Costo de Vida</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="bg-slate-950 border border-rose-500/30 rounded-xl p-3.5">
                              <p className="text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-arrow-trend-down mr-1"></i>Gastos Personales (Costo de vida)</p>
                              <h2 className="text-xl font-black text-rose-400 truncate">-{formatDinero(convertirParaMostrar(balanceFinanciero.gastosPersonalTotalUSD, 'USD'))}</h2>
                              <p className="text-[10px] text-slate-500 mt-0.5">Fijos: {formatDinero(convertirParaMostrar(balanceFinanciero.gastosPersonalFijosUSD, 'USD'))} • Sueltos: {formatDinero(convertirParaMostrar(balanceFinanciero.gastosPersonalSueltosUSD, 'USD'))}</p>
                            </div>

                            <div className={`rounded-xl p-3.5 border ${balanceFinanciero.resultadoNetoUSD >= 0 ? 'bg-gradient-to-br from-blue-900/40 to-slate-950 border-blue-500/50' : 'bg-gradient-to-br from-rose-950/60 to-slate-950 border-rose-500/60'}`}>
                              <p className="text-[10px] font-black text-blue-300 uppercase tracking-wider mb-1"><i className="fa-solid fa-vault mr-1"></i>Ahorro Personal Neto (Balance Final)</p>
                              <h2 className={`text-2xl font-black truncate ${balanceFinanciero.resultadoNetoUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {balanceFinanciero.resultadoNetoUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(balanceFinanciero.resultadoNetoUSD, 'USD')))}
                              </h2>
                              <p className="text-[10px] text-slate-300 mt-0.5 font-mono">
                                {balanceFinanciero.totalIngresosLimpiosUSD > 0 ? `Ahorro libre sobre ingresos: ${balanceFinanciero.margenAhorro.toFixed(1)}%` : 'Sin ingresos en el período'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* PUENTE A CAJA REAL: DESTINO DE TU BALANCE (DEUDAS PAGADAS) */}
                      <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2.5">
                          <div>
                            <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                              <i className="fa-solid fa-money-bill-transfer text-indigo-400"></i> Puente a tu Billetera (Flujo de Caja Real)
                            </h4>
                            <p className="text-[11px] text-slate-400">Pagar deudas no es un gasto (sube tu patrimonio), pero sí saca efectivo de tus billeteras.</p>
                          </div>
                          <span className="bg-slate-950 border border-slate-800 text-slate-300 px-2.5 py-1 rounded-lg text-[10px] font-mono">
                            {balanceFinanciero.detallePagosDeudas.length} {balanceFinanciero.detallePagosDeudas.length === 1 ? 'pago a deuda' : 'pagos a deudas'} en el período
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                            <div>
                              <span className="text-[9px] font-bold text-slate-400 uppercase block">1. Balance Neto Generado</span>
                              <span className="text-[10px] text-slate-500">Crecimiento patrimonial</span>
                            </div>
                            <span className={`font-mono font-black text-sm ${balanceFinanciero.resultadoNetoUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {balanceFinanciero.resultadoNetoUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(balanceFinanciero.resultadoNetoUSD, 'USD')))}
                            </span>
                          </div>

                          <div className="bg-amber-950/25 border border-amber-500/40 rounded-xl p-3 flex justify-between items-center">
                            <div>
                              <span className="text-[9px] font-bold text-amber-400 uppercase block">2. Destinado a Deudas</span>
                              <span className="text-[10px] text-slate-400">Pasivos cancelados</span>
                            </div>
                            <span className="font-mono font-black text-amber-400 text-sm">
                              -{formatDinero(convertirParaMostrar(balanceFinanciero.pagosDeudasUSD, 'USD'))}
                            </span>
                          </div>

                          <div className={`rounded-xl p-3 border flex justify-between items-center ${balanceFinanciero.liquidezLibreUSD >= 0 ? 'bg-indigo-950/30 border-indigo-500/50' : 'bg-rose-950/30 border-rose-500/50'}`}>
                            <div>
                              <span className="text-[9px] font-black text-indigo-300 uppercase block">3. Liquidez Libre del Mes</span>
                              <span className="text-[10px] text-slate-400">Flujo restante p/ caja</span>
                            </div>
                            <span className={`font-mono font-black text-sm ${balanceFinanciero.liquidezLibreUSD >= 0 ? 'text-white' : 'text-rose-400'}`}>
                              {balanceFinanciero.liquidezLibreUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(balanceFinanciero.liquidezLibreUSD, 'USD')))}
                            </span>
                          </div>
                        </div>

                        {balanceFinanciero.detallePagosDeudas.length > 0 && (
                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                            {balanceFinanciero.detallePagosDeudas.map(p => (
                              <div key={p.id} className="flex justify-between items-center gap-2 text-[11px] bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                                <div className="min-w-0">
                                  <span className="font-bold text-white">{p.acreedor}</span>
                                  <span className="text-slate-500 font-mono text-[10px] ml-1.5">({p.fecha})</span>
                                  <span className="text-slate-400 ml-1.5 truncate hidden sm:inline">• {p.detalle}</span>
                                </div>
                                <span className="font-mono font-bold text-amber-400 shrink-0">-{formatDinero(convertirParaMostrar(p.montoUSD, 'USD'))}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      {/* TRAZABILIDAD FISCAL / ARCA (PARA CONTADOR) */}
                      {(() => {
                        const arca = balanceFinanciero.trazabilidadARCA || { arcaUSD: 0, noArcaUSD: 0, pasamanoUSD: 0, cantArca: 0, cantNoArca: 0, cantPasamano: 0, items: [] };
                        return (
                          <div className="bg-slate-900 border border-blue-500/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2.5">
                              <div>
                                <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                                  <i className="fa-solid fa-landmark text-blue-400"></i> Trazabilidad Fiscal / ARCA (Para tu Contador)
                                </h4>
                                <p className="text-[11px] text-slate-400">Distingue la plata visible para ARCA, lo cobrado en efectivo y el pasamano directo a proveedores.</p>
                              </div>
                              <span className="bg-slate-950 border border-slate-800 text-slate-300 px-2.5 py-1 rounded-lg text-[10px] font-mono">
                                {arca.items.length} {arca.items.length === 1 ? 'ingreso registrado' : 'ingresos registrados'}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                              <div className="bg-blue-950/35 border border-blue-500/50 rounded-xl p-3 flex justify-between items-center gap-2">
                                <div>
                                  <span className="text-[9px] font-black text-blue-300 uppercase block">🏛️ Billeteras ARCA ({arca.cantArca})</span>
                                  <span className="text-[10px] text-slate-400">Visible / Facturable</span>
                                </div>
                                <span className="font-mono font-black text-blue-300 text-sm shrink-0">
                                  {formatDinero(convertirParaMostrar(arca.arcaUSD, 'USD'))}
                                </span>
                              </div>

                              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center gap-2">
                                <div>
                                  <span className="text-[9px] font-bold text-slate-300 uppercase block">💵 Efectivo / No Sup. ({arca.cantNoArca})</span>
                                  <span className="text-[10px] text-slate-500">Fuera de bancos/MP</span>
                                </div>
                                <span className="font-mono font-black text-slate-200 text-sm shrink-0">
                                  {formatDinero(convertirParaMostrar(arca.noArcaUSD, 'USD'))}
                                </span>
                              </div>

                              <div className="bg-amber-950/25 border border-amber-500/40 rounded-xl p-3 flex justify-between items-center gap-2">
                                <div>
                                  <span className="text-[9px] font-black text-amber-400 uppercase block">🤝 Pasamano Prov. ({arca.cantPasamano})</span>
                                  <span className="text-[10px] text-slate-400">No tocó tu cuenta</span>
                                </div>
                                <span className="font-mono font-black text-amber-300 text-sm shrink-0">
                                  {formatDinero(convertirParaMostrar(arca.pasamanoUSD, 'USD'))}
                                </span>
                              </div>
                            </div>

                            {arca.items.length > 0 && (
                              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                {arca.items.map(it => (
                                  <div key={it.id} className="flex justify-between items-center gap-2 text-[11px] bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                                    <div className="min-w-0 flex items-center gap-1.5">
                                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase shrink-0 ${it.categoria === 'arca' ? 'bg-blue-950 text-blue-300 border border-blue-500/40' : it.categoria === 'pasamano' ? 'bg-amber-950 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-400'}`}>
                                        {it.categoria === 'arca' ? 'ARCA' : it.categoria === 'pasamano' ? 'Pasamano' : 'No sup.'}
                                      </span>
                                      <span className="font-bold text-white truncate">{it.origen}</span>
                                      <span className="text-slate-500 font-mono text-[10px] shrink-0">({it.fecha})</span>
                                      <span className="text-slate-400 truncate hidden sm:inline">• {it.detalle}</span>
                                    </div>
                                    <span className="font-mono font-bold text-emerald-400 shrink-0">{formatDinero(convertirParaMostrar(it.montoUSD, 'USD'))}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      
                      {/* BARRA DE COBERTURA DE GASTOS FIJOS EN TIEMPO REAL + TERMÓMETRO 60 A 1 */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                        {/* BARRA DE COBERTURA DE GASTOS FIJOS */}
                        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg flex flex-col justify-between">
                          <div className="space-y-1">
                            <div className="flex justify-between items-center gap-2">
                              <h4 className="text-xs font-black text-white uppercase tracking-wider">
                                <i className="fa-solid fa-shield-halved text-cyan-400 mr-1.5"></i>Cobertura de Gastos Fijos Mensuales
                              </h4>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${balanceFinanciero.faltanteFijosUSD === 0 ? 'bg-emerald-950 text-emerald-400 border border-emerald-600/50' : 'bg-amber-950 text-amber-400 border border-amber-600/50'}`}>
                                {balanceFinanciero.faltanteFijosUSD === 0 ? '✅ Mes Cubierto (100%)' : `${balanceFinanciero.porcCoberturaFijos.toFixed(1)}% Cubierto`}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Meta fija a cubrir: <strong className="text-white font-mono">{formatDinero(convertirParaMostrar(balanceFinanciero.gastosFijosMesUSD, 'USD'))}</strong>
                            </p>
                          </div>

                          {/* Barra de progreso visual */}
                          <div className="space-y-1.5">
                            <div className="w-full bg-slate-950 rounded-full h-4 border border-slate-800 overflow-hidden p-0.5">
                              <div className={`h-full rounded-full transition-all duration-500 ${balanceFinanciero.faltanteFijosUSD === 0 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-amber-500 to-cyan-400'}`} style={{width: `${balanceFinanciero.porcCoberturaFijos}%`}}></div>
                            </div>
                            <div className="flex justify-between items-center text-[11px] font-mono">
                              <span className="text-slate-400">Generado: <strong className="text-white">{formatDinero(convertirParaMostrar(balanceFinanciero.totalIngresosLimpiosUSD, 'USD'))}</strong></span>
                              {balanceFinanciero.faltanteFijosUSD > 0 ? (
                                <span className="text-amber-400 font-bold">Faltan {formatDinero(convertirParaMostrar(balanceFinanciero.faltanteFijosUSD, 'USD'))}</span>
                              ) : (
                                <span className="text-emerald-400 font-bold">+{formatDinero(convertirParaMostrar(balanceFinanciero.excedenteSobreFijosUSD, 'USD'))} libres sobre fijos</span>
                              )}
                            </div>
                          </div>

                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex justify-between items-center text-[11px]">
                            <span className="text-slate-400">Estado de punto de equilibrio:</span>
                            <span className="font-bold text-slate-200">
                              {balanceFinanciero.faltanteFijosUSD > 0
                                ? `Aún trabajando para cubrir fijos`
                                : `Todo lo que entra ahora es ganancia pura`}
                            </span>
                          </div>
                        </div>

                        {/* TERMÓMETRO REGLA 60 A 1 (FLUJO MENSUAL + BLINDAJE PATRIMONIAL) */}
                        <div className="lg:col-span-6 bg-slate-900 border border-purple-500/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg flex flex-col justify-between">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <h4 className="text-xs font-black text-white uppercase tracking-wider">
                                <i className="fa-solid fa-gauge-high text-purple-400 mr-1.5"></i>Índice 60 a 1 (Ganancia vs. Gasto)
                              </h4>
                              <p className="text-[11px] text-slate-400">Cuántos dólares ganás por cada $1 gastado y blindaje acumulado</p>
                            </div>
                            <div className="bg-purple-950/60 border border-purple-500/40 rounded-xl px-3 py-1 text-right shrink-0">
                              <span className="text-[9px] font-bold text-purple-300 uppercase block">Ratio del Período</span>
                              <span className="font-mono font-black text-emerald-400 text-sm">
                                {balanceFinanciero.ratioGananciaGasto.toFixed(1)} a 1
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                              <div className="flex justify-between items-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">1. Multiplicador Mensual</span>
                                <span className="font-mono font-black text-purple-300 text-[11px]">{balanceFinanciero.ratioGananciaGasto.toFixed(2)}x / 60x</span>
                              </div>
                              <div className="w-full bg-slate-900 rounded-full h-2 border border-slate-800 overflow-hidden">
                                <div className="bg-purple-500 h-full transition-all" style={{width: `${balanceFinanciero.porcRatio60}%`}}></div>
                              </div>
                              <p className="text-[10px] text-slate-400">
                                Por cada <strong>$1</strong> que gastás, generás <strong className="text-emerald-400">${balanceFinanciero.ratioGananciaGasto.toFixed(2)}</strong> limpios.
                              </p>
                            </div>

                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                              <div className="flex justify-between items-center">
                                <span className="text-[10px] font-bold text-amber-400 uppercase">2. Blindaje 60 Meses</span>
                                <span className="font-mono font-black text-amber-400 text-[11px]">{balanceFinanciero.mesesBlindaje.toFixed(1)} / 60m</span>
                              </div>
                              <div className="w-full bg-slate-900 rounded-full h-2 border border-slate-800 overflow-hidden">
                                <div className="bg-amber-500 h-full transition-all" style={{width: `${balanceFinanciero.porcBlindaje60}%`}}></div>
                              </div>
                              <p className="text-[10px] text-slate-400">
                                Tu patrimonio cubre <strong className="text-white">{balanceFinanciero.mesesBlindaje.toFixed(1)} meses</strong> de gastos (Meta 60x: {formatDinero(convertirParaMostrar(balanceFinanciero.metaBlindaje60USD, 'USD'))}).
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* DESGLOSE DE DE DÓNDE VINO TU GANANCIA */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-lg">
                          <h4 className="text-xs font-bold text-white uppercase tracking-wider border-b border-slate-800 pb-2">
                            <i className="fa-solid fa-chart-pie text-emerald-400 mr-1.5"></i>Origen de tus Ganancias en este período
                          </h4>

                          <div className="space-y-2.5 text-xs">
                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                              <div>
                                <p className="font-bold text-cyan-400"><i className="fa-solid fa-user mr-1.5"></i>Taller Clientes Particulares (Tu 50%)</p>
                                <p className="text-[10px] text-slate-500">{balanceFinanciero.cantRepCliente} equipos reparados</p>
                              </div>
                              <span className="font-mono font-black text-white text-sm">+{formatDinero(convertirParaMostrar(balanceFinanciero.ganTallerClienteUSD, 'USD'))}</span>
                            </div>

                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                              <div>
                                <p className="font-bold text-amber-400"><i className="fa-solid fa-building mr-1.5"></i>Taller Gremio / Mayorista (Tu 100% neto)</p>
                                <p className="text-[10px] text-slate-500">{balanceFinanciero.cantRepGremio} equipos de gremio</p>
                              </div>
                              <span className="font-mono font-black text-white text-sm">+{formatDinero(convertirParaMostrar(balanceFinanciero.ganTallerGremioUSD, 'USD'))}</span>
                            </div>

                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                              <div>
                                <p className="font-bold text-emerald-400"><i className="fa-solid fa-mobile-screen-button mr-1.5"></i>Comisiones por Venta de Equipos</p>
                                <p className="text-[10px] text-slate-500">{balanceFinanciero.cantEquiposVendidos} equipos vendidos</p>
                              </div>
                              <span className="font-mono font-black text-white text-sm">+{formatDinero(convertirParaMostrar(balanceFinanciero.ganVentasUSD, 'USD'))}</span>
                            </div>

                            <div className="bg-slate-900/80 border border-amber-500/20 rounded-xl p-2.5 flex justify-between items-center text-[11px]">
                              <span className="text-slate-400"><i className="fa-solid fa-rotate mr-1.5 text-amber-400"></i>Capital de repuestos recuperado (No es ganancia):</span>
                              <span className="font-mono font-bold text-amber-400">{formatDinero(convertirParaMostrar(balanceFinanciero.recuperoRepuestosUSD, 'USD'))}</span>
                            </div>
                          </div>
                        </div>

                        {/* DESGLOSE DE CAJA POR MEDIO DE PAGO */}
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-lg flex flex-col justify-between">
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold text-white uppercase tracking-wider border-b border-slate-800 pb-2">
                              <i className="fa-solid fa-money-check-dollar text-cyan-400 mr-1.5"></i>Cobros de Taller por Medio de Pago
                            </h4>
                            {balanceFinanciero.desgloseMetodos.length === 0 ? (
                              <p className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-800 rounded-xl">
                                Todavía no hay pagos parciales o totales registrados con método en este período.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {balanceFinanciero.desgloseMetodos.map((m, idx) => (
                                  <div key={m.metodo} className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center text-xs">
                                    <span className="font-bold text-white flex items-center gap-2">
                                      <span className={`w-2.5 h-2.5 rounded-full ${COLORES_GRAFICO[idx % COLORES_GRAFICO.length]}`}></span>
                                      {m.metodo}
                                    </span>
                                    <span className="font-mono font-black text-cyan-400 text-sm">
                                      {formatDinero(convertirParaMostrar(m.montoUSD, 'USD'))}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                            <div className="flex justify-between text-[10px] font-bold uppercase">
                              <span className="text-emerald-400">Ingresos Limpios</span>
                              <span className="text-rose-400">Gastos Totales</span>
                            </div>
                            <div className="w-full bg-slate-900 rounded-full h-3 border border-slate-800 overflow-hidden flex">
                              {(() => {
                                const sumaAmbos = balanceFinanciero.totalIngresosLimpiosUSD + balanceFinanciero.totalGastosUSD;
                                const porcIng = sumaAmbos > 0 ? (balanceFinanciero.totalIngresosLimpiosUSD / sumaAmbos) * 100 : 50;
                                return (
                                  <>
                                    <div className="bg-emerald-500 h-full transition-all" style={{width: `${porcIng}%`}}></div>
                                    <div className="bg-rose-500 h-full transition-all" style={{width: `${100 - porcIng}%`}}></div>
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                        </div>
                        {/* COMPARATIVA MES CONTRA MES (BARRAS + TABLA HISTÓRICA) */}
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
                          <div>
                            <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                              <i className="fa-solid fa-chart-column text-purple-400"></i> Comparativa Mes contra Mes ({comparativaMensual.length} {comparativaMensual.length === 1 ? 'mes' : 'meses'})
                            </h4>
                            <p className="text-[11px] text-slate-400">Evolución mensual de tus ganancias, gastos, ventas y reparaciones.</p>
                          </div>
                          <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex gap-1 w-full sm:w-auto">
                            {[
                              { id: 'finanzas', label: '💰 Finanzas' },
                              { id: 'ventas', label: '📱 Ventas' },
                              { id: 'taller', label: '🔧 Taller' }
                            ].map(tab => (
                              <button key={tab.id} type="button" onClick={() => setModoComparativaMes(tab.id)} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${modoComparativaMes === tab.id ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {(() => {
                          const ultimos6 = comparativaMensual.slice(-6);
                          const maxFin = Math.max(1, ...ultimos6.map(m => Math.max(m.ingresosUSD, m.gastosTotalUSD)));
                          const maxVtas = Math.max(1, ...ultimos6.map(m => m.equiposVendidos));
                          const maxRep = Math.max(1, ...ultimos6.map(m => m.reparaciones));

                          return (
                            <>
                              {/* GRÁFICO DE BARRAS VERTICALES (ÚLTIMOS 6 MESES) */}
                              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                                {modoComparativaMes === 'finanzas' && (
                                  <div className="flex items-center gap-4 text-[10px] font-bold px-1">
                                    <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block"></span>Ganancia Limpia</span>
                                    <span className="flex items-center gap-1.5 text-rose-400"><span className="w-2.5 h-2.5 rounded bg-rose-500 inline-block"></span>Gastos Totales</span>
                                  </div>
                                )}

                                <div className="flex items-end justify-around gap-3 h-44 pt-5 pb-1 border-b border-slate-800/80 overflow-x-auto">
                                  {ultimos6.map(m => {
                                    if (modoComparativaMes === 'finanzas') {
                                      const hIng = Math.max(4, Math.round((m.ingresosUSD / maxFin) * 100));
                                      const hGas = Math.max(4, Math.round((m.gastosTotalUSD / maxFin) * 100));
                                      return (
                                        <div key={m.mesKey} className="flex flex-col items-center gap-1.5 min-w-[68px] h-full justify-end">
                                          <div className="flex items-end gap-1.5 h-full w-full justify-center">
                                            <div className="flex flex-col items-center justify-end h-full">
                                              <span className="text-[9px] font-mono font-bold text-emerald-300 mb-1">
                                                {modoPrivado ? '***' : (monedaVisual === 'USD' ? `$${Math.round(m.ingresosUSD)}` : `$${Math.round(convertirParaMostrar(m.ingresosUSD, 'USD') / 1000)}k`)}
                                              </span>
                                              <div className="w-5 sm:w-6 bg-emerald-500/90 rounded-t-md transition-all" style={{ height: `${hIng}%` }} title={`Ganancia: ${formatDinero(convertirParaMostrar(m.ingresosUSD, 'USD'))}`}></div>
                                            </div>
                                            <div className="flex flex-col items-center justify-end h-full">
                                              <span className="text-[9px] font-mono font-bold text-rose-300 mb-1">
                                                {modoPrivado ? '***' : (monedaVisual === 'USD' ? `$${Math.round(m.gastosTotalUSD)}` : `$${Math.round(convertirParaMostrar(m.gastosTotalUSD, 'USD') / 1000)}k`)}
                                              </span>
                                              <div className="w-5 sm:w-6 bg-rose-500/85 rounded-t-md transition-all" style={{ height: `${hGas}%` }} title={`Gastos: ${formatDinero(convertirParaMostrar(m.gastosTotalUSD, 'USD'))}`}></div>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    }

                                    const val = modoComparativaMes === 'ventas' ? m.equiposVendidos : m.reparaciones;
                                    const maxRef = modoComparativaMes === 'ventas' ? maxVtas : maxRep;
                                    const hBar = Math.max(6, Math.round((val / maxRef) * 100));
                                    const colorBar = modoComparativaMes === 'ventas' ? 'bg-emerald-500' : 'bg-cyan-500';
                                    const colorTxt = modoComparativaMes === 'ventas' ? 'text-emerald-300' : 'text-cyan-300';
                                    return (
                                      <div key={m.mesKey} className="flex flex-col items-center justify-end h-full min-w-[60px]">
                                        <span className={`text-[11px] font-mono font-black mb-1 ${colorTxt}`}>{val}</span>
                                        <div className={`w-8 sm:w-10 ${colorBar} rounded-t-lg transition-all`} style={{ height: `${hBar}%` }}></div>
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="flex items-center justify-around gap-3 pt-1">
                                  {ultimos6.map(m => (
                                    <span key={m.mesKey} className={`text-[10px] font-bold min-w-[60px] text-center ${m.mesKey === mesActualKey ? 'text-white' : 'text-slate-400'}`}>
                                      {m.etiquetaCorta}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {/* TABLA DETALLADA MES POR MES */}
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs text-slate-300">
                                  <thead className="text-[9px] uppercase tracking-wider bg-slate-950 text-slate-400 border-b border-slate-800">
                                    <tr>
                                      <th className="px-3 py-2 rounded-tl-lg">Mes</th>
                                      <th className="px-3 py-2 text-right">Ganancia</th>
                                      <th className="px-3 py-2 text-right">Gastos</th>
                                      <th className="px-3 py-2 text-right">Neto</th>
                                      <th className="px-3 py-2 text-center">Ventas</th>
                                      <th className="px-3 py-2 text-center rounded-tr-lg">Taller</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800/60">
                                    {[...comparativaMensual].reverse().map(m => (
                                      <tr key={m.mesKey} className="hover:bg-slate-800/30 transition-colors">
                                        <td className="px-3 py-2.5 font-bold text-white whitespace-nowrap">
                                          {m.nombreLargo}
                                          {m.porcIng !== null && (
                                            <span className={`ml-1.5 text-[9px] font-mono px-1.5 py-0.2 rounded ${m.porcIng >= 0 ? 'bg-emerald-950 text-emerald-400' : 'bg-rose-950 text-rose-400'}`}>
                                              {m.porcIng >= 0 ? '▲ +' : '▼ '}{m.porcIng.toFixed(0)}%
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">+{formatDinero(convertirParaMostrar(m.ingresosUSD, 'USD'))}</td>
                                        <td className="px-3 py-2.5 text-right font-mono text-rose-400 whitespace-nowrap">-{formatDinero(convertirParaMostrar(m.gastosTotalUSD, 'USD'))}</td>
                                        <td className={`px-3 py-2.5 text-right font-mono font-black whitespace-nowrap ${m.netoUSD >= 0 ? 'text-white' : 'text-rose-400'}`}>
                                          {m.netoUSD >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(m.netoUSD, 'USD')))}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono whitespace-nowrap">
                                          <span className="text-emerald-300 font-bold">{m.equiposVendidos} eq.</span>
                                          {m.cargadoresVendidos > 0 && <span className="text-[10px] text-amber-400 block">+{m.cargadoresVendidos} carg.</span>}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono text-cyan-300 font-bold whitespace-nowrap">{m.reparaciones} rep.</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                      </div>
                  )}

                  {/* PESTAÑA NUEVA: CURVA DE PATRIMONIO Y PROYECCIÓN REAL A FUTURO */}
                  {tabStats === 'proyeccion' && (() => {
                    const guardados = (db.historialPatrimonio || []).filter(h => h && h.mes && h.mes !== mesActualKey);
                    const puntosReales = [
                      ...guardados.map(h => ({ mes: h.mes, valUSD: parseFloat(h.patrimonioUSD) || 0, esActual: false, manual: !!h.manual })),
                      { mes: mesActualKey, valUSD: redondear(patrimonioNetoRealUSD), esActual: true, manual: false }
                    ].sort((a, b) => a.mes.localeCompare(b.mes));

                    // Ritmo de ahorro real del mes en curso (o promedio de la curva si hay varios meses)
                    const inicioMesActualTs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
                    let ganMesRealUSD = 0;
                    const eqMesCalc = (db.ventas || []).reduce((acc, v) => obtenerMesKeyVenta(v) === mesActualKey ? acc + (contarEquiposVenta(v)) : acc, 0);
                    (db.ventas || []).forEach(v => {
                      if (obtenerMesKeyVenta(v) === mesActualKey) {
                        ganMesRealUSD += aUSDBase(v.totalComision, v.moneda, db.cotizacionDolar) + (obtenerCantCargadoresVenta(v) * 5);
                      }
                    });
                    ganMesRealUSD += (calcularBonusMesARS(eqMesCalc) / db.cotizacionDolar);
                    (db.reparacionesFin || []).forEach(r => {
                      if ((r.fechaTimestamp || 0) >= inicioMesActualTs) {
                        const netaR = Math.max(0, (parseFloat(r.montoCobrado) || 0) - (parseFloat(r.costoRepuestoUSD) || 0));
                        ganMesRealUSD += r.equipoOriginal?.origen === 'gremio' ? netaR : (netaR / 2);
                      }
                    });
                    const gastosMesSueltosUSD = (db.gastosPuntuales || []).filter(g => obtenerMesKeyGasto(g) === mesActualKey).reduce((acc, g) => acc + aUSDBase(g.monto, g.moneda, db.cotizacionDolar), 0);
                    const gastosMesFijosUSD = (db.gastosFijos || []).filter(esGastoFijoActivo).reduce((acc, f) => acc + aUSDBase(f.monto, f.moneda, db.cotizacionDolar), 0);
                    const ahorroRealMesUSD = redondear(ganMesRealUSD - (gastosMesSueltosUSD + gastosMesFijosUSD));

                    const ahorroBaseUSD = proyeccionConfig.modoAhorro === 'manual'
                      ? (parseFloat(proyeccionConfig.ahorroManualUSD) || 0)
                      : ahorroRealMesUSD;

                    const horizonteMeses = parseInt(proyeccionConfig.meses) || 12;

                    const sumarMesesKey = (baseKey, nMeses) => {
                      const [y, m] = baseKey.split('-').map(Number);
                      const d = new Date(y, (m - 1) + nMeses, 1);
                      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                    };

                    const pasoProy = horizonteMeses <= 6 ? 1 : horizonteMeses <= 12 ? 2 : 4;
                    const puntosProyectados = [];
                    for (let m = pasoProy; m <= horizonteMeses; m += pasoProy) {
                      puntosProyectados.push({
                        mes: sumarMesesKey(mesActualKey, m),
                        etiqueta: `+${m}m`,
                        valUSD: redondear(patrimonioNetoRealUSD + (ahorroBaseUSD * m)),
                        esProyectado: true
                      });
                    }
                    if (puntosProyectados.length === 0 || puntosProyectados[puntosProyectados.length - 1].etiqueta !== `+${horizonteMeses}m`) {
                      puntosProyectados.push({
                        mes: sumarMesesKey(mesActualKey, horizonteMeses),
                        etiqueta: `+${horizonteMeses}m`,
                        valUSD: redondear(patrimonioNetoRealUSD + (ahorroBaseUSD * horizonteMeses)),
                        esProyectado: true
                      });
                    }

                    const serieCompleta = [
                      ...puntosReales.map(p => ({ ...p, etiqueta: p.esActual ? 'Hoy' : p.mes.slice(5) + '/' + p.mes.slice(2, 4), esProyectado: false })),
                      ...puntosProyectados
                    ];

                    const idxHoy = puntosReales.length - 1;
                    const valores = serieCompleta.map(p => p.valUSD);
                    const minV = Math.min(...valores, 0);
                    const maxV = Math.max(...valores, 100);
                    const rangoV = Math.max(1, maxV - minV);

                    const W = 680; const H = 220; const padL = 18; const padR = 18; const padT = 26; const padB = 34;
                    const innerW = W - padL - padR;
                    const innerH = H - padT - padB;
                    const getX = (i) => serieCompleta.length > 1 ? padL + (i / (serieCompleta.length - 1)) * innerW : W / 2;
                    const getY = (v) => padT + innerH - ((v - minV) / rangoV) * innerH;

                    const coords = serieCompleta.map((p, i) => ({ ...p, x: getX(i), y: getY(p.valUSD) }));
                    const coordsReales = coords.slice(0, idxHoy + 1);
                    const coordsProy = coords.slice(idxHoy);

                    const pathReales = coordsReales.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
                    const pathProy = coordsProy.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
                    const areaFull = coords.length > 1
                      ? `${coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
                      : '';

                    const varVsMesAnt = puntosReales.length >= 2
                      ? redondear(puntosReales[puntosReales.length - 1].valUSD - puntosReales[puntosReales.length - 2].valUSD)
                      : null;

                    return (
                      <div className="space-y-5 fade-in">
                        {/* CONTROLES DE PROYECCIÓN */}
                        <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                            <div>
                              <h3 className="text-sm font-black text-white flex items-center gap-2">
                                <i className="fa-solid fa-chart-line text-emerald-400"></i> Evolución Real y Proyección de Patrimonio
                              </h3>
                              <p className="text-[11px] text-slate-400">Tu patrimonio neto se guarda solo mes a mes y proyecta a futuro según tu ritmo de ahorro.</p>
                            </div>
                            <div className="flex gap-1.5 flex-wrap">
                              {['6', '12', '24'].map(m => (
                                <button key={m} type="button" onClick={() => setProyeccionConfig({...proyeccionConfig, meses: m})} className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${proyeccionConfig.meses === m ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}`}>
                                  {m === '6' ? '6 Meses' : m === '12' ? '1 Año' : '2 Años'}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                            <div className="md:col-span-6 bg-slate-950 border border-slate-800 rounded-xl p-2 flex gap-1.5">
                              <button type="button" onClick={() => setProyeccionConfig({...proyeccionConfig, modoAhorro: 'real'})} className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-black transition ${proyeccionConfig.modoAhorro === 'real' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                📊 Ritmo real del mes ({ahorroRealMesUSD >= 0 ? '+' : ''}U$D {ahorroRealMesUSD}/mes)
                              </button>
                              <button type="button" onClick={() => setProyeccionConfig({...proyeccionConfig, modoAhorro: 'manual'})} className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-black transition ${proyeccionConfig.modoAhorro === 'manual' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                🎛️ Simular ahorro manual
                              </button>
                            </div>

                            {proyeccionConfig.modoAhorro === 'manual' ? (
                              <div className="md:col-span-6 flex items-center gap-2 bg-purple-950/30 border border-purple-500/40 rounded-xl px-3 py-2">
                                <span className="text-[10px] font-black text-purple-300 uppercase shrink-0">Ahorro mensual simulado:</span>
                                <span className="text-emerald-400 font-mono font-black text-xs">+U$D</span>
                                <input type="number" step="50" value={proyeccionConfig.ahorroManualUSD} onChange={e => setProyeccionConfig({...proyeccionConfig, ahorroManualUSD: e.target.value})} className="w-24 bg-slate-950 border border-purple-500 rounded-lg px-2 py-1 text-white font-mono font-black text-sm text-center focus:outline-none" />
                                <span className="text-[10px] text-slate-400">/ mes</span>
                              </div>
                            ) : (
                              <div className="md:col-span-6 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 flex justify-between items-center text-xs">
                                <span className="text-slate-400">Patrimonio hoy: <strong className="text-white font-mono">{formatDinero(convertirParaMostrar(patrimonioNetoRealUSD, 'USD'))}</strong></span>
                                {varVsMesAnt !== null && (
                                  <span className={`font-mono font-black text-xs ${varVsMesAnt >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {varVsMesAnt >= 0 ? '▲ +' : '▼ -'}{formatDinero(Math.abs(convertirParaMostrar(varVsMesAnt, 'USD')))} vs mes ant.
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* GRÁFICO SVG RESPONSIVO (LÍNEA REAL + LÍNEA PROYECTADA) */}
                          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2">
                            <div className="flex justify-between items-center text-[10px] px-1 flex-wrap gap-2">
                              <div className="flex items-center gap-3">
                                <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-3 h-0.5 bg-emerald-400 inline-block"></span>Real registrado</span>
                                <span className="flex items-center gap-1.5 text-purple-400 font-bold"><span className="w-3 h-0.5 border-t-2 border-dashed border-purple-400 inline-block"></span>Proyección ({ahorroBaseUSD >= 0 ? '+' : ''}U$D {redondear(ahorroBaseUSD)}/mes)</span>
                              </div>
                              <span className="text-slate-500 font-mono">Valores en {monedaVisual}</span>
                            </div>

                            <div className="w-full overflow-x-auto">
                              <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[460px] h-52 sm:h-60">
                                <defs>
                                  <linearGradient id="gradPatrimonio" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                                  </linearGradient>
                                </defs>

                                {[0, 0.25, 0.5, 0.75, 1].map(f => {
                                  const yG = padT + innerH * f;
                                  return <line key={f} x1={padL} y1={yG} x2={W - padR} y2={yG} stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />;
                                })}

                                {areaFull && <path d={areaFull} fill="url(#gradPatrimonio)" />}
                                {coordsReales.length > 1 && <path d={pathReales} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                                {coordsProy.length > 1 && <path d={pathProy} fill="none" stroke="#a855f7" strokeWidth="2.8" strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />}

                                {coords.map((c, idx) => {
                                  const valMostrar = convertirParaMostrar(c.valUSD, 'USD');
                                  const txtVal = modoPrivado ? '****' : (monedaVisual === 'USD' ? `$${Math.round(valMostrar).toLocaleString('es-AR')}` : `$${(valMostrar / 1000000).toFixed(1)}M`);
                                  return (
                                    <g key={idx}>
                                      <circle cx={c.x} cy={c.y} r={c.esActual ? 6 : 4.5} fill={c.esProyectado ? '#a855f7' : '#10b981'} stroke="#020617" strokeWidth="2" />
                                      <text x={c.x} y={c.y - 10} textAnchor="middle" fill={c.esProyectado ? '#d8b4fe' : '#6ee7b7'} fontSize="10" fontWeight="bold" fontFamily="monospace">{txtVal}</text>
                                      <text x={c.x} y={H - 10} textAnchor="middle" fill={c.esActual ? '#ffffff' : '#94a3b8'} fontSize="10" fontWeight={c.esActual ? 'bold' : 'normal'}>{c.etiqueta}</text>
                                    </g>
                                  );
                                })}
                              </svg>
                            </div>
                          </div>

                          {/* HITOS PROYECTADOS */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                            {[
                              { lbl: 'En 3 Meses', m: 3, color: 'border-cyan-500/40 text-cyan-300' },
                              { lbl: 'En 6 Meses', m: 6, color: 'border-indigo-500/40 text-indigo-300' },
                              { lbl: 'En 1 Año', m: 12, color: 'border-purple-500/40 text-purple-300' },
                              { lbl: 'En 2 Años', m: 24, color: 'border-emerald-500/40 text-emerald-300' }
                            ].map(h => {
                              const proyUSD = redondear(patrimonioNetoRealUSD + (ahorroBaseUSD * h.m));
                              const diffHito = redondear(ahorroBaseUSD * h.m);
                              return (
                                <div key={h.m} className={`bg-slate-950 border ${h.color} rounded-xl p-3`}>
                                  <span className="text-[10px] font-bold uppercase block opacity-80">{h.lbl}</span>
                                  <span className="font-mono font-black text-white text-sm sm:text-base block mt-0.5">
                                    {formatDinero(convertirParaMostrar(proyUSD, 'USD'))}
                                  </span>
                                  <span className={`text-[10px] font-mono ${diffHito >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    ({diffHito >= 0 ? '+' : '-'}{formatDinero(Math.abs(convertirParaMostrar(diffHito, 'USD')))})
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* REGISTRO HISTÓRICO DE FOTOS MENSUALES (PERMITE CARGAR MESES ANTERIORES) */}
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
                          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-2.5">
                            <div>
                              <h4 className="text-xs font-black text-white uppercase tracking-wider"><i className="fa-solid fa-camera text-cyan-400 mr-1.5"></i>Fotos Mensuales de Patrimonio ({puntosReales.length})</h4>
                              <p className="text-[10px] text-slate-400">Se guarda automáticamente al operar cada mes. Podés sumar meses anteriores para ver tu historial completo.</p>
                            </div>
                            <button type="button" onClick={() => setMostrarCargaHistPat(!mostrarCargaHistPat)} className="bg-slate-950 hover:bg-cyan-600 text-cyan-400 hover:text-white border border-cyan-500/40 px-3 py-1.5 rounded-xl text-xs font-bold transition">
                              <i className={`fa-solid ${mostrarCargaHistPat ? 'fa-chevron-up' : 'fa-plus'} mr-1`}></i>
                              {mostrarCargaHistPat ? 'Cerrar' : 'Cargar mes anterior'}
                            </button>
                          </div>

                          {mostrarCargaHistPat && (
                            <form onSubmit={agregarPuntoHistorialPatrimonio} className="bg-slate-950 border border-cyan-500/40 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end fade-in">
                              <div className="sm:col-span-5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Mes (Año y Mes)</label>
                                <input type="month" required value={nuevoPuntoPat.mes} onChange={e => setNuevoPuntoPat({...nuevoPuntoPat, mes: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-mono" />
                              </div>
                              <div className="sm:col-span-4">
                                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">Patrimonio que tenías (USD)</label>
                                <input type="number" step="any" required placeholder="Ej: 4500" value={nuevoPuntoPat.patrimonioUSD} onChange={e => setNuevoPuntoPat({...nuevoPuntoPat, patrimonioUSD: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-xs" />
                              </div>
                              <button type="submit" className="sm:col-span-3 bg-cyan-600 hover:bg-cyan-500 text-white font-black py-2 rounded-xl text-xs h-[36px]">Guardar Foto</button>
                            </form>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {[...puntosReales].reverse().map(p => (
                              <div key={p.mes} className={`bg-slate-950 border rounded-xl p-3 flex justify-between items-center gap-2 text-xs ${p.esActual ? 'border-emerald-500/50' : 'border-slate-800'}`}>
                                <div>
                                  <p className="font-black text-white flex items-center gap-1.5">
                                    {formatearNombreMes(p.mes)}
                                    {p.esActual && <span className="bg-emerald-950 text-emerald-400 border border-emerald-500/40 px-1.5 py-0.2 rounded text-[9px] uppercase">En vivo</span>}
                                  </p>
                                  <p className="text-[10px] text-slate-500 font-mono">Base: U$D {p.valUSD.toLocaleString('es-AR')}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-black text-emerald-400">{formatDinero(convertirParaMostrar(p.valUSD, 'USD'))}</span>
                                  {!p.esActual && (
                                    <button type="button" onClick={() => eliminarPuntoHistorialPatrimonio(p.mes)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-6 h-6 rounded text-[10px]" title="Eliminar mes"><i className="fa-solid fa-trash"></i></button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  
                  {/* PESTAÑA 2: ROTACIÓN DE BATERÍAS Y SIMULADOR DE COMPRA */}
                  {tabStats === 'baterias' && (
                    <div className="space-y-5 fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-gradient-to-br from-purple-900/40 to-slate-900 border border-purple-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-battery-full mr-1.5"></i>Total Consumido</p>
                          <h2 className="text-2xl sm:text-3xl font-black text-white">{estadisticasConsumo.totalUnidades} <span className="text-xs font-normal text-slate-400">unid.</span></h2>
                          <p className="text-[10px] text-slate-400 mt-1">Según reparaciones finalizadas</p>
                        </div>
                        <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-user mr-1.5"></i>Clientes Particulares (Minorista)</p>
                          <h2 className="text-2xl sm:text-3xl font-black text-cyan-400">{estadisticasConsumo.totalCliente} <span className="text-sm font-bold text-slate-300">({estadisticasConsumo.porcentajeCliente.toFixed(1)}%)</span></h2>
                          <p className="text-[10px] text-slate-500 mt-1">Reparaciones 50/50 en local</p>
                        </div>
                        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 shadow-lg text-center">
                          <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1"><i className="fa-solid fa-building mr-1.5"></i>Gremio / Mayorista</p>
                          <h2 className="text-2xl sm:text-3xl font-black text-amber-400">{estadisticasConsumo.totalGremio} <span className="text-sm font-bold text-slate-300">({estadisticasConsumo.porcentajeGremio.toFixed(1)}%)</span></h2>
                          <p className="text-[10px] text-slate-500 mt-1">Equipos de terceros / gremio</p>
                        </div>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Qué analizar</label>
                            <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex">
                              <button type="button" onClick={() => setFiltroStats({...filtroStats, tipo: 'baterias'})} className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition ${filtroStats.tipo === 'baterias' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'}`}>Solo Baterías</button>
                              <button type="button" onClick={() => setFiltroStats({...filtroStats, tipo: 'todos'})} className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition ${filtroStats.tipo === 'todos' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'}`}>Todos los Repuestos</button>
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Período de tiempo</label>
                            <select value={filtroStats.dias} onChange={e => setFiltroStats({...filtroStats, dias: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-purple-500">
                              <option value="todos">Histórico Completo (Más preciso)</option>
                              <option value="30">Últimos 30 días</option>
                              <option value="90">Últimos 3 meses (90 días)</option>
                              <option value="180">Últimos 6 meses (180 días)</option>
                            </select>
                          </div>

                          <div className="bg-purple-950/30 border border-purple-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2">
                            <div>
                              <label className="text-[9px] font-black text-purple-300 uppercase block">Simulador de Pedido</label>
                              <span className="text-[10px] text-slate-400">¿Cuántas vas a comprar en total?</span>
                            </div>
                            <input type="number" min="1" value={filtroStats.simuladorCompra} onChange={e => setFiltroStats({...filtroStats, simuladorCompra: e.target.value})} className="w-16 bg-slate-950 border border-purple-500 rounded-lg px-2 py-1 text-center font-mono font-black text-white text-sm focus:outline-none" />
                          </div>
                        </div>

                        <div className="pt-2 space-y-3">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 border-b border-slate-800 pb-2">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                              <i className="fa-solid fa-ranking-star text-purple-400 mr-1.5"></i>Rotación vs. Stock Actual y Compra Inteligente
                            </h3>
                            <span className="text-[10px] text-slate-400 font-mono">
                              En stock hoy: <strong className="text-amber-400">{estadisticasConsumo.totalStockAnalizado}</strong> + Pedido: <strong className="text-purple-400">{filtroStats.simuladorCompra || 0}</strong> = <strong className="text-white">{estadisticasConsumo.totalStockAnalizado + (parseInt(filtroStats.simuladorCompra) || 0)} unid. totales</strong>
                            </span>
                          </div>

                          {estadisticasConsumo.items.length === 0 ? (
                            <p className="text-center text-slate-500 py-6 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">
                              Todavía no hay reparaciones finalizadas con baterías/repuestos en este período.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {estadisticasConsumo.items.map((item, i) => (
                                <div key={item.nombre} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2 hover:border-slate-700 transition">
                                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="bg-slate-800 text-slate-300 font-mono font-black px-2 py-0.5 rounded text-[10px]">#{i + 1}</span>
                                        <h4 className="font-black text-white text-sm">{item.nombre}</h4>
                                        <span className="bg-purple-950 border border-purple-700 text-purple-300 px-2 py-0.5 rounded text-[10px] font-black">
                                          {item.porcentaje.toFixed(1)}% de rotación
                                        </span>
                                        <span className="bg-slate-900 border border-amber-500/40 text-amber-400 px-2 py-0.5 rounded text-[10px] font-mono font-bold">
                                          En Stock hoy: {item.stockActual} unid.
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-3 mt-1 text-[11px] flex-wrap">
                                        <span className="text-slate-300 font-bold">Colocadas: <strong className="text-white">{item.total}</strong></span>
                                        <span className="text-cyan-400"><i className="fa-solid fa-user mr-1"></i>Cliente: <strong>{item.cliente}</strong></span>
                                        <span className="text-amber-400"><i className="fa-solid fa-building mr-1"></i>Gremio: <strong>{item.gremio}</strong></span>
                                        <span className="text-slate-500 font-mono text-[10px]">• Stock ideal tras compra: <strong>{Math.round(item.stockIdeal)} unid.</strong></span>
                                      </div>
                                    </div>

                                    <div className={`bg-slate-900 border rounded-lg px-3 py-1.5 text-right shrink-0 w-full sm:w-auto flex sm:block justify-between items-center ${item.sugerenciaCompra > 0 ? 'border-emerald-500/40' : 'border-slate-800'}`}>
                                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Sugerido p/ equilibrar stock:</span>
                                      {item.sugerenciaCompra > 0 ? (
                                        <span className="font-mono font-black text-emerald-400 text-sm">Comprar {item.sugerenciaCompra} unid.</span>
                                      ) : (
                                        <span className="font-mono font-bold text-slate-500 text-xs">Stock cubierto (0 unid.)</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="w-full bg-slate-900 rounded-full h-2 border border-slate-800 overflow-hidden flex">
                                    <div className={`h-full ${COLORES_GRAFICO[i % COLORES_GRAFICO.length]}`} style={{width: `${item.porcentaje}%`}}></div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* VISTA UNIFICADA: COTIZADOR COMERCIAL (CUOTAS POSNET + PLAN CANJE + BATERÍAS 50/50) */}
              {vista === 'cuotas' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  <div className="bg-slate-900 border border-slate-800 p-1.5 rounded-2xl grid grid-cols-2 sm:grid-cols-4 gap-1.5 shadow-lg">
                    <button type="button" onClick={() => setTabCotizador('armador')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabCotizador === 'armador' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-layer-group"></i> <span>Listas y Catálogo</span>
                    </button>
                    <button type="button" onClick={() => setTabCotizador('cuotas')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabCotizador === 'cuotas' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-credit-card"></i> <span>Cuotas Posnet</span>
                    </button>
                    <button type="button" onClick={() => setTabCotizador('canje')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabCotizador === 'canje' ? 'bg-purple-700 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-arrows-rotate"></i> <span>Plan Canje</span>
                    </button>
                    <button type="button" onClick={() => setTabCotizador('baterias')} className={`py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${tabCotizador === 'baterias' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'}`}>
                      <i className="fa-solid fa-battery-full"></i> <span>Baterías 50/50</span>
                    </button>
                  </div>

                  {/* PESTAÑA 0: CONSOLIDADOR MULTI-PROVEEDOR Y CATÁLOGO */}
                  {tabCotizador === 'armador' && (
                    <ArmadorListas
                      catalogo={db.catalogoEquipos}
                      cotizacionDolar={db.cotizacionDolar}
                      dividirEnPartesIG={dividirEnPartesIG}
                      onGuardarCatalogo={(nuevoCatalogo, accionLog, detalleLog) => {
                        const log = generarLog(accionLog, detalleLog);
                        guardarEnNube({ ...db, catalogoEquipos: nuevoCatalogo, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                      }}
                      onMandarACuotas={(itemsLista) => {
                        setCalcCuotas(prev => ({ ...prev, items: itemsLista, modoMulti: 'separado', incluirContado: true, mostrarMasivo: false, modoInverso: false }));
                        setTabCotizador('cuotas');
                      }}
                      onMandarAPlanCanje={(textoLista) => {
                        setPlanCanje(prev => ({ ...prev, textoLista }));
                        setTabCotizador('canje');
                      }}
                      onMandarAVentas={(datosEq) => {
                        setNuevaVenta(prev => ({
                          ...prev,
                          modelo: datosEq.modelo || '',
                          almacenamiento: datosEq.almacenamiento || '128GB',
                          color: datosEq.color || '',
                          bateria: datosEq.bateria || '100%',
                          precioVenta: datosEq.precioVenta || '',
                          precioVentaMoneda: 'USD'
                        }));
                        setVista('ventas');
                      }}
                    />
                  )}
                    
                    {/* PESTAÑA 1: CUOTAS POSNET (NORMAL, INVERSA, MULTI-EQUIPO Y DIVISIÓN EXACTA IG 1000 CAR.) */}
                  {tabCotizador === 'cuotas' && (() => {
                const montoNum = parseFloat(calcCuotas.monto) || 0;
                const extraNum = parseFloat(calcCuotas.extraDolar) || 0;
                const dolarContado = parseFloat(db.cotizacionDolar) || 1500;
                const dolarPosnet = dolarContado + extraNum;
                const pasoRedondeo = parseInt(calcCuotas.redondeo) || 1;
                const itemsMulti = calcCuotas.items || [];
                const enModoMulti = itemsMulti.length > 0;
                const notaCoti = '⚠️ *Aclaración:* Los valores en pesos pueden variar según la cotización del dólar del día.';

                const planInvObj = (calcCuotas.planes || []).find(p => String(p.cuotas) === String(calcCuotas.cuotaInversaPlan)) || (calcCuotas.planes || [])[1] || { cuotas: 6, recargo: 33 };
                const cuotaInvNum = parseFloat(calcCuotas.cuotaInversaMonto) || 0;
                const totalInvARS = cuotaInvNum * (parseInt(planInvObj.cuotas) || 6);
                const recInv = parseFloat(planInvObj.recargo) || 0;
                const basePosnetInvARS = totalInvARS / (1 + (recInv / 100));
                const montoInvUSD = dolarPosnet > 0 ? (basePosnetInvARS / dolarPosnet) : 0;

                const montoActivoNum = calcCuotas.modoInverso ? montoInvUSD : montoNum;
                const monedaActiva = calcCuotas.modoInverso ? 'USD' : calcCuotas.moneda;

                const calcularBloqueCuotas = (valMonto, valMoneda) => {
                  const mNum = parseFloat(valMonto) || 0;
                  const mEqUSD = valMoneda === 'USD' ? mNum : (mNum / dolarContado);
                  const bContadoARS = valMoneda === 'USD' ? Math.round(mNum * dolarContado) : Math.round(mNum);
                  const bPosnetARS = Math.round(mEqUSD * dolarPosnet);
                  const planesCalc = (calcCuotas.planes || []).map((p, idx) => {
                    const rec = parseFloat(p.recargo) || 0;
                    const totBruto = bPosnetARS * (1 + (rec / 100));
                    const cBruta = totBruto / p.cuotas;
                    const vCuota = pasoRedondeo > 1 ? Math.round(cBruta / pasoRedondeo) * pasoRedondeo : Math.round(cBruta);
                    const totFinal = pasoRedondeo > 1 ? (vCuota * p.cuotas) : Math.round(totBruto);
                    return { ...p, idx, valorCuota: vCuota, totalFinal: totFinal };
                  });
                  return { montoNum: mNum, montoEquivUSD: mEqUSD, baseContadoARS: bContadoARS, basePosnetARS: bPosnetARS, planes: planesCalc };
                };

                const agregarEquipoAListaCuotas = () => {
                  if (montoActivoNum <= 0) return alert('Ingresá un precio o valor de cuota mayor a 0 para sumarlo a la lista.');
                  const nombreLim = calcCuotas.concepto.trim() || `Equipo #${itemsMulti.length + 1}`;
                  const valorGuardar = monedaActiva === 'USD' ? redondear(montoActivoNum) : Math.round(montoActivoNum);
                  const nuevoItem = { id: Date.now() + Math.random(), concepto: nombreLim, monto: valorGuardar, moneda: monedaActiva };
                  setCalcCuotas({ ...calcCuotas, items: [...itemsMulti, nuevoItem], concepto: '', monto: '', cuotaInversaMonto: '' });
                };

                const quitarEquipoDeListaCuotas = (idItem) => {
                  setCalcCuotas({ ...calcCuotas, items: itemsMulti.filter(i => i.id !== idItem) });
                };

                const parsearMontoTexto = (str) => {
                  let limpio = (str || '').trim();
                  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
                    limpio = limpio.replace(/\./g, '');
                  } else if (limpio.includes('.') && limpio.includes(',')) {
                    if (limpio.lastIndexOf(',') > limpio.lastIndexOf('.')) {
                      limpio = limpio.replace(/\./g, '').replace(',', '.');
                    } else {
                      limpio = limpio.replace(/,/g, '');
                    }
                  } else if (limpio.includes(',')) {
                    if (/^\d{1,3}(,\d{3})+$/.test(limpio)) limpio = limpio.replace(/,/g, '');
                    else limpio = limpio.replace(',', '.');
                  }
                  return parseFloat(limpio) || 0;
                };

                const detectarPrecioEnLinea = (linea) => {
                  const matchUsdPost = linea.match(/\$?\s*(\d[\d.,]*)\s*(?:\b(?:usd|dólares|dolares)\b|u\$d|u\$s|us\$)/i);
                  if (matchUsdPost) {
                    const val = parsearMontoTexto(matchUsdPost[1]);
                    if (val > 0) return { monto: val, moneda: 'USD' };
                  }
                  const matchUsdPre = linea.match(/(?:\b(?:usd)\b|u\$d|u\$s|us\$)\s*\$?\s*(\d[\d.,]*)/i);
                  if (matchUsdPre) {
                    const val = parsearMontoTexto(matchUsdPre[1]);
                    if (val > 0) return { monto: val, moneda: 'USD' };
                  }
                  const matchArsPost = linea.match(/\$?\s*(\d[\d.,]*)\s*\b(?:ars|pesos)\b/i);
                  if (matchArsPost) {
                    const val = parsearMontoTexto(matchArsPost[1]);
                    if (val > 0) return { monto: val, moneda: 'ARS' };
                  }
                  const matchArsPre = linea.match(/\bars\s*\$?\s*(\d[\d.,]*)/i);
                  if (matchArsPre) {
                    const val = parsearMontoTexto(matchArsPre[1]);
                    if (val > 0) return { monto: val, moneda: 'ARS' };
                  }
                  const todosPesos = [...linea.matchAll(/\$\s*(\d[\d.,]*)/g)];
                  if (todosPesos.length > 0) {
                    const val = parsearMontoTexto(todosPesos[todosPesos.length - 1][1]);
                    if (val > 0) return { monto: val, moneda: val < 10000 ? 'USD' : 'ARS' };
                  }
                  return null;
                };

                const formatearBloqueItemCuotas = (it) => {
                  const renglones = [`📱 *${it.concepto}*`];
                  if (calcCuotas.incluirContado) {
                    if (it.moneda === 'USD') {
                      renglones.push(`💵 Efectivo / Transf.: *U$D ${parseFloat(it.monto).toLocaleString('es-AR')}* ($${it.calc.baseContadoARS.toLocaleString('es-AR')})`);
                    } else {
                      renglones.push(`💵 Efectivo / Transf.: *$${it.calc.baseContadoARS.toLocaleString('es-AR')}*`);
                    }
                  }
                  it.calc.planes.filter(p => p.activo).forEach(p => {
                    const txtTotal = calcCuotas.mostrarTotalEnTexto ? ` (Total: $${p.totalFinal.toLocaleString('es-AR')})` : '';
                    renglones.push(`- *${p.cuotas} cuotas fijas* de $${p.valorCuota.toLocaleString('es-AR')}${txtTotal}`);
                  });
                  return renglones.join('\n');
                };

                const procesarListaPegadaCuotas = (sumarALaActual = false, copiarDirecto = false) => {
                  const lineasRaw = (calcCuotas.textoMasivo || '').split('\n');
                  const detectados = [];
                  lineasRaw.forEach((l, idxL) => {
                    const lineaTrim = l.trim();
                    if (!lineaTrim) return;
                    const precioDet = detectarPrecioEnLinea(lineaTrim);
                    if (!precioDet) return;
                    const tituloLimpio = lineaTrim.replace(/^(?:📱\s*|\*\s*|[-•]\s*)+/, '').replace(/\*+$/, '').trim();
                    detectados.push({
                      id: Date.now() + idxL + Math.random(),
                      concepto: tituloLimpio,
                      monto: precioDet.monto,
                      moneda: precioDet.moneda
                    });
                  });

                  if (detectados.length === 0) {
                    return alert('No detecté precios en el texto. Revisá que cada línea tenga el valor (ej: $1245 USD o $90.000).');
                  }

                  const listaFinal = sumarALaActual ? [...itemsMulti, ...detectados] : detectados;

                  if (copiarDirecto) {
                    const bloques = listaFinal.map(it => {
                      const c = calcularBloqueCuotas(it.monto, it.moneda);
                      const renglones = [`📱 *${it.concepto}*`];
                      c.planes.filter(p => p.activo).forEach(p => {
                        const txtTotal = calcCuotas.mostrarTotalEnTexto ? ` (Total: $${p.totalFinal.toLocaleString('es-AR')})` : '';
                        renglones.push(`- *${p.cuotas} cuotas fijas* de $${p.valorCuota.toLocaleString('es-AR')}${txtTotal}`);
                      });
                      return renglones.join('\n');
                    });
                    if (calcCuotas.incluirAvisoCoti !== false) bloques.push(notaCoti);
                    navigator.clipboard.writeText(bloques.join('\n\n'));
                  }

                  setCalcCuotas({
                    ...calcCuotas,
                    items: listaFinal,
                    modoMulti: 'separado',
                    incluirContado: false,
                    mostrarMasivo: false,
                    copiado: copiarDirecto
                  });
                  if (copiarDirecto) {
                    setTimeout(() => setCalcCuotas(prev => ({ ...prev, copiado: false })), 2500);
                  }
                };

                const togglePlanCuota = (idx) => {
                  const copia = calcCuotas.planes.map((p, i) => i === idx ? { ...p, activo: !p.activo } : p);
                  setCalcCuotas({ ...calcCuotas, planes: copia });
                };

                const cambiarRecargoPlan = (idx, nuevoRec) => {
                  const copia = calcCuotas.planes.map((p, i) => i === idx ? { ...p, recargo: nuevoRec } : p);
                  setCalcCuotas({ ...calcCuotas, planes: copia });
                };

                const calcIndividual = calcularBloqueCuotas(montoActivoNum, monedaActiva);
                const itemsCalculados = itemsMulti.map(it => ({ ...it, calc: calcularBloqueCuotas(it.monto, it.moneda) }));
                const totalComboUSD = itemsCalculados.reduce((acc, it) => acc + it.calc.montoEquivUSD, 0);
                const calcCombo = calcularBloqueCuotas(totalComboUSD, 'USD');

                const planesVisiblesTarjetas = !enModoMulti
                  ? calcIndividual.planes
                  : (calcCuotas.modoMulti === 'combo' ? calcCombo.planes : (montoActivoNum > 0 ? calcIndividual.planes : calcCombo.planes));

                const agregarNota = calcCuotas.incluirAvisoCoti !== false;
                const bloquesSeparados = itemsCalculados.map(it => formatearBloqueItemCuotas(it));
                const partesSeparadas = (enModoMulti && calcCuotas.modoMulti === 'separado' && bloquesSeparados.length > 0)
                  ? dividirEnPartesIG(bloquesSeparados, {
                      pie: agregarNota ? notaCoti : '',
                      limite: 990
                    })
                  : [];

                const armarTextoCompletoCuotas = () => {
                  const lineas = [];

                  if (!enModoMulti) {
                    if (montoActivoNum <= 0) return '';
                    if (calcCuotas.concepto.trim()) lineas.push(`📱 *${calcCuotas.concepto.trim()}*`);
                    if (calcCuotas.incluirContado) {
                      if (monedaActiva === 'USD') {
                        lineas.push(`💵 Efectivo / Transferencia: *U$D ${redondear(montoActivoNum).toLocaleString('es-AR')}* ($${calcIndividual.baseContadoARS.toLocaleString('es-AR')})`);
                      } else {
                        lineas.push(`💵 Efectivo / Transferencia: *$${calcIndividual.baseContadoARS.toLocaleString('es-AR')}*`);
                      }
                    }
                    lineas.push(`💳 *Tarjeta de Crédito (Cuotas Fijas):*`);
                    calcIndividual.planes.filter(p => p.activo).forEach(p => {
                      const txtTotal = calcCuotas.mostrarTotalEnTexto ? ` (Total: $${p.totalFinal.toLocaleString('es-AR')})` : '';
                      lineas.push(`- *${p.cuotas} cuotas fijas* de $${p.valorCuota.toLocaleString('es-AR')}${txtTotal}`);
                    });
                    if (agregarNota) { lineas.push(''); lineas.push(notaCoti); }
                    return lineas.join('\n');
                  }

                  if (calcCuotas.modoMulti === 'combo') {
                    lineas.push(`📦 *COTIZACIÓN COMBINADA (${itemsCalculados.length} ítems)*`);
                    itemsCalculados.forEach(it => {
                      const pStr = it.moneda === 'USD'
                        ? `U$D ${parseFloat(it.monto).toLocaleString('es-AR')}`
                        : `$${Math.round(parseFloat(it.monto)).toLocaleString('es-AR')}`;
                      lineas.push(`▪️ ${it.concepto} (${pStr})`);
                    });
                    if (calcCuotas.incluirContado) {
                      lineas.push(`💵 *Total Contado / Transf.:* U$D ${redondear(totalComboUSD).toLocaleString('es-AR')} ($${calcCombo.baseContadoARS.toLocaleString('es-AR')})`);
                    }
                    lineas.push(`💳 *Tarjeta de Crédito (Cuotas Fijas por todo junto):*`);
                    calcCombo.planes.filter(p => p.activo).forEach(p => {
                      const txtTotal = calcCuotas.mostrarTotalEnTexto ? ` (Total: $${p.totalFinal.toLocaleString('es-AR')})` : '';
                      lineas.push(`- *${p.cuotas} cuotas fijas* de $${p.valorCuota.toLocaleString('es-AR')}${txtTotal}`);
                    });
                    if (agregarNota) { lineas.push(''); lineas.push(notaCoti); }
                    return lineas.join('\n');
                  }

                  const todos = agregarNota ? [...bloquesSeparados, notaCoti] : bloquesSeparados;
                  return todos.join('\n\n');
                };

                const textoFinalWA = armarTextoCompletoCuotas();
                const charsCuotas = textoFinalWA.length;

                const copiarCuotasCliente = () => {
                  if (!textoFinalWA) return alert('Ingresá un monto o sumá equipos a la lista primero.');
                  navigator.clipboard.writeText(textoFinalWA);
                  setCalcCuotas({ ...calcCuotas, copiado: true, copiadoParteIdx: null });
                  setTimeout(() => setCalcCuotas(prev => ({ ...prev, copiado: false })), 2500);
                };

                const copiarParteCuotas = (parte) => {
                  navigator.clipboard.writeText(parte.texto);
                  setCalcCuotas({ ...calcCuotas, copiadoParteIdx: parte.indice, copiado: false });
                  setTimeout(() => setCalcCuotas(prev => ({ ...prev, copiadoParteIdx: null })), 2500);
                };

                return (
                  <div className="space-y-5 fade-in">
                    {/* TARJETA DE INGRESO DE MONTO Y CONFIGURACIÓN */}
                    <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-3">
                        <div>
                          <h3 className="text-sm font-black text-white flex items-center gap-2">
                            <i className="fa-solid fa-credit-card text-indigo-400"></i> Simulador de Cuotas Posnet
                          </h3>
                          <p className="text-[11px] text-slate-400">Calculá cuotas desde el precio, usá <strong>Inversa</strong> o pegá una lista masiva.</p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {(() => {
                            const cfgC = db.configComercial?.cuotas;
                            const planesLimpios = (calcCuotas.planes || []).map(p => ({ cuotas: parseInt(p.cuotas), recargo: parseFloat(p.recargo) || 0, activo: !!p.activo }));
                            const hayCambios = !cfgC || String(cfgC.extraDolar) !== String(calcCuotas.extraDolar) || String(cfgC.redondeo) !== String(calcCuotas.redondeo) || JSON.stringify(cfgC.planes) !== JSON.stringify(planesLimpios);
                            return (
                              <button type="button" onClick={() => guardarConfigComercialNube('cuotas')} className={`px-3 py-2 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${configGuardadaOk === 'cuotas' ? 'bg-emerald-600 text-white border-emerald-400' : hayCambios ? 'bg-emerald-950/80 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-400 animate-pulse' : 'bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white border-slate-700'}`} title="Guardar recargos, planes activos y dólar extra en Supabase">
                                <i className={`fa-solid ${configGuardadaOk === 'cuotas' ? 'fa-check' : 'fa-cloud-arrow-up'}`}></i>
                                {configGuardadaOk === 'cuotas' ? '¡Tasas Guardadas!' : (hayCambios ? 'Guardar Tasas' : 'Tasas en Nube')}
                              </button>
                            );
                          })()}
                          <button type="button" onClick={() => setCalcCuotas({...calcCuotas, modoInverso: !calcCuotas.modoInverso, mostrarMasivo: false})} className={`px-3 py-2 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${calcCuotas.modoInverso ? 'bg-amber-600 text-white border-amber-400 shadow-md' : 'bg-slate-950 text-amber-300 border-amber-500/50 hover:bg-slate-800'}`}>
                            <i className="fa-solid fa-repeat"></i>
                            {calcCuotas.modoInverso ? 'Volver a Precio Base' : '🔄 Inversa (Por Cuota)'}
                          </button>
                          <button type="button" onClick={() => setCalcCuotas({...calcCuotas, mostrarMasivo: !calcCuotas.mostrarMasivo, modoInverso: false})} className={`px-3 py-2 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${calcCuotas.mostrarMasivo ? 'bg-indigo-600 text-white border-indigo-400 shadow-md' : 'bg-slate-950 text-indigo-300 border-indigo-500/50 hover:bg-slate-800'}`}>
                            <i className={`fa-solid ${calcCuotas.mostrarMasivo ? 'fa-chevron-up' : 'fa-wand-magic-sparkles'}`}></i>
                            {calcCuotas.mostrarMasivo ? 'Ocultar Pegado' : '📋 Pegar Lista Masiva'}
                          </button>
                          <div className="bg-indigo-950/60 border border-indigo-500/40 rounded-xl px-3 py-1.5 text-right shrink-0">
                            <span className="text-[9px] font-bold text-indigo-300 uppercase block">Dólar Posnet Aplicado</span>
                            <span className="font-mono font-black text-white text-sm">
                              $ {dolarPosnet.toLocaleString('es-AR')} <span className="text-[10px] font-normal text-indigo-300">(${dolarContado} + ${extraNum})</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {calcCuotas.mostrarMasivo && (
                        <div className="bg-slate-950 border-2 border-indigo-500/50 rounded-xl p-3.5 space-y-2.5 fade-in">
                          <div className="flex justify-between items-center gap-2">
                            <label className="text-[10px] font-black text-indigo-300 uppercase tracking-wider">
                              <i className="fa-solid fa-paste mr-1.5"></i>Pegá acá tus líneas de equipos (1 por renglón, en USD o ARS)
                            </label>
                            {calcCuotas.textoMasivo && (
                              <button type="button" onClick={() => setCalcCuotas({...calcCuotas, textoMasivo: ''})} className="text-[10px] text-slate-400 hover:text-rose-400 font-bold">Limpiar texto</button>
                            )}
                          </div>
                          <textarea
                            rows="4"
                            autoFocus
                            placeholder={'Pegá tu lista acá, por ejemplo:\niPhone 17 Pro Max | 256 GB | 🔋 96-99% | 🎨 Naranja | 💵 $1245 USD\niPhone 17 Pro Max | 256 GB | 🔋 95% | 🎨 Silver | 💵 $1235 USD'}
                            value={calcCuotas.textoMasivo || ''}
                            onChange={e => setCalcCuotas({...calcCuotas, textoMasivo: e.target.value})}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white text-xs font-mono focus:outline-none focus:border-indigo-500 resize-y"
                          ></textarea>
                          <div className="flex flex-wrap gap-2 justify-end">
                            {enModoMulti && (
                              <button type="button" onClick={() => procesarListaPegadaCuotas(true, false)} className="bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold px-3 py-2 rounded-xl text-xs transition border border-indigo-500/30">
                                <i className="fa-solid fa-plus mr-1"></i>Sumar a la lista actual
                              </button>
                            )}
                            <button type="button" onClick={() => procesarListaPegadaCuotas(false, false)} className="bg-indigo-600 hover:bg-indigo-500 text-white font-black px-3.5 py-2 rounded-xl text-xs transition shadow">
                              <i className="fa-solid fa-calculator mr-1.5"></i>Calcular Lista
                            </button>
                            <button type="button" onClick={() => procesarListaPegadaCuotas(false, true)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-3.5 py-2 rounded-xl text-xs transition shadow">
                              <i className="fa-solid fa-bolt mr-1.5"></i>Calcular y Copiar Directo
                            </button>
                          </div>
                        </div>
                      )}

                      {!calcCuotas.modoInverso ? (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-4">
                            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Equipo o Reparación</label>
                            <input type="text" placeholder="Ej: iPhone 15 Pro 256GB / Bat. 13 Pro" value={calcCuotas.concepto} onChange={e => setCalcCuotas({...calcCuotas, concepto: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500" />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="text-[10px] font-bold text-indigo-400 uppercase block mb-1">Precio Base</label>
                            <div className="flex">
                              <input type="number" step="any" placeholder="Ej: 650 o 110000" value={calcCuotas.monto} onChange={e => setCalcCuotas({...calcCuotas, monto: e.target.value})} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarEquipoAListaCuotas(); } }} className="w-full min-w-0 bg-slate-950 border border-indigo-500/60 rounded-l-xl px-3 py-2 text-white font-mono font-black text-sm focus:outline-none" />
                              <select value={calcCuotas.moneda} onChange={e => setCalcCuotas({...calcCuotas, moneda: e.target.value})} className="bg-slate-950 border border-indigo-500/60 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-black">
                                <option value="USD">USD</option>
                                <option value="ARS">ARS</option>
                              </select>
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">Extra Dólar ($)</label>
                            <input type="number" step="10" value={calcCuotas.extraDolar} onChange={e => setCalcCuotas({...calcCuotas, extraDolar: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-amber-400 font-mono font-bold text-xs text-center" />
                          </div>

                          <div className="sm:col-span-3 flex gap-1.5">
                            <div className="w-24 shrink-0">
                              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Redondeo</label>
                              <select value={calcCuotas.redondeo} onChange={e => setCalcCuotas({...calcCuotas, redondeo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white font-mono text-xs h-[36px]">
                                <option value="1">$1</option>
                                <option value="100">$100</option>
                                <option value="500">$500</option>
                                <option value="1000">$1.000</option>
                              </select>
                            </div>
                            <button type="button" onClick={agregarEquipoAListaCuotas} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black px-2.5 py-2 rounded-xl text-xs transition h-[36px] self-end shadow-md whitespace-nowrap" title="Sumar este equipo para cotizar varios juntos">
                              <i className="fa-solid fa-plus mr-1"></i>Lista
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-amber-950/20 border-2 border-amber-500/50 rounded-xl p-3.5 space-y-3 fade-in">
                          <span className="text-[10px] font-black text-amber-300 uppercase tracking-wider block">
                            <i className="fa-solid fa-repeat mr-1.5"></i>Modo Inverso: Ingresá el valor de cuota para sacar el monto en USD y el resto de los planes
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                            <div className="sm:col-span-3">
                              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Equipo (Opcional)</label>
                              <input type="text" placeholder="Ej: iPhone 15 Pro" value={calcCuotas.concepto} onChange={e => setCalcCuotas({...calcCuotas, concepto: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs" />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">Plan elegido</label>
                              <select value={calcCuotas.cuotaInversaPlan || '6'} onChange={e => setCalcCuotas({...calcCuotas, cuotaInversaPlan: e.target.value})} className="w-full bg-slate-950 border border-amber-500/60 rounded-xl px-3 py-2 text-white text-xs font-black">
                                {(calcCuotas.planes || []).map(p => (
                                  <option key={p.cuotas} value={p.cuotas}>{p.cuotas} cuotas (+{p.recargo}%)</option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-3">
                              <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">Valor de cada cuota (ARS)</label>
                              <input type="number" step="any" autoFocus placeholder="Ej: 100000" value={calcCuotas.cuotaInversaMonto || ''} onChange={e => setCalcCuotas({...calcCuotas, cuotaInversaMonto: e.target.value})} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarEquipoAListaCuotas(); } }} className="w-full bg-slate-950 border border-emerald-500/60 rounded-xl px-3 py-2 text-emerald-400 font-mono font-black text-sm focus:outline-none" />
                            </div>
                            <div className="sm:col-span-3 flex gap-1.5">
                              <div className="w-20 shrink-0">
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Extra $</label>
                                <input type="number" step="10" value={calcCuotas.extraDolar} onChange={e => setCalcCuotas({...calcCuotas, extraDolar: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-amber-400 font-mono font-bold text-xs text-center h-[36px]" />
                              </div>
                              <button type="button" onClick={agregarEquipoAListaCuotas} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black px-2.5 py-2 rounded-xl text-xs transition h-[36px] self-end shadow-md whitespace-nowrap">
                                <i className="fa-solid fa-plus mr-1"></i>Lista
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {!enModoMulti && montoActivoNum > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          <div className={`rounded-xl p-3 flex justify-between items-center text-xs border ${calcCuotas.modoInverso ? 'bg-emerald-950/40 border-emerald-500/60' : 'bg-slate-950 border-slate-800'}`}>
                            <span className="text-slate-300 font-bold">
                              {calcCuotas.modoInverso ? `Equivalente Contado (Dólar $${dolarContado}):` : `Precio Contado (Dólar $${dolarContado}):`}
                            </span>
                            <span className="font-mono font-black text-emerald-400 text-sm">
                              {monedaActiva === 'USD' ? `U$D ${redondear(montoActivoNum).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} • ` : ''}$ {calcIndividual.baseContadoARS.toLocaleString('es-AR')} ARS
                            </span>
                          </div>
                          <div className="bg-indigo-950/30 border border-indigo-500/40 rounded-xl p-3 flex justify-between items-center text-xs">
                            <span className="text-indigo-300 font-bold">Base 1 Pago Posnet (Eq. U$D {redondear(calcIndividual.montoEquivUSD)} × ${dolarPosnet}):</span>
                            <span className="font-mono font-black text-white text-sm">$ {calcIndividual.basePosnetARS.toLocaleString('es-AR')} ARS</span>
                          </div>
                        </div>
                      )}

                      {enModoMulti && (
                        <div className="bg-slate-950 border-2 border-indigo-500/40 rounded-xl p-3.5 space-y-3 fade-in">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-indigo-300 uppercase">
                                <i className="fa-solid fa-layer-group mr-1.5"></i>Cotización Multi-Equipo ({itemsCalculados.length})
                              </span>
                              <button type="button" onClick={() => setCalcCuotas({...calcCuotas, items: []})} className="text-[10px] text-rose-400 hover:underline font-bold">Vaciar lista</button>
                            </div>
                            <div className="bg-slate-900 p-1 rounded-lg border border-slate-800 flex w-full sm:w-auto">
                              <button type="button" onClick={() => setCalcCuotas({...calcCuotas, modoMulti: 'separado'})} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded text-[11px] font-bold transition ${calcCuotas.modoMulti === 'separado' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                                📱 Por separado
                              </button>
                              <button type="button" onClick={() => setCalcCuotas({...calcCuotas, modoMulti: 'combo'})} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded text-[11px] font-bold transition ${calcCuotas.modoMulti === 'combo' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                                🛒 Sumar todo (Combo)
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {itemsCalculados.map(it => (
                              <div key={it.id} className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex flex-col gap-2">
                                <div className="flex justify-between items-center gap-2">
                                  <div className="min-w-0">
                                    <p className="font-black text-white text-xs sm:text-sm truncate">{it.concepto}</p>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      Contado: <strong className="text-emerald-400">{it.moneda === 'USD' ? `U$D ${parseFloat(it.monto).toLocaleString('es-AR')} ($${it.calc.baseContadoARS.toLocaleString('es-AR')})` : `$${it.calc.baseContadoARS.toLocaleString('es-AR')} ARS`}</strong>
                                      <span className="ml-2 text-indigo-300">• Base Posnet: ${it.calc.basePosnetARS.toLocaleString('es-AR')}</span>
                                    </p>
                                  </div>
                                  <button type="button" onClick={() => quitarEquipoDeListaCuotas(it.id)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-xs shrink-0"><i className="fa-solid fa-trash"></i></button>
                                </div>
                                {calcCuotas.modoMulti === 'separado' && (
                                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
                                    {it.calc.planes.filter(p => p.activo).map(p => (
                                      <span key={p.cuotas} className="bg-slate-950 border border-indigo-500/30 rounded-lg px-2 py-1 text-[10px] font-mono">
                                        <strong className="text-indigo-300">{p.cuotas}x</strong> <span className="text-emerald-400 font-black">${p.valorCuota.toLocaleString('es-AR')}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>

                          {calcCuotas.modoMulti === 'combo' && (
                            <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-2.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                              <span className="text-emerald-300 font-bold">Total Combinado ({itemsCalculados.length} ítems):</span>
                              <span className="font-mono font-black text-white">
                                Contado: U$D {redondear(totalComboUSD).toLocaleString('es-AR')} ($ {calcCombo.baseContadoARS.toLocaleString('es-AR')}) • Base Posnet: $ {calcCombo.basePosnetARS.toLocaleString('es-AR')}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* GRILLA DE PLANES DE CUOTAS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {planesVisiblesTarjetas.map(p => (
                        <div key={p.cuotas} className={`rounded-2xl p-4 border transition flex flex-col justify-between gap-3 shadow-lg ${p.activo ? (calcCuotas.modoInverso && String(p.cuotas) === String(planInvObj.cuotas) ? 'bg-slate-900 border-amber-400 ring-1 ring-amber-400/40' : 'bg-slate-900 border-indigo-500/40') : 'bg-slate-950/60 border-slate-800 opacity-50'}`}>
                          <div className="flex justify-between items-center">
                            <button type="button" onClick={() => togglePlanCuota(p.idx)} className="flex items-center gap-2 text-left">
                              <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] border ${p.activo ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                                {p.activo && <i className="fa-solid fa-check"></i>}
                              </span>
                              <span className="font-black text-white text-base">{p.cuotas} Cuotas</span>
                            </button>

                            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5">
                              <span className="text-[10px] text-rose-400 font-bold mr-1">+</span>
                              <input type="number" step="any" value={p.recargo} onChange={e => cambiarRecargoPlan(p.idx, e.target.value)} className="w-10 bg-transparent text-rose-400 font-mono font-black text-xs text-center focus:outline-none" />
                              <span className="text-[10px] text-rose-400 font-bold">%</span>
                            </div>
                          </div>

                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              {enModoMulti && calcCuotas.modoMulti === 'combo' ? 'Cuota Fija (Combo Total)' : (enModoMulti && montoActivoNum <= 0 ? 'Ref. Suma Total' : 'Cuota Fija Mensual')}
                            </span>
                            <span className="font-mono font-black text-emerald-400 text-xl block mt-0.5">
                              $ {p.valorCuota.toLocaleString('es-AR')}
                            </span>
                          </div>

                          <div className="flex justify-between items-center text-[11px] px-1">
                            <span className="text-slate-400">Total a cargar en Posnet:</span>
                            <span className="font-mono font-bold text-white">$ {p.totalFinal.toLocaleString('es-AR')}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* MENSAJE LISTO PARA WHATSAPP / INSTAGRAM + CONTADOR 1000 CAR. Y PARTES EQUILIBRADAS */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 mr-1">
                            <i className="fa-brands fa-whatsapp text-emerald-400 text-sm"></i>
                            <i className="fa-brands fa-instagram text-pink-400 text-sm"></i>
                            <span>Mensaje Listo</span>
                          </h4>
                          {charsCuotas > 0 && (
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border ${charsCuotas <= 990 ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-pink-950/60 border-pink-500/50 text-pink-300'}`}>
                              {charsCuotas}/1000 car. IG {charsCuotas <= 990 ? '✅' : `• ${partesSeparadas.length > 1 ? `${partesSeparadas.length} partes` : 'Supera límite'}`}
                            </span>
                          )}
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                            <input type="checkbox" checked={calcCuotas.incluirContado} onChange={e => setCalcCuotas({...calcCuotas, incluirContado: e.target.checked})} className="accent-emerald-500" />
                            Contado
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                            <input type="checkbox" checked={calcCuotas.mostrarTotalEnTexto} onChange={e => setCalcCuotas({...calcCuotas, mostrarTotalEnTexto: e.target.checked})} className="accent-indigo-500" />
                            Total fin.
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                            <input type="checkbox" checked={calcCuotas.incluirAvisoCoti !== false} onChange={e => setCalcCuotas({...calcCuotas, incluirAvisoCoti: e.target.checked})} className="accent-amber-500" />
                            Aviso cotización
                          </label>
                        </div>

                        <div className="flex gap-1.5 w-full sm:w-auto">
                          <button type="button" disabled={!textoFinalWA} onClick={() => {
                            const eqTxt = enModoMulti
                              ? itemsCalculados.slice(0, 2).map(i => i.concepto).join(' / ') + (itemsCalculados.length > 2 ? ` (+${itemsCalculados.length - 2})` : '')
                              : (calcCuotas.concepto.trim() || 'Equipo cotizado en cuotas');
                            const refPlanes = (enModoMulti && calcCuotas.modoMulti === 'combo' ? calcCombo.planes : calcIndividual.planes)
                              .filter(p => p.activo).slice(0, 2).map(p => `${p.cuotas}c $${p.valorCuota.toLocaleString('es-AR')}`).join(' / ');
                            const cotTxt = enModoMulti
                              ? (calcCuotas.modoMulti === 'combo' ? `Combo U$D ${redondear(totalComboUSD)} • ${refPlanes}` : `${itemsCalculados.length} opciones en cuotas`)
                              : `${monedaActiva === 'USD' ? `U$D ${redondear(montoActivoNum)}` : `$${calcIndividual.baseContadoARS.toLocaleString('es-AR')}`} • ${refPlanes}`;
                            setBorradorConsulta({ origenImport: 'Cuotas Posnet', equipoBuscado: eqTxt, tipoOperacion: 'Cuotas Posnet', equipoEntrega: '', cotizacionPasada: cotTxt });
                            setVista('consultas');
                          }} className="disabled:opacity-40 bg-purple-950 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/50 font-black px-3 py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-md" title="Guardar esta cotización en Seguimiento de Consultas (CRM)">
                            <i className="fa-solid fa-bookmark"></i> Guardar CRM
                          </button>
                          <button type="button" onClick={copiarCuotasCliente} disabled={!textoFinalWA} className="flex-1 sm:flex-initial disabled:opacity-40 bg-emerald-600 hover:bg-emerald-500 text-white font-black px-4 py-2 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-md">
                            <i className={`fa-solid ${calcCuotas.copiado ? 'fa-check' : 'fa-copy'}`}></i>
                            {calcCuotas.copiado ? '¡Todo Copiado!' : 'Copiar Todo (WhatsApp)'}
                          </button>
                        </div>
                      </div>

                      {/* DIVISIÓN AUTOMÁTICA EQUILIBRADA SI SUPERA LOS 1000 CARACTERES DE INSTAGRAM */}
                      {partesSeparadas.length > 1 && (
                        <div className="bg-purple-950/30 border border-purple-500/40 rounded-xl p-3 space-y-2 fade-in">
                          <span className="text-[10px] font-black text-purple-300 uppercase tracking-wider block">
                            <i className="fa-brands fa-instagram text-pink-400 mr-1.5"></i>Supera 1.000 caracteres — Dividido en {partesSeparadas.length} partes equilibradas (sin cortar modelos):
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {partesSeparadas.map(parte => (
                              <button key={parte.indice} type="button" onClick={() => copiarParteCuotas(parte)} className={`py-2 px-3 rounded-xl text-xs font-black border transition flex items-center justify-center gap-1.5 ${calcCuotas.copiadoParteIdx === parte.indice ? 'bg-emerald-600 text-white border-emerald-400 shadow' : 'bg-slate-950 hover:bg-purple-600 text-purple-200 hover:text-white border-purple-500/50'}`}>
                                <i className={`fa-solid ${calcCuotas.copiadoParteIdx === parte.indice ? 'fa-check' : 'fa-copy'}`}></i>
                                {calcCuotas.copiadoParteIdx === parte.indice
                                  ? `¡Copiada Parte ${parte.indice + 1}/${partesSeparadas.length}!`
                                  : `Parte ${parte.indice + 1}/${partesSeparadas.length} (${parte.cantidad} eq. • ${parte.chars} car.)`}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 pb-6 text-xs text-slate-200 font-sans whitespace-pre-wrap leading-relaxed min-h-[90px] max-h-80 overflow-y-auto select-text">
                        {textoFinalWA || 'Ingresá un precio, una cuota en modo inverso o pegá una lista para ver el mensaje listo.'}
                      </pre>
                    </div>
                  </div>
                );
              })()}

                  {/* PESTAÑA 2: PLAN CANJE MASIVO (CON ESPACIADO PROLIJO Y DIVISIÓN EXACTA IG 1000 CAR.) */}
                  {tabCotizador === 'canje' && (() => {
                const dolarContado = parseFloat(db.cotizacionDolar) || 1500;
                const extraNum = parseFloat(calcCuotas.extraDolar) || 100;
                const dolarPosnet = dolarContado + extraNum;
                const pasoRedondeo = parseInt(calcCuotas.redondeo) || 100;
                const valorTomaNum = parseFloat(planCanje.valorToma) || 0;
                const valorTomaUSD = planCanje.monedaToma === 'ARS' ? (valorTomaNum / dolarContado) : valorTomaNum;
                const notaCoti = '⚠️ *Aclaración:* Los valores en pesos pueden variar según la cotización del dólar del día.';

                const parsearMontoCanje = (str) => {
                  let limpio = (str || '').trim();
                  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) limpio = limpio.replace(/\./g, '');
                  else if (limpio.includes('.') && limpio.includes(',')) {
                    limpio = limpio.lastIndexOf(',') > limpio.lastIndexOf('.') ? limpio.replace(/\./g, '').replace(',', '.') : limpio.replace(/,/g, '');
                  } else if (limpio.includes(',')) {
                    limpio = /^\d{1,3}(,\d{3})+$/.test(limpio) ? limpio.replace(/,/g, '') : limpio.replace(',', '.');
                  }
                  return parseFloat(limpio) || 0;
                };

                const detectarPrecioCanje = (linea) => {
                  const mUsdPost = linea.match(/\$?\s*(\d[\d.,]*)\s*(?:\b(?:usd|dólares|dolares)\b|u\$d|u\$s|us\$)/i);
                  if (mUsdPost) { const v = parsearMontoCanje(mUsdPost[1]); if (v > 0) return { monto: v, moneda: 'USD' }; }
                  const mUsdPre = linea.match(/(?:\b(?:usd)\b|u\$d|u\$s|us\$)\s*\$?\s*(\d[\d.,]*)/i);
                  if (mUsdPre) { const v = parsearMontoCanje(mUsdPre[1]); if (v > 0) return { monto: v, moneda: 'USD' }; }
                  const mArsPost = linea.match(/\$?\s*(\d[\d.,]*)\s*\b(?:ars|pesos)\b/i);
                  if (mArsPost) { const v = parsearMontoCanje(mArsPost[1]); if (v > 0) return { monto: v, moneda: 'ARS' }; }
                  const mArsPre = linea.match(/\bars\s*\$?\s*(\d[\d.,]*)/i);
                  if (mArsPre) { const v = parsearMontoCanje(mArsPre[1]); if (v > 0) return { monto: v, moneda: 'ARS' }; }
                  const todos = [...linea.matchAll(/\$\s*(\d[\d.,]*)/g)];
                  if (todos.length > 0) {
                    const v = parsearMontoCanje(todos[todos.length - 1][1]);
                    if (v > 0) return { monto: v, moneda: v < 10000 ? 'USD' : 'ARS' };
                  }
                  return null;
                };

                const limpiarPrecioDeTitulo = (linea) => {
                  return linea
                    .replace(/^(?:📱\s*|\*\s*|[-•]\s*)+/, '')
                    .replace(/\*+$/, '')
                    .replace(/(?:\s*[\|•\-–]\s*)?(?:💵|💰)?\s*\$?\s*\d[\d.,]*\s*(?:\b(?:usd|dólares|dolares|ars|pesos)\b|u\$d|u\$s|us\$)\s*$/i, '')
                    .replace(/(?:\s*[\|•\-–]\s*)?(?:💵|💰)?\s*(?:\b(?:usd|ars)\b|u\$d|u\$s|us\$)\s*\$?\s*\d[\d.,]*\s*$/i, '')
                    .replace(/(?:\s*[\|•\-–]\s*)?(?:💵|💰)?\s*\$\s*\d[\d.,]*\s*$/i, '')
                    .replace(/[\s\|•\-–]+$/, '')
                    .trim();
                };

                const equiposCanje = (planCanje.textoLista || '').split('\n').map((lineaRaw, idx) => {
                  const lTrim = lineaRaw.trim();
                  if (!lTrim) return null;
                  const pDet = detectarPrecioCanje(lTrim);
                  if (!pDet) return null;
                  const tituloLimpio = limpiarPrecioDeTitulo(lTrim) || lTrim;
                  const precioEqUSD = pDet.moneda === 'USD' ? pDet.monto : (pDet.monto / dolarContado);
                  const difBrutaUSD = redondear(precioEqUSD - valorTomaUSD);
                  const difUSD = Math.max(0, difBrutaUSD);
                  const difARS = Math.round(difUSD * dolarContado);
                  const basePosnetARS = Math.round(difUSD * dolarPosnet);
                  const planesDif = (calcCuotas.planes || []).filter(p => p.activo).map(p => {
                    const rec = parseFloat(p.recargo) || 0;
                    const totBruto = basePosnetARS * (1 + (rec / 100));
                    const cBruta = totBruto / p.cuotas;
                    const vCuota = pasoRedondeo > 1 ? Math.round(cBruta / pasoRedondeo) * pasoRedondeo : Math.round(cBruta);
                    return { cuotas: p.cuotas, valorCuota: vCuota };
                  });
                  return { idx, tituloLimpio, precioEqUSD: redondear(precioEqUSD), difBrutaUSD, difUSD, difARS, planesDif };
                }).filter(Boolean);

                const nombreEntregaMayus = (planCanje.equipoEntrega || '').trim().toUpperCase();
                const encabezadoCanje = nombreEntregaMayus
                  ? `DIFERENCIA ENTREGANDO ${nombreEntregaMayus} COMO PARTE DE PAGO:`
                  : 'DIFERENCIA ENTREGANDO TU EQUIPO COMO PARTE DE PAGO:';

                const formatearLineaCanje = (eq) => {
                  if (eq.difBrutaUSD <= 0) {
                    return `📱 *${eq.tituloLimpio}* | ✅ Mano a mano / Sin diferencia`;
                  }
                  const difUsdStr = `$${eq.difUSD.toLocaleString('es-AR')} USD`;
                  const difArsStr = planCanje.incluirPesos ? ` ($${eq.difARS.toLocaleString('es-AR')} ARS)` : '';

                  if (!planCanje.incluirCuotas) {
                    return `📱 *${eq.tituloLimpio}* | 💵 *${difUsdStr}*${difArsStr}`;
                  }
                  const renglones = [
                    `📱 *${eq.tituloLimpio}*`,
                    `💵 Diferencia contado: *${difUsdStr}*${difArsStr}`
                  ];
                  eq.planesDif.forEach(p => {
                    renglones.push(`- *${p.cuotas} cuotas fijas* de $${p.valorCuota.toLocaleString('es-AR')}`);
                  });
                  return renglones.join('\n');
                };

                const llevaPesos = planCanje.incluirPesos || planCanje.incluirCuotas;
                const agregarNotaCanje = llevaPesos && planCanje.incluirAvisoCoti !== false;
                const bloquesCanje = equiposCanje.map(formatearLineaCanje);

                // Siempre deja un renglón en blanco (\n\n) entre equipo y equipo
                const textoCompletoCanje = bloquesCanje.length === 0 ? '' : (() => {
                  const cuerpo = bloquesCanje.join('\n\n');
                  return `*${encabezadoCanje}*\n\n${cuerpo}${agregarNotaCanje ? `\n\n${notaCoti}` : ''}`;
                })();

                const charsCanje = textoCompletoCanje.length;
                const partesCanje = bloquesCanje.length > 0
                  ? dividirEnPartesIG(bloquesCanje, {
                      encabezado: encabezadoCanje,
                      pie: agregarNotaCanje ? notaCoti : '',
                      limite: 990
                    })
                  : [];

                const copiarCanjeTodo = () => {
                  if (!textoCompletoCanje) return alert('Pegá al menos una línea de equipo con precio primero.');
                  navigator.clipboard.writeText(textoCompletoCanje);
                  setPlanCanje({ ...planCanje, copiadoTodo: true, copiadoParteIdx: null });
                  setTimeout(() => setPlanCanje(prev => ({ ...prev, copiadoTodo: false })), 2500);
                };

                const copiarCanjeParte = (parte) => {
                  navigator.clipboard.writeText(parte.texto);
                  setPlanCanje({ ...planCanje, copiadoParteIdx: parte.indice, copiadoTodo: false });
                  setTimeout(() => setPlanCanje(prev => ({ ...prev, copiadoParteIdx: null })), 2500);
                };

                return (
                  <div className="space-y-5 fade-in">
                    <div className="bg-slate-900 border border-purple-500/40 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-3">
                        <div>
                          <h3 className="text-sm font-black text-white flex items-center gap-2">
                            <i className="fa-solid fa-arrows-rotate text-purple-400"></i> Cotizador de Plan Canje Masivo
                          </h3>
                          <p className="text-[11px] text-slate-400">Cargá el usado del cliente, pegá tu lista de stock y sacá todas las diferencias en 1 clic.</p>
                        </div>
                        <div className="bg-purple-950/60 border border-purple-500/40 rounded-xl px-3 py-1.5 text-right shrink-0">
                          <span className="text-[9px] font-bold text-purple-300 uppercase block">Toma Aplicada</span>
                          <span className="font-mono font-black text-white text-sm">
                            - U$D {redondear(valorTomaUSD).toLocaleString('es-AR')} USD
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-7">
                          <label className="text-[10px] font-bold text-purple-300 uppercase block mb-1">1. Equipo que entrega el cliente</label>
                          <input type="text" placeholder="Ej: iPhone 13 128GB / iPhone 14 Pro 256GB" value={planCanje.equipoEntrega} onChange={e => setPlanCanje({...planCanje, equipoEntrega: e.target.value})} className="w-full bg-slate-950 border border-purple-500/50 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-purple-400" />
                        </div>
                        <div className="sm:col-span-5">
                          <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">2. Monto al que se lo tomamos</label>
                          <div className="flex">
                            <input type="number" step="any" placeholder="Ej: 350" value={planCanje.valorToma} onChange={e => setPlanCanje({...planCanje, valorToma: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-emerald-500/60 rounded-l-xl px-3 py-2 text-emerald-400 font-mono font-black text-sm focus:outline-none" />
                            <select value={planCanje.monedaToma} onChange={e => setPlanCanje({...planCanje, monedaToma: e.target.value})} className="bg-slate-950 border border-emerald-500/60 border-l-0 rounded-r-xl px-2.5 py-2 text-white text-xs font-black">
                              <option value="USD">USD</option>
                              <option value="ARS">ARS</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between items-center gap-2">
                          <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider">
                            <i className="fa-solid fa-paste text-purple-400 mr-1.5"></i>3. Pegá la lista de equipos disponibles (1 por renglón)
                          </label>
                          <div className="flex items-center gap-3">
                            {equiposCanje.length > 0 && (
                              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/40 px-2 py-0.5 rounded-lg">
                                {equiposCanje.length} {equiposCanje.length === 1 ? 'equipo detectado' : 'equipos detectados'}
                              </span>
                            )}
                            {planCanje.textoLista && (
                              <button type="button" onClick={() => setPlanCanje({...planCanje, textoLista: ''})} className="text-[10px] text-rose-400 hover:underline font-bold">Limpiar</button>
                            )}
                          </div>
                        </div>
                        <textarea
                          rows="5"
                          placeholder={'Pegá tu lista acá, por ejemplo:\niPhone 17 Pro Max | 256 GB | 🔋 96-99% | 🎨 Naranja | 💵 $1245 USD\niPhone 17 Pro Max | 256 GB | 🔋 95% | 🎨 Silver | 💵 $1235 USD'}
                          value={planCanje.textoLista}
                          onChange={e => setPlanCanje({...planCanje, textoLista: e.target.value})}
                          className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl p-3 text-white text-xs font-mono focus:outline-none resize-y"
                        ></textarea>
                      </div>
                    </div>

                    {/* RESULTADO Y COPIADO PARA WHATSAPP / INSTAGRAM */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 mr-1">
                            <i className="fa-brands fa-whatsapp text-emerald-400 text-sm"></i>
                            <i className="fa-brands fa-instagram text-pink-400 text-sm"></i>
                            <span>Mensaje Listo</span>
                          </h4>
                          {charsCanje > 0 && (
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border ${charsCanje <= 990 ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-pink-950/60 border-pink-500/50 text-pink-300'}`}>
                              {charsCanje}/1000 car. IG {charsCanje <= 990 ? '✅' : `• ${partesCanje.length} partes`}
                            </span>
                          )}
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                            <input type="checkbox" checked={planCanje.incluirPesos} onChange={e => setPlanCanje({...planCanje, incluirPesos: e.target.checked})} className="accent-emerald-500" />
                            Mostrar en ARS
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                            <input type="checkbox" checked={planCanje.incluirCuotas} onChange={e => setPlanCanje({...planCanje, incluirCuotas: e.target.checked})} className="accent-indigo-500" />
                            Sumar Cuotas Posnet
                          </label>
                          {llevaPesos && (
                            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                              <input type="checkbox" checked={planCanje.incluirAvisoCoti !== false} onChange={e => setPlanCanje({...planCanje, incluirAvisoCoti: e.target.checked})} className="accent-amber-500" />
                              Aviso cotización
                            </label>
                          )}
                        </div>

                        <div className="flex gap-1.5 w-full sm:w-auto">
                          <button type="button" disabled={!textoCompletoCanje} onClick={() => {
                            const eqTxt = equiposCanje.slice(0, 2).map(e => e.tituloLimpio).join(' / ') + (equiposCanje.length > 2 ? ` (+${equiposCanje.length - 2})` : '');
                            const entTxt = planCanje.equipoEntrega.trim()
                              ? `${planCanje.equipoEntrega.trim()}${valorTomaUSD > 0 ? ` (toma U$D ${redondear(valorTomaUSD)})` : ''}`
                              : (valorTomaUSD > 0 ? `Usado (toma U$D ${redondear(valorTomaUSD)})` : '');
                            const difs = equiposCanje.map(e => e.difUSD);
                            const cotTxt = equiposCanje.length === 1
                              ? `Dif. U$D ${equiposCanje[0].difUSD} ($${equiposCanje[0].difARS.toLocaleString('es-AR')} ARS)`
                              : `Dif. entre U$D ${Math.min(...difs)} y U$D ${Math.max(...difs)}`;
                            setBorradorConsulta({ origenImport: 'Plan Canje', equipoBuscado: eqTxt, tipoOperacion: planCanje.incluirCuotas ? 'Canje + Cuotas' : 'Plan Canje', equipoEntrega: entTxt, cotizacionPasada: cotTxt });
                            setVista('consultas');
                          }} className="disabled:opacity-40 bg-purple-950 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/50 font-black px-3 py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-md" title="Guardar este Plan Canje en Seguimiento de Consultas (CRM)">
                            <i className="fa-solid fa-bookmark"></i> Guardar CRM
                          </button>
                          <button type="button" onClick={copiarCanjeTodo} disabled={!textoCompletoCanje} className="flex-1 sm:flex-initial disabled:opacity-40 bg-emerald-600 hover:bg-emerald-500 text-white font-black px-4 py-2 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-md">
                            <i className={`fa-solid ${planCanje.copiadoTodo ? 'fa-check' : 'fa-copy'}`}></i>
                            {planCanje.copiadoTodo ? '¡Lista Copiada!' : 'Copiar Todo (WhatsApp)'}
                          </button>
                        </div>
                      </div>

                      {partesCanje.length > 1 && (
                        <div className="bg-purple-950/30 border border-purple-500/40 rounded-xl p-3 space-y-2 fade-in">
                          <span className="text-[10px] font-black text-purple-300 uppercase tracking-wider block">
                            <i className="fa-brands fa-instagram text-pink-400 mr-1.5"></i>Supera 1.000 caracteres — Dividido en {partesCanje.length} partes equilibradas (sin cortar modelos):
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {partesCanje.map(parte => (
                              <button key={parte.indice} type="button" onClick={() => copiarCanjeParte(parte)} className={`py-2 px-3 rounded-xl text-xs font-black border transition flex items-center justify-center gap-1.5 ${planCanje.copiadoParteIdx === parte.indice ? 'bg-emerald-600 text-white border-emerald-400 shadow' : 'bg-slate-950 hover:bg-purple-600 text-purple-200 hover:text-white border-purple-500/50'}`}>
                                <i className={`fa-solid ${planCanje.copiadoParteIdx === parte.indice ? 'fa-check' : 'fa-copy'}`}></i>
                                {planCanje.copiadoParteIdx === parte.indice
                                  ? `¡Copiada Parte ${parte.indice + 1}/${partesCanje.length}!`
                                  : `Parte ${parte.indice + 1}/${partesCanje.length} (${parte.cantidad} eq. • ${parte.chars} car.)`}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 pb-6 text-xs text-slate-200 font-sans whitespace-pre-wrap leading-relaxed min-h-[110px] max-h-96 overflow-y-auto select-text">
                        {textoCompletoCanje || 'Completá el equipo que entrega, el valor de toma y pegá tu lista arriba para generar las diferencias al instante.'}
                      </pre>
                    </div>
                  </div>
                );
              })()}
                  

                  {/* PESTAÑA 2: COTIZADOR DE BATERÍAS (MOSTRADOR 50/50 Y GREMIO) */}
                  {tabCotizador === 'baterias' && (() => {
                      const grupoSel = stockAgrupado.find(g => g.key === cotizador.grupoKey);
                      const obtenerCostoGrupoUSD = (g) => {
                        if (!g || !g.lotes || g.lotes.length === 0) return 0;
                        const ord = [...g.lotes].sort((a, b) => a.id - b.id);
                        const ult = ord[ord.length - 1];
                        return aUSDBase(ult.monto, ult.moneda, db.cotizacionDolar);
                      };

                      const analizarJerarquiaIphone = (nombreRaw) => {
                        const low = (nombreRaw || '').toLowerCase();
                        let gen = 99;
                        const matchNum = low.match(/\b(1[1-7])\b/);
                        if (matchNum) gen = parseInt(matchNum[1]);
                        else if (low.includes('xs') || low.includes('xr')) gen = 10.5;
                        else if (low.includes(' x')) gen = 10;
                        else if (low.includes('8')) gen = 8;
                        else if (low.includes('se')) gen = 9;

                        let tier = 1;
                        let sufijo = '';
                        if (low.includes('pro max') || low.includes('promax')) { tier = 4; sufijo = ' Pro Max'; }
                        else if (low.includes('pro')) { tier = 3; sufijo = ' Pro'; }
                        else if (low.includes('plus')) { tier = 2; sufijo = ' Plus'; }
                        else if (low.includes('mini')) { tier = 0; sufijo = ' Mini'; }

                        const nombreLimpio = gen < 99 ? `iPhone ${gen}${sufijo}` : nombreRaw.replace(/batería|bateria/gi, '').trim();
                        const ordenSort = (gen * 10) + tier;
                        const genBase = gen >= 11 && gen < 99 ? (gen - 13) : 0;
                        const pesoTier = tier === 4 ? 2.6 : tier === 3 ? 1.8 : tier === 2 ? 0.6 : 0;
                        const escalonesExtra = Math.max(0, (genBase * 1.6) + pesoTier);

                        return { gen, tier, nombreLimpio, ordenSort, escalonesExtra };
                      };

                      const costoRepUSD = obtenerCostoGrupoUSD(grupoSel);
                      const costoRepARS = Math.round(costoRepUSD * db.cotizacionDolar);
                      const baseGremio = parseFloat(cotizador.baseGremioUSD) || 10;
                      const baseGanUSD = parseFloat(cotizador.gananciaObjetivoUSD) || 19;
                      const pasoEscalonUSD = parseFloat(cotizador.escalonUSD) || 3.5;

                      const calcularGananciaObjetivoModelo = (escalonesExtra = 0) => {
                        if (cotizador.modoCalculo === 'mult_gremio') return (parseFloat(cotizador.multGremio) || 0) * baseGremio;
                        if (cotizador.modoCalculo === 'escalera') return baseGanUSD + (escalonesExtra * pasoEscalonUSD);
                        return baseGanUSD;
                      };

                      const redondearPesos = (valorARS) => {
                        const red = parseInt(cotizador.redondeoARS) || 1;
                        if (red <= 1) return Math.round(valorARS);
                        return Math.round(valorARS / red) * red;
                      };

                      const recalcularPrecioIndividual = (costoBaseUSD, ganMiaUSD, monedaDest = cotizador.monedaCliente) => {
                        const totalClienteUSD = costoBaseUSD + (ganMiaUSD * 2);
                        return monedaDest === 'ARS' ? redondearPesos(totalClienteUSD * db.cotizacionDolar) : redondear(totalClienteUSD);
                      };

                      const precioCliNum = parseFloat(cotizador.precioCliente) || 0;
                      const precioCliUSD = cotizador.monedaCliente === 'ARS' ? (precioCliNum / db.cotizacionDolar) : precioCliNum;
                      const precioCliARS = cotizador.monedaCliente === 'ARS' ? precioCliNum : Math.round(precioCliNum * db.cotizacionDolar);

                      const manoObraBrutaUSD = Math.max(0, precioCliUSD - costoRepUSD);
                      const sacaNegocio50USD = manoObraBrutaUSD / 2;
                      const gananciaMia50USD = manoObraBrutaUSD / 2;
                      const equivalenciaGremioActual = baseGremio > 0 ? (gananciaMia50USD / baseGremio) : 0;
                      const totalRindeLocalAmiUSD = costoRepUSD + gananciaMia50USD;

                      const precioGremioUSD = redondear(costoRepUSD + baseGremio);
                      const precioGremioARS = Math.round(precioGremioUSD * db.cotizacionDolar);

                      let baseItemsLista = stockAgrupado
                        .filter(g => !cotizador.soloBateriasLista || esTextoBateria(g.concepto))
                        .map(g => ({ ...g, esCompatible: false, notaCompat: '' }));

                      const bat13Pro = baseItemsLista.find(g => { const j = analizarJerarquiaIphone(g.concepto); return j.gen === 13 && j.tier === 3; });
                      const existe14Pro = baseItemsLista.some(g => { const j = analizarJerarquiaIphone(g.concepto); return j.gen === 14 && j.tier === 3; });

                      if (bat13Pro && !existe14Pro) {
                        baseItemsLista.push({ ...bat13Pro, key: 'virtual_14_pro', concepto: 'Bateria 14 Pro', esCompatible: true, notaCompat: 'Usa Bat. 13 Pro' });
                      }

                      const itemsOrdenados = baseItemsLista
                        .map(g => ({ ...g, jerarquia: analizarJerarquiaIphone(g.concepto) }))
                        .sort((a, b) => a.jerarquia.ordenSort - b.jerarquia.ordenSort);

                      let pisoPrecioAnteriorARS = 0;
                      const modelosParaLista = itemsOrdenados.map(g => {
                        const cUSD = obtenerCostoGrupoUSD(g);
                        const ganSugeridaUSD = calcularGananciaObjetivoModelo(g.jerarquia.escalonesExtra);
                        const totalCliSugUSD = cUSD + (ganSugeridaUSD * 2);
                        let precioSugARS = redondearPesos(totalCliSugUSD * db.cotizacionDolar);

                        if (cotizador.modoCalculo === 'escalera' && precioSugARS < pisoPrecioAnteriorARS) {
                          precioSugARS = pisoPrecioAnteriorARS;
                        }
                        pisoPrecioAnteriorARS = precioSugARS;

                        const manualARS = cotizador.preciosManualesARS?.[g.jerarquia.nombreLimpio];
                        const precioFinalARS = manualARS !== undefined && manualARS !== '' ? (parseFloat(manualARS) || 0) : precioSugARS;
                        const precioFinalUSD = precioFinalARS / db.cotizacionDolar;
                        const manoObraRealUSD = Math.max(0, precioFinalUSD - cUSD);
                        const ganMiaRealUSD = manoObraRealUSD / 2;

                        const gremioUSD = redondear(cUSD + baseGremio);
                        const gremioARS = redondearPesos(gremioUSD * db.cotizacionDolar);

                        return {
                          key: g.key,
                          nombreLista: g.jerarquia.nombreLimpio,
                          conceptoStock: g.concepto,
                          esCompatible: g.esCompatible,
                          notaCompat: g.notaCompat,
                          stock: g.cantidadTotal,
                          costoUSD: redondear(cUSD),
                          gananciaMiaUSD: redondear(ganMiaRealUSD),
                          precioClienteARS: precioFinalARS,
                          tieneAjusteManual: manualARS !== undefined && manualARS !== '',
                          precioGremioUSD: gremioUSD,
                          precioGremioARS: gremioARS
                        };
                      });

                      const cambiarPrecioManualFila = (nombreModelo, nuevoValorARS) => {
                        setCotizador({
                          ...cotizador,
                          preciosManualesARS: { ...(cotizador.preciosManualesARS || {}), [nombreModelo]: nuevoValorARS }
                        });
                      };

                      const copiarListaAlPortapapeles = (tipo) => {
                        if (modelosParaLista.length === 0) return;
                        const lineas = modelosParaLista.map(m => {
                          if (tipo === 'cliente_ars') return `${m.nombreLista} - $${m.precioClienteARS.toLocaleString('es-AR')}`;
                          return `${m.nombreLista} - U$D ${m.precioGremioUSD} ($${m.precioGremioARS.toLocaleString('es-AR')})`;
                        });
                        if (tipo === 'cliente_ars') {
                          lineas.push('');
                          lineas.push('Valores en pesos sujetos a variación según cotización del dólar del día.');
                        }
                        navigator.clipboard.writeText(lineas.join('\n'));
                        setCotizador({ ...cotizador, copiadoTipo: tipo });
                        setTimeout(() => setCotizador(prev => ({ ...prev, copiadoTipo: '' })), 2500);
                      };

                      return (
                        <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl fade-in">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-3">
                            <div>
                              <h4 className="text-sm font-black text-cyan-400 uppercase tracking-wider"><i className="fa-solid fa-stairs mr-1.5"></i>Lista de Precios en Escalera y Cotizador 50/50</h4>
                              <p className="text-[11px] text-slate-400">Calculado directo sobre tu costo real en Stock con compatibilidad automática 13 Pro / 14 Pro.</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                              {(() => {
                                const cfgB = db.configComercial?.baterias;
                                const hayCambiosB = !cfgB || cfgB.modoCalculo !== cotizador.modoCalculo || String(cfgB.gananciaObjetivoUSD) !== String(cotizador.gananciaObjetivoUSD) || String(cfgB.escalonUSD) !== String(cotizador.escalonUSD) || String(cfgB.multGremio) !== String(cotizador.multGremio) || String(cfgB.redondeoARS) !== String(cotizador.redondeoARS) || JSON.stringify(cfgB.preciosManualesARS || {}) !== JSON.stringify(cotizador.preciosManualesARS || {});
                                return (
                                  <button type="button" onClick={() => guardarConfigComercialNube('baterias')} className={`px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${configGuardadaOk === 'baterias' ? 'bg-emerald-600 text-white border-emerald-400' : hayCambiosB ? 'bg-emerald-950/80 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-400 animate-pulse' : 'bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white border-slate-700'}`} title="Guardar modo, ganancia y precios manuales de baterías en Supabase">
                                    <i className={`fa-solid ${configGuardadaOk === 'baterias' ? 'fa-check' : 'fa-cloud-arrow-up'}`}></i>
                                    {configGuardadaOk === 'baterias' ? '¡Precios Guardados!' : (hayCambiosB ? 'Guardar en Nube' : 'En Nube')}
                                  </button>
                                );
                              })()}
                              <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex flex-1 sm:flex-initial">
                                <button type="button" onClick={() => setCotizador({...cotizador, modoVista: 'lista'})} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-black transition ${cotizador.modoVista === 'lista' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                  📋 Escalera ({modelosParaLista.length})
                                </button>
                                <button type="button" onClick={() => setCotizador({...cotizador, modoVista: 'individual'})} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-black transition ${cotizador.modoVista === 'individual' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                  🧮 1 Equipo
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-3">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                              <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider">Modo de cálculo para tu 50% limpio:</span>
                              <div className="flex gap-1.5 flex-wrap w-full sm:w-auto">
                                <button type="button" onClick={() => setCotizador({...cotizador, modoCalculo: 'escalera'})} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cotizador.modoCalculo === 'escalera' ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>🪜 Escalera por Gama</button>
                                <button type="button" onClick={() => setCotizador({...cotizador, modoCalculo: 'fijo'})} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cotizador.modoCalculo === 'fijo' ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>💵 USD Fijo Parejo</button>
                                <button type="button" onClick={() => setCotizador({...cotizador, modoCalculo: 'mult_gremio'})} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${cotizador.modoCalculo === 'mult_gremio' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>⚡ Multiplicador Gremio</button>
                              </div>
                            </div>

                            {cotizador.modoCalculo === 'escalera' && (
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                <div className="sm:col-span-4">
                                  <label className="text-[9px] font-bold text-purple-300 uppercase block mb-1">1. Ganancia Base tuya (Ej: iPhone 13 Base)</label>
                                  <div className="flex items-center bg-slate-900 border border-purple-500/50 rounded-xl px-3 py-1.5">
                                    <span className="text-emerald-400 font-mono font-black text-xs mr-1.5">+U$D</span>
                                    <input type="number" step="any" value={cotizador.gananciaObjetivoUSD} onChange={e => setCotizador({...cotizador, gananciaObjetivoUSD: e.target.value})} className="w-full bg-transparent text-white font-mono font-black text-sm focus:outline-none" />
                                  </div>
                                </div>
                                <div className="sm:col-span-4">
                                  <label className="text-[9px] font-bold text-purple-300 uppercase block mb-1">2. Salto por Escalón (Línea y Pro/Max)</label>
                                  <div className="flex items-center bg-slate-900 border border-purple-500/50 rounded-xl px-3 py-1.5">
                                    <span className="text-purple-400 font-mono font-black text-xs mr-1.5">+U$D</span>
                                    <input type="number" step="0.5" value={cotizador.escalonUSD} onChange={e => setCotizador({...cotizador, escalonUSD: e.target.value})} className="w-full bg-transparent text-white font-mono font-black text-sm focus:outline-none" />
                                  </div>
                                </div>
                                <div className="sm:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-2 text-[10px] text-slate-400">
                                  Escala automáticamente por gama y evita que un modelo superior quede más barato que el anterior.
                                </div>
                              </div>
                            )}

                            {cotizador.modoCalculo === 'fijo' && (
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                <div className="sm:col-span-5">
                                  <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Ganancia Limpia deseada (USD)</label>
                                  <div className="flex items-center bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-1.5">
                                    <span className="text-emerald-400 font-mono font-black text-xs mr-2">+U$D</span>
                                    <input type="number" step="any" value={cotizador.gananciaObjetivoUSD} onChange={e => {
                                      const val = e.target.value;
                                      const nPrecio = grupoSel ? recalcularPrecioIndividual(costoRepUSD, parseFloat(val) || 0) : cotizador.precioCliente;
                                      setCotizador({...cotizador, gananciaObjetivoUSD: val, precioCliente: String(nPrecio)});
                                    }} className="w-full bg-transparent text-white font-mono font-black text-sm focus:outline-none" />
                                  </div>
                                </div>
                                <div className="sm:col-span-7">
                                  <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Atajos rápidos (Tu 50% neto)</label>
                                  <div className="grid grid-cols-5 gap-1.5">
                                    {[15, 20, 25, 30, 35].map(val => (
                                      <button key={val} type="button" onClick={() => {
                                        const nPrecio = grupoSel ? recalcularPrecioIndividual(costoRepUSD, val) : cotizador.precioCliente;
                                        setCotizador({...cotizador, gananciaObjetivoUSD: String(val), precioCliente: String(nPrecio)});
                                      }} className={`py-1.5 rounded-xl text-xs font-mono font-black border transition ${parseFloat(cotizador.gananciaObjetivoUSD) === val ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-900 text-emerald-400 border-slate-800'}`}>+${val}</button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {cotizador.modoCalculo === 'mult_gremio' && (
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                <div className="sm:col-span-5">
                                  <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">1 Cliente = X reparaciones Gremio (U$D {baseGremio})</label>
                                  <div className="flex items-center gap-1.5">
                                    <div className="flex-1 flex items-center bg-slate-900 border border-amber-500/50 rounded-xl px-3 py-1.5">
                                      <input type="number" step="any" value={cotizador.multGremio} onChange={e => {
                                        const mVal = e.target.value;
                                        const ganUSD = (parseFloat(mVal) || 0) * baseGremio;
                                        const nPrecio = grupoSel ? recalcularPrecioIndividual(costoRepUSD, ganUSD) : cotizador.precioCliente;
                                        setCotizador({...cotizador, multGremio: mVal, precioCliente: String(nPrecio)});
                                      }} className="w-full bg-transparent text-amber-400 font-mono font-black text-sm focus:outline-none" />
                                      <span className="text-[10px] text-slate-400 font-bold ml-1">x</span>
                                    </div>
                                    <span className="text-xs font-mono font-black text-emerald-400 bg-slate-900 border border-slate-800 px-2.5 py-2 rounded-xl shrink-0">= +U$D {redondear((parseFloat(cotizador.multGremio) || 0) * baseGremio)}</span>
                                  </div>
                                </div>
                                <div className="sm:col-span-7">
                                  <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Multiplicadores rápidos</label>
                                  <div className="grid grid-cols-5 gap-1.5">
                                    {[1.5, 2, 2.5, 3, 3.5].map(m => (
                                      <button key={m} type="button" onClick={() => {
                                        const ganUSD = m * baseGremio;
                                        const nPrecio = grupoSel ? recalcularPrecioIndividual(costoRepUSD, ganUSD) : cotizador.precioCliente;
                                        setCotizador({...cotizador, multGremio: String(m), precioCliente: String(nPrecio)});
                                      }} className={`py-1.5 rounded-xl text-xs font-mono font-black border transition ${parseFloat(cotizador.multGremio) === m ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-amber-400 border-slate-800'}`}>{m}x (${m * baseGremio})</button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          {cotizador.modoVista === 'lista' && (
                            <div className="space-y-3 pt-1">
                              <div className="flex flex-wrap justify-between items-center gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                                    <span>Redondeo:</span>
                                    <select value={cotizador.redondeoARS} onChange={e => setCotizador({...cotizador, redondeoARS: e.target.value})} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs">
                                      <option value="5000">Cada $5.000</option>
                                      <option value="1000">Cada $1.000</option>
                                      <option value="500">Cada $500</option>
                                    </select>
                                  </div>
                                  {Object.keys(cotizador.preciosManualesARS || {}).length > 0 && (
                                    <button type="button" onClick={() => setCotizador({...cotizador, preciosManualesARS: {}})} className="text-[11px] text-amber-400 hover:underline font-bold px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">↺ Restaurar automáticos</button>
                                  )}
                                </div>
                                <div className="flex gap-1.5 flex-wrap">
                                  <button type="button" onClick={() => copiarListaAlPortapapeles('cliente_ars')} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 shadow">
                                    <i className={`fa-solid ${cotizador.copiadoTipo === 'cliente_ars' ? 'fa-check' : 'fa-copy'}`}></i>
                                    {cotizador.copiadoTipo === 'cliente_ars' ? '¡Copiada!' : 'Copiar Lista Clientes (ARS)'}
                                  </button>
                                  <button type="button" onClick={() => copiarListaAlPortapapeles('gremio_usd')} className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 shadow">
                                    <i className={`fa-solid ${cotizador.copiadoTipo === 'gremio_usd' ? 'fa-check' : 'fa-copy'}`}></i>
                                    {cotizador.copiadoTipo === 'gremio_usd' ? '¡Copiada!' : 'Copiar Lista Gremio'}
                                  </button>
                                </div>
                              </div>

                              <div className="max-h-[460px] overflow-y-auto space-y-1.5 pr-1">
                                {modelosParaLista.map(item => (
                                  <div key={item.nombreLista} className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
                                    <div className="sm:col-span-4 flex items-center justify-between sm:block">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <p className="font-black text-white text-sm">{item.nombreLista}</p>
                                        {item.esCompatible && <span className="bg-purple-950 border border-purple-500/40 text-purple-300 px-1.5 py-0.2 rounded text-[9px] font-bold">🔗 {item.notaCompat}</span>}
                                      </div>
                                      <p className="text-[10px] text-slate-400 font-mono">Costo Bat: U$D {item.costoUSD} • Disp: {item.stock}</p>
                                    </div>
                                    <div className="sm:col-span-3 text-center bg-slate-900 p-1.5 rounded-lg border border-slate-800">
                                      <span className="text-[9px] text-emerald-400 font-bold uppercase block">Tu 50% Limpio</span>
                                      <span className="font-mono font-black text-emerald-400 text-xs">+U$D {item.gananciaMiaUSD}</span>
                                      <span className="text-slate-400 font-mono text-[10px]"> (+$ {Math.round(item.gananciaMiaUSD * db.cotizacionDolar).toLocaleString('es-AR')})</span>
                                    </div>
                                    <div className="sm:col-span-3 bg-cyan-950/30 p-1.5 rounded-lg border border-cyan-500/40">
                                      <div className="flex justify-between items-center mb-0.5 px-1 gap-1">
                                        <span className="text-[9px] text-cyan-300 font-black uppercase">Precio Lista (ARS)</span>
                                        <div className="flex items-center gap-1.5">
                                          {item.tieneAjusteManual && <button type="button" onClick={() => cambiarPrecioManualFila(item.nombreLista, '')} className="text-[9px] text-amber-400 hover:underline">Auto</button>}
                                          <button type="button" onClick={() => llevarACuotasPosnet(`Cambio Batería ${item.nombreLista}`, item.precioClienteARS, 'ARS')} className="bg-indigo-600 hover:bg-indigo-500 text-white px-1.5 py-0.2 rounded text-[9px] font-bold transition"><i className="fa-solid fa-credit-card mr-0.5"></i>Cuotas</button>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button type="button" onClick={() => cambiarPrecioManualFila(item.nombreLista, Math.max(0, item.precioClienteARS - 2000))} className="bg-slate-900 hover:bg-slate-800 text-slate-300 px-2 py-1 rounded font-bold text-xs border border-slate-700">-</button>
                                        <input type="number" step="1000" value={item.precioClienteARS} onChange={e => cambiarPrecioManualFila(item.nombreLista, e.target.value)} className="w-full min-w-0 bg-slate-900 border border-cyan-500/40 rounded px-2 py-1 text-center font-mono font-black text-white text-xs focus:outline-none" />
                                        <button type="button" onClick={() => cambiarPrecioManualFila(item.nombreLista, item.precioClienteARS + 2000)} className="bg-slate-900 hover:bg-slate-800 text-slate-300 px-2 py-1 rounded font-bold text-xs border border-slate-700">+</button>
                                      </div>
                                    </div>
                                    <div className="sm:col-span-2 text-right bg-amber-950/20 p-1.5 rounded-lg border border-amber-500/30">
                                      <span className="text-[9px] text-amber-400 font-bold uppercase block">Gremio (+{baseGremio})</span>
                                      <span className="font-mono font-black text-amber-400 text-xs">U$D {item.precioGremioUSD}</span>
                                      <span className="font-mono text-[10px] text-slate-400 block">$ {item.precioGremioARS.toLocaleString('es-AR')}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {cotizador.modoVista === 'individual' && (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                <div className="md:col-span-7 relative">
                                  <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">Elegir Repuesto de Stock</label>
                                  <button type="button" onClick={() => setCotizador({...cotizador, menuAbierto: !cotizador.menuAbierto})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-left text-white text-xs font-bold flex justify-between items-center">
                                    <span className="truncate">{grupoSel ? `${grupoSel.concepto} (Costo: U$D ${redondear(costoRepUSD)})` : '-- Buscar repuesto en Stock --'}</span>
                                    <i className="fa-solid fa-magnifying-glass text-amber-400 text-[10px]"></i>
                                  </button>
                                  {cotizador.menuAbierto && (
                                    <div className="absolute left-0 right-0 mt-1 bg-slate-900 border-2 border-cyan-500/60 rounded-xl shadow-2xl z-40 p-2 space-y-2">
                                      <input type="text" autoFocus placeholder="Filtrar batería, módulo..." value={cotizador.busq} onChange={e => setCotizador({...cotizador, busq: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none" />
                                      <div className="max-h-48 overflow-y-auto space-y-1">
                                        {itemsOrdenados.filter(g => !cotizador.busq || g.concepto.toLowerCase().includes(cotizador.busq.toLowerCase()) || g.jerarquia.nombreLimpio.toLowerCase().includes(cotizador.busq.toLowerCase())).map(g => {
                                          const cUSD = obtenerCostoGrupoUSD(g);
                                          return (
                                            <button key={g.key} type="button" onClick={() => {
                                              const ganMod = calcularGananciaObjetivoModelo(g.jerarquia.escalonesExtra);
                                              const sugPrecio = recalcularPrecioIndividual(cUSD, ganMod);
                                              setCotizador({ ...cotizador, grupoKey: g.esCompatible ? bat13Pro.key : g.key, menuAbierto: false, busq: '', precioCliente: String(sugPrecio) });
                                            }} className="w-full text-left bg-slate-950 hover:bg-slate-800 p-2 rounded-lg text-xs flex justify-between items-center border border-slate-800">
                                              <span className="font-bold text-white">{g.jerarquia.nombreLimpio} <span className="text-[10px] text-slate-400">({g.esCompatible ? 'Usa Bat 13 Pro' : `Stock: ${g.cantidadTotal}`})</span></span>
                                              <span className="font-mono font-black text-amber-400">U$D {redondear(cUSD)}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="md:col-span-5">
                                  <div className="flex justify-between items-center mb-1">
                                    <label className="text-[9px] font-bold text-cyan-400 uppercase">Precio Final a Cobrar al Cliente</label>
                                    {grupoSel && precioCliNum > 0 && (
                                      <button type="button" onClick={() => llevarACuotasPosnet(`Cambio ${grupoSel.concepto}`, precioCliNum, cotizador.monedaCliente)} className="bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-0.5 rounded-md text-[10px] font-bold transition">
                                        <i className="fa-solid fa-credit-card mr-1"></i>Llevar a Cuotas Posnet
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex">
                                    <input type="number" step="any" placeholder="Precio final" value={cotizador.precioCliente} onChange={e => setCotizador({...cotizador, precioCliente: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-cyan-500/50 rounded-l-xl px-3 py-2 text-white font-mono font-bold text-xs" />
                                    <select value={cotizador.monedaCliente} onChange={e => {
                                      const nMon = e.target.value;
                                      let nVal = cotizador.precioCliente;
                                      if (nVal) nVal = nMon === 'ARS' ? redondearPesos(parseFloat(nVal) * db.cotizacionDolar) : redondear(parseFloat(nVal) / db.cotizacionDolar);
                                      setCotizador({...cotizador, monedaCliente: nMon, precioCliente: String(nVal)});
                                    }} className="bg-slate-950 border border-cyan-500/50 border-l-0 rounded-r-xl px-2.5 text-white text-xs font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                                  </div>
                                </div>
                              </div>

                              {grupoSel && (
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1 text-center">
                                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block">Costo Repuesto</span>
                                    <span className="font-mono font-black text-amber-400 text-sm block">U$D {redondear(costoRepUSD)}</span>
                                    <span className="font-mono text-[10px] text-slate-400">$ {costoRepARS.toLocaleString('es-AR')} ARS</span>
                                  </div>
                                  <div className="bg-slate-950 border border-cyan-500/30 rounded-xl p-2.5">
                                    <span className="text-[9px] font-bold text-cyan-400 uppercase block">Cobrás al Cliente</span>
                                    <span className="font-mono font-black text-white text-sm block">$ {precioCliARS.toLocaleString('es-AR')} ARS</span>
                                    <span className="font-mono text-[10px] text-cyan-300">U$D {redondear(precioCliUSD)} USD</span>
                                  </div>
                                  <div className="bg-slate-950 border border-rose-500/30 rounded-xl p-2.5">
                                    <span className="text-[9px] font-bold text-rose-400 uppercase block">Negocio (50%)</span>
                                    <span className="font-mono font-black text-rose-400 text-sm block">-U$D {redondear(sacaNegocio50USD)}</span>
                                    <span className="font-mono text-[10px] text-slate-400">-$ {Math.round(sacaNegocio50USD * db.cotizacionDolar).toLocaleString('es-AR')} ARS</span>
                                  </div>
                                  <div className="bg-emerald-950/40 border border-emerald-500/50 rounded-xl p-2.5">
                                    <span className="text-[9px] font-black text-emerald-300 uppercase block">Tu 50% Limpio</span>
                                    <span className="font-mono font-black text-emerald-400 text-sm block">+U$D {redondear(gananciaMia50USD)} ({equivalenciaGremioActual.toFixed(1)}x)</span>
                                    <span className="font-mono font-bold text-white text-[10px]">+$ {Math.round(gananciaMia50USD * db.cotizacionDolar).toLocaleString('es-AR')} ARS</span>
                                    <span className="text-[9px] text-emerald-300/80 block mt-0.5">Recibís c/rep: U$D {redondear(totalRindeLocalAmiUSD)}</span>
                                  </div>
                                  <div className="col-span-2 sm:col-span-1 bg-amber-950/30 border border-amber-500/40 rounded-xl p-2.5">
                                    <span className="text-[9px] font-black text-amber-300 uppercase block">Gremio (+{baseGremio})</span>
                                    <span className="font-mono font-black text-amber-400 text-sm block">U$D {precioGremioUSD} USD</span>
                                    <span className="font-mono font-bold text-white text-[10px]">$ {precioGremioARS.toLocaleString('es-AR')} ARS</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                  })()}
                </div>
              )}
  
              {/* VISTA CRM: SEGUIMIENTO DE CONSULTAS CALIENTES */}
              {vista === 'consultas' && (
                <ConsultasCRM
                  consultas={db.consultas || []}
                  borrador={borradorConsulta}
                  onLimpiarBorrador={() => setBorradorConsulta(null)}
                  onGuardarConsultas={(nuevaLista, accionLog, detalleLog) => {
                    const log = generarLog(accionLog, detalleLog);
                    guardarEnNube({ ...db, consultas: nuevaLista, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                  }}
                  onIrAVenta={(modelo) => {
                    setNuevaVenta(prev => ({ ...prev, modelo: modelo || prev.modelo }));
                    setVista('ventas');
                  }}
                />
              )}
                
                {/* VISTA 9: AUDITORÍA */}
              {vista === 'actividad' && (
                <div className="max-w-5xl mx-auto space-y-5 fade-in">
                  <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 shadow-lg flex flex-col h-[280px]">
                    <h3 className="font-black text-white text-xs uppercase tracking-wider border-b border-slate-800 pb-2.5 mb-3 flex items-center gap-2"><i className="fa-solid fa-robot text-indigo-400"></i> Buscador Inteligente</h3>
                    <div className="flex-1 overflow-y-auto space-y-3 pr-1 mb-3 hide-scrollbar">
                      {chatAsistente.map((msj, idx) => (
                        <div key={idx} className={`flex ${msj.emisor === 'user' ? 'justify-end' : 'justify-start'} fade-in`}>
                          <div className={`max-w-[85%] rounded-xl px-3.5 py-2 text-xs ${msj.emisor === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-bl-none'}`}><p className="whitespace-pre-line">{msj.texto}</p></div>
                        </div>
                      ))}
                      <div ref={chatEndRef} />
                    </div>
                    <form onSubmit={procesarConsultaAsistente} className="flex gap-2">
                      <input type="text" placeholder="Ej: Qué gastos agregué ayer..." value={consultaAsistente} onChange={e => setConsultaAsistente(e.target.value)} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none" />
                      <button type="submit" className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2 rounded-xl transition text-xs"><i className="fa-solid fa-paper-plane"></i></button>
                    </form>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 border-b border-slate-800 pb-3.5 items-end">
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Usuario</label>
                        <input type="text" placeholder="Ej: Bruno" value={filtroUsuario} onChange={e => setFiltroUsuario(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-indigo-400 uppercase block mb-1">Fecha Exacta</label>
                        <input type="date" value={filtroFechaExacta} onChange={e => {setFiltroFechaExacta(e.target.value); setFiltroDesde(''); setFiltroHasta('');}} className="w-full bg-slate-950 border border-indigo-500/40 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">O Desde Fecha</label>
                        <input type="date" value={filtroDesde} onChange={e => {setFiltroDesde(e.target.value); setFiltroFechaExacta('');}} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Hasta Fecha</label>
                        <input type="date" value={filtroHasta} onChange={e => {setFiltroHasta(e.target.value); setFiltroFechaExacta('');}} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
                      </div>
                      <button onClick={() => {setFiltroUsuario(''); setFiltroFechaExacta(''); setFiltroDesde(''); setFiltroHasta('');}} className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold h-[32px]">Limpiar Filtros</button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300">
                        <thead className="text-[9px] uppercase tracking-wider bg-slate-950 text-slate-400 border-b border-slate-800">
                          <tr><th className="px-3 py-2.5 rounded-tl-lg">Fecha</th><th className="px-3 py-2.5">Acción</th><th className="px-3 py-2.5">Detalle</th><th className="px-3 py-2.5 text-center rounded-tr-lg">Ver</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/50">
                          {logsFiltrados.length === 0 ? (
                            <tr><td colSpan="4" className="text-center py-6 text-slate-500 font-bold">No hay actividad para mostrar.</td></tr>
                          ) : logsFiltrados.map(log => (
                            <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                              <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{new Date(log.fecha).toLocaleString()}</td>
                              <td className="px-3 py-2.5 font-bold text-white whitespace-nowrap">{log.accion}</td>
                              <td className="px-3 py-2.5 text-[11px] max-w-xs truncate">{log.detalle}</td>
                              <td className="px-3 py-2.5 text-center"><button onClick={() => setModalRegistroActividad(log)} className="bg-slate-800 hover:bg-slate-700 text-white px-2.5 py-1 rounded text-[10px] font-bold"><i className="fa-solid fa-eye"></i></button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </main>
          </div>
          
          {/* MODALES DE EDICIÓN FLOTANTES */}

          {clienteFicha && (() => {
            const esGremio = clienteFicha.origen === 'gremio';
            const nomTarget = (clienteFicha.nombre || '').toLowerCase().trim();
            const telTarget = (clienteFicha.telefono || '').replace(/\D/g, '');

            const coincidePersona = (orig, nom, tel) => {
              if (esGremio) {
                return orig === 'gremio' && (nom || '').toLowerCase().trim() === nomTarget;
              }
              if (orig !== 'cliente') return false;
              const telItem = String(tel || '').replace(/\D/g, '');
              const nomItem = (nom || '').toLowerCase().trim();
              if (telTarget && telItem && telTarget === telItem) return true;
              if (nomTarget && nomItem && nomTarget === nomItem) return true;
              return false;
            };

            const enTaller = (db.taller || []).filter(t => coincidePersona(t.origen, t.origen === 'cliente' ? t.clienteNombre : t.gremio, t.clienteTelefono));
            const historial = (db.reparacionesFin || []).filter(r => {
              const eq = r.equipoOriginal || {};
              return coincidePersona(eq.origen, eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio, eq.clienteTelefono);
            });

            const telMostrar = telTarget || enTaller.find(t => t.clienteTelefono)?.clienteTelefono || historial.find(r => r.equipoOriginal?.clienteTelefono)?.equipoOriginal?.clienteTelefono || '';
            const cuentaCobrarMatch = (db.deudasCobrar || []).find(d => (d.deudor || '').toLowerCase().trim() === nomTarget);

            let gtiasVigentes = 0;
            let totalFacturadoUSD = 0;
            let totalPendienteTallerUSD = 0;

            const historialEnriquecido = historial.map(r => {
              const eq = r.equipoOriginal || {};
              const diasPas = calcularDiasPasados(r.fechaTimestamp);
              const esBat = esTextoBateria(eq.falla) || esTextoBateria(r.repuestoUsado);
              const diasTot = r.diasGarantia !== undefined ? parseInt(r.diasGarantia) : (esBat ? 180 : 90);
              const diasRest = diasTot - diasPas;
              const vigente = diasTot > 0 && diasRest > 0;
              if (vigente) gtiasVigentes += 1;
              totalFacturadoUSD += parseFloat(r.montoCobrado) || 0;
              if (r.estadoCobro === 'pendiente') {
                totalPendienteTallerUSD += parseFloat(r.montoAdeudadoRestante !== undefined ? r.montoAdeudadoRestante : r.montoCobrado) || 0;
              }
              return { ...r, diasPas, diasTot, diasRest, vigente, esBat };
            });

            return (
              <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in" onClick={() => setClienteFicha(null)}>
                <div className="bg-slate-900 border-2 border-cyan-500/50 rounded-2xl p-5 max-w-2xl w-full space-y-4 shadow-2xl max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
                  {/* ENCABEZADO FICHA */}
                  <div className="border-b border-slate-800 pb-3 flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0 ${esGremio ? 'bg-amber-600/20 text-amber-400 border border-amber-500/40' : 'bg-cyan-600/20 text-cyan-400 border border-cyan-500/40'}`}>
                          <i className={`fa-solid ${esGremio ? 'fa-building' : 'fa-user'}`}></i>
                        </span>
                        <h3 className="font-black text-white text-base sm:text-lg truncate">{clienteFicha.nombre || telMostrar}</h3>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${esGremio ? 'bg-amber-950/70 text-amber-300 border-amber-500/40' : 'bg-cyan-950/70 text-cyan-300 border-cyan-500/40'}`}>
                          {esGremio ? 'Gremio / Mayorista' : 'Cliente Particular'}
                        </span>
                      </div>
                      {telMostrar && (
                        <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-400 font-mono">
                          <span><i className="fa-solid fa-phone text-slate-500 mr-1.5"></i>{telMostrar}</span>
                          <button type="button" onClick={() => { navigator.clipboard.writeText(telMostrar); setCopiadoId('tel_ficha'); setTimeout(() => setCopiadoId(prev => prev === 'tel_ficha' ? null : prev), 2000); }} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded text-[10px] font-sans font-bold transition">
                            <i className={`fa-solid ${copiadoId === 'tel_ficha' ? 'fa-check text-emerald-400' : 'fa-copy'} mr-1`}></i>
                            {copiadoId === 'tel_ficha' ? 'Copiado' : 'Copiar tel.'}
                          </button>
                        </div>
                      )}
                    </div>
                    <button type="button" onClick={() => setClienteFicha(null)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-8 h-8 rounded-xl text-xs shrink-0"><i className="fa-solid fa-xmark"></i></button>
                  </div>

                  {/* 4 MÉTRICAS DEL CLIENTE */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                      <span className="text-[9px] font-bold text-cyan-400 uppercase block">En Taller Hoy</span>
                      <span className="font-mono font-black text-white text-base">{enTaller.length}</span>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase block">Finalizados</span>
                      <span className="font-mono font-black text-white text-base">{historialEnriquecido.length}</span>
                    </div>
                    <div className="bg-slate-950 border border-emerald-500/30 rounded-xl p-2.5">
                      <span className="text-[9px] font-bold text-emerald-400 uppercase block">Gtías Vigentes</span>
                      <span className="font-mono font-black text-emerald-400 text-base">{gtiasVigentes}</span>
                    </div>
                    <div className="bg-slate-950 border border-indigo-500/30 rounded-xl p-2.5">
                      <span className="text-[9px] font-bold text-indigo-400 uppercase block">Histórico Fact.</span>
                      <span className="font-mono font-black text-indigo-300 text-sm truncate block mt-0.5">{formatDinero(convertirParaMostrar(totalFacturadoUSD, 'USD'))}</span>
                    </div>
                  </div>

                  {/* AVISO DE SALDO PENDIENTE EN TALLER O CUENTAS A COBRAR */}
                  {(totalPendienteTallerUSD > 0.05 || cuentaCobrarMatch) && (
                    <div className="bg-amber-950/35 border border-amber-500/50 rounded-xl p-2.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div className="text-amber-200">
                        <i className="fa-solid fa-circle-exclamation text-amber-400 mr-1.5"></i>
                        {totalPendienteTallerUSD > 0.05 && <span>Saldo pendiente de pago en taller: <strong className="font-mono text-white">{formatDinero(convertirParaMostrar(totalPendienteTallerUSD, 'USD'))}</strong></span>}
                        {totalPendienteTallerUSD > 0.05 && cuentaCobrarMatch && <span className="mx-1.5">•</span>}
                        {cuentaCobrarMatch && <span>En Cuentas a Cobrar: <strong className="font-mono text-emerald-300">{formatDinero(convertirParaMostrar(cuentaCobrarMatch.monto, cuentaCobrarMatch.moneda || 'USD'))}</strong></span>}
                      </div>
                      {cuentaCobrarMatch && (
                        <button type="button" onClick={() => { setDesgloseCobrarId(cuentaCobrarMatch.id); setVista('cobrar'); setClienteFicha(null); }} className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-2.5 py-1 rounded-lg text-[10px]">Ver cuenta →</button>
                      )}
                    </div>
                  )}

                  {/* CONTENIDO SCROLLEABLE: TALLER ACTIVO + HISTORIAL Y OBSERVACIONES */}
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1 hide-scrollbar">
                    {enTaller.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[10px] font-black text-cyan-400 uppercase tracking-wider"><i className="fa-solid fa-screwdriver-wrench mr-1.5"></i>Equipos en Taller Ahora ({enTaller.length})</p>
                        {enTaller.map(t => (
                          <div key={t.id} className="bg-slate-950 border border-cyan-500/40 rounded-xl p-3 space-y-2 text-xs">
                            <div className="flex justify-between items-start gap-2 flex-wrap">
                              <div>
                                <p className="font-black text-white">{t.modelo} <span className="font-mono text-[10px] text-slate-400 font-normal ml-1">IMEI: {t.imei}</span></p>
                                <p className="text-[11px] text-slate-300 mt-0.5"><strong>Falla:</strong> {t.falla}</p>
                                {t.estadoVisual && <p className="text-[11px] text-slate-400"><strong>Obs. ingreso:</strong> {t.estadoVisual}</p>}
                                {parseFloat(t.sena) > 0 && <p className="text-[11px] text-emerald-400 font-mono mt-0.5">Seña dejada: {formatDinero(convertirParaMostrar(t.sena, t.senaMoneda || 'ARS'))}</p>}
                              </div>
                              <div className="flex flex-col items-end gap-1.5 shrink-0">
                                <span className="bg-cyan-950 text-cyan-300 border border-cyan-500/40 px-2 py-0.5 rounded text-[10px] font-bold">{t.estadoTaller || 'En revisión'} ({calcularDiasPasados(t.fechaTimestamp || t.id)}d)</span>
                                <div className="flex gap-1">
                                  <button type="button" onClick={() => descargarPDFRecepcion(t)} className="bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-500/50 px-2 py-1 rounded text-[10px] font-bold"><i className="fa-solid fa-file-pdf text-rose-400 mr-1"></i>PDF</button>
                                  <button type="button" onClick={() => { irAFinalizarEquipo(t); setClienteFicha(null); }} className="bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded text-[10px] font-black">Finalizar</button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider"><i className="fa-solid fa-clock-rotate-left mr-1.5 text-teal-400"></i>Historial de Reparaciones y Garantías ({historialEnriquecido.length})</p>
                      {historialEnriquecido.length === 0 ? (
                        <p className="text-center text-slate-500 py-5 text-xs border border-dashed border-slate-800 rounded-xl">Todavía no tiene reparaciones finalizadas.</p>
                      ) : historialEnriquecido.map(r => {
                        const eq = r.equipoOriginal || {};
                        return (
                          <div key={r.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                            <div className="flex justify-between items-start gap-2 flex-wrap">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-black text-white">{eq.modelo}</p>
                                  <span className="font-mono text-[10px] text-slate-400 bg-slate-900 border border-slate-800 px-1.5 py-0.2 rounded">IMEI: {eq.imei}</span>
                                  <span className="text-[10px] text-slate-500 font-mono">{r.fecha}</span>
                                </div>
                                <p className="text-[11px] text-slate-300 mt-1"><strong>Trabajo:</strong> {eq.falla}{r.repuestoUsado ? <span className="text-amber-400"> • Rep: {r.repuestoUsado}</span> : ''}</p>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className="font-mono font-black text-cyan-400">{formatDinero(convertirParaMostrar(r.montoCobradoOriginal, r.monedaCobroOriginal, r.monedaCobroOriginal), r.monedaCobroOriginal)}</span>
                                {r.diasTot === 0 ? (
                                  <span className="bg-slate-800 text-slate-400 px-2 py-0.2 rounded text-[9px] font-bold">Sin garantía</span>
                                ) : r.vigente ? (
                                  <span className={`px-2 py-0.2 rounded text-[9px] font-black border ${r.diasRest <= 15 ? 'bg-rose-950 text-rose-300 border-rose-500/50' : 'bg-emerald-950 text-emerald-300 border-emerald-500/50'}`}>
                                    Gtía vigente ({r.diasRest}d rest.)
                                  </span>
                                ) : (
                                  <span className="bg-slate-900 text-slate-500 border border-slate-800 px-2 py-0.2 rounded text-[9px] font-bold">Gtía vencida</span>
                                )}
                              </div>
                            </div>

                            {/* OBSERVACIONES PREVIAS Y ANTECEDENTES DE APERTURA */}
                            {(eq.estadoVisual || r.abiertoPreviamente === 'si' || eq.reparadoAntesIngreso === 'si') && (
                              <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2 space-y-1 text-[11px]">
                                {eq.estadoVisual && <p className="text-slate-400"><strong className="text-slate-500 uppercase text-[9px] mr-1">Obs. ingreso:</strong>{eq.estadoVisual}</p>}
                                {(r.abiertoPreviamente === 'si' || eq.reparadoAntesIngreso === 'si') && (
                                  <p className="text-amber-300 font-bold">
                                    <i className="fa-solid fa-triangle-exclamation text-amber-400 mr-1"></i>
                                    Venía manipulado / abierto previamente{r.detalleAbiertoPreviamente || eq.detalleReparadoIngreso ? `: ${r.detalleAbiertoPreviamente || eq.detalleReparadoIngreso}` : ''}
                                  </p>
                                )}
                              </div>
                            )}

                            {r.historialGarantia && r.historialGarantia.length > 0 && (
                              <div className="bg-teal-950/30 border border-teal-500/30 rounded-lg p-2 text-[11px] space-y-0.5">
                                <p className="text-[9px] font-black text-teal-400 uppercase">Ingresos previos por garantía:</p>
                                {r.historialGarantia.map(h => (
                                  <p key={h.id} className="text-slate-300">• <strong>{h.fecha}:</strong> {h.motivo} ({h.solucion})</p>
                                ))}
                              </div>
                            )}

                            <div className="flex justify-end gap-1.5 pt-1">
                              <button type="button" onClick={() => descargarPDFGarantia(r)} className="bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-500/50 px-2.5 py-1 rounded-lg text-[10px] font-bold transition">
                                <i className="fa-solid fa-file-pdf text-rose-400 mr-1"></i>PDF Garantía
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          
          {buscadorGlobalAbierto && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-start justify-center p-4 pt-12 sm:pt-16 z-50 fade-in" onClick={() => setBuscadorGlobalAbierto(false)}>
              <div className="bg-slate-900 border-2 border-cyan-500/50 rounded-2xl p-4 max-w-xl w-full space-y-3 shadow-2xl max-h-[82vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  <i className="fa-solid fa-magnifying-glass text-cyan-400 text-sm"></i>
                  <input type="text" autoFocus placeholder="Buscar IMEI, cliente, modelo, repuesto o cuenta..." value={busquedaGlobal} onChange={e => setBusquedaGlobal(e.target.value)} className="flex-1 bg-transparent text-white text-sm font-bold focus:outline-none placeholder:text-slate-500 placeholder:font-normal" />
                  {busquedaGlobal && (
                    <button type="button" onClick={() => setBusquedaGlobal('')} className="text-slate-400 hover:text-white text-xs px-1.5">Limpiar</button>
                  )}
                  <button type="button" onClick={() => setBuscadorGlobalAbierto(false)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-7 h-7 rounded-lg text-xs"><i className="fa-solid fa-xmark"></i></button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-3 pr-1 hide-scrollbar">
                  {busquedaGlobal.trim().length < 2 ? (
                    <p className="text-center text-slate-500 text-xs py-8">Escribí al menos 2 letras o dígitos para buscar en Taller, Historial, Garantías, Ventas, Stock y Cuentas a Cobrar.</p>
                  ) : resultadosBusquedaGlobal.total === 0 ? (
                    <p className="text-center text-slate-400 text-xs py-8">Sin coincidencias para "<strong>{busquedaGlobal}</strong>".</p>
                  ) : (
                    <>
                      
                      {resultadosBusquedaGlobal.clientes && resultadosBusquedaGlobal.clientes.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-purple-300 uppercase tracking-wider px-1"><i className="fa-solid fa-address-card mr-1"></i>Fichas de Clientes / Gremios ({resultadosBusquedaGlobal.clientes.length})</p>
                          {resultadosBusquedaGlobal.clientes.map(cli => (
                            <button key={cli.clave} type="button" onClick={() => { abrirFichaCliente(cli.origen, cli.nombre, cli.telefono); setBuscadorGlobalAbierto(false); }} className="w-full text-left bg-purple-950/30 hover:bg-purple-950/60 border border-purple-500/40 hover:border-purple-400 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs transition">
                              <div className="min-w-0">
                                <p className="font-black text-white truncate flex items-center gap-1.5">
                                  <i className={`fa-solid ${cli.origen === 'gremio' ? 'fa-building text-amber-400' : 'fa-user text-cyan-400'} text-[11px]`}></i>
                                  <span>{cli.nombre}</span>
                                  {cli.telefono && <span className="font-mono text-[10px] text-slate-400 font-normal">({cli.telefono})</span>}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {cli.enTaller > 0 ? `${cli.enTaller} en taller ahora • ` : ''}{cli.historial} {cli.historial === 1 ? 'reparación histórica' : 'reparaciones históricas'}
                                </p>
                              </div>
                              <span className="bg-purple-600 text-white font-black px-2.5 py-1 rounded-lg text-[10px] shrink-0">Ver Ficha →</span>
                            </button>
                          ))}
                        </div>
                      )}
                      
                      {resultadosBusquedaGlobal.taller.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-cyan-400 uppercase tracking-wider px-1"><i className="fa-solid fa-microchip mr-1"></i>Taller Activo ({resultadosBusquedaGlobal.taller.length})</p>
                          {resultadosBusquedaGlobal.taller.map(t => (
                            <div key={t.id} className="bg-slate-950 border border-slate-800 hover:border-cyan-500/50 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                              <button type="button" onClick={() => { setVista('taller'); setBuscadorGlobalAbierto(false); }} className="text-left min-w-0 flex-1">
                                <p className="font-black text-white truncate">{t.modelo} <span className="font-mono text-[10px] text-slate-400 font-normal">IMEI: {t.imei}</span></p>
                                <p className="text-[11px] text-slate-400 truncate">{t.origen === 'cliente' ? t.clienteNombre : t.gremio} • {t.falla} ({t.estadoTaller || 'En revisión'})</p>
                              </button>
                              <button type="button" onClick={() => { irAFinalizarEquipo(t); setBuscadorGlobalAbierto(false); }} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 rounded-lg text-[10px] shrink-0">Finalizar</button>
                            </div>
                          ))}
                        </div>
                      )}

                      {resultadosBusquedaGlobal.historial.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-teal-400 uppercase tracking-wider px-1"><i className="fa-solid fa-clipboard-check mr-1"></i>Historial de Taller y Garantías ({resultadosBusquedaGlobal.historial.length})</p>
                          {resultadosBusquedaGlobal.historial.map(r => {
                            const eq = r.equipoOriginal || {};
                            return (
                              <div key={r.id} className="bg-slate-950 border border-slate-800 hover:border-teal-500/50 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                                <div className="min-w-0 flex-1">
                                  <p className="font-black text-white truncate">{eq.modelo} <span className="font-mono text-[10px] text-slate-400 font-normal">IMEI: {eq.imei}</span></p>
                                  <p className="text-[11px] text-slate-400 truncate">{eq.origen === 'cliente' ? eq.clienteNombre : eq.gremio} • {eq.falla} • {r.fecha}</p>
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <button type="button" onClick={() => { setFiltroRep({ cliente: '', telefono: '', modelo: '', imei: eq.imei || '', origen: '', estadoCobro: '', metodoPago: '', fechaExacta: '', desde: '', hasta: '' }); setVista('reparacionesFin'); setBuscadorGlobalAbierto(false); }} className="bg-slate-800 hover:bg-cyan-600 text-cyan-300 hover:text-white px-2 py-1 rounded-lg text-[10px] font-bold">Historial</button>
                                  <button type="button" onClick={() => { setFiltroGarantia({ busqueda: eq.imei || eq.modelo || '', estado: 'todas', orden: 'menos_tiempo' }); setVista('garantias'); setBuscadorGlobalAbierto(false); }} className="bg-teal-950 hover:bg-teal-600 text-teal-300 hover:text-white border border-teal-500/40 px-2 py-1 rounded-lg text-[10px] font-bold">Garantía</button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {resultadosBusquedaGlobal.ventas.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-emerald-400 uppercase tracking-wider px-1"><i className="fa-solid fa-cash-register mr-1"></i>Ventas de Equipos ({resultadosBusquedaGlobal.ventas.length})</p>
                          {resultadosBusquedaGlobal.ventas.map(v => (
                            <button key={v.id} type="button" onClick={() => { setFiltroVentas(v.imei || v.modelo || v.fecha || ''); setVista('ventas'); setBuscadorGlobalAbierto(false); }} className="w-full text-left bg-slate-950 border border-slate-800 hover:border-emerald-500/50 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                              <div className="min-w-0">
                                <p className="font-black text-white truncate">{v.modelo ? `${v.modelo} ${v.almacenamiento || ''}` : `Registro grupal (${v.cantidad} eq.)`}</p>
                                <p className="text-[11px] text-slate-400 font-mono truncate">{v.fecha}{v.imei ? ` • IMEI: ${v.imei}` : ''}{v.color ? ` • ${v.color}` : ''}</p>
                              </div>
                              <span className="text-[10px] font-bold text-emerald-400 shrink-0">Ver venta →</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {resultadosBusquedaGlobal.stock.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-amber-400 uppercase tracking-wider px-1"><i className="fa-solid fa-boxes-stacked mr-1"></i>Stock Repuestos ({resultadosBusquedaGlobal.stock.length})</p>
                          {resultadosBusquedaGlobal.stock.map(s => (
                            <button key={s.key} type="button" onClick={() => { setFiltroStock({ busqueda: s.concepto, soloCritico: false, orden: 'modelo_az' }); setVista('stock'); setBuscadorGlobalAbierto(false); }} className="w-full text-left bg-slate-950 border border-slate-800 hover:border-amber-500/50 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                              <div className="min-w-0">
                                <p className="font-black text-white truncate">{s.concepto}</p>
                                <p className="text-[11px] text-slate-400 truncate">Prov: {s.proveedoresList.join(', ') || '-'}</p>
                              </div>
                              <span className={`font-mono font-black px-2 py-0.5 rounded text-xs shrink-0 ${s.cantidadTotal <= 3 ? 'bg-rose-950 text-rose-400' : 'bg-amber-950 text-amber-400'}`}>{s.cantidadTotal} unid.</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {resultadosBusquedaGlobal.cobrar.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-black text-emerald-300 uppercase tracking-wider px-1"><i className="fa-solid fa-hand-holding-dollar mr-1"></i>Cuentas a Cobrar ({resultadosBusquedaGlobal.cobrar.length})</p>
                          {resultadosBusquedaGlobal.cobrar.map(d => (
                            <button key={d.id} type="button" onClick={() => { setDesgloseCobrarId(d.id); setVista('cobrar'); setBuscadorGlobalAbierto(false); }} className="w-full text-left bg-slate-950 border border-slate-800 hover:border-emerald-500/50 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                              <div className="min-w-0">
                                <p className="font-black text-white truncate">{d.deudor}</p>
                                <p className="text-[11px] text-slate-400 truncate">{d.motivo}</p>
                              </div>
                              <span className="font-mono font-black text-emerald-400 shrink-0">{formatDinero(convertirParaMostrar(d.monto, d.moneda || 'USD'))}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
          {backupParaRestaurar && (() => {
            const b = backupParaRestaurar.data || {};
            const resumenItems = [
              { lbl: 'Cuentas / Activos', backup: (b.activos || []).length, actual: (db.activos || []).length },
              { lbl: 'Stock Repuestos', backup: (b.stock || []).length, actual: (db.stock || []).length },
              { lbl: 'Equipos en Taller', backup: (b.taller || []).length, actual: (db.taller || []).length },
              { lbl: 'Hist. Reparaciones', backup: (b.reparacionesFin || []).length, actual: (db.reparacionesFin || []).length },
              { lbl: 'Ventas Equipos', backup: (b.ventas || []).length, actual: (db.ventas || []).length },
              { lbl: 'Cuentas a Cobrar', backup: (b.deudasCobrar || []).length, actual: (db.deudasCobrar || []).length },
              { lbl: 'Deudas a Otros', backup: (b.deudas || []).length, actual: (db.deudas || []).length },
              { lbl: 'Gastos (Fij + Suel)', backup: (b.gastosFijos || []).length + (b.gastosPuntuales || []).length, actual: (db.gastosFijos || []).length + (db.gastosPuntuales || []).length }
            ];
            return (
              <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
                <div className="bg-slate-900 border-2 border-cyan-500/50 rounded-2xl p-5 max-w-md w-full space-y-4 shadow-2xl">
                  <div className="border-b border-slate-800 pb-2.5">
                    <h3 className="font-black text-white text-base flex items-center gap-2">
                      <i className="fa-solid fa-clock-rotate-left text-cyan-400"></i> Confirmar Restauración de Backup
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">Archivo: <strong className="text-cyan-300 font-mono">{backupParaRestaurar.nombreArchivo}</strong></p>
                  </div>

                  <div className="bg-rose-950/50 border border-rose-500/50 rounded-xl p-3 text-[11px] text-rose-200">
                    <i className="fa-solid fa-triangle-exclamation text-rose-400 mr-1.5"></i>
                    <strong>Atención:</strong> Al restaurar, se sobrescribirá toda la base actual en la nube con los datos de este archivo. Si querés resguardar el estado actual primero, descargá un backup antes.
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase border-b border-slate-800 pb-1.5">
                      <span>Módulo</span>
                      <span>En Backup  /  Actual</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-1">
                      <div className="flex justify-between items-center text-xs bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                        <span className="text-slate-300 font-bold">Cotización Dólar</span>
                        <span className="font-mono"><strong className="text-emerald-400">${b.cotizacionDolar || '-'}</strong> <span className="text-slate-500">/ ${db.cotizacionDolar}</span></span>
                      </div>
                      {resumenItems.map(r => (
                        <div key={r.lbl} className="flex justify-between items-center text-xs bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          <span className="text-slate-300">{r.lbl}</span>
                          <span className="font-mono"><strong className="text-cyan-400">{r.backup}</strong> <span className="text-slate-500">/ {r.actual}</span></span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={confirmarRestauracionBackup} className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-black py-2.5 rounded-xl transition text-xs shadow-md">
                      <i className="fa-solid fa-upload mr-1.5"></i>Restaurar en la Nube
                    </button>
                    <button type="button" onClick={() => setBackupParaRestaurar(null)} className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                  </div>
                </div>
              </div>
            );
          })()}
          {modalRegistroActividad && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5"><i className="fa-solid fa-file-invoice text-indigo-400 mr-2"></i>Detalle del Registro</h3>
                <div className="space-y-3 text-xs">
                   <p><strong className="text-slate-400 block mb-0.5">Fecha y Hora:</strong> {new Date(modalRegistroActividad.fecha).toLocaleString()}</p>
                   <p><strong className="text-slate-400 block mb-0.5">Ejecutado por:</strong> <span className="text-blue-400 font-bold">{modalRegistroActividad.usuario}</span></p>
                   <p><strong className="text-slate-400 block mb-0.5">Acción Realizada:</strong> <span className="font-bold text-white">{modalRegistroActividad.accion}</span></p>
                   <div><strong className="text-slate-400 block mb-1">Explicación:</strong><p className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-slate-300 text-xs leading-relaxed">{modalRegistroActividad.detalle}</p></div>
                </div>
                <button onClick={() => setModalRegistroActividad(null)} className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-2.5 rounded-xl transition text-xs">Cerrar</button>
              </div>
            </div>
          )}

          {arqueoAbierto && (() => {
            const listaEval = billeterasDisponibles.map(w => {
              const ant = parseFloat(w.monto) || 0;
              const raw = arqueoSaldos[w.id];
              const nvo = raw === '' || raw === undefined ? ant : (parseFloat(raw) || 0);
              const diff = redondear(nvo - ant);
              const diffUSD = aUSDBase(diff, w.moneda, db.cotizacionDolar);
              return { ...w, ant, nvo, diff, diffUSD, cambio: Math.abs(diff) >= 0.01 };
            });
            const cantCambios = listaEval.filter(w => w.cambio).length;
            const totalDiffUSD = redondear(listaEval.reduce((acc, w) => acc + w.diffUSD, 0));

            return (
              <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
                <form onSubmit={procesarArqueoBilleteras} className="bg-slate-900 border-2 border-emerald-500/50 rounded-2xl p-5 max-w-lg w-full space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
                  <div className="border-b border-slate-800 pb-2.5 flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-black text-white text-base flex items-center gap-2">
                        <i className="fa-solid fa-scale-balanced text-emerald-400"></i> Arqueo Rápido (Cuadrar Billeteras)
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">Escribí el saldo real que ves hoy en cada billetera. Solo se ajustan las que modifiques.</p>
                    </div>
                    <button type="button" onClick={() => setArqueoAbierto(false)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 w-7 h-7 rounded-lg text-xs shrink-0"><i className="fa-solid fa-xmark"></i></button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 hide-scrollbar">
                    {listaEval.map(w => (
                      <div key={w.id} className={`bg-slate-950 border rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 transition ${w.cambio ? (w.diff > 0 ? 'border-emerald-500/60' : 'border-rose-500/60') : 'border-slate-800'}`}>
                        <div className="min-w-0">
                          <p className="font-black text-white text-xs sm:text-sm truncate">{w.nombre}</p>
                          <p className="text-[10px] text-slate-500 font-mono">Sistema hoy: {w.ant.toLocaleString('es-AR')} {w.moneda}</p>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <div className="flex flex-1 sm:w-40 items-center bg-slate-900 border border-slate-700 focus-within:border-emerald-500 rounded-xl px-2.5 py-1.5">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={arqueoSaldos[w.id] !== undefined ? arqueoSaldos[w.id] : ''}
                              onChange={e => setArqueoSaldos({ ...arqueoSaldos, [w.id]: e.target.value })}
                              className="w-full min-w-0 bg-transparent text-white font-mono font-black text-xs text-right focus:outline-none"
                            />
                            <span className="text-[10px] font-bold text-slate-400 ml-1.5 shrink-0">{w.moneda}</span>
                          </div>

                          <span className={`font-mono font-black text-[11px] min-w-[76px] text-right shrink-0 ${!w.cambio ? 'text-slate-600' : w.diff > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {!w.cambio ? 'Exacto' : `${w.diff > 0 ? '+' : ''}${w.diff.toLocaleString('es-AR')}`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className={`rounded-xl p-3 border flex justify-between items-center text-xs ${cantCambios === 0 ? 'bg-slate-950 border-slate-800 text-slate-400' : totalDiffUSD >= 0 ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' : 'bg-rose-950/40 border-rose-500/40 text-rose-300'}`}>
                    <span>Diferencia neta total ({cantCambios} {cantCambios === 1 ? 'ajuste' : 'ajustes'}):</span>
                    <strong className="font-mono text-sm">
                      {cantCambios === 0 ? '$0' : `${totalDiffUSD >= 0 ? '+' : '-'}${formatDinero(Math.abs(convertirParaMostrar(totalDiffUSD, 'USD')))}`}
                    </strong>
                  </div>

                  <div className="flex gap-2">
                    <button type="submit" disabled={cantCambios === 0} className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black py-2.5 rounded-xl transition text-xs shadow-md">
                      <i className="fa-solid fa-check-double mr-1.5"></i>Confirmar Arqueo ({cantCambios})
                    </button>
                    <button type="button" onClick={() => setArqueoAbierto(false)} className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                  </div>
                </form>
              </div>
            );
          })()}
          
          {liquidandoActivo && (() => {
            const decUSD = aUSDBase(liquidandoActivo.monto, liquidandoActivo.moneda, db.cotizacionDolar);
            const realNum = parseFloat(liquidandoActivo.montoReal) || 0;
            const realUSD = aUSDBase(realNum, liquidandoActivo.monedaReal || 'USD', db.cotizacionDolar);
            const diffUSD = redondear(realUSD - decUSD);
            return (
              <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
                <form onSubmit={procesarLiquidacionActivo} className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
                  <div className="border-b border-slate-800 pb-2.5">
                    <h3 className="font-black text-white text-base"><i className="fa-solid fa-money-bill-transfer text-emerald-400 mr-2"></i>Liquidar Activo a Líquido</h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">Activo: <strong className="text-white">{liquidandoActivo.nombre}</strong> (Declarado: {liquidandoActivo.monto} {liquidandoActivo.moneda})</p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-emerald-400 font-bold mb-1 block">Monto real al que lo liquidaste</label>
                      <div className="flex gap-2">
                        <input type="number" step="any" required autoFocus placeholder="Monto real" value={liquidandoActivo.montoReal} onChange={e => setLiquidandoActivo({...liquidandoActivo, montoReal: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-emerald-500/50 rounded-xl px-3 py-2 text-white font-mono font-black text-sm focus:outline-none" />
                        <select value={liquidandoActivo.monedaReal} onChange={e => setLiquidandoActivo({...liquidandoActivo, monedaReal: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold">
                          <option value="USD">USD</option>
                          <option value="ARS">ARS</option>
                        </select>
                      </div>
                    </div>

                    {realNum > 0 && (
                      <div className={`rounded-xl p-2.5 border text-[11px] flex justify-between items-center ${diffUSD >= 0 ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' : 'bg-amber-950/40 border-amber-500/40 text-amber-300'}`}>
                        <span>Diferencia vs. valor declarado:</span>
                        <strong className="font-mono">
                          {diffUSD === 0 ? 'Exacto ($0)' : `${diffUSD > 0 ? '+' : '-'}U$D ${Math.abs(diffUSD)}`}
                        </strong>
                      </div>
                    )}

                    <div>
                      <label className="text-slate-300 font-bold mb-1 block">¿A qué billetera ingresa el dinero?</label>
                      <select required value={liquidandoActivo.walletDestinoId} onChange={e => setLiquidandoActivo({...liquidandoActivo, walletDestinoId: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold">
                        <option value="">-- Elegí billetera destino --</option>
                        {billeterasDisponibles.map(w => <option key={w.id} value={w.id}>💳 {w.nombre} ({w.monto} {w.moneda})</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 rounded-xl transition text-xs shadow-md">Confirmar Liquidación</button>
                    <button type="button" onClick={() => setLiquidandoActivo(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                  </div>
                </form>
              </div>
            );
          })()}

          {editandoActivo && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
                if (!window.confirm(`¿Confirmás guardar los cambios en "${editandoActivo.nombre}"?`)) return;
                const nuevaTna = editandoActivo.tipo === 'billetera' ? (parseFloat(editandoActivo.tna) || 0) : 0;
                const cambioTna = nuevaTna !== (parseFloat(editandoActivo.tnaOriginal) || 0);
                const actualizados = db.activos.map(a => a.id === editandoActivo.id ? {
                  ...a,
                  nombre: editandoActivo.nombre,
                  monto: parseFloat(editandoActivo.monto) || 0,
                  moneda: editandoActivo.moneda,
                  tipo: editandoActivo.tipo,
                  tna: nuevaTna,
                  supervisadaARCA: editandoActivo.tipo === 'billetera' ? !!editandoActivo.supervisadaARCA : false,
                  ultimoDiaInteres: nuevaTna > 0 ? (cambioTna || !a.ultimoDiaInteres ? fechaHoyLocalISO() : a.ultimoDiaInteres) : null,
                  tsUltimaRevisionTna: nuevaTna > 0 ? (cambioTna || !a.tsUltimaRevisionTna ? Date.now() : a.tsUltimaRevisionTna) : null
                } : a);
                const log = generarLog('Editó Billetera/Activo', `Editó "${editandoActivo.nombre}". Saldo: ${editandoActivo.monto} ${editandoActivo.moneda}${nuevaTna > 0 ? ` • TNA: ${nuevaTna}%` : ''}`, editandoActivo);
                guardarEnNube({ ...db, activos: actualizados, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoActivo(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Cuenta/Activo</h3>
                <div className="space-y-3 text-xs">
                  <div><label className="text-slate-400 font-bold mb-1 block">Tipo</label><select value={editandoActivo.tipo} onChange={e => setEditandoActivo({...editandoActivo, tipo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold"><option value="billetera">Dinero Líquido</option><option value="activo">Activo Físico</option></select></div>
                  <div><label className="text-slate-400 font-bold mb-1 block">Nombre</label><input type="text" required value={editandoActivo.nombre} onChange={e => setEditandoActivo({...editandoActivo, nombre: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>

                  {editandoActivo.tipo === 'billetera' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => setEditandoActivo({...editandoActivo, supervisadaARCA: true})} className={`py-1.5 rounded-lg font-black border transition ${editandoActivo.supervisadaARCA ? 'bg-blue-600 text-white border-blue-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>🏛️ ARCA</button>
                      <button type="button" onClick={() => setEditandoActivo({...editandoActivo, supervisadaARCA: false})} className={`py-1.5 rounded-lg font-black border transition ${!editandoActivo.supervisadaARCA ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>💵 No sup.</button>
                    </div>
                  )}
                  
                  {editandoActivo.tipo === 'billetera' && (
                    <div>
                      <label className="text-emerald-400 font-bold mb-1 block">Interés Anual % TNA (Ej: Mercado Pago)</label>
                      <input type="number" step="any" min="0" placeholder="0 = Sin rendimientos" value={editandoActivo.tna || ''} onChange={e => setEditandoActivo({...editandoActivo, tna: e.target.value})} className="w-full bg-slate-950 border border-emerald-500/50 rounded-xl px-3 py-2 text-emerald-400 font-mono font-bold" />
                    </div>
                  )}

                  {editandoActivo.tipo === 'billetera' && (parseFloat(editandoActivo.tna) || 0) !== (parseFloat(editandoActivo.tnaOriginal) || 0) && (
                    <div className="bg-amber-950/60 border border-amber-500/50 rounded-xl p-2.5 text-[11px] text-amber-200 fade-in">
                      <i className="fa-solid fa-circle-info text-amber-400 mr-1.5"></i>
                      <strong>Cambiaste la tasa de interés:</strong> verificá o actualizá abajo cuánto saldo real tenés hoy en esta billetera.
                    </div>
                  )}

                  <div>
                    <label className={`font-bold mb-1 block ${(parseFloat(editandoActivo.tna) || 0) !== (parseFloat(editandoActivo.tnaOriginal) || 0) ? 'text-amber-400' : 'text-slate-400'}`}>
                      {(parseFloat(editandoActivo.tna) || 0) !== (parseFloat(editandoActivo.tnaOriginal) || 0) ? '¿Cuánto tenés hoy realmente?' : 'Saldo o Valor'}
                    </label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoActivo.monto} onChange={e => setEditandoActivo({...editandoActivo, monto: e.target.value})} className={`flex-1 min-w-0 bg-slate-950 border rounded-xl px-3 py-2 text-white font-mono ${(parseFloat(editandoActivo.tna) || 0) !== (parseFloat(editandoActivo.tnaOriginal) || 0) ? 'border-amber-500' : 'border-slate-700'}`} />
                      <select value={editandoActivo.moneda} onChange={e => setEditandoActivo({...editandoActivo, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoActivo(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}

          {editandoFijo && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
                if (!window.confirm(`¿Confirmás guardar los cambios en el gasto fijo "${editandoFijo.concepto}"?`)) return;
                const actualizados = db.gastosFijos.map(g => g.id === editandoFijo.id ? {
                  ...g,
                  concepto: editandoFijo.concepto,
                  monto: parseFloat(editandoFijo.monto) || 0,
                  moneda: editandoFijo.moneda,
                  ambito: editandoFijo.ambito || 'personal',
                  diaVencimiento: editandoFijo.diaVencimiento || '1'
                } : g);
                const log = generarLog('Editó Gasto Fijo', `Editó "${editandoFijo.concepto}". Monto base: ${editandoFijo.monto} ${editandoFijo.moneda} (Día ${editandoFijo.diaVencimiento || '1'})`, editandoFijo);
                guardarEnNube({ ...db, gastosFijos: actualizados, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoFijo(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Gasto Fijo</h3>
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button type="button" onClick={() => setEditandoFijo({...editandoFijo, ambito: 'personal'})} className={`py-1.5 rounded-lg font-black border transition ${(editandoFijo.ambito || 'personal') === 'personal' ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>🏠 Personal</button>
                    <button type="button" onClick={() => setEditandoFijo({...editandoFijo, ambito: 'trabajo'})} className={`py-1.5 rounded-lg font-black border transition ${editandoFijo.ambito === 'trabajo' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>🔧 Trabajo / Taller</button>
                  </div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Concepto</label>
                    <input type="text" required value={editandoFijo.concepto} onChange={e => setEditandoFijo({...editandoFijo, concepto: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="text-amber-400 font-bold mb-1 block">Día de Vencimiento (1 al 31)</label>
                    <input type="number" min="1" max="31" required value={editandoFijo.diaVencimiento || '1'} onChange={e => setEditandoFijo({...editandoFijo, diaVencimiento: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                  </div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Precio Original</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoFijo.monto} onChange={e => setEditandoFijo({...editandoFijo, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoFijo.moneda} onChange={e => setEditandoFijo({...editandoFijo, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoFijo(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}

          {editandoDeudaPagada && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={guardarEdicionDeudaPagada} className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">
                  <i className="fa-solid fa-pen text-emerald-400 mr-2"></i>Editar Pago de Deuda
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Acreedor</label>
                    <input type="text" required value={editandoDeudaPagada.acreedor} onChange={e => setEditandoDeudaPagada({...editandoDeudaPagada, acreedor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  {editandoDeudaPagada.tipoRegistro === 'log' ? (
                    <div>
                      <label className="text-slate-400 font-bold mb-1 block">Billetera / Origen</label>
                      <input type="text" required value={editandoDeudaPagada.origen || ''} onChange={e => setEditandoDeudaPagada({...editandoDeudaPagada, origen: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                  ) : (
                    <div>
                      <label className="text-slate-400 font-bold mb-1 block">Motivo</label>
                      <input type="text" required value={editandoDeudaPagada.motivo || ''} onChange={e => setEditandoDeudaPagada({...editandoDeudaPagada, motivo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                  )}
                  <div>
                    <label className="text-emerald-400 font-bold mb-1 block">Monto Pagado</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoDeudaPagada.monto} onChange={e => setEditandoDeudaPagada({...editandoDeudaPagada, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoDeudaPagada.moneda} onChange={e => setEditandoDeudaPagada({...editandoDeudaPagada, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold">
                        <option value="ARS">ARS</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoDeudaPagada(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}
          
          {editandoDeuda && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
              if (!window.confirm(`¿Confirmás guardar los cambios en la deuda con "${editandoDeuda.acreedor}"?`)) return;
                const actualizadas = db.deudas.map(d => d.id === editandoDeuda.id ? { ...d, acreedor: editandoDeuda.acreedor, motivo: editandoDeuda.motivo, monto: parseFloat(editandoDeuda.monto) || 0, moneda: editandoDeuda.moneda } : d);
                const log = generarLog('Editó Deuda', `Editó deuda de "${editandoDeuda.acreedor}". Nuevo monto: ${editandoDeuda.monto} ${editandoDeuda.moneda}`, editandoDeuda);
                guardarEnNube({ ...db, deudas: actualizadas, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoDeuda(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Deuda a Otros</h3>
                <div className="space-y-3 text-xs">
                  <div><label className="text-slate-400 font-bold mb-1 block">Acreedor</label><input type="text" required value={editandoDeuda.acreedor} onChange={e => setEditandoDeuda({...editandoDeuda, acreedor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div><label className="text-slate-400 font-bold mb-1 block">Motivo</label><input type="text" required value={editandoDeuda.motivo} onChange={e => setEditandoDeuda({...editandoDeuda, motivo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Monto Pendiente</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoDeuda.monto} onChange={e => setEditandoDeuda({...editandoDeuda, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoDeuda.moneda} onChange={e => setEditandoDeuda({...editandoDeuda, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoDeuda(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}

          {editandoDeudaCobrar && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
              if (!window.confirm(`¿Confirmás guardar los cambios en la cuenta a cobrar de "${editandoDeudaCobrar.deudor}"?`)) return;
                const actualizadas = db.deudasCobrar.map(d => d.id === editandoDeudaCobrar.id ? { ...d, deudor: editandoDeudaCobrar.deudor, motivo: editandoDeudaCobrar.motivo, monto: parseFloat(editandoDeudaCobrar.monto) || 0, moneda: editandoDeudaCobrar.moneda } : d);
                const log = generarLog('Editó Cuenta por Cobrar', `Editó deuda de "${editandoDeudaCobrar.deudor}". Nuevo monto: ${editandoDeudaCobrar.monto} ${editandoDeudaCobrar.moneda}`, editandoDeudaCobrar);
                guardarEnNube({ ...db, deudasCobrar: actualizadas, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoDeudaCobrar(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Cuenta a Cobrar</h3>
                <div className="space-y-3 text-xs">
                  <div><label className="text-slate-400 font-bold mb-1 block">Deudor</label><input type="text" required value={editandoDeudaCobrar.deudor} onChange={e => setEditandoDeudaCobrar({...editandoDeudaCobrar, deudor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div><label className="text-slate-400 font-bold mb-1 block">Motivo</label><input type="text" required value={editandoDeudaCobrar.motivo} onChange={e => setEditandoDeudaCobrar({...editandoDeudaCobrar, motivo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Monto a Cobrar (En USD Base)</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoDeudaCobrar.monto} onChange={e => setEditandoDeudaCobrar({...editandoDeudaCobrar, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoDeudaCobrar.moneda} onChange={e => setEditandoDeudaCobrar({...editandoDeudaCobrar, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoDeudaCobrar(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}

          {editandoStock && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
              if (!window.confirm(`¿Confirmás guardar los cambios en "${editandoStock.concepto}"?`)) return;
                const provTrim = (editandoStock.proveedor || 'Sin proveedor').trim();
                const mNum = parseFloat(editandoStock.monto) || 0;
                const montoEnUSD = editandoStock.moneda === 'ARS' ? redondear(mNum / db.cotizacionDolar) : redondear(mNum);
                const actualizado = db.stock.map(s => s.id === editandoStock.id ? { ...s, concepto: editandoStock.concepto, monto: montoEnUSD, moneda: 'USD', proveedor: provTrim } : s);
                const nuevasProv = [...new Set([provTrim, ...(db.historiaProveedores || [])])];
                const log = generarLog('Editó Repuesto de Stock', `Modificó "${editandoStock.concepto}" (Prov: ${provTrim}). Precio: ${editandoStock.monto} ${editandoStock.moneda}`, editandoStock);
                guardarEnNube({ ...db, stock: actualizado, historiaProveedores: nuevasProv, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoStock(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Repuesto</h3>
                <div className="space-y-3 text-xs">
                  <div><label className="text-slate-400 font-bold mb-1 block">Concepto</label><input type="text" required value={editandoStock.concepto} onChange={e => setEditandoStock({...editandoStock, concepto: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div><label className="text-amber-400 font-bold mb-1 block">Proveedor</label><input type="text" required value={editandoStock.proveedor || ''} onChange={e => setEditandoStock({...editandoStock, proveedor: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Costo Unitario</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoStock.monto} onChange={e => setEditandoStock({...editandoStock, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoStock.moneda} onChange={e => setEditandoStock({...editandoStock, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoStock(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}
          {editandoRepHist && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
              if (!window.confirm(`¿Confirmás guardar los cambios en esta reparación histórica?`)) return;
                const mOrig = parseFloat(editandoRepHist.nuevoMonto) || 0;
                const monOrig = editandoRepHist.nuevaMoneda || 'USD';
                const nvoMontoUSD = aUSDBase(mOrig, monOrig, db.cotizacionDolar);
                const antMontoUSD = parseFloat(editandoRepHist.montoCobrado) || 0;
                const diffUSD = nvoMontoUSD - antMontoUSD;
                const diasG = parseInt(editandoRepHist.nuevosDiasGarantia) || 0;

                let deudasCb = [...(db.deudasCobrar || [])];
                const eqOrig = editandoRepHist.equipoOriginal || {};
                const imeiEq = eqOrig.imei || '';
                const nomCli = (eqOrig.clienteNombre || '').toLowerCase().trim();
                const modEq = (eqOrig.modelo || '').toLowerCase().trim();

                // 1. Si es GREMIO: actualiza el 100% de la diferencia en Cuentas a Cobrar
                if (eqOrig.origen === 'gremio' && Math.abs(diffUSD) > 0.001) {
                  const nomGremio = eqOrig.gremio;
                  const idx = deudasCb.findIndex(d => d.deudor === nomGremio && d.motivo === "Acumulado de Reparaciones Gremio");
                  if (idx !== -1) {
                    const nvoSaldo = Math.max(0, parseFloat(deudasCb[idx].monto) + diffUSD);
                    const movsAct = (deudasCb[idx].movimientos || []).map(m => {
                      if (imeiEq && m.detalle && m.detalle.includes(imeiEq)) {
                        return { ...m, titulo: `${eqOrig.modelo} (${editandoRepHist.nuevaFalla.trim()})`, montoUSD: nvoMontoUSD, monto: nvoMontoUSD };
                      }
                      return m;
                    });
                    deudasCb[idx] = { ...deudasCb[idx], monto: redondear(nvoSaldo), movimientos: movsAct };
                  }
                }

                // 2. Si es CLIENTE MINORISTA (y ya fue cobrado / enviado a Cuentas a Cobrar): recalcula Costo Repuesto + 50% Ganancia
                if (eqOrig.origen === 'cliente' && editandoRepHist.estadoCobro !== 'pendiente' && Math.abs(diffUSD) > 0.001) {
                  const costoRepUSD = parseFloat(editandoRepHist.costoRepuestoUSD) || 0;
                  const antCorrespondeUSD = costoRepUSD + ((antMontoUSD - costoRepUSD) / 2);
                  const nvoCorrespondeUSD = costoRepUSD + ((nvoMontoUSD - costoRepUSD) / 2);
                  const diffClienteUSD = nvoCorrespondeUSD - antCorrespondeUSD;

                  const coincideMovCliente = (m) => {
                    const tit = (m.titulo || '').toLowerCase();
                    const det = (m.detalle || '').toLowerCase();
                    if (imeiEq && (det.includes(imeiEq.toLowerCase()) || tit.includes(imeiEq.toLowerCase()))) return true;
                    if (nomCli && (tit.includes(nomCli) || det.includes(nomCli)) && (!modEq || tit.includes(modEq) || det.includes(modEq))) return true;
                    return false;
                  };

                  let idxC = deudasCb.findIndex(d => !(d.motivo || '').toLowerCase().includes('venta') && !(d.deudor || '').toLowerCase().includes('ventas') && (d.movimientos || []).some(coincideMovCliente));
                  if (idxC === -1) {
                    idxC = deudasCb.findIndex(d => 
                      (d.motivo || '').toLowerCase().includes('taller') || 
                      (d.motivo || '').toLowerCase().includes('50%') ||
                      ((d.motivo || '').toLowerCase().includes('reparaciones') && d.deudor !== eqOrig.gremio)
                    );
                  }

                  if (idxC !== -1) {
                    const esDeudaARS = deudasCb[idxC].moneda === 'ARS';
                    const deltaAplicar = esDeudaARS ? (diffClienteUSD * db.cotizacionDolar) : diffClienteUSD;
                    const nvoMontoMov = esDeudaARS ? Math.round(nvoCorrespondeUSD * db.cotizacionDolar) : redondear(nvoCorrespondeUSD);
                    const nvoSaldo = Math.max(0, parseFloat(deudasCb[idxC].monto) + deltaAplicar);

                    let actualizoAlgunMov = false;
                    const movsAct = (deudasCb[idxC].movimientos || []).map(m => {
                      if (!actualizoAlgunMov && coincideMovCliente(m)) {
                        actualizoAlgunMov = true;
                        return {
                          ...m,
                          montoUSD: nvoCorrespondeUSD,
                          monto: nvoMontoMov
                        };
                      }
                      return m;
                    });

                    deudasCb[idxC] = {
                      ...deudasCb[idxC],
                      monto: esDeudaARS ? Math.round(nvoSaldo) : redondear(nvoSaldo),
                      movimientos: movsAct
                    };
                  }
                }

                const repsAc = (db.reparacionesFin || []).map(r => {
                  if (r.id === editandoRepHist.id) {
                    const cobradoYaUSD = Math.max(0, antMontoUSD - (parseFloat(r.montoAdeudadoRestante) || 0));
                    const nuevoRestante = r.estadoCobro === 'pendiente' ? Math.max(0, nvoMontoUSD - cobradoYaUSD) : 0;
                    const pagosAct = (Array.isArray(r.detallePagos) && r.detallePagos.length === 1 && r.estadoCobro !== 'pendiente')
                      ? [{ ...r.detallePagos[0], monto: mOrig, moneda: monOrig, montoUSD: nvoMontoUSD }]
                      : (r.detallePagos || []);
                    return {
                      ...r,
                      montoCobradoOriginal: mOrig,
                      monedaCobroOriginal: monOrig,
                      montoCobrado: nvoMontoUSD,
                      montoAdeudadoRestante: nuevoRestante,
                      detallePagos: pagosAct,
                      diasGarantia: diasG,
                      equipoOriginal: { ...r.equipoOriginal, falla: editandoRepHist.nuevaFalla.trim() }
                    };
                  }
                  return r;
                });

                const log = generarLog('Editó Reparación Histórica', `Modificó ${eqOrig.modelo} a ${mOrig} ${monOrig}.`);
                guardarEnNube({ ...db, reparacionesFin: repsAc, deudasCobrar: deudasCb, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoRepHist(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5"><i className="fa-solid fa-pen text-cyan-400 mr-2"></i>Editar Reparación</h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Trabajo / Falla</label>
                    <input type="text" required value={editandoRepHist.nuevaFalla} onChange={e => setEditandoRepHist({...editandoRepHist, nuevaFalla: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="text-cyan-400 font-bold mb-1 block">Precio Total Cobrado</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoRepHist.nuevoMonto} onChange={e => setEditandoRepHist({...editandoRepHist, nuevoMonto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoRepHist.nuevaMoneda} onChange={e => setEditandoRepHist({...editandoRepHist, nuevaMoneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                    </div>
                  </div>
                  <div>
                    <label className="text-teal-400 font-bold mb-1 block">Plazo de Garantía</label>
                    <select value={editandoRepHist.nuevosDiasGarantia} onChange={e => setEditandoRepHist({...editandoRepHist, nuevosDiasGarantia: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold">
                      <option value="180">6 Meses (180 días - Batería)</option>
                      <option value="90">3 Meses (90 días - Estándar)</option>
                      <option value="30">1 Mes (30 días)</option>
                      <option value="0">Sin Garantía</option>
                    </select>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar</button>
                  <button type="button" onClick={() => setEditandoRepHist(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}
          {editandoTaller && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={(e) => {
                e.preventDefault();
              if (!window.confirm(`¿Confirmás guardar los cambios en "${editandoTaller.modelo}"?`)) return;
                if ((editandoTaller.imei || '').length !== 15) return alert('El IMEI debe tener 15 dígitos.');
                if (editandoTaller.origen === 'cliente' && (editandoTaller.clienteTelefono || '').length !== 10) return alert('El teléfono debe tener 10 dígitos.');
                const tallerAc = (db.taller || []).map(t => t.id === editandoTaller.id ? {
                  ...t,
                  modelo: editandoTaller.modelo.trim(),
                  imei: editandoTaller.imei.trim(),
                  clienteNombre: editandoTaller.origen === 'cliente' ? editandoTaller.clienteNombre.trim() : '',
                  clienteTelefono: editandoTaller.origen === 'cliente' ? editandoTaller.clienteTelefono.trim() : '',
                  gremio: editandoTaller.origen === 'gremio' ? editandoTaller.gremio.trim() : '',
                  falla: editandoTaller.falla.trim(),
                  estadoVisual: editandoTaller.estadoVisual.trim(),
                  presupuesto: editandoTaller.origen === 'cliente' ? (parseFloat(editandoTaller.presupuesto) || null) : null,
                  presupuestoMoneda: editandoTaller.presupuestoMoneda || 'ARS',
                  sena: editandoTaller.origen === 'cliente' ? (parseFloat(editandoTaller.sena) || 0) : 0,
                  senaMoneda: editandoTaller.origen === 'cliente' ? (editandoTaller.senaMoneda || 'ARS') : 'ARS',
                  senaMetodo: editandoTaller.origen === 'cliente' && (parseFloat(editandoTaller.sena) || 0) > 0 ? (editandoTaller.senaMetodo || 'Efectivo') : '',
                  reparadoAntesIngreso: editandoTaller.origen === 'cliente' ? (editandoTaller.reparadoAntesIngreso || 'no') : '',
                  detalleReparadoIngreso: editandoTaller.origen === 'cliente' && editandoTaller.reparadoAntesIngreso === 'si' ? (editandoTaller.detalleReparadoIngreso || '').trim() : '',
                  estadoTaller: editandoTaller.estadoTaller || 'En revisión',
                  estadoTallerTs: (t.estadoTaller || 'En revisión') !== (editandoTaller.estadoTaller || 'En revisión') ? Date.now() : (t.estadoTallerTs || t.fechaTimestamp || t.id)
                } : t);
                const log = generarLog('Editó Equipo en Taller', `Actualizó datos de ${editandoTaller.modelo} (IMEI: ${editandoTaller.imei}).`, editandoTaller);
                guardarEnNube({ ...db, taller: tallerAc, actividad: [log, ...(db.actividad || [])].slice(0, 500) });
                setEditandoTaller(null);
              }} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-md w-full space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5"><i className="fa-solid fa-pen-to-square text-cyan-400 mr-2"></i>Editar Equipo en Taller</h3>
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-slate-400 font-bold mb-1 block">Modelo</label>
                      <input type="text" required value={editandoTaller.modelo} onChange={e => setEditandoTaller({...editandoTaller, modelo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                    <div>
                      <label className="text-slate-400 font-bold mb-1 block">IMEI (15 núm.)</label>
                      <input type="text" maxLength="15" required value={editandoTaller.imei} onChange={e => setEditandoTaller({...editandoTaller, imei: e.target.value.replace(/\D/g, '')})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                    </div>
                  </div>

                  {editandoTaller.origen === 'cliente' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-400 font-bold mb-1 block">Nombre Cliente</label>
                        <input type="text" required value={editandoTaller.clienteNombre} onChange={e => setEditandoTaller({...editandoTaller, clienteNombre: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                      </div>
                      <div>
                        <label className="text-slate-400 font-bold mb-1 block">Teléfono (10 núm.)</label>
                        <input type="text" maxLength="10" required value={editandoTaller.clienteTelefono} onChange={e => setEditandoTaller({...editandoTaller, clienteTelefono: e.target.value.replace(/\D/g, '')})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="text-slate-400 font-bold mb-1 block">Gremio / Mayorista</label>
                      <input type="text" required value={editandoTaller.gremio} onChange={e => setEditandoTaller({...editandoTaller, gremio: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                  )}

                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Falla Declarada / Trabajo a realizar</label>
                    <input type="text" required value={editandoTaller.falla} onChange={e => setEditandoTaller({...editandoTaller, falla: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>

                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Estado Visual / Observaciones</label>
                    <textarea rows="2" required value={editandoTaller.estadoVisual} onChange={e => setEditandoTaller({...editandoTaller, estadoVisual: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white resize-none"></textarea>
                  </div>
                  {editandoTaller.origen === 'cliente' && (
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
                      <label className="text-amber-400 font-bold block">¿Fue reparado o abierto antes?</label>
                      <select value={editandoTaller.reparadoAntesIngreso || 'no'} onChange={e => setEditandoTaller({...editandoTaller, reparadoAntesIngreso: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold">
                        <option value="no">No</option>
                        <option value="si">Sí, ya había sido reparado / abierto</option>
                        <option value="no_sabe">Cliente no sabe</option>
                      </select>
                      {editandoTaller.reparadoAntesIngreso === 'si' && (
                        <input type="text" placeholder="Detalle de reparación previa..." value={editandoTaller.detalleReparadoIngreso || ''} onChange={e => setEditandoTaller({...editandoTaller, detalleReparadoIngreso: e.target.value})} className="w-full bg-slate-900 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-white" />
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-cyan-400 font-bold mb-1 block">Estado en Taller</label>
                      <select value={editandoTaller.estadoTaller || 'En revisión'} onChange={e => setEditandoTaller({...editandoTaller, estadoTaller: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-bold">
                        <option value="En revisión">🔍 En revisión</option>
                        <option value="Esperando repuesto">⏳ Esperando repuesto</option>
                        <option value="Presupuesto pasado">💬 Presupuesto pasado</option>
                        <option value="En reparación">🔧 En reparación</option>
                        <option value="Listo / A retirar">✅ Listo / A retirar</option>
                        <option value="Sin solución">❌ Sin solución</option>
                      </select>
                    </div>
                    {editandoTaller.origen === 'cliente' && (
                      <div>
                        <label className="text-emerald-400 font-bold mb-1 block">Presupuesto</label>
                        <div className="flex">
                          <input type="number" step="any" placeholder="A confirmar" value={editandoTaller.presupuesto} onChange={e => setEditandoTaller({...editandoTaller, presupuesto: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-xl px-2.5 py-2 text-white font-mono" />
                          <select value={editandoTaller.presupuestoMoneda} onChange={e => setEditandoTaller({...editandoTaller, presupuestoMoneda: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-xl px-2 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {editandoTaller.origen === 'cliente' && (
                    <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-2.5 space-y-2">
                      <label className="text-emerald-400 font-bold block">Seña recibida (Opcional)</label>
                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-7 flex">
                          <input type="number" step="any" placeholder="0 = Sin seña" value={editandoTaller.sena || ''} onChange={e => setEditandoTaller({...editandoTaller, sena: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-lg px-2.5 py-1.5 text-emerald-300 font-mono" />
                          <select value={editandoTaller.senaMoneda || 'ARS'} onChange={e => setEditandoTaller({...editandoTaller, senaMoneda: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-lg px-2 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                        </div>
                        <select value={editandoTaller.senaMetodo || 'Efectivo'} onChange={e => setEditandoTaller({...editandoTaller, senaMetodo: e.target.value})} className="col-span-5 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
                          {(db.historiaMetodosPago || ['Efectivo', 'Transferencia']).map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                <div className="flex gap-2 pt-2">
                  <button type="submit" className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar Cambios</button>
                  <button type="button" onClick={() => setEditandoTaller(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}
          {editandoVenta && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={guardarEdicionVenta} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-md w-full space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">
                  <i className={`fa-solid ${editandoVenta.esCargadorSuelto ? 'fa-plug-circle-bolt text-amber-400' : 'fa-pen-to-square text-emerald-400'} mr-2`}></i>
                  {editandoVenta.esCargadorSuelto ? `Editar Cargador Suelto (${editandoVenta.fecha})` : `Editar Venta (${editandoVenta.fecha})`}
                </h3>
                <div className="space-y-2.5 text-xs">
                  {editandoVenta.esCargadorSuelto ? (
                    <>
                      <div>
                        <label className="text-slate-400 font-bold mb-1 block">Detalle / Tipo de Cargador</label>
                        <input type="text" required placeholder="Ej: Cargador 20W USB-C" value={editandoVenta.notaCargador || ''} onChange={e => setEditandoVenta({...editandoVenta, notaCargador: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                      </div>
                      <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div>
                          <label className="text-amber-300 font-black block"><i className="fa-solid fa-plug-circle-bolt mr-1.5"></i>Cantidad de cargadores</label>
                          <span className="text-[10px] text-slate-400">U$D 5 fijos c/u (Total: <strong className="text-amber-300">U$D {(parseInt(editandoVenta.cantidadCargadores) || 0) * 5}</strong>)</span>
                        </div>
                        <input type="number" min="1" required value={editandoVenta.cantidadCargadores} onChange={e => setEditandoVenta({...editandoVenta, cantidadCargadores: e.target.value})} className="w-20 bg-slate-950 border border-amber-500 rounded-lg px-2.5 py-1.5 text-amber-400 font-mono font-black text-center" />
                      </div>
                    </>
                  ) : (
                    <>
                      {editandoVenta.modelo || (parseInt(editandoVenta.cantidad) || 1) === 1 ? (
                        <>
                          <div className="grid grid-cols-12 gap-2">
                            <div className="col-span-8">
                              <label className="text-slate-400 font-bold mb-1 block">Modelo (Opcional en ventas viejas)</label>
                              <input type="text" placeholder="Ej: iPhone 15 Pro" value={editandoVenta.modelo} onChange={e => setEditandoVenta({...editandoVenta, modelo: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                            </div>
                            <div className="col-span-4">
                              <label className="text-slate-400 font-bold mb-1 block">Capacidad</label>
                              <select value={editandoVenta.almacenamiento || '128GB'} onChange={e => setEditandoVenta({...editandoVenta, almacenamiento: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white font-bold">
                                <option value="64GB">64GB</option>
                                <option value="128GB">128GB</option>
                                <option value="256GB">256GB</option>
                                <option value="512GB">512GB</option>
                                <option value="1TB">1TB</option>
                                <option value="2TB">2TB</option>
                              </select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-slate-400 font-bold mb-1 block">Color</label>
                              <input type="text" placeholder="Color" value={editandoVenta.color} onChange={e => setEditandoVenta({...editandoVenta, color: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                            </div>
                            <div>
                              <label className="text-slate-400 font-bold mb-1 block">Batería</label>
                              <input type="text" placeholder="100% / Sellado" value={editandoVenta.bateria} onChange={e => setEditandoVenta({...editandoVenta, bateria: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-slate-400 font-bold mb-1 block">IMEI (15 núm.)</label>
                              <input type="text" maxLength="15" placeholder="15 dígitos" value={editandoVenta.imei} onChange={e => setEditandoVenta({...editandoVenta, imei: e.target.value.replace(/\D/g, '')})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                            </div>
                            <div>
                              <label className="text-cyan-400 font-bold mb-1 block">Precio de Venta</label>
                              <div className="flex">
                                <input type="number" step="any" placeholder="0" value={editandoVenta.precioVenta} onChange={e => setEditandoVenta({...editandoVenta, precioVenta: e.target.value})} className="w-full min-w-0 bg-slate-950 border border-slate-700 rounded-l-xl px-2.5 py-2 text-white font-mono" />
                                <select value={editandoVenta.precioVentaMoneda || 'USD'} onChange={e => setEditandoVenta({...editandoVenta, precioVentaMoneda: e.target.value})} className="bg-slate-950 border border-slate-700 border-l-0 rounded-r-xl px-2 text-white font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                          <label className="text-slate-400 font-bold mb-1 block">Cantidad de Equipos (Registro grupal)</label>
                          <input type="number" min="1" required value={editandoVenta.cantidad} onChange={e => setEditandoVenta({...editandoVenta, cantidad: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center font-bold" />
                        </div>
                      )}

                      <div>
                        <label className="text-emerald-400 font-bold mb-1 block">Comisión por Equipo</label>
                        <div className="flex gap-2">
                          <input type="number" step="any" required value={editandoVenta.comisionUnitaria} onChange={e => setEditandoVenta({...editandoVenta, comisionUnitaria: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                          <select value={editandoVenta.moneda} onChange={e => setEditandoVenta({...editandoVenta, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="ARS">ARS</option><option value="USD">USD</option></select>
                        </div>
                      </div>

                      <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-3 space-y-2">
                        <label className="text-amber-300 font-black block">
                          <i className="fa-solid fa-plug-circle-bolt mr-1.5"></i>Cargadores vendidos (+U$D 5 USD c/u)
                        </label>
                        {(parseInt(editandoVenta.cantidad) || 1) > 1 ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-300 text-[11px]">¿Cuántos cargadores vendiste ese día?</span>
                            <input type="number" min="0" value={editandoVenta.cantidadCargadores} onChange={e => setEditandoVenta({...editandoVenta, cantidadCargadores: e.target.value})} className="w-20 bg-slate-950 border border-amber-500 rounded-lg px-2.5 py-1.5 text-amber-400 font-mono font-black text-center" />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => setEditandoVenta({...editandoVenta, cantidadCargadores: 0})} className={`py-1.5 rounded-lg font-bold border transition ${(parseInt(editandoVenta.cantidadCargadores) || 0) === 0 ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                              No (0 carg.)
                            </button>
                            <button type="button" onClick={() => setEditandoVenta({...editandoVenta, cantidadCargadores: 1})} className={`py-1.5 rounded-lg font-black border transition ${(parseInt(editandoVenta.cantidadCargadores) || 0) >= 1 ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-950 text-amber-400 border-amber-500/40'}`}>
                              ⚡ Sí (+U$D 5)
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2.5 cursor-pointer text-[11px] text-slate-300">
                    <input type="checkbox" checked={!!editandoVenta.ajustarCobrar} onChange={e => setEditandoVenta({...editandoVenta, ajustarCobrar: e.target.checked})} className="accent-emerald-500" />
                    <span>Reflejar automáticamente la diferencia en <strong>Cuentas a Cobrar</strong></span>
                  </label>
                </div>

                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Guardar Cambios</button>
                  <button type="button" onClick={() => setEditandoVenta(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}
          {editandoGastoPuntual && (
            <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
              <form onSubmit={procesarEdicionGastoPuntual} className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-xs w-full space-y-4 shadow-2xl">
                <h3 className="font-black text-white text-base border-b border-slate-800 pb-2.5">Editar Gasto</h3>
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button type="button" onClick={() => setEditandoGastoPuntual({...editandoGastoPuntual, ambito: 'personal'})} className={`py-1.5 rounded-lg font-black border transition ${(editandoGastoPuntual.ambito || 'personal') === 'personal' ? 'bg-purple-600 text-white border-purple-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>🏠 Personal</button>
                    <button type="button" onClick={() => setEditandoGastoPuntual({...editandoGastoPuntual, ambito: 'trabajo'})} className={`py-1.5 rounded-lg font-black border transition ${editandoGastoPuntual.ambito === 'trabajo' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>🔧 Trabajo / Taller</button>
                  </div>
                  <div><label className="text-slate-400 font-bold mb-1 block">Concepto</label><input type="text" required value={editandoGastoPuntual.concepto} onChange={e => setEditandoGastoPuntual({...editandoGastoPuntual, concepto: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div><label className="text-indigo-400 font-bold mb-1 block">Detalle / Subconcepto (Opcional)</label><input type="text" placeholder="Ej: Bonos, Estampilla, Consulta..." value={editandoGastoPuntual.detalle || ''} onChange={e => setEditandoGastoPuntual({...editandoGastoPuntual, detalle: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Monto Correcto</label>
                    <div className="flex gap-2">
                      <input type="number" step="any" required value={editandoGastoPuntual.monto} onChange={e => setEditandoGastoPuntual({...editandoGastoPuntual, monto: e.target.value})} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                      <select value={editandoGastoPuntual.moneda} onChange={e => setEditandoGastoPuntual({...editandoGastoPuntual, moneda: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 text-white font-bold"><option value="USD">USD</option><option value="ARS">ARS</option></select>
                    </div>
                  </div>
                  <div>
                    <label className="text-slate-400 font-bold mb-1 block">Billetera de donde salió</label>
                    <select required value={editandoGastoPuntual.walletIdOriginal} onChange={e => setEditandoGastoPuntual({...editandoGastoPuntual, walletIdOriginal: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold">
                      <option value="">Seleccionar billetera...</option>
                      {billeterasDisponibles.map(a => <option key={a.id} value={a.id}>{a.nombre} (Disp: {a.monto})</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 rounded-xl transition text-xs">Actualizar</button>
                  <button type="button" onClick={() => setEditandoGastoPuntual(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs">Cancelar</button>
                </div>
              </form>
            </div>
          )}

        </div>
      );
    }

    export default function Root() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
