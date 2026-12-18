export const SELLADOS_DEFAULT = [
  { id: 'sel_18pm_256', modelo: 'iPhone 18 Pro Max', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: 1590, activo: true, detalle: '' },
  { id: 'sel_18p_256', modelo: 'iPhone 18 Pro', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: 1415, activo: true, detalle: '' },
  { id: 'sel_17pm_256', modelo: 'iPhone 17 Pro Max', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: 1390, activo: true, detalle: '' },
  { id: 'sel_17_256', modelo: 'iPhone 17', almacenamiento: '256GB', color: 'Todos los colores', precioUSD: 1050, activo: true, detalle: '' },
  { id: 'sel_16_128', modelo: 'iPhone 16', almacenamiento: '128GB', color: 'Todos los colores', precioUSD: 915, activo: true, detalle: '' },
  { id: 'sel_15_128', modelo: 'iPhone 15', almacenamiento: '128GB', color: 'Todos los colores', precioUSD: 815, activo: true, detalle: '' }
];

export const CONFIG_ARMADOR_DEFAULT = {
  margenIconnecture: 100,
  margenNico: 50,
  margenRoman: 50,
  margenGenaro: 50,
  externosUsanBase100: false,
  difMinimaMejorPrecio: 20,
  extraBat87: 0,
  descBat95_99: 10,
  descBat90_94: 20,
  descBat88_89: 30,
  preciosBase100: {}
};

export const capitalizar = (txt) => {
  const limpio = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  return limpio
    .split(' ')
    .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
};

const MAPA_COLORES = {
  black: 'Negro',
  'black titanium': 'Negro',
  'titanium black': 'Negro',
  'titanio negro': 'Negro',
  'space black': 'Negro',
  'jet black': 'Negro',
  'negro espacial': 'Negro',
  'negro azabache': 'Negro',
  midnight: 'Negro',
  medianoche: 'Negro',
  negro: 'Negro',
  negor: 'Negro',
  white: 'Blanco',
  'white titanium': 'Blanco',
  'titanium white': 'Blanco',
  'titanio blanco': 'Blanco',
  'cloud white': 'Blanco',
  starlight: 'Blanco',
  'blanco estelar': 'Blanco',
  blanco: 'Blanco',
  blnaco: 'Blanco',
  blaco: 'Blanco',
  natural: 'Natural',
  'natural titanium': 'Natural',
  'titanium natural': 'Natural',
  'titanio natural': 'Natural',
  natual: 'Natural',
  desert: 'Desierto',
  'desert titanium': 'Desierto',
  'titanium desert': 'Desierto',
  'titanio desierto': 'Desierto',
  desierto: 'Desierto',
  blue: 'Azul',
  'blue titanium': 'Azul',
  'titanium blue': 'Azul',
  'titanio azul': 'Azul',
  azul: 'Azul',
  ultramarine: 'Ultramar',
  ultramar: 'Ultramar',
  'mist blue': 'Celeste',
  'sky blue': 'Celeste',
  'light blue': 'Celeste',
  'azul claro': 'Celeste',
  celeste: 'Celeste',
  'sierra blue': 'Azul Sierra',
  'azul sierra': 'Azul Sierra',
  'pacific blue': 'Azul Pacífico',
  'azul pacifico': 'Azul Pacífico',
  'azul pacífico': 'Azul Pacífico',
  'deep blue': 'Azul Oscuro',
  'azul oscuro': 'Azul Oscuro',
  'azul profundo': 'Azul Oscuro',
  pink: 'Rosa',
  rosa: 'Rosa',
  rosado: 'Rosa',
  'rose gold': 'Oro Rosa',
  'oro rosa': 'Oro Rosa',
  gold: 'Dorado',
  'light gold': 'Dorado',
  dorado: 'Dorado',
  oro: 'Dorado',
  graphite: 'Grafito',
  grafito: 'Grafito',
  silver: 'Plateado',
  plata: 'Plateado',
  plateado: 'Plateado',
  green: 'Verde',
  verde: 'Verde',
  sage: 'Verde',
  salvia: 'Verde',
  mint: 'Verde',
  'alpine green': 'Verde Alpino',
  'verde alpino': 'Verde Alpino',
  teal: 'Verde Azulado',
  'verde azulado': 'Verde Azulado',
  turquesa: 'Verde Azulado',
  purple: 'Violeta',
  'deep purple': 'Violeta',
  'dark purple': 'Violeta',
  violeta: 'Violeta',
  'violeta profundo': 'Violeta',
  'violeta oscuro': 'Violeta',
  morado: 'Violeta',
  purpura: 'Violeta',
  'púrpura': 'Violeta',
  lila: 'Lila',
  lilac: 'Lila',
  lavender: 'Lila',
  lavanda: 'Lila',
  red: 'Rojo',
  rojo: 'Rojo',
  'product red': 'Rojo',
  '(product)red': 'Rojo',
  yellow: 'Amarillo',
  amarillo: 'Amarillo',
  orange: 'Naranja',
  'cosmic orange': 'Naranja',
  'naranja cosmico': 'Naranja',
  'naranja cósmico': 'Naranja',
  naranja: 'Naranja',
  coral: 'Coral',
  gray: 'Gris',
  grey: 'Gris',
  gris: 'Gris',
  'space gray': 'Gris',
  'space grey': 'Gris',
  'gris espacial': 'Gris',
  'todos los colores': 'Todos los colores',
  'all colors': 'Todos los colores'
};

