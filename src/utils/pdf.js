import { jsPDF } from 'jspdf';

const redondear = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const aUSDBase = (monto, moneda, coti) => moneda === 'USD' ? (parseFloat(monto) || 0) : ((parseFloat(monto) || 0) / (parseFloat(coti) || 1500));
const esTextoBateria = (texto) => {
  if (!texto) return false;
  const t = texto.toLowerCase();
  return t.includes('bateria') || t.includes('batería') || t.includes('bat ');
};
const limpiarNombreArchivoPDF = (txt) =>
  (txt || 'documento').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);

// En celular comparte SOLO el archivo PDF limpio (sin pegar el link de la web); en compu lo descarga normal.
export const entregarPDF = async (doc, nombreArchivo) => {
  const esMovil = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))
  );

  if (esMovil && navigator.share && navigator.canShare) {
    try {
      const blob = doc.output('blob');
      const archivo = new File([blob], nombreArchivo, { type: 'application/pdf' });
      if (navigator.canShare({ files: [archivo] })) {
        await navigator.share({ files: [archivo] });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  doc.save(nombreArchivo);
};

export const descargarPDFRecepcion = (item, cotizacionDolar = 1500) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const coti = parseFloat(cotizacionDolar) || 1500;
  const nroOrden = String(item.id).slice(-6);
  const fechaIng = new Date(item.fechaTimestamp || item.id).toLocaleDateString('es-AR');
  const nombreCli = item.origen === 'cliente' ? (item.clienteNombre || 'Cliente Particular') : (item.gremio || 'Gremio');
  const monPres = item.presupuestoMoneda || 'ARS';
  const presTexto = item.presupuesto
    ? (monPres === 'USD' ? `U$D ${redondear(parseFloat(item.presupuesto)).toLocaleString('es-AR')} USD` : `$ ${Math.round(parseFloat(item.presupuesto)).toLocaleString('es-AR')} ARS`)
    : 'A confirmar tras diagnóstico';

  doc.setFillColor(46, 16, 101);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(147, 51, 234);
  doc.rect(0, 36, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.text('COMPROBANTE DE RECEPCIÓN', 15, 13);
  doc.setFontSize(8.5);
  doc.setTextColor(216, 180, 254);
  doc.text('ICONNECTURE  •  SERVICIO TÉCNICO ESPECIALIZADO', 15, 20);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(241, 245, 249);
  doc.text('Instagram: @iconnecture   |   WhatsApp: 341 366-3882', 15, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`ORDEN N° #${nroOrden}`, 195, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(216, 180, 254);
  doc.text(`Fecha de ingreso: ${fechaIng}`, 195, 22, { align: 'right' });

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, 45, 87, 34, 3, 3, 'FD');
  doc.roundedRect(108, 45, 87, 34, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(107, 33, 168);
  doc.text('DATOS DEL CLIENTE', 20, 52);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(nombreCli, 77)[0], 20, 60);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(item.origen === 'cliente' ? `Teléfono: ${item.clienteTelefono || 'No registrado'}` : 'Cuenta Mayorista / Gremio', 20, 67);
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(item.origen === 'cliente' ? 'Tipo: Cliente Particular' : 'Tipo: Gremio', 20, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(107, 33, 168);
  doc.text('DATOS DEL EQUIPO', 113, 52);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(item.modelo || '-', 77)[0], 113, 60);
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`IMEI: ${item.imei || '-'}`, 113, 67);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Estado actual: ${item.estadoTaller || 'En revisión'}`, 113, 74);

  let y = 91;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(88, 28, 135);
  doc.text('DETALLE DE INGRESO AL TALLER', 15, y);
  doc.setDrawColor(233, 213, 255);
  doc.line(15, y + 2.5, 195, y + 2.5);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('TRABAJO SOLICITADO / FALLA DECLARADA', 15, y);
  const fallaLines = doc.splitTextToSize(item.falla || 'Sin especificar', 172);
  const fallaH = Math.max(12, fallaLines.length * 5.2 + 6);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y + 2.5, 180, fallaH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(fallaLines, 19, y + 8.5);
  y += fallaH + 11;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('ESTADO VISUAL Y OBSERVACIONES AL RECIBIR EL EQUIPO', 15, y);
  const obsLines = doc.splitTextToSize(item.estadoVisual || 'Sin observaciones adicionales registradas al ingreso.', 172);
  const obsH = Math.max(14, obsLines.length * 5.2 + 6);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y + 2.5, 180, obsH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(obsLines, 19, y + 8.5);
  y += obsH + 12;

  if (item.origen === 'cliente' && item.reparadoAntesIngreso) {
    const txtPrev = item.reparadoAntesIngreso === 'si'
      ? `SI — ${item.detalleReparadoIngreso || 'El cliente informó reparación o apertura previa.'}`
      : item.reparadoAntesIngreso === 'no_sabe'
        ? 'EL CLIENTE NO SABE si el equipo fue intervenido anteriormente.'
        : 'NO — El cliente declara que el equipo no tuvo reparaciones previas.';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('ANTECEDENTES DE REPARACIÓN PREVIA (DECLARADO AL INGRESO)', 15, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    const prevLines = doc.splitTextToSize(txtPrev, 166);
    const prevH = Math.max(11, prevLines.length * 4.5 + 6);
    doc.setFillColor(item.reparadoAntesIngreso === 'si' ? 255 : 248, item.reparadoAntesIngreso === 'si' ? 251 : 250, item.reparadoAntesIngreso === 'si' ? 235 : 252);
    doc.setDrawColor(item.reparadoAntesIngreso === 'si' ? 252 : 226, item.reparadoAntesIngreso === 'si' ? 211 : 232, item.reparadoAntesIngreso === 'si' ? 77 : 240);
    doc.roundedRect(15, y + 2.5, 180, prevH, 2.5, 2.5, 'FD');
    doc.setTextColor(item.reparadoAntesIngreso === 'si' ? 146 : 51, item.reparadoAntesIngreso === 'si' ? 64 : 65, item.reparadoAntesIngreso === 'si' ? 14 : 85);
    doc.text(txtPrev, 21, y + 8, { maxWidth: 166, align: 'justify' });
    y += prevH + 9;
  }

  if (item.origen === 'cliente') {
    doc.setFillColor(245, 243, 255);
    doc.setDrawColor(196, 181, 253);
    doc.roundedRect(15, y, 180, 14, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(88, 28, 135);
    doc.text('PRESUPUESTO ESTIMADO:', 20, y + 9);
    doc.setFontSize(11.5);
    doc.setTextColor(46, 16, 101);
    doc.text(presTexto, 190, y + 9, { align: 'right' });
    y += 18;

    const senaNumPdf = parseFloat(item.sena) || 0;
    if (senaNumPdf > 0) {
      const monSenaPdf = item.senaMoneda || 'ARS';
      const senaStrPdf = monSenaPdf === 'USD'
        ? `U$D ${redondear(senaNumPdf).toLocaleString('es-AR')} USD`
        : `$ ${Math.round(senaNumPdf).toLocaleString('es-AR')} ARS`;
      let restStrPdf = '';
      if (item.presupuesto) {
        const pUSD = aUSDBase(item.presupuesto, monPres, coti);
        const sUSD = aUSDBase(senaNumPdf, monSenaPdf, coti);
        const rUSD = Math.max(0, pUSD - sUSD);
        restStrPdf = monPres === 'USD'
          ? `U$D ${redondear(rUSD).toLocaleString('es-AR')} USD`
          : `$ ${Math.round(rUSD * coti).toLocaleString('es-AR')} ARS`;
      }
      const altoSena = restStrPdf ? 19 : 13;
      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(110, 231, 183);
      doc.roundedRect(15, y, 180, altoSena, 2.5, 2.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(6, 95, 70);
      doc.text(`SEÑA RECIBIDA${item.senaMetodo ? ` (${item.senaMetodo.toUpperCase()})` : ''}:`, 20, y + 8);
      doc.setFontSize(11);
      doc.setTextColor(4, 120, 87);
      doc.text(senaStrPdf, 190, y + 8, { align: 'right' });

      if (restStrPdf) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(51, 65, 85);
        doc.text('SALDO RESTANTE ESTIMADO AL RETIRAR:', 20, y + 15);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(restStrPdf, 190, y + 15, { align: 'right' });
      }
      y += altoSena + 5;
    } else {
      y += 4;
    }
  }

  const textoCond = [
    '1. El presupuesto estimado puede sufrir modificaciones si durante la apertura se detectan fallas internas o daños por humedad no visibles al ingreso.',
    '2. El taller no se responsabiliza por pérdida de datos o configuraciones; se recomienda realizar copia de seguridad antes de dejar el equipo.',
    '3. Para retirar el equipo será necesario presentar este comprobante o acreditar titularidad.'
  ].join('\n');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const condLines = doc.splitTextToSize(textoCond, 164);
  const condH = condLines.length * 4.5 + 16;

  let yCond = y + 4;
  if (yCond < 176 && (176 + condH <= 236)) yCond = 176;
  if (yCond + condH > 266) {
    doc.addPage();
    yCond = 20;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, yCond, 180, condH, 2.5, 2.5, 'FD');
  doc.setFillColor(107, 33, 168);
  doc.rect(15, yCond, 2.5, condH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(71, 85, 105);
  doc.text('CONDICIONES DE RECEPCIÓN', 105, yCond + 7.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text(condLines, 23, yCond + 14);

  let yFirma = Math.max(258, yCond + condH + 18);
  if (yFirma > 266) {
    doc.addPage();
    yFirma = 42;
  }
  doc.setFont('times', 'italic');
  doc.setFontSize(22);
  doc.setTextColor(15, 15, 20);
  doc.text('iConnecture', 55, yFirma - 1.8, { align: 'center' });

  doc.setLineWidth(0.2);
  doc.setDrawColor(148, 163, 184);
  doc.line(25, yFirma, 85, yFirma);
  doc.line(125, yFirma, 185, yFirma);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Firma Responsable • iConnecture', 55, yFirma + 5.5, { align: 'center' });
  doc.text('Conformidad del Cliente', 155, yFirma + 5.5, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.line(15, 277, 195, 277);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(88, 28, 135);
  doc.text('iConnecture  •  Instagram: @iconnecture  •  WhatsApp: 341 366-3882', 105, 283, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Comprobante digital de recepción #${nroOrden} - Conservar para seguimiento y retiro del equipo.`, 105, 288.5, { align: 'center' });

  entregarPDF(doc, `Recibo_${limpiarNombreArchivoPDF(item.modelo)}_${limpiarNombreArchivoPDF(nombreCli)}.pdf`);
};

