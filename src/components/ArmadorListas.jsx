import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  SELLADOS_DEFAULT,
  CONFIG_ARMADOR_DEFAULT,
  normalizarModelo,
  normalizarColor,
  normalizarAlmacenamiento,
  formatearAlmacenamiento,
  extraerMetaModelo,
  claveModeloCap,
  parsearIconnecture,
  parsearNico,
  parsearRoman,
  parsearGenaro,
  parsearSellados
} from '../utils/parserListas.js';

const PROVEEDORES_ESTILO = {
  iConnecture: 'bg-purple-950/80 border-purple-500/60 text-purple-200',
  Nico: 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300',
  'Román': 'bg-amber-950/80 border-amber-500/50 text-amber-300',
  Genaro: 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300',
  Sellados: 'bg-indigo-950/80 border-indigo-500/60 text-indigo-200'
};

const EMOJI_LINEA = {
  '18': '🚀',
  '17': '✨',
  '16': '🔥',
  '15': '💎',
  '14': '⚡',
  '13': '📱',
  '12': '📱',
  '11': '📱'
};

const armarPieAccesorios = (incluyeUsados) => [
  '📱 ¡Todos nuestros equipos incluyen! 🎁',
  '',
  '✅ Funda protectora.',
  '✅ Vidrio templado.',
  '✅ Cable cargador.',
  incluyeUsados
    ? '✅ Garantía oficial de 1 año para los sellados y garantía escrita por contrato para los seminuevos.'
    : '✅ Garantía oficial de 1 año.',
  '✅ Traspaso completo de todos tus datos.',
  '✅ Asesoramiento y ayuda para activar tu eSIM.',
  '',
  '🙌 ¡Nos encargamos de todo para que te lleves tu iPhone listo para usar, sin preocuparte por nada! 📲✨'
].join('\n');

const sanitizarCfg = (c) => {
  const base = { ...CONFIG_ARMADOR_DEFAULT, ...(c || {}) };
  const preciosLimpios = {};
  Object.entries(base.preciosBase100 || {}).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined && !isNaN(parseFloat(v))) {
      preciosLimpios[k] = parseFloat(v);
    }
  });
  return {
    margenIconnecture: parseFloat(base.margenIconnecture) || 0,
    margenNico: parseFloat(base.margenNico) || 0,
    margenRoman: parseFloat(base.margenRoman) || 0,
    margenGenaro: parseFloat(base.margenGenaro) || 0,
    externosUsanBase100: !!base.externosUsanBase100,
    difMinimaMejorPrecio: parseFloat(base.difMinimaMejorPrecio) || 0,
    extraBat87: parseFloat(base.extraBat87) || 0,
    descBat95_99: parseFloat(base.descBat95_99) || 0,
    descBat90_94: parseFloat(base.descBat90_94) || 0,
    descBat88_89: parseFloat(base.descBat88_89) || 0,
    preciosBase100: preciosLimpios
  };
};

const sanitizarSellados = (lista) =>
  (Array.isArray(lista) && lista.length > 0 ? lista : SELLADOS_DEFAULT).map(s => ({
    ...s,
    precioUSD: parseFloat(s.precioUSD) || 0,
    activo: s.activo !== false
  }));