export const normalizarColor = (raw) => {
  const limpio = String(raw || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpio) return 'Consultar';
  const clave = limpio.toLowerCase();
  if (MAPA_COLORES[clave]) return MAPA_COLORES[clave];
  const sinTitanium = clave.replace(/\btitanium\b|\btitanio\b/g, '').replace(/\s+/g, ' ').trim();
  if (sinTitanium && MAPA_COLORES[sinTitanium]) return MAPA_COLORES[sinTitanium];
  return capitalizar(limpio);
};

export const normalizarAlmacenamiento = (raw) => {
  const m = String(raw || '').match(/(\d+)\s*(GB|TB)/i);
  if (!m) return '128GB';
  return `${m[1]}${m[2].toUpperCase()}`;
};

export const formatearAlmacenamiento = (cap) => {
  const m = String(cap || '').match(/(\d+)\s*(GB|TB)/i);
  return m ? `${m[1]} ${m[2].toUpperCase()}` : (cap || '');
};

export const normalizarModelo = (raw) => {
  let s = String(raw || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\bbase\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s) return '';
  const low = s.toLowerCase();

  const mNum = low.match(/(?:iphone\s*)?\b(1[1-9]|[6-9]|x[sr]?|se(?:\s*\d)?)\b(.*)$/i);
  if (mNum) {
    const num = mNum[1].toUpperCase();
    const resto = (mNum[2] || '').toLowerCase();
    let sufijo = '';
    if (resto.includes('pro max') || resto.includes('promax')) sufijo = ' Pro Max';
    else if (resto.includes('pro')) sufijo = ' Pro';
    else if (resto.includes('plus')) sufijo = ' Plus';
    else if (resto.includes('mini')) sufijo = ' Mini';
    else if (resto.includes('air')) sufijo = ' Air';
    else if (resto.includes('e') && /\b16\s*e\b/.test(low)) sufijo = 'e';
    return `iPhone ${num}${sufijo}`;
  }

  return capitalizar(s);
};

