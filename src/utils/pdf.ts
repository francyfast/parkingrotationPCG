import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ExtractionRecord, RotationState } from '../types/parking';
import {
  buildCycleCoverage,
  formatItalianDate,
  formatItalianDateTime,
  formatSlotLabel,
  getExtractionKindLabel,
} from './rotation';

/**
 * Exports a clean 1-page printable bulletin board notice (Bacheca Condominiale)
 * for a single extraction.
 */
export function exportExtractionPdf(record: ExtractionRecord, state: RotationState): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const carMap = new Map(state.cars.map((c) => [c.id, c]));
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(20, 27, 36);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(state.settings.condoName || 'Condominio', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Avviso rotazione posti auto', 14, 23);

  // Right-aligned extraction code
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`Estrazione #${String(record.extractionNumber).padStart(4, '0')}`, pageWidth - 14, 15, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Ciclo ${record.cycleNumber} · Turno ${record.turnInCycle} di ${record.cycleLength}`,
    pageWidth - 14,
    23,
    { align: 'right' }
  );

  // Metadata summary row
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(9.5);
  const metaY = 44;
  doc.text(`Data: ${formatItalianDateTime(record.createdAt)}`, 14, metaY);
  doc.text(
    `Configurazione: ${record.spotCount} posti · ${record.carCount} auto · Passo +${record.shiftStep}`,
    pageWidth - 14,
    metaY,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Tipologia: ${getExtractionKindLabel(record.kind)}${record.note ? ` — ${record.note}` : ''}`, 14, metaY + 6);

  // Table 1: Physical parking spots
  const spotRows = Array.from({ length: record.spotCount }, (_, spotIdx) => {
    const carId = record.spotToCarId[spotIdx];
    const spotLabel = formatSlotLabel(spotIdx, record.spotCount);
    if (!carId) {
      return [spotLabel, 'Libero', '—', '—', '—', '—'];
    }
    const car = carMap.get(carId);
    const placement = record.placements.find((p) => p.carId === carId);
    const prevLabel =
      placement && placement.previousSlotIndex !== null
        ? formatSlotLabel(placement.previousSlotIndex, record.spotCount)
        : '—';
    const deltaLabel =
      placement && placement.delta !== null
        ? `+${placement.delta}`
        : record.kind === 'random_cycle'
          ? 'Casuale'
          : 'Inizio';

    return [
      spotLabel,
      car?.apartment || '—',
      car?.ownerName || '—',
      car ? `${car.label}${car.plate ? ` (${car.plate})` : ''}` : carId,
      prevLabel,
      deltaLabel,
    ];
  });

  autoTable(doc, {
    startY: metaY + 12,
    head: [['Posto', 'Appartamento', 'Nome e Cognome', 'Auto / Targa', 'Provenienza', 'Spostamento']],
    body: spotRows,
    theme: 'grid',
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 8.8,
      cellPadding: 3,
      textColor: [20, 27, 36],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 22 },
      1: { cellWidth: 26 },
      4: { cellWidth: 24 },
      5: { halign: 'center', cellWidth: 22 },
    },
  });

  // Table 2: Waiting area (only when cars > spots)
  if (record.waitingCarIds.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(146, 64, 14);
    doc.text('Auto in attesa per questo turno (fuori dai posti assegnati)', 14, finalY + 10);

    const waitRows = record.waitingCarIds.map((carId, idx) => {
      const car = carMap.get(carId);
      const placement = record.placements.find((p) => p.carId === carId);
      const prevLabel =
        placement && placement.previousSlotIndex !== null
          ? formatSlotLabel(placement.previousSlotIndex, record.spotCount)
          : '—';
      return [
        `Attesa ${String(idx + 1).padStart(2, '0')}`,
        car?.apartment || '—',
        car?.ownerName || '—',
        car ? `${car.label}${car.plate ? ` (${car.plate})` : ''}` : carId,
        prevLabel,
      ];
    });

    autoTable(doc, {
      startY: finalY + 14,
      head: [['Posizione', 'Appartamento', 'Nome e Cognome', 'Auto / Targa', 'Provenienza']],
      body: waitRows,
      theme: 'grid',
      headStyles: {
        fillColor: [180, 83, 9],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 9,
      },
      styles: {
        fontSize: 8.8,
        cellPadding: 3,
        textColor: [20, 27, 36],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
    });
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generato il ${formatItalianDate(new Date().toISOString())} · GiroPosti Condominio`,
    14,
    pageHeight - 10
  );
  doc.text('Documento da esporre in bacheca condominiale', pageWidth - 14, pageHeight - 10, {
    align: 'right',
  });

  const num = String(record.extractionNumber).padStart(4, '0');
  doc.save(`avviso_rotazione_${num}_c${String(record.cycleNumber).padStart(2, '0')}_t${String(record.turnInCycle).padStart(2, '0')}.pdf`);
}

/**
 * Exports a comprehensive multi-section PDF report containing:
 * - Current cycle coverage summary table
 * - Complete chronological extraction history log
 */
export function exportSummaryReportPdf(state: RotationState): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const latest = state.history[state.history.length - 1];
  const activeCycle = latest?.cycleNumber ?? 1;
  const coverage = buildCycleCoverage(state, activeCycle);

  doc.setFillColor(20, 27, 36);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${state.settings.condoName} — Riepilogo cicli e storico`, 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Posti: ${state.settings.spotCount} · Auto: ${state.cars.length} · Passo: +${state.settings.shiftStep} · Estrazioni registrate: ${state.history.length}`,
    14,
    21
  );
  doc.text(`Ciclo corrente: ${activeCycle}`, pageWidth - 14, 13, { align: 'right' });

  // Section 1: Coverage Matrix for active cycle
  doc.setTextColor(20, 27, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Matrice di copertura — Ciclo ${activeCycle} (${coverage.extractionsInCycle.length}/${coverage.cycleLength} turni)`, 14, 38);

  const slotHeaders = Array.from({ length: coverage.cycleLength }, (_, i) =>
    i < coverage.spotCount ? `P${i + 1}` : `A${i - coverage.spotCount + 1}`
  );

  const matrixRows = state.cars.map((car) => {
    const visitedMap = coverage.matrix[car.id] || {};
    const cells = Array.from({ length: coverage.cycleLength }, (_, slotIdx) => {
      const extNum = visitedMap[slotIdx];
      return extNum !== undefined ? `#${extNum}` : '—';
    });
    const pct = Math.round(((coverage.totalVisitedByCar[car.id] ?? 0) / coverage.cycleLength) * 100);
    return [`${car.apartment} · ${car.ownerName}`, ...cells, `${pct}%`];
  });

  autoTable(doc, {
    startY: 42,
    head: [['Auto / Condomino', ...slotHeaders, 'Copertura']],
    body: matrixRows,
    theme: 'grid',
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: 255,
      fontSize: 7.5,
      halign: 'center',
    },
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
      halign: 'center',
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 48 },
    },
  });

  // Section 2: Chronological History Log
  doc.addPage('a4', 'landscape');
  doc.setTextColor(20, 27, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Cronologia completa delle estrazioni', 14, 18);

  const historyRows = [...state.history]
    .reverse()
    .map((rec) => [
      `#${String(rec.extractionNumber).padStart(4, '0')}`,
      `Ciclo ${rec.cycleNumber}`,
      `${rec.turnInCycle} / ${rec.cycleLength}`,
      formatItalianDateTime(rec.createdAt),
      getExtractionKindLabel(rec.kind),
      `${rec.spotCount} posti / ${rec.carCount} auto`,
      rec.note || '—',
    ]);

  autoTable(doc, {
    startY: 24,
    head: [['Estrazione', 'Ciclo', 'Turno', 'Data e ora', 'Tipo', 'Configurazione', 'Nota']],
    body: historyRows,
    theme: 'striped',
    headStyles: {
      fillColor: [20, 27, 36],
      textColor: 255,
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8.2,
      cellPadding: 2.8,
    },
  });

  doc.save(`riepilogo_rotazioni_${new Date().toISOString().slice(0, 10)}.pdf`);
}