export default function ArmadorListas({
  catalogo = null,
  cotizacionDolar = 1500,
  dividirEnPartesIG,
  onGuardarCatalogo,
  onMandarACuotas,
  onMandarAPlanCanje,
  onMandarAVentas
}) {
  const coti = parseFloat(cotizacionDolar) || 1500;
  const itemsUsados = Array.isArray(catalogo?.itemsUsados) ? catalogo.itemsUsados : [];
  const selladosNube = useMemo(() => sanitizarSellados(catalogo?.sellados), [catalogo?.sellados]);
  const cfgNube = useMemo(() => sanitizarCfg(catalogo?.config), [catalogo?.config]);

  const [cfgLocal, setCfgLocal] = useState(cfgNube);
  const [selladosLocal, setSelladosLocal] = useState(selladosNube);
  const [guardadoOk, setGuardadoOk] = useState(false);
  const firmaCfgNubeRef = useRef(JSON.stringify(cfgNube));
  const firmaSelNubeRef = useRef(JSON.stringify(selladosNube));

  useEffect(() => {
    const f = JSON.stringify(cfgNube);
    if (f !== firmaCfgNubeRef.current) {
      firmaCfgNubeRef.current = f;
      setCfgLocal(cfgNube);
    }
  }, [cfgNube]);

  useEffect(() => {
    const f = JSON.stringify(selladosNube);
    if (f !== firmaSelNubeRef.current) {
      firmaSelNubeRef.current = f;
      setSelladosLocal(selladosNube);
    }
  }, [selladosNube]);

  const cfg = cfgLocal;
  const sellados = selladosLocal;

  const hayCambiosSinGuardar = useMemo(() => {
    return (
      JSON.stringify(sanitizarCfg(cfgLocal)) !== JSON.stringify(cfgNube) ||
      JSON.stringify(sanitizarSellados(selladosLocal)) !== JSON.stringify(selladosNube)
    );
  }, [cfgLocal, cfgNube, selladosLocal, selladosNube]);

  const [panelAbierto, setPanelAbierto] = useState(itemsUsados.length === 0 ? 'cargar' : '');
  const [textosPegado, setTextosPegado] = useState({ iconnecture: '', nico: '', roman: '', genaro: '' });
  const [textoPegadoSellados, setTextoPegadoSellados] = useState('');
  const [nuevoSellado, setNuevoSellado] = useState({ modelo: '', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: '' });

  const [formUno, setFormUno] = useState({
    proveedor: 'iConnecture',
    esSellado: false,
    modelo: '',
    almacenamiento: '128GB',
    color: '',
    bateriaReal: '100',
    costoUSD: '',
    precioManualUSD: '',
    detalle: '',
    descuentoDetalleUSD: ''
  });

  const [editandoItem, setEditandoItem] = useState(null);

  const [estrategia, setEstrategia] = useState('inteligente');
  const [filtroCond, setFiltroCond] = useState('todos');
  const [filtroProv, setFiltroProv] = useState('todos');
  const [filtroLineas, setFiltroLineas] = useState([]);
  const [filtroVariantes, setFiltroVariantes] = useState([]);
  const [filtroCap, setFiltroCap] = useState('todas');
  const [filtroBat, setFiltroBat] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const [excluidosIds, setExcluidosIds] = useState({});

  const toggleChip = (setter, val) => {
    setter(prev => (prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]));
  };

  const [modoOferta, setModoOferta] = useState(false);
  const [ofertaTipo, setOfertaTipo] = useState('usd');
  const [ofertaValor, setOfertaValor] = useState('30');
  const [incluirPesos, setIncluirPesos] = useState(false);
  const [agruparIguales, setAgruparIguales] = useState(true);
  const [copiadoEstado, setCopiadoEstado] = useState('');

  const persistir = (patch, accionLog, detalleLog) => {
    const cfgFinal = sanitizarCfg(patch.config !== undefined ? patch.config : cfgLocal);
    const selFinal = sanitizarSellados(patch.sellados !== undefined ? patch.sellados : selladosLocal);
    const nuevoCat = {
      itemsUsados: patch.itemsUsados !== undefined ? patch.itemsUsados : itemsUsados,
      sellados: selFinal,
      config: cfgFinal,
      ultimaActualizacion: new Date().toLocaleString('es-AR')
    };
    firmaCfgNubeRef.current = JSON.stringify(cfgFinal);
    firmaSelNubeRef.current = JSON.stringify(selFinal);
    setCfgLocal(cfgFinal);
    setSelladosLocal(selFinal);
    onGuardarCatalogo(nuevoCat, accionLog, detalleLog);
  };

  const guardarCambiosPendientes = () => {
    persistir({}, 'Actualizó Precios Catálogo', 'Guardó ajustes de márgenes, precios base 100% y sellados en la nube.');
    setGuardadoOk(true);
    setTimeout(() => setGuardadoOk(false), 2200);
  };

  const actualizarCfgLocal = (campo, valor) => {
    setCfgLocal(prev => ({ ...prev, [campo]: valor }));
  };

  const actualizarBase100Local = (claveMC, valorStr) => {
    setCfgLocal(prev => {
      const nuevoMap = { ...(prev.preciosBase100 || {}) };
      if (valorStr === '' || valorStr === null) delete nuevoMap[claveMC];
      else nuevoMap[claveMC] = valorStr;
      return { ...prev, preciosBase100: nuevoMap };
    });
  };

  const procesarListasPegadas = (soloProveedor = null) => {
    const mapParsers = [
      { key: 'iconnecture', nombre: 'iConnecture', fn: parsearIconnecture },
      { key: 'nico', nombre: 'Nico', fn: parsearNico },
      { key: 'roman', nombre: 'Román', fn: parsearRoman },
      { key: 'genaro', nombre: 'Genaro', fn: parsearGenaro }
    ];

    const aProcesar = soloProveedor
      ? mapParsers.filter(p => p.key === soloProveedor)
      : mapParsers.filter(p => (textosPegado[p.key] || '').trim().length > 0);

    if (aProcesar.length === 0) return alert('Pegá al menos una lista en las cajas de arriba antes de procesar.');

    let baseItems = [...itemsUsados];
    const resumen = [];

    aProcesar.forEach(p => {
      const nuevos = p.fn(textosPegado[p.key] || '');
      baseItems = baseItems.filter(it => it.proveedor !== p.nombre || it.manual);
      baseItems = [...baseItems, ...nuevos];
      resumen.push(`${p.nombre}: ${nuevos.length}`);
    });

    persistir({ itemsUsados: baseItems }, 'Actualizó Listas Proveedores', `Procesó listas (${resumen.join(' • ')}).`);
    const limpia = { ...textosPegado };
    aProcesar.forEach(p => { limpia[p.key] = ''; });
    setTextosPegado(limpia);
    setPanelAbierto('');
    alert(`✅ Listas procesadas y guardadas en la nube:\n${resumen.join('\n')}`);
  };

  const limpiarProveedor = (nombreProv) => {
    if (!window.confirm(`¿Borrar todos los equipos de "${nombreProv}" del catálogo actual?`)) return;
    const filtrados = itemsUsados.filter(i => i.proveedor !== nombreProv);
    persistir({ itemsUsados: filtrados }, 'Limpió Lista Proveedor', `Vació los equipos de ${nombreProv}.`);
  };

  const cargarEquipoIndividual = (e) => {
    e.preventDefault();
    if (!formUno.modelo.trim()) return alert('Ingresá el modelo.');
    const modNorm = normalizarModelo(formUno.modelo);
    const capNorm = normalizarAlmacenamiento(formUno.almacenamiento);

    if (formUno.esSellado) {
      const pFinal = parseFloat(formUno.precioManualUSD || formUno.costoUSD) || 0;
      if (pFinal <= 0) return alert('Ingresá el precio en USD del equipo sellado.');
      const nuevoSel = {
        id: `sel_${Date.now()}`,
        modelo: modNorm,
        almacenamiento: capNorm,
        color: normalizarColor(formUno.color || 'Todos los colores'),
        precioUSD: pFinal,
        activo: true,
        detalle: formUno.detalle.trim()
      };
      persistir({ sellados: [nuevoSel, ...sellados] }, 'Agregó Sellado', `Sumó ${modNorm} ${capNorm} sellado a U$D ${pFinal}.`);
    } else {
      const costoNum = parseFloat(formUno.costoUSD) || 0;
      const manNum = formUno.precioManualUSD !== '' ? (parseFloat(formUno.precioManualUSD) || 0) : null;
      if (costoNum <= 0 && (!manNum || manNum <= 0)) return alert('Ingresá el costo o el precio final en USD.');
      const nuevoItem = {
        id: `man_${Date.now()}`,
        proveedor: formUno.proveedor,
        modelo: modNorm,
        almacenamiento: capNorm,
        color: normalizarColor(formUno.color || 'Consultar'),
        bateriaReal: parseInt(formUno.bateriaReal, 10) || 100,
        esSellado: false,
        costoUSD: costoNum,
        precioManualUSD: manNum,
        detalle: formUno.detalle.trim(),
        descuentoDetalleUSD: parseFloat(formUno.descuentoDetalleUSD) || 0,
        manual: true
      };
      persistir({ itemsUsados: [nuevoItem, ...itemsUsados] }, 'Agregó Equipo a Catálogo', `Sumó ${modNorm} ${capNorm} (${formUno.proveedor}).`);
    }

    setFormUno({
      proveedor: formUno.proveedor,
      esSellado: false,
      modelo: '',
      almacenamiento: '128GB',
      color: '',
      bateriaReal: '100',
      costoUSD: '',
      precioManualUSD: '',
      detalle: '',
      descuentoDetalleUSD: ''
    });
    setPanelAbierto('');
  };

  // Regla de cambio de batería (≤87% → 100%): SOLO hasta línea 15 (16+ mantiene su batería real)
  const calcularPrecioItem = (item) => {
    const meta = extraerMetaModelo(item.modelo);
    const batReal = parseInt(item.bateriaReal, 10) || 100;
    const admiteCambioBat = !item.esSellado && meta.genNum > 0 && meta.genNum < 16;
    const fueAjustadaBat = admiteCambioBat && batReal <= 87;
    const batMostrada = item.esSellado ? 100 : (fueAjustadaBat ? 100 : batReal);

    const colorNorm = normalizarColor(item.color);
    const claveMC = claveModeloCap(item.modelo, item.almacenamiento);
    const base100 = parseFloat(cfg.preciosBase100?.[claveMC]) || 0;
    const descDetalle = parseFloat(item.descuentoDetalleUSD) || 0;

    const margenProv = item.proveedor === 'iConnecture'
      ? (parseFloat(cfg.margenIconnecture) || 0)
      : item.proveedor === 'Nico'
        ? (parseFloat(cfg.margenNico) || 0)
        : item.proveedor === 'Román'
          ? (parseFloat(cfg.margenRoman) || 0)
          : (parseFloat(cfg.margenGenaro) || 0);

    let precioFinalUSD = 0;
    let origenPrecio = 'margen';

    if (item.precioManualUSD !== null && item.precioManualUSD !== undefined && item.precioManualUSD !== '') {
      precioFinalUSD = Math.max(0, Math.round(parseFloat(item.precioManualUSD) || 0));
      origenPrecio = 'manual';
    } else if (base100 > 0 && (item.proveedor === 'iConnecture' || cfg.externosUsanBase100)) {
      let descBat = 0;
      if (batMostrada < 100) {
        if (batMostrada >= 95) descBat = parseFloat(cfg.descBat95_99) || 0;
        else if (batMostrada >= 90) descBat = parseFloat(cfg.descBat90_94) || 0;
        else descBat = parseFloat(cfg.descBat88_89) || 0;
      }
      precioFinalUSD = Math.max(0, Math.round(base100 - descBat - descDetalle));
      origenPrecio = 'base100';
    } else {
      const extraBat = fueAjustadaBat ? (parseFloat(cfg.extraBat87) || 0) : 0;
      precioFinalUSD = Math.max(0, Math.round((parseFloat(item.costoUSD) || 0) + margenProv + extraBat - descDetalle));
      origenPrecio = 'margen';
    }

    const margenNetoUSD = item.costoUSD > 0 ? Math.round(precioFinalUSD - item.costoUSD) : null;

    return {
      ...item,
      color: colorNorm,
      claveMC,
      batMostrada,
      fueAjustadaBat,
      precioFinalUSD,
      origenPrecio,
      margenNetoUSD,
      meta
    };
  };

  // Prioridad inteligente: compara equipo contra equipo (Modelo + Cap + Color + Batería)
  const { usadosConsolidados, modelosDetectadosBase100, conteosProv } = useMemo(() => {
    const evaluados = itemsUsados.map(calcularPrecioItem);

    const cProv = { iConnecture: 0, Nico: 0, 'Román': 0, Genaro: 0 };
    evaluados.forEach(it => { if (cProv[it.proveedor] !== undefined) cProv[it.proveedor] += 1; });

    const mapaMC = {};
    evaluados.forEach(it => {
      if (!mapaMC[it.claveMC]) {
        mapaMC[it.claveMC] = {
          claveMC: it.claveMC,
          modelo: it.modelo,
          almacenamiento: it.almacenamiento,
          meta: it.meta,
          cantPropio: 0,
          cantExterno: 0,
          minCostoUSD: it.costoUSD || 99999
        };
      }
      if (it.proveedor === 'iConnecture') mapaMC[it.claveMC].cantPropio += 1;
      else mapaMC[it.claveMC].cantExterno += 1;
      if (it.costoUSD > 0 && it.costoUSD < mapaMC[it.claveMC].minCostoUSD) mapaMC[it.claveMC].minCostoUSD = it.costoUSD;
    });

    const listaMC = Object.values(mapaMC).sort((a, b) => {
      if (b.meta.genNum !== a.meta.genNum) return b.meta.genNum - a.meta.genNum;
      if (b.meta.pesoVar !== a.meta.pesoVar) return b.meta.pesoVar - a.meta.pesoVar;
      return parseInt(a.almacenamiento, 10) - parseInt(b.almacenamiento, 10);
    });

    const propiosPorMC = {};
    const propiosPorMCColor = {};
    evaluados.filter(i => i.proveedor === 'iConnecture').forEach(it => {
      if (!propiosPorMC[it.claveMC]) propiosPorMC[it.claveMC] = [];
      propiosPorMC[it.claveMC].push(it);

      const claveColor = `${it.claveMC}|${it.color.toLowerCase()}`;
      if (!propiosPorMCColor[claveColor]) propiosPorMCColor[claveColor] = [];
      propiosPorMCColor[claveColor].push(it);
    });

    const difMin = parseFloat(cfg.difMinimaMejorPrecio) || 0;
    let resultado = [];

    if (estrategia === 'propio') {
      resultado = evaluados
        .filter(i => i.proveedor === 'iConnecture')
        .map(i => ({ ...i, motivoIngreso: 'propio' }));
    } else if (estrategia === 'todos') {
      resultado = evaluados.map(i => ({ ...i, motivoIngreso: i.proveedor === 'iConnecture' ? 'propio' : 'externo' }));
    } else {
      const propios = evaluados
        .filter(i => i.proveedor === 'iConnecture')
        .map(i => ({ ...i, motivoIngreso: 'propio' }));

      const externosCandidatos = [];
      evaluados.filter(i => i.proveedor !== 'iConnecture').forEach(ext => {
        const propiosMismoMC = propiosPorMC[ext.claveMC];
        const claveColor = `${ext.claveMC}|${ext.color.toLowerCase()}`;
        const propiosMismoColor = propiosPorMCColor[claveColor];

        if (!propiosMismoMC || propiosMismoMC.length === 0) {
          externosCandidatos.push({ ...ext, motivoIngreso: 'faltante' });
        } else if (!propiosMismoColor || propiosMismoColor.length === 0) {
          externosCandidatos.push({ ...ext, motivoIngreso: 'color_nuevo' });
        } else {
          const maxBatPropio = Math.max(...propiosMismoColor.map(p => p.batMostrada));
          const minPropioUSD = Math.min(...propiosMismoColor.map(p => p.precioFinalUSD));
          if (ext.batMostrada > maxBatPropio) {
            externosCandidatos.push({ ...ext, motivoIngreso: 'mejor_bateria' });
          } else if (ext.precioFinalUSD <= (minPropioUSD - difMin)) {
            externosCandidatos.push({
              ...ext,
              motivoIngreso: 'mejor_precio',
              ahorroVsPropioUSD: minPropioUSD - ext.precioFinalUSD
            });
          }
        }
      });

      const mapaExtUnico = {};
      externosCandidatos.forEach(ext => {
        const firma = `${ext.claveMC}|${ext.color.toLowerCase()}|${ext.batMostrada}|${(ext.detalle || '').toLowerCase()}`;
        const previo = mapaExtUnico[firma];
        if (
          !previo ||
          ext.precioFinalUSD < previo.precioFinalUSD ||
          (ext.precioFinalUSD === previo.precioFinalUSD && ext.costoUSD < previo.costoUSD)
        ) {
          mapaExtUnico[firma] = ext;
        }
      });

      resultado = [...propios, ...Object.values(mapaExtUnico)];
    }

    resultado.sort((a, b) => {
      if (b.meta.genNum !== a.meta.genNum) return b.meta.genNum - a.meta.genNum;
      if (b.meta.pesoVar !== a.meta.pesoVar) return b.meta.pesoVar - a.meta.pesoVar;
      const capDiff = parseInt(a.almacenamiento, 10) - parseInt(b.almacenamiento, 10);
      if (capDiff !== 0) return capDiff;
      if ((a.proveedor === 'iConnecture') !== (b.proveedor === 'iConnecture')) {
        return a.proveedor === 'iConnecture' ? -1 : 1;
      }
      return a.precioFinalUSD - b.precioFinalUSD;
    });

    return { usadosConsolidados: resultado, modelosDetectadosBase100: listaMC, conteosProv: cProv };
  }, [itemsUsados, cfg, estrategia]);

  // Filtros múltiples combinables (chips múltiples + búsqueda separada por ",", "+" o "y")
  const catalogoVisible = useMemo(() => {
    const selladosEval = sellados
      .filter(s => s.activo !== false)
      .map(s => ({
        ...s,
        color: normalizarColor(s.color || 'Todos los colores'),
        claveMC: claveModeloCap(s.modelo, s.almacenamiento),
        proveedor: 'Sellados',
        esSellado: true,
        bateriaReal: 100,
        batMostrada: 100,
        fueAjustadaBat: false,
        precioFinalUSD: Math.round(parseFloat(s.precioUSD) || 0),
        costoUSD: 0,
        margenNetoUSD: null,
        motivoIngreso: 'sellado',
        meta: extraerMetaModelo(s.modelo)
      }));

    const todos = [...selladosEval, ...usadosConsolidados];

    const parsearSubBusqueda = (raw) => {
      const limpio = String(raw || '').toLowerCase().trim();
      if (!limpio) return null;

      const norm = limpio
        .replace(/\bpro\s+max\b/g, '__promax__')
        .replace(/\bpromax\b/g, '__promax__')
        .replace(/\bpm\b/g, '__promax__')
        .replace(/\biphone\b/g, ' ')
        .replace(/\b(1[1-9])e\b/g, '$1 __e__');

      let linea = null;
      let variante = null;
      const tokens = [];

      norm.split(/\s+/).filter(Boolean).forEach(tok => {
        if (!linea && /^(1[1-9]|[6-9]|se)$/.test(tok)) {
          linea = tok === 'se' ? 'SE' : tok;
        } else if (!linea && /^(xs|xr|x)$/.test(tok)) {
          linea = 'X';
          if (tok !== 'x') tokens.push(tok);
        } else if (!variante && tok === '__promax__') variante = 'Pro Max';
        else if (!variante && tok === 'pro') variante = 'Pro';
        else if (!variante && tok === 'base') variante = 'Base';
        else if (!variante && tok === 'plus') variante = 'Plus';
        else if (!variante && tok === 'mini') variante = 'Mini';
        else if (!variante && tok === 'air') variante = 'Air';
        else if (!variante && tok === '__e__') variante = 'e';
        else tokens.push(tok);
      });

      return { linea, variante, tokens };
    };

    const subBusquedas = String(busqueda || '')
      .split(/[,+]|\s+y\s+/i)
      .map(parsearSubBusqueda)
      .filter(Boolean);

    return todos.filter(it => {
      const varItem = /\b16e\b/i.test(it.modelo) ? 'e' : it.meta.variante;
      if (filtroCond === 'usados' && it.esSellado) return false;
      if (filtroCond === 'sellados' && !it.esSellado) return false;
      if (filtroProv !== 'todos' && it.proveedor !== filtroProv) return false;
      if (filtroCap !== 'todas' && it.almacenamiento !== filtroCap) return false;

      if (filtroBat === '100' && it.batMostrada < 100) return false;
      if (filtroBat === '95' && it.batMostrada < 95) return false;
      if (filtroBat === '90' && it.batMostrada < 90) return false;
      if (filtroBat === 'reemplazo' && !it.fueAjustadaBat) return false;
      if (filtroBat === 'detalles' && !it.detalle) return false;

      if (subBusquedas.length > 0) {
        const blob = `${it.modelo} ${it.almacenamiento} ${formatearAlmacenamiento(it.almacenamiento)} ${it.color} ${it.proveedor} ${it.batMostrada}% ${it.precioFinalUSD} ${it.detalle || ''} ${it.esSellado ? 'sellado nuevo' : 'usado seminuevo'}`.toLowerCase();
        const coincideAlguno = subBusquedas.some(sb => {
          if (sb.linea) {
            if (it.meta.linea !== sb.linea) return false;
          } else if (filtroLineas.length > 0 && !filtroLineas.includes(it.meta.linea)) {
            return false;
          }
          if (sb.variante) {
            if (varItem !== sb.variante) return false;
          } else if (filtroVariantes.length > 0 && !filtroVariantes.includes(varItem)) {
            return false;
          }
          if (sb.tokens.length > 0 && !sb.tokens.every(t => blob.includes(t))) return false;
          return true;
        });
        if (!coincideAlguno) return false;
      } else {
        if (filtroLineas.length > 0 && !filtroLineas.includes(it.meta.linea)) return false;
        if (filtroVariantes.length > 0 && !filtroVariantes.includes(varItem)) return false;
      }

      return true;
    }).sort((a, b) => {
      if (a.esSellado !== b.esSellado) return a.esSellado ? -1 : 1;
      if (b.meta.genNum !== a.meta.genNum) return b.meta.genNum - a.meta.genNum;
      if (b.meta.pesoVar !== a.meta.pesoVar) return b.meta.pesoVar - a.meta.pesoVar;
      const capDiff = parseInt(a.almacenamiento, 10) - parseInt(b.almacenamiento, 10);
      if (capDiff !== 0) return capDiff;
      return a.precioFinalUSD - b.precioFinalUSD;
    });
  }, [sellados, usadosConsolidados, filtroCond, filtroProv, filtroLineas, filtroVariantes, filtroCap, filtroBat, busqueda]);

  const itemsParaCliente = useMemo(
    () => catalogoVisible.filter(it => !excluidosIds[it.id]),
    [catalogoVisible, excluidosIds]
  );

  const calcularPrecioOferta = (precioUSD) => {
    if (!modoOferta) return precioUSD;
    const val = parseFloat(ofertaValor) || 0;
    if (val <= 0) return precioUSD;
    if (ofertaTipo === 'porc') return Math.max(0, Math.round(precioUSD * (1 - val / 100)));
    return Math.max(0, Math.round(precioUSD - val));
  };

  // Agrupador limpio para salida al cliente (y puentes a Cuotas / Plan Canje)
  const gruposCliente = useMemo(() => {
    if (itemsParaCliente.length === 0) return [];

    if (!agruparIguales) {
      return itemsParaCliente.map(it => {
        const pNormal = it.precioFinalUSD;
        const pFinal = calcularPrecioOferta(pNormal);
        return {
          key: it.id,
          esSellado: it.esSellado,
          modelo: it.modelo,
          almacenamiento: it.almacenamiento,
          meta: it.meta,
          detalle: (it.detalle || '').trim(),
          colores: [it.color],
          coloresTexto: it.color,
          minBat: it.batMostrada,
          maxBat: it.batMostrada,
          batTexto: `${it.batMostrada}%`,
          pNormal,
          pFinal,
          cantidad: 1
        };
      });
    }

    const mapa = new Map();
    itemsParaCliente.forEach(it => {
      const pNormal = it.precioFinalUSD;
      const pFinal = calcularPrecioOferta(pNormal);
      const det = (it.detalle || '').trim();
      const tierBat = it.esSellado ? 'sel' : (it.batMostrada === 100 ? '100' : 'sub');
      const key = `${it.esSellado ? 'S' : 'U'}|${it.claveMC}|${pNormal}|${pFinal}|${tierBat}|${det.toLowerCase()}`;

      if (!mapa.has(key)) {
        mapa.set(key, {
          key,
          esSellado: it.esSellado,
          modelo: it.modelo,
          almacenamiento: it.almacenamiento,
          meta: it.meta,
          detalle: det,
          colores: [it.color],
          minBat: it.batMostrada,
          maxBat: it.batMostrada,
          pNormal,
          pFinal,
          cantidad: 1
        });
      } else {
        const g = mapa.get(key);
        if (it.color && !g.colores.some(c => c.toLowerCase() === it.color.toLowerCase())) {
          g.colores.push(it.color);
        }
        if (it.batMostrada < g.minBat) g.minBat = it.batMostrada;
        if (it.batMostrada > g.maxBat) g.maxBat = it.batMostrada;
        g.cantidad += 1;
      }
    });

    return Array.from(mapa.values()).map(g => ({
      ...g,
      coloresTexto: g.colores.join(', '),
      batTexto: g.minBat === g.maxBat ? `${g.minBat}%` : `${g.minBat}-${g.maxBat}%`
    }));
  }, [itemsParaCliente, agruparIguales, modoOferta, ofertaTipo, ofertaValor]);

  const { textoClienteCompleto, partesIG } = useMemo(() => {
    if (gruposCliente.length === 0) return { textoClienteCompleto: '', partesIG: [] };

    const selladosSel = gruposCliente.filter(g => g.esSellado);
    const usadosSel = gruposCliente.filter(g => !g.esSellado);

    const formatearRenglon = (g) => {
      const arsStr = incluirPesos ? ` ($${Math.round(g.pFinal * coti).toLocaleString('es-AR')} ARS)` : '';
      const precioTxt = modoOferta && g.pFinal < g.pNormal
        ? `🔥 ~$${g.pNormal}~ ➔ *$${g.pFinal} USD*${arsStr}`
        : `💵 $${g.pFinal} USD${arsStr}`;

      const capTxt = formatearAlmacenamiento(g.almacenamiento);
      const detTxt = g.detalle ? ` | 📝 ${g.detalle}` : '';

      if (g.esSellado) {
        const colTxt = g.coloresTexto ? ` | 🎨 ${g.coloresTexto}` : '';
        return `- ${g.modelo} | ${capTxt} | 📦 Sellado${colTxt}${detTxt} | ${precioTxt}`;
      }
      return `- ${g.modelo} | ${capTxt} | 🔋 ${g.batTexto} | 🎨 ${g.coloresTexto}${detTxt} | ${precioTxt}`;
    };

    // Genera bloques con renglón en blanco entre título y cada equipo (y nunca corta un título solo en IG)
    const construirBloquesPorLinea = (lista, sufijoTitulo = '') => {
      const mapa = {};
      lista.forEach(g => {
        const lin = g.meta.linea || 'Otro';
        if (!mapa[lin]) mapa[lin] = { linea: lin, genNum: g.meta.genNum, items: [] };
        mapa[lin].items.push(g);
      });
      const out = [];
      Object.values(mapa)
        .sort((a, b) => b.genNum - a.genNum)
        .forEach(gr => {
          const em = EMOJI_LINEA[gr.linea] || '📱';
          const tit = gr.linea === 'Otro'
            ? `📱 OTROS EQUIPOS${sufijoTitulo}`
            : `📱 LÍNEA iPHONE ${gr.linea}${sufijoTitulo} ${em}`;
          const renglones = gr.items.map(formatearRenglon);
          if (renglones.length > 0) {
            out.push(`${tit}\n\n${renglones[0]}`);
            for (let i = 1; i < renglones.length; i++) {
              out.push(renglones[i]);
            }
          }
        });
      return out;
    };

    const bloques = [];
    if (selladosSel.length > 0) {
      bloques.push(...construirBloquesPorLinea(selladosSel, usadosSel.length > 0 ? ' (SELLADOS)' : ''));
    }
    if (usadosSel.length > 0) {
      bloques.push(...construirBloquesPorLinea(usadosSel, selladosSel.length > 0 ? ' (SEMINUEVOS)' : ''));
    }

    const pies = [];
    if (incluirPesos) {
      pies.push('⚠️ Valores en pesos sujetos a cotización del dólar del día.');
    }
    if (selladosSel.length > 0) {
      pies.push(armarPieAccesorios(usadosSel.length > 0));
    }

    const encabezado = modoOferta ? `🔥 OFERTAS ESPECIALES DISPONIBLES 🔥` : '';
    const pieStr = pies.join('\n\n');

    const textoFull = `${encabezado ? `*${encabezado}*\n\n` : ''}${bloques.join('\n\n')}${pieStr ? `\n\n${pieStr}` : ''}`;
    const partes = dividirEnPartesIG
      ? dividirEnPartesIG(bloques, { encabezado, pie: pieStr, limite: 990 })
      : [{ indice: 0, cantidad: bloques.length, texto: textoFull, chars: textoFull.length }];

    return { textoClienteCompleto: textoFull, partesIG: partes };
  }, [gruposCliente, modoOferta, incluirPesos, coti, dividirEnPartesIG]);

  const eliminarEquipo = (item) => {
    if (!window.confirm(`¿Eliminar ${item.modelo} ${item.almacenamiento} (${item.color}) del catálogo?`)) return;
    if (item.esSellado && item.proveedor === 'Sellados') {
      persistir({ sellados: sellados.filter(s => s.id !== item.id) }, 'Eliminó Sellado', `Quitó ${item.modelo} ${item.almacenamiento} de Sellados.`);
    } else {
      persistir({ itemsUsados: itemsUsados.filter(u => u.id !== item.id) }, 'Eliminó Equipo Catálogo', `Quitó ${item.modelo} ${item.almacenamiento} (${item.proveedor}).`);
    }
  };

  const marcarVendido = (item) => {
    const pFinal = calcularPrecioOferta(item.precioFinalUSD);
    if (!window.confirm(`¿Marcar como VENDIDO el ${item.modelo} ${item.almacenamiento} (${item.color}) a U$D ${pFinal}?\n\nSe quitará del catálogo y te llevamos directo a "Ventas de Equipos" con los datos cargados.`)) return;

    if (!(item.esSellado && item.proveedor === 'Sellados')) {
      persistir({ itemsUsados: itemsUsados.filter(u => u.id !== item.id) }, 'Bajó Equipo Vendido', `Quitó ${item.modelo} ${item.almacenamiento} (${item.proveedor}) por venta.`);
    }
    if (onMandarAVentas) {
      onMandarAVentas({
        modelo: item.modelo,
        almacenamiento: item.almacenamiento,
        color: item.color === 'Todos los colores' ? '' : item.color,
        bateria: item.esSellado ? 'Sellado' : `${item.batMostrada}%`,
        precioVenta: String(pFinal)
      });
    }
  };

  const guardarEdicionItem = (e) => {
    e.preventDefault();
    if (!editandoItem) return;
    const actualizados = itemsUsados.map(u => u.id === editandoItem.id ? {
      ...u,
      modelo: normalizarModelo(editandoItem.modelo),
      almacenamiento: normalizarAlmacenamiento(editandoItem.almacenamiento),
      color: normalizarColor(editandoItem.color),
      bateriaReal: parseInt(editandoItem.bateriaReal, 10) || 100,
      costoUSD: parseFloat(editandoItem.costoUSD) || 0,
      precioManualUSD: editandoItem.precioManualUSD === '' ? null : (parseFloat(editandoItem.precioManualUSD) || 0),
      detalle: (editandoItem.detalle || '').trim(),
      descuentoDetalleUSD: parseFloat(editandoItem.descuentoDetalleUSD) || 0
    } : u);
    persistir({ itemsUsados: actualizados }, 'Editó Equipo Catálogo', `Actualizó ${editandoItem.modelo} (${editandoItem.proveedor}).`);
    setEditandoItem(null);
  };

  const enviarACuotas = () => {
    if (gruposCliente.length === 0) return alert('No hay equipos visibles para mandar a Cuotas.');
    const lista = gruposCliente.map(g => {
      const capTxt = formatearAlmacenamiento(g.almacenamiento);
      const tit = g.esSellado
        ? `${g.modelo} | ${capTxt} | 📦 Sellado${g.coloresTexto ? ` | ${g.coloresTexto}` : ''}`
        : `${g.modelo} | ${capTxt} | 🔋 ${g.batTexto} | 🎨 ${g.coloresTexto}${g.detalle ? ` (${g.detalle})` : ''}`;
      return { id: Date.now() + Math.random(), concepto: tit, monto: g.pFinal, moneda: 'USD' };
    });
    onMandarACuotas(lista);
  };

  const enviarAPlanCanje = () => {
    if (gruposCliente.length === 0) return alert('No hay equipos visibles para mandar a Plan Canje.');
    const lineas = gruposCliente.map(g => {
      const capTxt = formatearAlmacenamiento(g.almacenamiento);
      if (g.esSellado) return `${g.modelo} | ${capTxt} | 📦 Sellado | 🎨 ${g.coloresTexto} | 💵 $${g.pFinal} USD`;
      return `${g.modelo} | ${capTxt} | 🔋 ${g.batTexto} | 🎨 ${g.coloresTexto}${g.detalle ? ` | ${g.detalle}` : ''} | 💵 $${g.pFinal} USD`;
    }).join('\n');
    onMandarAPlanCanje(lineas);
  };

  const copiarTexto = (txt, etiqueta) => {
    if (!txt) return;
    navigator.clipboard.writeText(txt);
    setCopiadoEstado(etiqueta);
    setTimeout(() => setCopiadoEstado(prev => (prev === etiqueta ? '' : prev)), 2500);
  };

  const lineasDisponibles = ['18', '17', '16', '15', '14', '13', '12', '11'];

  const BotonGuardarNube = ({ texto = 'Guardar cambios' }) => (
    <button
      type="button"
      onClick={guardarCambiosPendientes}
      disabled={!hayCambiosSinGuardar && !guardadoOk}
      className={`px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${
        guardadoOk
          ? 'bg-emerald-600 text-white border-emerald-400'
          : hayCambiosSinGuardar
            ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400 shadow-md animate-pulse'
            : 'bg-slate-950 text-slate-500 border-slate-800 cursor-default'
      }`}
    >
      <i className={`fa-solid ${guardadoOk ? 'fa-check' : 'fa-cloud-arrow-up'}`}></i>
      {guardadoOk ? '¡Guardado!' : (hayCambiosSinGuardar ? texto : 'En Nube')}
    </button>
  );

  return (
    <div className="space-y-4 fade-in">
      {/* BARRA DE ACCIONES SUPERIORES */}
      <div className="bg-slate-900 border border-purple-500/40 rounded-2xl p-4 space-y-3 shadow-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <i className="fa-solid fa-layer-group text-purple-400"></i> Consolidador Multi-Proveedor y Catálogo Diario
            </h3>
            <p className="text-[11px] text-slate-400">
              iConnecture: <strong className="text-purple-300">{conteosProv.iConnecture}</strong> • Nico: <strong className="text-cyan-300">{conteosProv.Nico}</strong> • Román: <strong className="text-amber-300">{conteosProv['Román']}</strong> • Genaro: <strong className="text-emerald-300">{conteosProv.Genaro}</strong> • Sellados: <strong className="text-indigo-300">{sellados.filter(s => s.activo !== false).length}</strong>
              {catalogo?.ultimaActualizacion && <span className="ml-2 text-slate-500 font-mono text-[10px]">({catalogo.ultimaActualizacion})</span>}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 w-full sm:w-auto items-center">
            {(hayCambiosSinGuardar || guardadoOk) && <BotonGuardarNube />}
            {[
              { id: 'cargar', lbl: '📥 Pegar Listas', act: 'bg-purple-600 text-white border-purple-400' },
              { id: 'sellados', lbl: '📦 Sellados', act: 'bg-indigo-600 text-white border-indigo-400' },
              { id: 'precios100', lbl: '🎯 Precios Base 100%', act: 'bg-emerald-600 text-white border-emerald-400' },
              { id: 'uno', lbl: '➕ 1 Equipo', act: 'bg-cyan-600 text-white border-cyan-400' }
            ].map(btn => (
              <button key={btn.id} type="button" onClick={() => setPanelAbierto(panelAbierto === btn.id ? '' : btn.id)} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-black border transition ${panelAbierto === btn.id ? btn.act : 'bg-slate-950 text-slate-300 hover:text-white border-slate-700'}`}>
                {btn.lbl}
              </button>
            ))}
          </div>
        </div>

        {/* PANEL 1: PEGAR LISTAS DE LOS 4 PROVEEDORES + MÁRGENES */}
        {panelAbierto === 'cargar' && (
          <div className="bg-slate-950 border border-purple-500/40 rounded-xl p-3.5 space-y-3.5 fade-in">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-slate-900 p-2.5 rounded-xl border border-slate-800 text-xs">
              <div>
                <label className="text-[9px] font-bold text-purple-300 uppercase block mb-1">Margen iConnecture</label>
                <input type="number" value={cfg.margenIconnecture} onChange={e => actualizarCfgLocal('margenIconnecture', e.target.value)} className="w-full bg-slate-950 border border-purple-500/40 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-cyan-300 uppercase block mb-1">Margen Nico ($)</label>
                <input type="number" value={cfg.margenNico} onChange={e => actualizarCfgLocal('margenNico', e.target.value)} className="w-full bg-slate-950 border border-cyan-500/40 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-amber-300 uppercase block mb-1">Margen Román ($)</label>
                <input type="number" value={cfg.margenRoman} onChange={e => actualizarCfgLocal('margenRoman', e.target.value)} className="w-full bg-slate-950 border border-amber-500/40 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-emerald-300 uppercase block mb-1">Margen Genaro ($)</label>
                <input type="number" value={cfg.margenGenaro} onChange={e => actualizarCfgLocal('margenGenaro', e.target.value)} className="w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-rose-300 uppercase block mb-1">Dif. Mejor Precio ($)</label>
                <input type="number" value={cfg.difMinimaMejorPrecio} onChange={e => actualizarCfgLocal('difMinimaMejorPrecio', e.target.value)} className="w-full bg-slate-950 border border-rose-500/40 rounded-lg px-2 py-1 text-white font-mono text-center" title="Cuántos USD más barato tiene que ser un externo igual (mismo color y batería) para competir con iConnecture" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Extra Bat. ≤87% (≤15)</label>
                <input type="number" value={cfg.extraBat87} onChange={e => actualizarCfgLocal('extraBat87', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center" title="Costo opcional a sumar en USD si un equipo hasta línea 15 viene con 87% o menos (línea 16+ mantiene su batería real)" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { key: 'iconnecture', nombre: 'iConnecture', color: 'border-purple-500/50 text-purple-300', ph: 'Pegá acá tu lista mayorista interna de iConnecture...' },
                { key: 'nico', nombre: 'Nico', color: 'border-cyan-500/50 text-cyan-300', ph: 'Pegá acá la lista de Nico (filtra solos los Vendido/Reservado)...' },
                { key: 'roman', nombre: 'Román', color: 'border-amber-500/50 text-amber-300', ph: 'Pegá acá la tabla de Román (Producto / GB / Color / Batería / USD)...' },
                { key: 'genaro', nombre: 'Genaro', color: 'border-emerald-500/50 text-emerald-300', ph: 'Pegá acá el mensaje de WhatsApp de Genaro...' }
              ].map(p => (
                <div key={p.key} className={`bg-slate-900 border ${p.color.split(' ')[0]} rounded-xl p-2.5 space-y-1.5`}>
                  <div className="flex justify-between items-center gap-2">
                    <span className={`text-xs font-black ${p.color.split(' ')[1]}`}>
                      {p.nombre} ({conteosProv[p.nombre] || 0} cargados)
                    </span>
                    <div className="flex gap-1.5">
                      {(conteosProv[p.nombre] || 0) > 0 && (
                        <button type="button" onClick={() => limpiarProveedor(p.nombre)} className="text-[10px] text-rose-400 hover:underline font-bold">Vaciar</button>
                      )}
                      {textosPegado[p.key].trim() && (
                        <button type="button" onClick={() => procesarListasPegadas(p.key)} className="bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white px-2 py-0.5 rounded text-[10px] font-bold transition">Solo {p.nombre}</button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows="4"
                    placeholder={p.ph}
                    value={textosPegado[p.key]}
                    onChange={e => setTextosPegado({ ...textosPegado, [p.key]: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white font-mono text-[11px] focus:outline-none focus:border-purple-500 resize-y"
                  ></textarea>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {hayCambiosSinGuardar && <BotonGuardarNube texto="Guardar solo márgenes" />}
              <button type="button" onClick={() => procesarListasPegadas(null)} className="w-full sm:w-auto bg-purple-600 hover:bg-purple-500 text-white font-black px-5 py-2.5 rounded-xl text-xs transition shadow-md">
                <i className="fa-solid fa-wand-magic-sparkles mr-1.5"></i>Procesar Listas Pegadas y Guardar en la Nube
              </button>
            </div>
          </div>
        )}

        {/* PANEL 2: LISTA PRECARGADA Y EDITABLE DE SELLADOS */}
        {panelAbierto === 'sellados' && (
          <div className="bg-slate-950 border border-indigo-500/40 rounded-xl p-3.5 space-y-3 fade-in">
            <div className="flex justify-between items-center gap-2 flex-wrap border-b border-slate-800 pb-2">
              <div>
                <h4 className="text-xs font-black text-indigo-300 uppercase"><i className="fa-solid fa-box-open mr-1.5"></i>Lista de Equipos Sellados (Precargada en la Nube)</h4>
                <p className="text-[11px] text-slate-400">Editá todos los precios que quieras de corrido y al final tocá "Guardar Sellados".</p>
              </div>
              <BotonGuardarNube texto="Guardar Sellados" />
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {sellados.map(s => (
                <div key={s.id} className={`bg-slate-900 border rounded-xl p-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs ${s.activo === false ? 'border-slate-800 opacity-45' : 'border-indigo-500/30'}`}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={s.activo !== false}
                      onChange={e => setSelladosLocal(prev => prev.map(x => x.id === s.id ? { ...x, activo: e.target.checked } : x))}
                      className="accent-indigo-500 shrink-0"
                    />
                    <span className="font-black text-white truncate">{s.modelo}</span>
                    <span className="text-[10px] font-mono bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded text-slate-300 shrink-0">{formatearAlmacenamiento(s.almacenamiento)}</span>
                    <span className="text-[10px] text-slate-400 truncate hidden sm:inline">{s.color}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-emerald-400 font-mono text-[10px] font-bold">U$D</span>
                    <input
                      type="number"
                      value={s.precioUSD}
                      onChange={e => setSelladosLocal(prev => prev.map(x => x.id === s.id ? { ...x, precioUSD: e.target.value } : x))}
                      className="w-20 bg-slate-950 border border-indigo-500/40 rounded-lg px-2 py-1 text-emerald-400 font-mono font-black text-xs text-center"
                    />
                    <button type="button" onClick={() => persistir({ sellados: sellados.filter(x => x.id !== s.id) }, 'Eliminó Sellado', `Eliminó ${s.modelo} de sellados.`)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-[10px]"><i className="fa-solid fa-trash"></i></button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-800">
              <input type="text" placeholder="Ej: iPhone 17 Pro" value={nuevoSellado.modelo} onChange={e => setNuevoSellado({ ...nuevoSellado, modelo: e.target.value })} className="col-span-2 sm:col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs" />
              <select value={nuevoSellado.almacenamiento} onChange={e => setNuevoSellado({ ...nuevoSellado, almacenamiento: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs font-bold">
                {['128GB', '256GB', '512GB', '1TB'].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="text" placeholder="Color" value={nuevoSellado.color} onChange={e => setNuevoSellado({ ...nuevoSellado, color: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs" />
              <input type="number" placeholder="USD" value={nuevoSellado.precioUSD} onChange={e => setNuevoSellado({ ...nuevoSellado, precioUSD: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-emerald-500/40 rounded-lg px-2 py-1.5 text-emerald-400 font-mono text-xs" />
              <button type="button" onClick={() => {
                if (!nuevoSellado.modelo.trim() || !nuevoSellado.precioUSD) return alert('Completá modelo y precio USD.');
                const item = { id: `sel_${Date.now()}`, modelo: normalizarModelo(nuevoSellado.modelo), almacenamiento: nuevoSellado.almacenamiento, color: normalizarColor(nuevoSellado.color || 'Todos los colores'), precioUSD: parseFloat(nuevoSellado.precioUSD) || 0, activo: true, detalle: '' };
                persistir({ sellados: [item, ...sellados] }, 'Sumó Sellado', `Agregó ${item.modelo} ${item.almacenamiento} sellado.`);
                setNuevoSellado({ modelo: '', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: '' });
              }} className="col-span-1 sm:col-span-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-lg text-xs py-1.5">+ Sumar</button>
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase block">O pegá una lista de sellados nueva para reemplazar:</label>
              <div className="flex gap-2">
                <textarea rows="2" placeholder="Pegá tu lista de sellados..." value={textoPegadoSellados} onChange={e => setTextoPegadoSellados(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono text-[11px] resize-none"></textarea>
                <button type="button" onClick={() => {
                  const nuevos = parsearSellados(textoPegadoSellados);
                  if (nuevos.length === 0) return alert('No se detectaron sellados con precio.');
                  persistir({ sellados: nuevos }, 'Importó Sellados', `Reemplazó lista de sellados (${nuevos.length} modelos).`);
                  setTextoPegadoSellados('');
                  alert(`✅ Se cargaron ${nuevos.length} sellados.`);
                }} className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-3 rounded-lg text-xs shrink-0">Importar</button>
              </div>
            </div>
          </div>
        )}

        {/* PANEL 3: TABLA DE PRECIOS BASE 100% + ESCALERA DE BATERÍA */}
        {panelAbierto === 'precios100' && (
          <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 space-y-3 fade-in">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2">
              <div>
                <h4 className="text-xs font-black text-emerald-400 uppercase"><i className="fa-solid fa-battery-full mr-1.5"></i>Precios Base al 100% y Resta Automática por Batería</h4>
                <p className="text-[11px] text-slate-400">Cargá todos los precios de corrido y al final tocá "Guardar Precios". (≤ 87% pasa a 100% solo hasta línea 15; 16+ mantiene su batería real).</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 cursor-pointer shrink-0">
                  <input type="checkbox" checked={!!cfg.externosUsanBase100} onChange={e => actualizarCfgLocal('externosUsanBase100', e.target.checked)} className="accent-emerald-500" />
                  <span>Aplicar a externos</span>
                </label>
                <BotonGuardarNube texto="Guardar Precios" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-slate-900 p-2.5 rounded-xl border border-slate-800 text-xs">
              <div>
                <label className="text-[9px] font-bold text-emerald-400 uppercase block mb-1">Restar 95% - 99% (-USD)</label>
                <input type="number" value={cfg.descBat95_99} onChange={e => actualizarCfgLocal('descBat95_99', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-amber-400 uppercase block mb-1">Restar 90% - 94% (-USD)</label>
                <input type="number" value={cfg.descBat90_94} onChange={e => actualizarCfgLocal('descBat90_94', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-rose-400 uppercase block mb-1">Restar ≤ 89% (-USD)</label>
                <input type="number" value={cfg.descBat88_89} onChange={e => actualizarCfgLocal('descBat88_89', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center" />
              </div>
            </div>

            {modelosDetectadosBase100.length === 0 ? (
              <p className="text-center text-slate-500 py-4 text-xs">Pegá tus listas primero para ver los modelos detectados y cargar sus precios al 100%.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                {modelosDetectadosBase100.map(m => {
                  const valActual = cfg.preciosBase100?.[m.claveMC] ?? '';
                  return (
                    <div key={m.claveMC} className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex justify-between items-center gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-white truncate">{m.modelo} {m.almacenamiento}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          Costo mín: U$D {m.minCostoUSD < 99999 ? m.minCostoUSD : '-'} • {m.cantPropio}P / {m.cantExterno}E
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-emerald-400 font-mono font-bold">$</span>
                        <input
                          type="number"
                          placeholder="Auto"
                          value={valActual}
                          onChange={e => actualizarBase100Local(m.claveMC, e.target.value)}
                          className="w-20 bg-slate-950 border border-emerald-500/40 rounded-lg px-2 py-1 text-emerald-400 font-mono font-black text-xs text-center focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PANEL 4: CARGA INDIVIDUAL DE 1 EQUIPO */}
        {panelAbierto === 'uno' && (
          <form onSubmit={cargarEquipoIndividual} className="bg-slate-950 border border-cyan-500/40 rounded-xl p-3.5 space-y-2.5 fade-in text-xs">
            <div className="flex justify-between items-center">
              <span className="font-black text-cyan-400 uppercase text-[11px]"><i className="fa-solid fa-plus-circle mr-1.5"></i>Cargar 1 Equipo Puntual</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setFormUno({ ...formUno, esSellado: false })} className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] ${!formUno.esSellado ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>Usado</button>
                <button type="button" onClick={() => setFormUno({ ...formUno, esSellado: true })} className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] ${formUno.esSellado ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-900 text-slate-400 border-slate-800'}`}>Sellado</button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
              {!formUno.esSellado && (
                <select value={formUno.proveedor} onChange={e => setFormUno({ ...formUno, proveedor: e.target.value })} className="col-span-2 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
                  <option value="iConnecture">iConnecture</option>
                  <option value="Nico">Nico</option>
                  <option value="Román">Román</option>
                  <option value="Genaro">Genaro</option>
                </select>
              )}
              <input type="text" required placeholder="Modelo (Ej: iPhone 15 Pro)" value={formUno.modelo} onChange={e => setFormUno({ ...formUno, modelo: e.target.value })} className={`col-span-2 ${formUno.esSellado ? 'sm:col-span-4' : 'sm:col-span-3'} bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white`} />
              <select value={formUno.almacenamiento} onChange={e => setFormUno({ ...formUno, almacenamiento: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
                {['64GB', '128GB', '256GB', '512GB', '1TB'].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="text" placeholder="Color" value={formUno.color} onChange={e => setFormUno({ ...formUno, color: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
              {!formUno.esSellado && (
                <input type="number" min="50" max="100" placeholder="Bat %" value={formUno.bateriaReal} onChange={e => setFormUno({ ...formUno, bateriaReal: e.target.value })} className="col-span-1 sm:col-span-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono text-center" />
              )}
              <input type="number" step="any" placeholder={formUno.esSellado ? 'Precio USD *' : 'Costo USD'} value={formUno.costoUSD} onChange={e => setFormUno({ ...formUno, costoUSD: e.target.value })} className="col-span-1 sm:col-span-2 bg-slate-900 border border-amber-500/40 rounded-lg px-2 py-1.5 text-amber-300 font-mono" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              {!formUno.esSellado && (
                <input type="number" step="any" placeholder="Precio final manual USD (Opc.)" value={formUno.precioManualUSD} onChange={e => setFormUno({ ...formUno, precioManualUSD: e.target.value })} className="sm:col-span-3 bg-slate-900 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-emerald-300 font-mono" />
              )}
              <input type="text" placeholder="Detalle / Nota (Ej: Caja original, marca leve en marco...)" value={formUno.detalle} onChange={e => setFormUno({ ...formUno, detalle: e.target.value })} className={`${formUno.esSellado ? 'sm:col-span-9' : 'sm:col-span-4'} bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white`} />
              {!formUno.esSellado && (
                <input type="number" step="any" placeholder="Desc. detalle (-USD)" value={formUno.descuentoDetalleUSD} onChange={e => setFormUno({ ...formUno, descuentoDetalleUSD: e.target.value })} className="sm:col-span-2 bg-slate-900 border border-rose-500/40 rounded-lg px-2 py-1.5 text-rose-300 font-mono" />
              )}
              <button type="submit" className="sm:col-span-3 bg-cyan-600 hover:bg-cyan-500 text-white font-black py-1.5 rounded-lg">Agregar al Catálogo</button>
            </div>
          </form>
        )}

        {/* FILTROS INTELIGENTES Y COMBINABLES */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex gap-1 flex-wrap w-full sm:w-auto">
              {[
                { id: 'inteligente', lbl: '🧠 Inteligente (Propio + Variedad + Mejor $)' },
                { id: 'propio', lbl: '💜 Solo iConnecture' },
                { id: 'todos', lbl: '🌐 Todo Mezclado' }
              ].map(est => (
                <button key={est.id} type="button" onClick={() => setEstrategia(est.id)} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-black transition ${estrategia === est.id ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                  {est.lbl}
                </button>
              ))}
            </div>

            <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex gap-1 w-full sm:w-auto">
              {[
                { id: 'todos', lbl: 'Todos' },
                { id: 'usados', lbl: 'Usados' },
                { id: 'sellados', lbl: 'Sellados' }
              ].map(c => (
                <button key={c.id} type="button" onClick={() => setFiltroCond(c.id)} className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${filtroCond === c.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                  {c.lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 text-xs">
            <div className="col-span-2 sm:col-span-6 relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-500 text-[11px]"></i>
              <input type="text" placeholder="Ej: 14 pro, 15 pro  •  15 base y 14 pro  •  16 pm 256..." value={busqueda} onChange={e => setBusqueda(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-7 py-1.5 text-white text-xs focus:outline-none focus:border-purple-500" />
              {busqueda && (
                <button type="button" onClick={() => setBusqueda('')} className="absolute right-2 top-1.5 text-slate-400 hover:text-white text-xs px-1" title="Limpiar búsqueda"><i className="fa-solid fa-xmark"></i></button>
              )}
            </div>
            <select value={filtroProv} onChange={e => setFiltroProv(e.target.value)} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
              <option value="todos">Prov: Todos</option>
              <option value="iConnecture">iConnecture</option>
              <option value="Nico">Nico</option>
              <option value="Román">Román</option>
              <option value="Genaro">Genaro</option>
              <option value="Sellados">Sellados</option>
            </select>
            <select value={filtroCap} onChange={e => setFiltroCap(e.target.value)} className="col-span-1 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
              <option value="todas">Cap: Todas</option>
              {['64GB', '128GB', '256GB', '512GB', '1TB'].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filtroBat} onChange={e => setFiltroBat(e.target.value)} className="col-span-2 sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold">
              <option value="todas">Bat: Todas</option>
              <option value="100">Solo 100%</option>
              <option value="95">95% o más</option>
              <option value="90">90% o más</option>
              <option value="reemplazo">Ajustadas (≤87% hasta 15)</option>
              <option value="detalles">Con detalles/caja</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-slate-500 uppercase mr-1 w-12">Línea:</span>
              <button type="button" onClick={() => setFiltroLineas([])} className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${filtroLineas.length === 0 ? 'bg-purple-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}>Todas</button>
              {lineasDisponibles.map(l => {
                const act = filtroLineas.includes(l);
                return (
                  <button key={l} type="button" onClick={() => toggleChip(setFiltroLineas, l)} className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${act ? 'bg-purple-600 text-white shadow' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                    {l}
                  </button>
                );
              })}
              {(filtroProv !== 'todos' || filtroLineas.length > 0 || filtroVariantes.length > 0 || filtroCap !== 'todas' || filtroBat !== 'todas' || busqueda) && (
                <button type="button" onClick={() => { setFiltroProv('todos'); setFiltroLineas([]); setFiltroVariantes([]); setFiltroCap('todas'); setFiltroBat('todas'); setBusqueda(''); setExcluidosIds({}); }} className="ml-auto text-[10px] text-rose-400 hover:underline font-bold">Limpiar filtros</button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-slate-500 uppercase mr-1 w-12">Modelo:</span>
              <button type="button" onClick={() => setFiltroVariantes([])} className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${filtroVariantes.length === 0 ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}>Todos</button>
              {[
                { id: 'Base', lbl: 'Base' },
                { id: 'Plus', lbl: 'Plus' },
                { id: 'Pro', lbl: 'Pro' },
                { id: 'Pro Max', lbl: 'Pro Max' },
                { id: 'Air', lbl: 'Air' },
                { id: 'Mini', lbl: 'Mini' },
                { id: 'e', lbl: '16e' }
              ].map(v => {
                const act = filtroVariantes.includes(v.id);
                return (
                  <button key={v.id} type="button" onClick={() => toggleChip(setFiltroVariantes, v.id)} className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${act ? 'bg-cyan-600 text-white shadow' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}`}>
                    {v.lbl}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* TABLERO INTERNO DE EQUIPOS (SOLO LO VES VOS) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h4 className="text-xs font-black text-white uppercase tracking-wider">
            <i className="fa-solid fa-eye text-cyan-400 mr-1.5"></i>Vista Interna ({itemsParaCliente.length} de {catalogoVisible.length} incluidos → {gruposCliente.length} renglones al cliente)
          </h4>
          {Object.keys(excluidosIds).length > 0 && (
            <button type="button" onClick={() => setExcluidosIds({})} className="text-[10px] text-cyan-400 hover:underline font-bold">Incluir todos</button>
          )}
        </div>

        {catalogoVisible.length === 0 ? (
          <p className="text-center text-slate-500 py-6 text-xs font-bold border-2 border-dashed border-slate-800 rounded-xl">
            No hay equipos que coincidan con este filtro. Tocá "📥 Pegar Listas" arriba para cargar las listas del día.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {catalogoVisible.map(item => {
              const incluido = !excluidosIds[item.id];
              const pFinal = calcularPrecioOferta(item.precioFinalUSD);
              const badgeProv = PROVEEDORES_ESTILO[item.proveedor] || 'bg-slate-800 text-slate-300 border-slate-700';

              return (
                <div key={item.id} className={`bg-slate-950 border rounded-xl p-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs transition ${!incluido ? 'opacity-40 border-slate-900' : item.proveedor === 'iConnecture' ? 'border-purple-500/35' : 'border-slate-800 hover:border-slate-700'}`}>
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={incluido}
                      onChange={() => setExcluidosIds(prev => ({ ...prev, [item.id]: incluido }))}
                      className="accent-purple-500 mt-1 shrink-0"
                      title="Incluir o excluir del mensaje al cliente"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase border ${badgeProv}`}>{item.proveedor}</span>
                        <span className="font-black text-white">{item.modelo}</span>
                        <span className="bg-slate-900 border border-slate-700 text-slate-300 px-1.5 py-0.2 rounded text-[10px] font-mono">{formatearAlmacenamiento(item.almacenamiento)}</span>
                        <span className="text-slate-300">{item.color}</span>
                        {item.esSellado ? (
                          <span className="bg-indigo-950 text-indigo-300 border border-indigo-500/40 px-1.5 py-0.2 rounded text-[10px] font-bold">📦 Sellado</span>
                        ) : (
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border ${item.fueAjustadaBat ? 'bg-amber-950 text-amber-300 border-amber-500/50' : 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'}`} title={item.fueAjustadaBat ? `Batería real: ${item.bateriaReal}% (al cliente se muestra 100%)` : ''}>
                            🔋 {item.batMostrada}%{item.fueAjustadaBat ? ` (real ${item.bateriaReal}%)` : ''}
                          </span>
                        )}
                        {item.estadoProveedor === 'Ingresando' && (
                          <span className="bg-amber-950/80 border border-amber-500/50 text-amber-300 px-1.5 py-0.2 rounded text-[9px] font-bold">⏳ Ingresando</span>
                        )}
                        {item.motivoIngreso === 'mejor_precio' && (
                          <span className="bg-emerald-950 border border-emerald-500/50 text-emerald-300 px-1.5 py-0.2 rounded text-[9px] font-black">💰 -U$D {item.ahorroVsPropioUSD} vs propio</span>
                        )}
                        {item.motivoIngreso === 'faltante' && (
                          <span className="bg-cyan-950 border border-cyan-500/40 text-cyan-300 px-1.5 py-0.2 rounded text-[9px] font-bold">Cubre faltante</span>
                        )}
                        {item.motivoIngreso === 'color_nuevo' && (
                          <span className="bg-pink-950/70 border border-pink-500/40 text-pink-300 px-1.5 py-0.2 rounded text-[9px] font-bold">🎨 Suma color</span>
                        )}
                        {item.motivoIngreso === 'mejor_bateria' && (
                          <span className="bg-teal-950/70 border border-teal-500/40 text-teal-300 px-1.5 py-0.2 rounded text-[9px] font-bold">🔋 Mejor bat.</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5 flex-wrap">
                        {item.costoUSD > 0 && <span>Costo: U$D {item.costoUSD}</span>}
                        {item.margenNetoUSD !== null && (
                          <span className={item.margenNetoUSD >= 40 ? 'text-emerald-400' : 'text-amber-400'}>• Margen: +U$D {item.margenNetoUSD}</span>
                        )}
                        {item.detalle && <span className="text-amber-300 font-sans">• 📝 {item.detalle}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto border-t sm:border-t-0 border-slate-800/60 pt-2 sm:pt-0 shrink-0">
                    <div className="text-left sm:text-right">
                      {modoOferta && pFinal < item.precioFinalUSD ? (
                        <span className="font-mono font-black text-amber-400 text-sm">
                          <span className="line-through text-slate-500 text-xs mr-1">${item.precioFinalUSD}</span>${pFinal} USD
                        </span>
                      ) : (
                        <span className="font-mono font-black text-emerald-400 text-sm">U$D {item.precioFinalUSD}</span>
                      )}
                    </div>

                    <div className="flex gap-1">
                      <button type="button" onClick={() => marcarVendido(item)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-2 py-1 rounded-lg text-[10px] transition" title="Dar de baja y pasar a Ventas de Equipos">
                        ✅ Vendí
                      </button>
                      {!(item.esSellado && item.proveedor === 'Sellados') && (
                        <button type="button" onClick={() => setEditandoItem({ ...item, precioManualUSD: item.precioManualUSD ?? '', descuentoDetalleUSD: item.descuentoDetalleUSD || '' })} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white w-7 h-7 rounded-lg text-[10px]" title="Editar precio, batería o detalle">
                          <i className="fa-solid fa-pen"></i>
                        </button>
                      )}
                      <button type="button" onClick={() => eliminarEquipo(item)} className="bg-rose-950 hover:bg-rose-900 text-rose-400 w-7 h-7 rounded-lg text-[10px]" title="Quitar del catálogo">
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

      {/* SALIDA LIMPIA PARA EL CLIENTE + MODO OFERTA + PUENTES A CUOTAS Y CANJE */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <i className="fa-brands fa-whatsapp text-emerald-400 text-sm"></i>
              <i className="fa-brands fa-instagram text-pink-400 text-sm"></i>
              <span>Lista Limpia Cliente</span>
            </h4>
            {textoClienteCompleto && (
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border ${textoClienteCompleto.length <= 990 ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-pink-950/60 border-pink-500/50 text-pink-300'}`}>
                {textoClienteCompleto.length}/1000 car. IG {textoClienteCompleto.length <= 990 ? '✅' : `• ${partesIG.length} partes`}
              </span>
            )}
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
              <input type="checkbox" checked={agruparIguales} onChange={e => setAgruparIguales(e.target.checked)} className="accent-purple-500" />
              Agrupar iguales
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
              <input type="checkbox" checked={incluirPesos} onChange={e => setIncluirPesos(e.target.checked)} className="accent-emerald-500" />
              Sumar ARS
            </label>
            <button type="button" onClick={() => setModoOferta(!modoOferta)} className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${modoOferta ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-950 text-amber-300 border-amber-500/40 hover:bg-slate-800'}`}>
              🔥 {modoOferta ? 'Modo Oferta ACTIVO' : 'Sacar Ofertas'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
            <button type="button" onClick={enviarACuotas} disabled={gruposCliente.length === 0} className="disabled:opacity-40 bg-indigo-950 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/50 font-black px-3 py-2 rounded-xl text-xs transition">
              💳 A Cuotas
            </button>
            <button type="button" onClick={enviarAPlanCanje} disabled={gruposCliente.length === 0} className="disabled:opacity-40 bg-purple-950 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/50 font-black px-3 py-2 rounded-xl text-xs transition">
              🔄 A Canje
            </button>
            <button type="button" onClick={() => copiarTexto(textoClienteCompleto, 'todo')} disabled={!textoClienteCompleto} className="flex-1 sm:flex-initial disabled:opacity-40 bg-emerald-600 hover:bg-emerald-500 text-white font-black px-4 py-2 rounded-xl text-xs transition shadow-md">
              <i className={`fa-solid ${copiadoEstado === 'todo' ? 'fa-check' : 'fa-copy'} mr-1.5`}></i>
              {copiadoEstado === 'todo' ? '¡Copiada!' : 'Copiar Todo (WA)'}
            </button>
          </div>
        </div>

        {modoOferta && (
          <div className="bg-amber-950/30 border border-amber-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs fade-in">
            <span className="font-black text-amber-300"><i className="fa-solid fa-fire mr-1.5"></i>Descuento de Oferta aplicado a los {itemsParaCliente.length} equipos visibles:</span>
            <div className="flex items-center gap-2">
              <input type="number" min="0" value={ofertaValor} onChange={e => setOfertaValor(e.target.value)} className="w-20 bg-slate-950 border border-amber-500 rounded-lg px-2 py-1 text-amber-300 font-mono font-black text-center" />
              <select value={ofertaTipo} onChange={e => setOfertaTipo(e.target.value)} className="bg-slate-950 border border-amber-500 rounded-lg px-2 py-1 text-white font-bold">
                <option value="usd">USD menos (-$)</option>
                <option value="porc">% menos (-%)</option>
              </select>
            </div>
          </div>
        )}

        {partesIG.length > 1 && (
          <div className="bg-purple-950/30 border border-purple-500/40 rounded-xl p-3 space-y-2 fade-in">
            <span className="text-[10px] font-black text-purple-300 uppercase tracking-wider block">
              <i className="fa-brands fa-instagram text-pink-400 mr-1.5"></i>Dividido automáticamente en {partesIG.length} partes equilibradas para Instagram:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {partesIG.map(parte => (
                <button key={parte.indice} type="button" onClick={() => copiarTexto(parte.texto, `ig_${parte.indice}`)} className={`py-2 px-3 rounded-xl text-xs font-black border transition ${copiadoEstado === `ig_${parte.indice}` ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-950 hover:bg-purple-600 text-purple-200 hover:text-white border-purple-500/50'}`}>
                  {copiadoEstado === `ig_${parte.indice}` ? `¡Copiada Parte ${parte.indice + 1}!` : `Parte ${parte.indice + 1}/${partesIG.length} (${parte.chars} car.)`}
                </button>
              ))}
            </div>
          </div>
        )}

        <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-200 font-sans whitespace-pre-wrap leading-relaxed min-h-[100px] max-h-96 overflow-y-auto select-text">
          {textoClienteCompleto || 'Pegá tus listas o activá equipos arriba para ver tu lista lista para mandar.'}
        </pre>
      </div>

      {/* MODAL EDICIÓN PUNTUAL DE EQUIPO */}
      {editandoItem && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
          <form onSubmit={guardarEdicionItem} className="bg-slate-900 border border-purple-500/50 rounded-2xl p-5 max-w-sm w-full space-y-3 shadow-2xl text-xs">
            <h3 className="font-black text-white text-base border-b border-slate-800 pb-2">
              <i className="fa-solid fa-pen text-purple-400 mr-2"></i>Editar Equipo ({editandoItem.proveedor})
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-400 font-bold mb-1 block">Modelo</label>
                <input type="text" required value={editandoItem.modelo} onChange={e => setEditandoItem({ ...editandoItem, modelo: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-slate-400 font-bold mb-1 block">Capacidad</label>
                <select value={editandoItem.almacenamiento} onChange={e => setEditandoItem({ ...editandoItem, almacenamiento: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white font-bold">
                  {['64GB', '128GB', '256GB', '512GB', '1TB'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-400 font-bold mb-1 block">Color</label>
                <input type="text" value={editandoItem.color} onChange={e => setEditandoItem({ ...editandoItem, color: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-slate-400 font-bold mb-1 block">Batería real (%)</label>
                <input type="number" min="50" max="100" value={editandoItem.bateriaReal} onChange={e => setEditandoItem({ ...editandoItem, bateriaReal: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-amber-400 font-bold mb-1 block">Costo (USD)</label>
                <input type="number" step="any" value={editandoItem.costoUSD} onChange={e => setEditandoItem({ ...editandoItem, costoUSD: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-mono" />
              </div>
              <div>
                <label className="text-emerald-400 font-bold mb-1 block">Precio Manual (Vacío=Auto)</label>
                <input type="number" step="any" placeholder="Automático" value={editandoItem.precioManualUSD} onChange={e => setEditandoItem({ ...editandoItem, precioManualUSD: e.target.value })} className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl px-3 py-2 text-emerald-300 font-mono" />
              </div>
            </div>
            <div>
              <label className="text-slate-400 font-bold mb-1 block">Detalle / Nota para el cliente</label>
              <input type="text" placeholder="Ej: Caja original / Marca leve en marco" value={editandoItem.detalle || ''} onChange={e => setEditandoItem({ ...editandoItem, detalle: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <div>
              <label className="text-rose-400 font-bold mb-1 block">Descuento por detalle (-USD)</label>
              <input type="number" step="any" placeholder="0" value={editandoItem.descuentoDetalleUSD} onChange={e => setEditandoItem({ ...editandoItem, descuentoDetalleUSD: e.target.value })} className="w-full bg-slate-950 border border-rose-500/40 rounded-xl px-3 py-2 text-rose-300 font-mono" />
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="flex-1 bg-purple-600 hover:bg-purple-500 text-white font-bold py-2.5 rounded-xl">Guardar</button>
              <button type="button" onClick={() => setEditandoItem(null)} className="bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl">Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