export const descargarPDFGarantia = (item) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const eq = item.equipoOriginal || {};
  const nroCert = String(item.id).slice(-6);
  const fechaEnt = item.fecha || new Date(item.fechaTimestamp || item.id).toLocaleDateString('es-AR');
  const nombreCli = eq.origen === 'cliente' ? (eq.clienteNombre || 'Cliente Particular') : (eq.gremio || 'Gremio');

  const esBat = esTextoBateria(eq.falla) || esTextoBateria(item.repuestoUsado);
  const diasTot = item.diasGarantia !== undefined ? parseInt(item.diasGarantia) : (esBat ? 180 : 90);
  const fechaVenc = diasTot > 0
    ? new Date((item.fechaTimestamp || item.id) + (diasTot * 24 * 60 * 60 * 1000)).toLocaleDateString('es-AR')
    : null;

  const monOrig = item.monedaCobroOriginal || 'ARS';
  const montoOrigNum = parseFloat(item.montoCobradoOriginal) || 0;
  const totalTexto = monOrig === 'USD'
    ? `U$D ${redondear(montoOrigNum).toLocaleString('es-AR')} USD`
    : `$ ${Math.round(montoOrigNum).toLocaleString('es-AR')} ARS`;

  doc.setFillColor(46, 16, 101);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(147, 51, 234);
  doc.rect(0, 36, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('CERTIFICADO DE ENTREGA Y GARANTÍA', 15, 13);
  doc.setFontSize(8.5);
  doc.setTextColor(216, 180, 254);
  doc.text('ICONNECTURE  •  SERVICIO TÉCNICO ESPECIALIZADO', 15, 20);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(241, 245, 249);
  doc.text('Instagram: @iconnecture   |   WhatsApp: 341 366-3882', 15, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`CERTIFICADO N° #${nroCert}`, 195, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(216, 180, 254);
  doc.text(`Fecha de entrega: ${fechaEnt}`, 195, 22, { align: 'right' });

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, 45, 87, 34, 3, 3, 'FD');
  doc.roundedRect(108, 45, 87, 34, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(107, 33, 168);
  doc.text('TITULAR DEL EQUIPO', 20, 52);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(nombreCli, 77)[0], 20, 60);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(eq.origen === 'cliente' ? `Teléfono: ${eq.clienteTelefono || 'No registrado'}` : 'Cuenta Mayorista / Gremio', 20, 67);
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(eq.origen === 'cliente' ? 'Modalidad: Cliente Particular' : 'Modalidad: Gremio', 20, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(107, 33, 168);
  doc.text('DATOS DEL DISPOSITIVO', 113, 52);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(eq.modelo || '-', 77)[0], 113, 60);
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`IMEI: ${eq.imei || '-'}`, 113, 67);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Entregado el: ${fechaEnt}`, 113, 74);

  let y = 91;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(88, 28, 135);
  doc.text('DETALLE DEL SERVICIO REALIZADO', 15, y);
  doc.setDrawColor(233, 213, 255);
  doc.line(15, y + 2.5, 195, y + 2.5);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('TRABAJO / REPARACIÓN REALIZADA', 15, y);
  const trabLines = doc.splitTextToSize(eq.falla || 'Servicio técnico', 172);
  const trabH = Math.max(12, trabLines.length * 5.2 + 6);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y + 2.5, 180, trabH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(trabLines, 19, y + 8.5);
  y += trabH + 10;

  if (eq.estadoVisual) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('OBSERVACIONES REGISTRADAS AL INGRESO', 15, y);
    const obsLines = doc.splitTextToSize(eq.estadoVisual, 172);
    const obsH = Math.max(12, obsLines.length * 5.2 + 6);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(15, y + 2.5, 180, obsH, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(obsLines, 19, y + 8.5);
    y += obsH + 10;
  }

  if (item.abiertoPreviamente) {
    const fueAbierto = item.abiertoPreviamente === 'si';
    const txtHallazgo = fueAbierto
      ? `ATENCIÓN: Al abrir el equipo se detectaron signos de apertura o manipulación previa${item.detalleAbiertoPreviamente ? ` (${item.detalleAbiertoPreviamente})` : ''}.`
      : 'Al abrir el equipo no se observaron signos de apertura ni manipulación técnica previa.';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(fueAbierto ? 180 : 100, fueAbierto ? 83 : 116, fueAbierto ? 9 : 139);
    doc.text('INFORME TÉCNICO DE APERTURA INTERNA', 15, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    const halLines = doc.splitTextToSize(txtHallazgo, 166);
    const halH = Math.max(11, halLines.length * 4.5 + 6);
    doc.setFillColor(fueAbierto ? 255 : 248, fueAbierto ? 251 : 250, fueAbierto ? 235 : 252);
    doc.setDrawColor(fueAbierto ? 251 : 226, fueAbierto ? 191 : 232, fueAbierto ? 36 : 240);
    doc.roundedRect(15, y + 2.5, 180, halH, 2.5, 2.5, 'FD');
    doc.setTextColor(fueAbierto ? 146 : 51, fueAbierto ? 64 : 65, fueAbierto ? 14 : 85);
    doc.text(txtHallazgo, 21, y + 8, { maxWidth: 166, align: 'justify' });
    y += halH + 8;
  }

  if (Array.isArray(item.checklistEntrega) && item.checklistEntrega.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(6, 95, 70);
    doc.text('CONTROL DE CALIDAD VERIFICADO AL ENTREGAR', 15, y);
    const txtChecks = item.checklistEntrega.map(c => `[OK] ${c}`).join('    •    ');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    const chkLines = doc.splitTextToSize(txtChecks, 168);
    const chkH = Math.max(10.5, chkLines.length * 4.6 + 5.5);
    if (y + chkH + 22 > 266) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(134, 239, 172);
    doc.roundedRect(15, y + 2.5, 180, chkH, 2.5, 2.5, 'FD');
    doc.setTextColor(22, 101, 52);
    doc.text(chkLines, 20, y + 8);
    y += chkH + 8;
  }
  
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.roundedRect(15, y, 180, 15, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  doc.text('IMPORTE TOTAL DEL SERVICIO:', 20, y + 9.5);
  doc.setFontSize(12);
  doc.setTextColor(4, 120, 87);
  doc.text(totalTexto, 190, y + 9.5, { align: 'right' });
  y += 23;

  let tituloGtia = 'SIN COBERTURA DE GARANTÍA';
  let vigenciaTxt = 'Este servicio fue entregado sin garantía extendida.';
  let clausulaTxt = 'El equipo ha sido probado y verificado al momento de la entrega.';
  let bgR = 248, bgG = 250, bgB = 252, brR = 203, brG = 213, brB = 225, acR = 100, acG = 116, acB = 139;

  if (diasTot === 180 || (diasTot > 0 && esBat)) {
    const plazoLbl = diasTot === 180 ? '6 MESES (180 DÍAS)' : `${diasTot} DÍAS`;
    tituloGtia = `GARANTÍA DE BATERÍA: ${plazoLbl}`;
    vigenciaTxt = `Vigencia: Desde el ${fechaEnt} hasta el ${fechaVenc}`;
    clausulaTxt = 'CONDICIÓN EXCLUYENTE: La cobertura de garantía en cambio de batería aplica únicamente verificando el uso de CARGADOR ORIGINAL. Cubre defectos de fabricación del repuesto o falla de instalación. Queda sin efecto ante golpes, fisuras, contacto con líquidos, sobrecarga eléctrica, uso de cargadores alternativos o manipulación por terceros.';
    bgR = 250; bgG = 245; bgB = 255; brR = 192; brG = 132; brB = 252; acR = 107; acG = 33; acB = 168;
  } else if (diasTot > 0) {
    const plazoLbl = diasTot === 90 ? '3 MESES (90 DÍAS)' : diasTot === 30 ? '1 MES (30 DÍAS)' : `${diasTot} DÍAS`;
    tituloGtia = `COBERTURA DE GARANTÍA: ${plazoLbl}`;
    vigenciaTxt = `Vigencia: Desde el ${fechaEnt} hasta el ${fechaVenc}`;
    clausulaTxt = 'CONDICIONES DE COBERTURA: La garantía cubre exclusivamente fallas propias del repuesto instalado o de la mano de obra realizada. Queda sin efecto ante golpes, roturas de pantalla/tapa, contacto con líquidos, sobrecargas eléctricas o intervención de terceros.';
    bgR = 240; bgG = 253; bgB = 250; brR = 94; brG = 234; brB = 212; acR = 15; acG = 118; acB = 110;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const clLines = doc.splitTextToSize(clausulaTxt, 164);
  const gtiaH = clLines.length * 4.5 + 27;
  doc.setFillColor(bgR, bgG, bgB);
  doc.setDrawColor(brR, brG, brB);
  doc.roundedRect(15, y, 180, gtiaH, 3, 3, 'FD');
  doc.setFillColor(acR, acG, acB);
  doc.rect(15, y, 3, gtiaH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(acR, acG, acB);
  doc.text(tituloGtia, 105, y + 8.5, { align: 'center' });
  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.text(vigenciaTxt, 105, y + 14.2, { align: 'center' });

  doc.setDrawColor(brR, brG, brB);
  doc.setLineWidth(0.25);
  doc.line(23, y + 17.5, 187, y + 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(clausulaTxt, 23, y + 23, { maxWidth: 164, align: 'justify' });

  let yFirma = Math.max(258, y + gtiaH + 16);
  if (yFirma > 266) {
    doc.addPage();
    yFirma = 42;
  }
  doc.setFont('times', 'italic');
  doc.setFontSize(22);
  doc.setTextColor(15, 15, 20);
  doc.text('iConnecture', 55, yFirma - 1.8, { align: 'center' });

  doc.setLineWidth(0.2);
  doc.setDrawColor(148, 163, 184);
  doc.line(25, yFirma, 85, yFirma);
  doc.line(125, yFirma, 185, yFirma);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Firma Responsable • iConnecture', 55, yFirma + 5.5, { align: 'center' });
  doc.text('Conformidad del Cliente', 155, yFirma + 5.5, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.line(15, 277, 195, 277);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(88, 28, 135);
  doc.text('iConnecture  •  Instagram: @iconnecture  •  WhatsApp: 341 366-3882', 105, 283, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Certificado digital #${nroCert} - Presentar este documento junto al equipo para gestionar la garantía.`, 105, 288.5, { align: 'center' });

  entregarPDF(doc, `Garantia_${limpiarNombreArchivoPDF(eq.modelo)}_${limpiarNombreArchivoPDF(nombreCli)}.pdf`);
};