export const extraerMetaModelo = (modelo) => {
  const low = String(modelo || '').toLowerCase();
  const mGen = low.match(/\b(1[1-9]|[6-9])\b/);
  let linea = 'Otro';
  let genNum = 0;

  if (mGen) {
    linea = mGen[1];
    genNum = parseInt(mGen[1], 10);
  } else if (low.includes('xs') || low.includes('xr')) {
    linea = 'X';
    genNum = 10.5;
  } else if (/\bx\b/.test(low)) {
    linea = 'X';
    genNum = 10;
  } else if (low.includes('se')) {
    linea = 'SE';
    genNum = 9;
  }

  let variante = 'Base';
  let pesoVar = 1;
  if (low.includes('pro max') || low.includes('promax')) { variante = 'Pro Max'; pesoVar = 5; }
  else if (low.includes('pro')) { variante = 'Pro'; pesoVar = 4; }
  else if (low.includes('plus')) { variante = 'Plus'; pesoVar = 3; }
  else if (low.includes('air')) { variante = 'Air'; pesoVar = 2; }
  else if (low.includes('mini')) { variante = 'Mini'; pesoVar = 0; }

  return { linea, genNum, variante, pesoVar };
};

export const claveModeloCap = (modelo, almacenamiento) =>
  `${normalizarModelo(modelo).toLowerCase()}|${normalizarAlmacenamiento(almacenamiento).toLowerCase()}`;

export const parsearNumero = (str) => {
  let limpio = String(str || '').trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) limpio = limpio.replace(/\./g, '');
  else if (limpio.includes('.') && limpio.includes(',')) {
    limpio = limpio.lastIndexOf(',') > limpio.lastIndexOf('.')
      ? limpio.replace(/\./g, '').replace(',', '.')
      : limpio.replace(/,/g, '');
  } else if (limpio.includes(',')) {
    limpio = /^\d{1,3}(,\d{3})+$/.test(limpio) ? limpio.replace(/,/g, '') : limpio.replace(',', '.');
  }
  return parseFloat(limpio) || 0;
};

const crearItem = ({ proveedor, modelo, almacenamiento, color, bateriaReal, esSellado, costoUSD, detalle = '', grado = '', estadoProveedor = '' }, idx) => {
  const modNorm = normalizarModelo(modelo);
  const capNorm = normalizarAlmacenamiento(almacenamiento);
  const batNum = esSellado ? 100 : (parseInt(bateriaReal, 10) || 100);
  return {
    id: `${proveedor.toLowerCase().slice(0, 3)}_${Date.now()}_${idx}_${Math.floor(Math.random() * 1000)}`,
    proveedor,
    modelo: modNorm,
    almacenamiento: capNorm,
    color: normalizarColor(color),
    bateriaReal: batNum,
    esSellado: !!esSellado,
    costoUSD: Math.round((parseFloat(costoUSD) || 0) * 100) / 100,
    detalle: String(detalle || '').trim(),
    descuentoDetalleUSD: 0,
    precioManualUSD: null,
    grado: String(grado || '').trim(),
    estadoProveedor: String(estadoProveedor || '').trim(),
    manual: false
  };
};