export const descargarPDFLiquidacion = (cuentasSel, tituloDoc, { cotizacionDolar, calcularDesgloseGananciaDeuda, calcularDesgloseMovCobrar }) => {
  if (!cuentasSel || cuentasSel.length === 0) return alert('Seleccioná al menos una cuenta para generar el PDF.');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const fechaHoy = new Date().toLocaleDateString('es-AR');
  const coti = parseFloat(cotizacionDolar) || 1500;
  const esGlobal = cuentasSel.length > 1;
  const nroLiq = String(Date.now()).slice(-6);

  const fmtMon = (val, mon) => {
    const n = parseFloat(val) || 0;
    return mon === 'ARS'
      ? `$ ${Math.round(n).toLocaleString('es-AR')} ARS`
      : `U$D ${redondear(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  let totUSD = 0; let totRepUSD = 0; let totGanUSD = 0;
  cuentasSel.forEach(d => {
    const dg = calcularDesgloseGananciaDeuda(d);
    totUSD += dg.totalUSD;
    totRepUSD += dg.repuestosUSD;
    totGanUSD += dg.gananciaUSD;
  });

  doc.setFillColor(46, 16, 101);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(147, 51, 234);
  doc.rect(0, 36, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(esGlobal ? 'RESUMEN DE LIQUIDACIÓN GLOBAL' : 'RESUMEN DE LIQUIDACIÓN', 15, 13);
  doc.setFontSize(8.5);
  doc.setTextColor(216, 180, 254);
  doc.text('ICONNECTURE  •  SERVICIO TÉCNICO Y VENTAS', 15, 20);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(241, 245, 249);
  doc.text('Instagram: @iconnecture   |   WhatsApp: 341 366-3882', 15, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`LIQUIDACIÓN N° #${nroLiq}`, 195, 13.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(216, 180, 254);
  doc.text(`Fecha: ${fechaHoy}`, 195, 20.5, { align: 'right' });
  doc.text(`Dólar referencia: $ ${coti.toLocaleString('es-AR')}`, 195, 27.5, { align: 'right' });

  let y = 45;
  const totARS = Math.round(totUSD * coti);
  const ganARS = Math.round(totGanUSD * coti);
  const repARS = Math.round(totRepUSD * coti);

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.roundedRect(15, y, 58, 24, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL A LIQUIDAR', 44, y + 6.5, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(4, 120, 87);
  doc.text(`U$D ${redondear(totUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 44, y + 14, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`$ ${totARS.toLocaleString('es-AR')} ARS`, 44, y + 20, { align: 'center' });

  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(125, 211, 252);
  doc.roundedRect(76, y, 58, 24, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(7, 89, 133);
  doc.text('GANANCIA NETA / COMISIONES', 105, y + 6.5, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(3, 105, 161);
  doc.text(`U$D ${redondear(totGanUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 105, y + 14, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`$ ${ganARS.toLocaleString('es-AR')} ARS`, 105, y + 20, { align: 'center' });

  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(252, 211, 77);
  doc.roundedRect(137, y, 58, 24, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(146, 64, 14);
  doc.text('REPUESTOS (PROVEEDOR)', 166, y + 6.5, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(180, 83, 9);
  doc.text(`U$D ${redondear(totRepUSD).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 166, y + 14, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`$ ${repARS.toLocaleString('es-AR')} ARS`, 166, y + 20, { align: 'center' });

  y += 33;
  const asegurarEspacio = (altoReq) => {
    if (y + altoReq > 270) {
      doc.addPage();
      y = 18;
    }
  };

  cuentasSel.forEach(item => {
    const monBase = item.moneda || 'USD';
    const saldoNum = parseFloat(item.monto) || 0;
    const desg = calcularDesgloseGananciaDeuda(item);
    const movs = Array.isArray(item.movimientos) && item.movimientos.length > 0 ? [...item.movimientos].reverse() : [];

    asegurarEspacio(26);
    doc.setFillColor(245, 243, 255);
    doc.setDrawColor(196, 181, 253);
    doc.roundedRect(15, y, 180, 12, 2, 2, 'FD');
    doc.setFillColor(107, 33, 168);
    doc.rect(15, y, 2.5, 12, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(46, 16, 101);
    doc.text(`${item.deudor} — ${item.motivo}`, 20, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    const subDesgTxt = desg.repuestosUSD > 0.01
      ? `Repuestos: U$D ${desg.repuestosUSD} | Ganancia: U$D ${desg.gananciaUSD}`
      : `Fijado en ${monBase}`;
    doc.text(subDesgTxt, 20, y + 9.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(4, 120, 87);
    doc.text(fmtMon(saldoNum, monBase), 191, y + 5.5, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const eqSubTxt = monBase === 'USD' ? `($ ${Math.round(desg.totalUSD * coti).toLocaleString('es-AR')} ARS)` : `(U$D ${redondear(desg.totalUSD)} USD)`;
    doc.text(eqSubTxt, 191, y + 9.8, { align: 'right' });

    y += 15;

    if (movs.length === 0) {
      asegurarEspacio(10);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      doc.text('Saldo acumulado sin desglose de ítems individuales.', 20, y + 4);
      y += 10;
    } else {
      movs.forEach(m => {
        const monMov = m.moneda || 'USD';
        const valMov = m.monto !== undefined ? m.monto : m.montoUSD;
        const infoM = calcularDesgloseMovCobrar(item, m);
        const esAbono = m.tipo === 'abono';

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        const titLines = doc.splitTextToSize(`${m.fecha || '-'}  |  ${m.titulo || 'Movimiento'}`, 132);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        let detStr = (m.detalle || '').replace(/[^\x20-\x7E\u00C0-\u024F•$%\-+().,:/ ]/g, '').trim();
        if (!esAbono && infoM.repUSD > 0.01) {
          detStr = `${detStr ? detStr + '  |  ' : ''}Repuesto: U$D ${redondear(infoM.repUSD)} / Ganancia: U$D ${redondear(infoM.ganUSD)}`;
        }
        const detLines = detStr ? doc.splitTextToSize(detStr, 132) : [];
        const filaH = Math.max(9.5, (titLines.length * 4) + (detLines.length * 3.6) + 4);

        asegurarEspacio(filaH + 2);
        doc.setFillColor(esAbono ? 255 : 248, esAbono ? 241 : 250, esAbono ? 242 : 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(17, y, 178, filaH, 1.5, 1.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(15, 23, 42);
        doc.text(titLines, 20, y + 4.5);

        if (detLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text(detLines, 20, y + 4.5 + (titLines.length * 4));
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(esAbono ? 190 : 4, esAbono ? 18 : 120, esAbono ? 60 : 87);
        doc.text(`${esAbono ? '-' : '+'}${fmtMon(valMov, monMov)}`, 192, y + 5.2, { align: 'right' });

        y += filaH + 1.8;
      });
      y += 4;
    }
  });

  if (y > 235) {
    doc.addPage();
    y = 20;
  }
  const yFirma = Math.max(y + 24, 258);
  doc.setFont('times', 'italic');
  doc.setFontSize(22);
  doc.setTextColor(15, 15, 20);
  doc.text('iConnecture', 55, yFirma - 1.8, { align: 'center' });

  doc.setLineWidth(0.2);
  doc.setDrawColor(148, 163, 184);
  doc.line(25, yFirma, 85, yFirma);
  doc.line(125, yFirma, 185, yFirma);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Firma Responsable • iConnecture', 55, yFirma + 5.5, { align: 'center' });
  doc.text('Recibido / Conformidad', 155, yFirma + 5.5, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.line(15, 277, 195, 277);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(88, 28, 135);
  doc.text('iConnecture  •  Instagram: @iconnecture  •  WhatsApp: 341 366-3882', 105, 283, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Liquidación digital #${nroLiq} generada el ${fechaHoy} — Cotización ref. $${coti}.`, 105, 288.5, { align: 'center' });

  const nomArch = esGlobal
    ? `Liquidacion_Global_iConnecture_${fechaHoy.replace(/\//g, '-')}.pdf`
    : `Liquidacion_${limpiarNombreArchivoPDF(tituloDoc)}_${fechaHoy.replace(/\//g, '-')}.pdf`;
  entregarPDF(doc, nomArch);
};

// PDF CONTABLE LIMPIO PARA CONTADOR / HERMANA (SIN IG NI TELÉFONO, CON TRAZABILIDAD ARCA)
export const descargarPDFCierreMensual = ({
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
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const coti = parseFloat(cotizacionDolar) || 1500;
  const fechaHoy = new Date().toLocaleDateString('es-AR');
  const arca = b.trazabilidadARCA || { arcaUSD: 0, noArcaUSD: 0, pasamanoUSD: 0, cantArca: 0, cantNoArca: 0, cantPasamano: 0 };

  const fUSD = (u) => {
    const n = redondear(parseFloat(u) || 0);
    return `${n < 0 ? '-' : ''}U$D ${Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };
  const fARS = (u) => {
    const n = Math.round((parseFloat(u) || 0) * coti);
    return `${n < 0 ? '-' : ''}$ ${Math.abs(n).toLocaleString('es-AR')} ARS`;
  };

  // ENCABEZADO CONTABLE LIMPIO (SIN IG NI TELÉFONO COMERCIAL)
  doc.setFillColor(30, 27, 75);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setFillColor(124, 58, 237);
  doc.rect(0, 30, 210, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('INFORME CONTABLE Y FINANCIERO', 15, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(199, 210, 254);
  doc.text('RESUMEN MENSUAL DE ACTIVIDAD, CAJA Y TRAZABILIDAD ARCA', 15, 21.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text((b.nombrePeriodoTexto || '').toUpperCase(), 195, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(199, 210, 254);
  doc.text(`Emitido: ${fechaHoy}   |   Dólar ref: $ ${coti.toLocaleString('es-AR')}`, 195, 21.5, { align: 'right' });

  // BLOQUE 1: 3 TARJETAS CLAVE
  let y = 37;
  const tarjetasTop = [
    { x: 15, titulo: 'GANANCIA LIMPIA', val: b.totalIngresosLimpiosUSD, sub: fARS(b.totalIngresosLimpiosUSD), bg: [236, 253, 245], br: [110, 231, 183], titC: [6, 95, 70], valC: [4, 120, 87] },
    { x: 76, titulo: 'RENTABILIDAD NEGOCIO', val: b.rentabilidadNegocioUSD, sub: `Margen op.: ${b.margenNegocio.toFixed(1)}%`, bg: [240, 249, 255], br: [125, 211, 252], titC: [7, 89, 133], valC: [3, 105, 161] },
    { x: 137, titulo: 'AHORRO PERSONAL NETO', val: b.resultadoNetoUSD, sub: `Margen libre: ${b.margenAhorro.toFixed(1)}%`, bg: b.resultadoNetoUSD >= 0 ? [245, 243, 255] : [255, 241, 242], br: b.resultadoNetoUSD >= 0 ? [196, 181, 253] : [253, 164, 175], titC: b.resultadoNetoUSD >= 0 ? [88, 28, 135] : [159, 18, 57], valC: b.resultadoNetoUSD >= 0 ? [107, 33, 168] : [190, 18, 60] }
  ];

  tarjetasTop.forEach(t => {
    doc.setFillColor(...t.bg);
    doc.setDrawColor(...t.br);
    doc.roundedRect(t.x, y, 58, 21, 2.2, 2.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...t.titC);
    doc.text(t.titulo, t.x + 29, y + 6, { align: 'center' });
    doc.setFontSize(10.5);
    doc.setTextColor(...t.valC);
    doc.text(fUSD(t.val), t.x + 29, y + 12.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(t.sub, t.x + 29, y + 17.8, { align: 'center' });
  });

  // BLOQUE 2: ORIGEN DE GANANCIAS vs GASTOS EN 2 ESCALONES
  y = 63;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y, 87, 54, 2.2, 2.2, 'FD');
  doc.roundedRect(108, y, 87, 54, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(49, 46, 129);
  doc.text('ORIGEN DE GANANCIAS Y VOLUMEN', 20, y + 6.5);
  doc.setDrawColor(224, 231, 255);
  doc.line(20, y + 8.8, 97, y + 8.8);

  const filasIng = [
    { lbl: `Taller Particulares 50% (${b.cantRepCliente} eq.)`, val: fUSD(b.ganTallerClienteUSD), c: [15, 23, 42] },
    { lbl: `Taller Gremio 100% (${b.cantRepGremio} eq.)`, val: fUSD(b.ganTallerGremioUSD), c: [15, 23, 42] },
    { lbl: `Ventas (${b.cantEquiposVendidos} eq. / ${b.cantCargadoresVendidos} carg.)`, val: fUSD(b.ganVentasUSD), c: [15, 23, 42] },
    { lbl: `Bonus Ventas incluido`, val: `$ ${Math.round(b.bonusVentasARS || 0).toLocaleString('es-AR')} ARS`, c: [100, 116, 139] },
    { lbl: `Recupero Repuestos (Capital)`, val: fUSD(b.recuperoRepuestosUSD), c: [180, 83, 9] }
  ];
  let yF = y + 14.5;
  filasIng.forEach(f => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(f.lbl, 20, yF);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...f.c);
    doc.text(f.val, 97, yF, { align: 'right' });
    yF += 7.8;
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(49, 46, 129);
  doc.text('GASTOS EN 2 ESCALONES', 113, y + 6.5);
  doc.setDrawColor(224, 231, 255);
  doc.line(113, y + 8.8, 190, y + 8.8);

  const filasGast = [
    { lbl: 'Gastos Trabajo / Taller (Total)', val: `-${fUSD(b.gastosTrabajoTotalUSD)}`, c: [3, 105, 161] },
    { lbl: '   Fijos + Sueltos Trabajo', val: `${fUSD(b.gastosTrabajoFijosUSD)} + ${fUSD(b.gastosTrabajoSueltosUSD)}`, c: [100, 116, 139] },
    { lbl: 'Gastos Personales (Total)', val: `-${fUSD(b.gastosPersonalTotalUSD)}`, c: [107, 33, 168] },
    { lbl: '   Fijos + Sueltos Personales', val: `${fUSD(b.gastosPersonalFijosUSD)} + ${fUSD(b.gastosPersonalSueltosUSD)}`, c: [100, 116, 139] },
    { lbl: 'TOTAL GASTOS DEL PERÍODO', val: `-${fUSD(b.totalGastosUSD)}`, c: [190, 18, 60] }
  ];
  yF = y + 14.5;
  filasGast.forEach(f => {
    doc.setFont('helvetica', f.lbl.startsWith('TOTAL') ? 'bold' : 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(f.lbl, 113, yF);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...f.c);
    doc.text(f.val, 190, yF, { align: 'right' });
    yF += 7.8;
  });

  // BLOQUE 3: TRAZABILIDAD FISCAL / ARCA (ENTRADAS REALES A TUS CUENTAS)
  y = 122;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(15, y, 180, 34, 2.2, 2.2, 'FD');
  doc.setFillColor(37, 99, 235);
  doc.rect(15, y, 2.6, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 64, 175);
  doc.text('TRAZABILIDAD FISCAL / ARCA (INGRESOS ACREDITADOS EN EL PERÍODO)', 21, y + 6.5);

  const colsArca = [
    { x: 46, lbl: `1. BILLETERAS ARCA (${arca.cantArca} op.)`, val: fARS(arca.arcaUSD), sub: `${fUSD(arca.arcaUSD)} • Visible / Facturable`, c: [29, 78, 216] },
    { x: 106, lbl: `2. EFECTIVO / NO SUP. (${arca.cantNoArca} op.)`, val: fARS(arca.noArcaUSD), sub: `${fUSD(arca.noArcaUSD)} • Fuera de ARCA`, c: [51, 65, 85] },
    { x: 165, lbl: `3. PASAMANO PROV. (${arca.cantPasamano} op.)`, val: fARS(arca.pasamanoUSD), sub: `${fUSD(arca.pasamanoUSD)} • No tocó tu cuenta`, c: [180, 83, 9] }
  ];
  colsArca.forEach(col => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(71, 85, 105);
    doc.text(col.lbl, col.x, y + 13.5, { align: 'center' });
    doc.setFontSize(9.8);
    doc.setTextColor(...col.c);
    doc.text(col.val, col.x, y + 20, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(col.sub, col.x, y + 25.2, { align: 'center' });
  });

  const txtMetodos = Array.isArray(b.desgloseMetodos) && b.desgloseMetodos.length > 0
    ? `Cobros de taller por medio: ${b.desgloseMetodos.map(m => `${m.metodo}: ${fARS(m.montoUSD)}`).join('  |  ')}`
    : 'Nota: Los ingresos en Billeteras ARCA reflejan los fondos acreditados en bancos y billeteras virtuales declaradas.';
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(doc.splitTextToSize(txtMetodos, 170)[0], 21, y + 31);

  // BLOQUE 4: PUENTE A CAJA REAL
  y = 161;
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(165, 180, 252);
  doc.roundedRect(15, y, 180, 24, 2.2, 2.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(55, 48, 163);
  doc.text('PUENTE A CAJA REAL (FLUJO DE EFECTIVO)', 20, y + 6.5);

  const colsCaja = [
    { x: 44, lbl: '1. AHORRO NETO GENERADO', val: fUSD(b.resultadoNetoUSD), c: b.resultadoNetoUSD >= 0 ? [4, 120, 87] : [190, 18, 60] },
    { x: 105, lbl: `2. PAGOS A DEUDAS (${b.detallePagosDeudas.length})`, val: `-${fUSD(b.pagosDeudasUSD)}`, c: [180, 83, 9] },
    { x: 166, lbl: '3. LIQUIDEZ LIBRE', val: fUSD(b.liquidezLibreUSD), c: [30, 41, 59] }
  ];
  colsCaja.forEach(col => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(100, 116, 139);
    doc.text(col.lbl, col.x, y + 13, { align: 'center' });
    doc.setFontSize(10);
    doc.setTextColor(...col.c);
    doc.text(col.val, col.x, y + 19.5, { align: 'center' });
  });

  // BLOQUE 5: FOTO PATRIMONIAL AL CIERRE (SEPARANDO SALDO ARCA vs EFECTIVO)
  y = 190;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(15, y, 180, 72, 2.2, 2.2, 'FD');
  doc.setFillColor(107, 33, 168);
  doc.rect(15, y, 2.6, 72, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(46, 16, 101);
  doc.text('FOTO PATRIMONIAL AL CIERRE', 22, y + 7.5);
  doc.setFontSize(10.5);
  doc.setTextColor(4, 120, 87);
  doc.text(`${fUSD(patrimonioNetoRealUSD)}  (${fARS(patrimonioNetoRealUSD)})`, 190, y + 8, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(22, y + 11.2, 190, y + 11.2);

  const filasPat = [
    { lbl: 'Saldo Líquido Total (Billeteras + Efectivo)', val: `${fUSD(tBillUSD)}  |  ${fARS(tBillUSD)}`, sub: false },
    { lbl: '   • En Billeteras Supervisadas ARCA', val: `${fUSD(tBillArcaUSD)}  |  ${fARS(tBillArcaUSD)}`, sub: true },
    { lbl: '   • En Efectivo / Billeteras No Supervisadas', val: `${fUSD(tBillNoArcaUSD)}  |  ${fARS(tBillNoArcaUSD)}`, sub: true },
    { lbl: 'Capital Físico en Stock (Repuestos)', val: `${fUSD(tStkUSD)}  |  ${fARS(tStkUSD)}`, sub: false },
    { lbl: 'Activos Físicos Declarados', val: `${fUSD(tActFisUSD)}  |  ${fARS(tActFisUSD)}`, sub: false },
    { lbl: 'En la Calle (Cuentas a Cobrar + Pend. Taller)', val: `${fUSD(tDeudCobUSD + tCobPendTallUSD)}  |  ${fARS(tDeudCobUSD + tCobPendTallUSD)}`, sub: false },
    { lbl: 'Deudas Pendientes a Otros', val: `-${fUSD(tDeudPenUSD)}  |  -${fARS(tDeudPenUSD)}`, sub: false }
  ];
  let yP = y + 17.2;
  filasPat.forEach(fp => {
    doc.setFont('helvetica', fp.sub ? 'italic' : 'normal');
    doc.setFontSize(fp.sub ? 7.3 : 7.8);
    doc.setTextColor(fp.sub ? 100 : 71, fp.sub ? 116 : 85, fp.sub ? 139 : 105);
    doc.text(fp.lbl, 22, yP);
    doc.setFont('helvetica', fp.sub ? 'normal' : 'bold');
    doc.setTextColor(fp.sub ? 51 : 15, fp.sub ? 65 : 23, fp.sub ? 85 : 42);
    doc.text(fp.val, 190, yP, { align: 'right' });
    yP += fp.sub ? 5.8 : 6.8;
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(22, y + 62.5, 190, y + 62.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(49, 46, 129);
  doc.text(`Cobertura Fijos: ${b.porcCoberturaFijos.toFixed(1)}%   |   Ratio Ganancia/Gasto: ${b.ratioGananciaGasto.toFixed(1)} a 1   |   Blindaje: ${b.mesesBlindaje.toFixed(1)} / 60 meses`, 105, y + 68, { align: 'center' });

  // PIE DE PÁGINA CONTABLE LIMPIO
  doc.setDrawColor(226, 232, 240);
  doc.line(15, 277, 195, 277);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(100, 116, 139);
  doc.text(`Reporte contable y patrimonial interno — Período: ${b.nombrePeriodoTexto} — Generado el ${fechaHoy}.`, 105, 284, { align: 'center' });

  entregarPDF(doc, `Cierre_Contable_${limpiarNombreArchivoPDF(b.nombrePeriodoTexto)}.pdf`);
};