// 1. PARSER ICONNECTURE (Soporta encabezados de grupo "... · X equipos · por GB y batería" y avisos internos)
export const parsearIconnecture = (texto) => {
  if (!texto || !texto.trim()) return [];
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const bloques = [];
  let actual = null;

  const regexEncabezadoGrupo = /(?:[·•]\s*\d+\s*equipos?\b|por\s+gb\s+y\s+bater[ií]a)/i;
  const regexAvisoInterno = /^(?:volvi[oó]\s+del\s+t[eé]cnico|carg[aá]\s+el\s+precio)/i;
  const regexCabecera = /^(.+?)\s*(\d+\s*(?:GB|TB))\s*[·•]\s*(.+?)(?:IMEI.*)?$/i;

  lineas.forEach(linea => {
    if (regexEncabezadoGrupo.test(linea)) {
      if (actual) {
        bloques.push(actual);
        actual = null;
      }
      return;
    }

    const m = linea.match(regexCabecera);
    if (m) {
      if (actual) bloques.push(actual);
      actual = {
        modelo: m[1].trim(),
        almacenamiento: m[2].trim(),
        color: m[3].replace(/IMEI.*$/i, '').trim(),
        extra: []
      };
    } else if (actual) {
      actual.extra.push(linea);
    }
  });
  if (actual) bloques.push(actual);

  const items = [];
  bloques.forEach((b, idx) => {
    let esSellado = false;
    let bateriaReal = 100;
    let costoUSD = 0;
    let disponible = true;
    let detalle = '';
    let vioOcultar = false;

    for (const l of b.extra) {
      const low = l.toLowerCase();
      if (/^(vendido|reservado|no disponible|agotado|sin stock)$/i.test(low)) {
        disponible = false;
      } else if (/^sellado$/i.test(low)) {
        esSellado = true;
      } else if (/^(\d{2,3})\s*%$/.test(l)) {
        bateriaReal = parseInt(l.match(/^(\d{2,3})/)[1], 10);
      } else if (!costoUSD && /^USD\s*([\d.,]+)$/i.test(l)) {
        costoUSD = parsearNumero(l.match(/^USD\s*([\d.,]+)$/i)[1]);
      } else if (/^ocultar$/i.test(low)) {
        vioOcultar = true;
      } else if (
        vioOcultar &&
        !/^detalle\s*\(opcional\)$/i.test(low) &&
        !/^precio$/i.test(low) &&
        !regexAvisoInterno.test(l) &&
        !regexEncabezadoGrupo.test(l) &&
        l !== '—' &&
        l !== '-'
      ) {
        detalle = detalle ? `${detalle} • ${l}` : l;
      }
    }

    if (disponible && costoUSD > 0) {
      items.push(crearItem({
        proveedor: 'iConnecture',
        modelo: b.modelo,
        almacenamiento: b.almacenamiento,
        color: b.color,
        bateriaReal,
        esSellado,
        costoUSD,
        detalle
      }, idx));
    }
  });

  return items;
};

// 2. PARSER NICO (Soporta el nuevo formato vertical y mantiene compatibilidad con el anterior)
export const parsearNico = (texto) => {
  if (!texto || !texto.trim()) return [];
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];

  let modeloActual = '';
  let regActual = null;

  const cerrarRegistro = (idx) => {
    if (!regActual) return;
    if (regActual.disponible && regActual.costoUSD > 0 && regActual.modelo) {
      items.push(crearItem({
        proveedor: 'Nico',
        modelo: regActual.modelo,
        almacenamiento: regActual.almacenamiento,
        color: regActual.color || 'Consultar',
        bateriaReal: regActual.bateriaReal,
        esSellado: regActual.esSellado,
        costoUSD: regActual.costoUSD,
        grado: regActual.grado,
        estadoProveedor: regActual.estadoProveedor || ''
      }, idx));
    }
    regActual = null;
  };

  const regexNuevoHeader = /^iphone\s+(.+?)\s+(\d+\s*(?:GB|TB))$/i;
  const regexSpecViejo = /^(\d+\s*(?:GB|TB))\s*[·•]\s*([^·•]+?)\s*[·•]\s*(\d{2,3}\s*%|sellado)(?:\s*[·•]\s*(.*))?$/i;

  lineas.forEach((linea, idx) => {
    if (/^📷+$/.test(linea)) return;
    if (/^(comprar|reservar|pedir)$/i.test(linea)) return;
    if (/^\$\s*[\d.,]+$/.test(linea)) return;

    // Formato nuevo: "iPhone 14 Pro 128 GB"
    const mNuevo = linea.match(regexNuevoHeader);
    if (mNuevo) {
      cerrarRegistro(idx);
      regActual = {
        modelo: `iPhone ${mNuevo[1].trim()}`,
        almacenamiento: mNuevo[2].trim(),
        color: '',
        bateriaReal: 100,
        esSellado: false,
        grado: '',
        costoUSD: 0,
        disponible: true,
        estadoProveedor: ''
      };
      return;
    }

    // Formato anterior: "128 GB · Black · 91% · A+"
    const mSpec = linea.match(regexSpecViejo);
    if (mSpec) {
      cerrarRegistro(idx);
      const batRaw = mSpec[3].toLowerCase();
      const esSel = batRaw.includes('sellado');
      const gradoLimpio = (mSpec[4] || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
      regActual = {
        modelo: modeloActual,
        almacenamiento: mSpec[1],
        color: mSpec[2].trim(),
        bateriaReal: esSel ? 100 : parseInt(batRaw, 10),
        esSellado: esSel,
        grado: gradoLimpio,
        costoUSD: 0,
        disponible: true,
        estadoProveedor: ''
      };
      return;
    }

    // Encabezado solo modelo del formato anterior ("iPhone 16 Pro")
    if (/^iphone\s+/i.test(linea) && !linea.includes('·') && !/USD/i.test(linea)) {
      cerrarRegistro(idx);
      modeloActual = linea;
      return;
    }

    if (regActual) {
      const mBat = linea.match(/^bater[ií]a\s+(\d{2,3})\s*%$/i);
      if (mBat) {
        regActual.bateriaReal = parseInt(mBat[1], 10);
        return;
      }
      if (/^sellado$/i.test(linea)) {
        regActual.esSellado = true;
        regActual.bateriaReal = 100;
        return;
      }
      const mGrado = linea.match(/^grado\s+(.+)$/i);
      if (mGrado) {
        regActual.grado = mGrado[1].trim();
        return;
      }
      if (/^disponible$/i.test(linea)) {
        regActual.disponible = true;
        return;
      }
      if (/^ingresando$/i.test(linea)) {
        regActual.disponible = true;
        regActual.estadoProveedor = 'Ingresando';
        return;
      }
      if (/^(vendido|reservado|agotado|sin stock)$/i.test(linea)) {
        regActual.disponible = false;
        return;
      }
      const mUsd = linea.match(/^USD\s*([\d.,]+)$/i);
      if (mUsd && !regActual.costoUSD) {
        regActual.costoUSD = parsearNumero(mUsd[1]);
        return;
      }
      if (!regActual.color && !/\d/.test(linea)) {
        regActual.color = linea;
      }
    }
  });

  cerrarRegistro(lineas.length);
  return items;
};

// 3. PARSER ROMÁN (Tabla con tabulaciones o columnas)
export const parsearRoman = (texto) => {
  if (!texto || !texto.trim()) return [];
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];

  lineas.forEach((linea, idx) => {
    const low = linea.toLowerCase();
    if (low.startsWith('producto') || (low.includes('ars efectivo') && low.includes('batería'))) return;
    if (/\b(vendido|reservado|agotado)\b/i.test(low)) return;

    if (linea.includes('\t')) {
      const cols = linea.split('\t').map(c => c.trim());
      if (cols.length >= 5) {
        const modelo = cols[0];
        const almacenamiento = cols[1];
        const color = cols[2];
        const batTxt = cols[3];
        const usdTxt = cols[4];

        const esSellado = /sellado/i.test(batTxt);
        const mBat = batTxt.match(/(\d{2,3})\s*%/);
        const mUsd = usdTxt.match(/(\d[\d.,]*)/);
        const costoUSD = mUsd ? parsearNumero(mUsd[1]) : 0;

        if (modelo && costoUSD > 0) {
          items.push(crearItem({
            proveedor: 'Román',
            modelo,
            almacenamiento,
            color,
            bateriaReal: esSellado ? 100 : (mBat ? parseInt(mBat[1], 10) : 100),
            esSellado,
            costoUSD
          }, idx));
        }
        return;
      }
    }

    const mFallback = linea.match(/^(?:📱\s*)?(.+?)\s+(\d+\s*(?:GB|TB))\s+([A-ZÁÉÍÓÚÑa-záéíóúñ\s]+?)\s+(?:🔋\s*)?(\d{2,3}%|sellado)\s+USD\s*([\d.,]+)/i);
    if (mFallback) {
      const esSellado = /sellado/i.test(mFallback[4]);
      const costoUSD = parsearNumero(mFallback[5]);
      if (costoUSD > 0) {
        items.push(crearItem({
          proveedor: 'Román',
          modelo: mFallback[1],
          almacenamiento: mFallback[2],
          color: mFallback[3],
          bateriaReal: esSellado ? 100 : parseInt(mFallback[4], 10),
          esSellado,
          costoUSD
        }, idx));
      }
    }
  });

  return items;
};

// 4. PARSER GENARO (Lista de WhatsApp con notas como Caja Original)
export const parsearGenaro = (texto) => {
  if (!texto || !texto.trim()) return [];
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];

  let modeloActual = '';
  let capActual = '128GB';

  const regexHeader = /iphone\s+([^·•|\-]+?)\s*[·•|\-]\s*(\d+\s*(?:GB|TB))/i;
  const regexItem = /(?:🔋\s*)?(\d{2,3})\s*%\s*[·•\-]\s*([^/💰💵]+?)\s*\/?\s*(?:💰|💵)?\s*\$?\s*(\d[\d.,]*)\s*(?:USD|U\$D|U\$S)(.*)$/i;

  lineas.forEach((linea, idx) => {
    if (/^[▔━─_\-=]+$/.test(linea)) return;
    if (/\b(vendido|reservado|agotado)\b/i.test(linea)) return;

    const mHead = linea.match(regexHeader);
    if (mHead) {
      modeloActual = `iPhone ${mHead[1].trim()}`;
      capActual = normalizarAlmacenamiento(mHead[2]);
      return;
    }

    const mItem = linea.match(regexItem);
    if (mItem && modeloActual) {
      const bateriaReal = parseInt(mItem[1], 10);
      const color = mItem[2].trim();
      const costoUSD = parsearNumero(mItem[3]);
      const extraRaw = (mItem[4] || '')
        .replace(/^[\s\-|·•⭐✨]+/, '')
        .trim();

      if (costoUSD > 0) {
        items.push(crearItem({
          proveedor: 'Genaro',
          modelo: modeloActual,
          almacenamiento: capActual,
          color,
          bateriaReal,
          esSellado: false,
          costoUSD,
          detalle: extraRaw
        }, idx));
      }
    }
  });

  return items;
};

// 5. PARSER SELLADOS
export const parsearSellados = (texto) => {
  if (!texto || !texto.trim()) return [];
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];

  lineas.forEach((linea, idx) => {
    if (!/iphone/i.test(linea) || /l[ií]nea\s+iphone/i.test(linea)) return;
    const mUsd = linea.match(/\$?\s*(\d[\d.,]*)\s*(?:USD|U\$D|U\$S)/i) || linea.match(/\$\s*(\d[\d.,]*)/);
    if (!mUsd) return;
    const precioUSD = parsearNumero(mUsd[1]);
    if (precioUSD <= 0) return;

    const mCap = linea.match(/(\d+\s*(?:GB|TB))/i);
    const almacenamiento = mCap ? normalizarAlmacenamiento(mCap[1]) : '128GB';

    const limpia = linea.replace(/^[-•📱\s]+/, '');
    const parteModelo = limpia.split(/[|·•]/)[0].trim();
    const modelo = normalizarModelo(parteModelo);

    const mColor = linea.match(/🎨\s*([^|💵💰]+)/);
    const color = mColor ? normalizarColor(mColor[1]) : 'Todos los colores';

    items.push({
      id: `sel_${Date.now()}_${idx}`,
      modelo,
      almacenamiento,
      color,
      precioUSD,
      activo: true,
      detalle: ''
    });
  });

  return items;
};
