import JSZip from 'jszip';
import {
  AppSettings,
  CarEntry,
  CarPlacement,
  ExtractionKind,
  ExtractionRecord,
  ImportReport,
  RotationState,
} from '../types/parking';
import { CAR_PALETTE, formatSlotLabel } from './rotation';

const BOM = '\uFEFF';
const SEP = ';'; // Standard Excel-friendly separator for Italian locale

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(SEP) || str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowToCsv(cells: (string | number | boolean | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(SEP);
}

/**
 * Generates predictable numbered filenames so a local folder stays cleanly ordered.
 * Example: 0001_estrazione_c01_t01.csv
 */
export function getConfigCsvFilename(): string {
  return '00_configurazione_auto.csv';
}

export function getExtractionCsvFilename(record: ExtractionRecord): string {
  const num = String(record.extractionNumber).padStart(4, '0');
  const cyc = String(record.cycleNumber).padStart(2, '0');
  const turn = String(record.turnInCycle).padStart(2, '0');
  return `${num}_estrazione_c${cyc}_t${turn}.csv`;
}

export function getFullHistoryCsvFilename(): string {
  return 'storico_completo_rotazioni.csv';
}

/**
 * Serializes settings + car registry into 00_configurazione_auto.csv
 */
export function buildConfigCsv(state: RotationState): string {
  const lines: string[] = [];
  lines.push('#GIROPOSTI_CONFIG;v1');
  lines.push(rowToCsv(['CONDOMINIO', state.settings.condoName]));
  lines.push(rowToCsv(['POSTI_AUTO', state.settings.spotCount]));
  lines.push(rowToCsv(['PASSO_ROTAZIONE', state.settings.shiftStep]));
  lines.push(rowToCsv(['ESPORTATO_IL', new Date().toISOString()]));
  lines.push('');
  lines.push(rowToCsv(['ID_AUTO', 'ETICHETTA', 'APPARTAMENTO', 'NOME_COGNOME', 'TARGA', 'MODELLO', 'COLORE']));

  for (const car of state.cars) {
    lines.push(
      rowToCsv([car.id, car.label, car.apartment, car.ownerName, car.plate, car.model, car.color])
    );
  }

  return BOM + lines.join('\r\n');
}

/**
 * Serializes a single ExtractionRecord into a numbered self-contained CSV file.
 * Contains metadata header rows (#GIROPOSTI_ESTRAZIONE) so importing multiple files
 * reconstructs the entire history and base positions with zero data loss.
 */
export function buildExtractionCsv(record: ExtractionRecord, cars: CarEntry[], condoName: string): string {
  const carMap = new Map(cars.map((c) => [c.id, c]));
  const lines: string[] = [];

  lines.push('#GIROPOSTI_ESTRAZIONE;v1');
  lines.push(rowToCsv(['CONDOMINIO', condoName]));
  lines.push(rowToCsv(['ESTRAZIONE_N', record.extractionNumber]));
  lines.push(rowToCsv(['CICLO_N', record.cycleNumber]));
  lines.push(rowToCsv(['TURNO_NEL_CICLO', record.turnInCycle]));
  lines.push(rowToCsv(['LUNGHEZZA_CICLO', record.cycleLength]));
  lines.push(rowToCsv(['POSTI_AUTO', record.spotCount]));
  lines.push(rowToCsv(['NUMERO_AUTO', record.carCount]));
  lines.push(rowToCsv(['PASSO_ROTAZIONE', record.shiftStep]));
  lines.push(rowToCsv(['TIPO', record.kind]));
  lines.push(rowToCsv(['DATA_ORA', record.createdAt]));
  lines.push(rowToCsv(['NOTA', record.note]));
  lines.push('');
  lines.push(
    rowToCsv([
      'POSIZIONE_INDEX',
      'POSIZIONE_LABEL',
      'STATO',
      'ID_AUTO',
      'ETICHETTA',
      'APPARTAMENTO',
      'NOME_COGNOME',
      'TARGA',
      'POSIZIONE_PREC_INDEX',
      'SPOSTAMENTO',
      'BASE_INDEX_CICLO',
    ])
  );

  const sortedPlacements = [...record.placements].sort((a, b) => a.slotIndex - b.slotIndex);
  for (const p of sortedPlacements) {
    const car = carMap.get(p.carId);
    const baseIdx = record.basePositions[p.carId] ?? 0;
    lines.push(
      rowToCsv([
        p.slotIndex + 1,
        formatSlotLabel(p.slotIndex, record.spotCount),
        p.isWaiting ? 'IN_ATTESA' : 'PARCHEGGIATO',
        p.carId,
        car?.label ?? p.carId,
        car?.apartment ?? '',
        car?.ownerName ?? '',
        car?.plate ?? '',
        p.previousSlotIndex !== null ? p.previousSlotIndex + 1 : '',
        p.delta !== null ? `+${p.delta}` : '',
        baseIdx,
      ])
    );
  }

  return BOM + lines.join('\r\n');
}

/**
 * Serializes all extractions into a flat reporting CSV suitable for Excel pivot/filtering.
 */
export function buildFullHistoryCsv(state: RotationState): string {
  const carMap = new Map(state.cars.map((c) => [c.id, c]));
  const lines: string[] = [];
  lines.push(
    rowToCsv([
      'ESTRAZIONE_N',
      'CICLO',
      'TURNO',
      'LUNGHEZZA_CICLO',
      'DATA_ORA',
      'TIPO',
      'NOTA',
      'POSIZIONE',
      'STATO',
      'APPARTAMENTO',
      'NOME_COGNOME',
      'AUTO',
      'TARGA',
      'SPOSTAMENTO',
    ])
  );

  for (const rec of state.history) {
    const sorted = [...rec.placements].sort((a, b) => a.slotIndex - b.slotIndex);
    for (const p of sorted) {
      const car = carMap.get(p.carId);
      lines.push(
        rowToCsv([
          rec.extractionNumber,
          rec.cycleNumber,
          rec.turnInCycle,
          rec.cycleLength,
          rec.createdAt,
          rec.kind,
          rec.note,
          formatSlotLabel(p.slotIndex, rec.spotCount),
          p.isWaiting ? 'In attesa' : 'Parcheggiato',
          car?.apartment ?? '',
          car?.ownerName ?? '',
          car?.label ?? p.carId,
          car?.plate ?? '',
          p.delta !== null ? `+${p.delta}` : '',
        ])
      );
    }
  }

  return BOM + lines.join('\r\n');
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsvString(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

/**
 * Packages 00_configurazione_auto.csv + every numbered extraction CSV +
 * summary CSV inside one downloadable ZIP archive replicating the user's folder.
 */
export async function downloadArchiveZip(state: RotationState): Promise<string> {
  const zip = new JSZip();
  const folderName = `giroposti_archivio_${new Date().toISOString().slice(0, 10)}`;
  const folder = zip.folder(folderName) ?? zip;

  folder.file(getConfigCsvFilename(), buildConfigCsv(state));

  const estrazioniFolder = folder.folder('estrazioni') ?? folder;
  for (const rec of state.history) {
    estrazioniFolder.file(
      getExtractionCsvFilename(rec),
      buildExtractionCsv(rec, state.cars, state.settings.condoName)
    );
  }

  folder.file(getFullHistoryCsvFilename(), buildFullHistoryCsv(state));

  const readme = [
    'ARCHIVIO GIROPOSTI CONDOMINIO',
    '==============================',
    `Condominio: ${state.settings.condoName}`,
    `Posti auto: ${state.settings.spotCount}`,
    `Auto registrate: ${state.cars.length}`,
    `Passo rotazione: +${state.settings.shiftStep}`,
    `Estrazioni salvate: ${state.history.length}`,
    '',
    'STRUTTURA:',
    `- ${getConfigCsvFilename()}: impostazioni e anagrafica auto/condomini`,
    '- estrazioni/0001_estrazione_c01_t01.csv ...: una scheda CSV numerata per ogni estrazione',
    `- ${getFullHistoryCsvFilename()}: riepilogo tabellare unico per Excel`,
    '',
    'PER RIPRISTINARE O CONDIVIDERE:',
    'Nell\'app apri "Archivio e Report" -> "Importa file CSV" e seleziona',
    'insieme il file 00_configurazione_auto.csv e tutti i file CSV nella cartella estrazioni/.',
  ].join('\r\n');
  folder.file('LEGGIMI.txt', BOM + readme);

  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${folderName}.zip`;
  triggerDownload(blob, filename);
  return filename;
}

// =========================================================================
// Robust CSV Parser (auto-detects `;` vs `,`, handles quotes & UTF-8 BOM)
// =========================================================================

function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).slice(0, 6).join('\n');
  const semis = (firstLines.match(/;/g) || []).length;
  const commas = (firstLines.match(/,/g) || []).length;
  return semis >= commas ? ';' : ',';
}

function parseCsvLines(rawText: string): string[][] {
  const clean = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell !== ''));
}

function parseConfigRows(rows: string[][]): { settings: Partial<AppSettings>; cars: CarEntry[] } {
  const settings: Partial<AppSettings> = {};
  const cars: CarEntry[] = [];
  let tableHeaderIdx = -1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const key = (r[0] || '').toUpperCase();
    if (key === 'CONDOMINIO' && r[1]) settings.condoName = r[1];
    else if (key === 'POSTI_AUTO' && r[1]) settings.spotCount = Math.max(1, parseInt(r[1], 10) || 1);
    else if (key === 'PASSO_ROTAZIONE' && r[1]) settings.shiftStep = Math.max(1, parseInt(r[1], 10) || 3);
    else if (key === 'ID_AUTO') {
      tableHeaderIdx = i;
      break;
    }
  }

  if (tableHeaderIdx !== -1) {
    const headers = rows[tableHeaderIdx].map((h) => h.toUpperCase());
    const col = (name: string) => headers.indexOf(name);
    for (let i = tableHeaderIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const id = r[col('ID_AUTO')] || `CAR-${String(i).padStart(3, '0')}`;
      if (!id) continue;
      cars.push({
        id,
        label: r[col('ETICHETTA')] || `Auto ${String(cars.length + 1).padStart(2, '0')}`,
        apartment: r[col('APPARTAMENTO')] || '',
        ownerName: r[col('NOME_COGNOME')] || '',
        plate: r[col('TARGA')] || '',
        model: r[col('MODELLO')] || '',
        color: r[col('COLORE')] || CAR_PALETTE[cars.length % CAR_PALETTE.length],
      });
    }
  }

  return { settings, cars };
}

function parseExtractionRows(rows: string[][], filename: string): ExtractionRecord | null {
  const meta: Record<string, string> = {};
  let headerIdx = -1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const key = (r[0] || '').toUpperCase();
    if (key === 'POSIZIONE_INDEX') {
      headerIdx = i;
      break;
    }
    if (key && r[1] !== undefined) {
      meta[key] = r[1];
    }
  }

  if (headerIdx === -1) return null;

  const headers = rows[headerIdx].map((h) => h.toUpperCase());
  const col = (name: string) => headers.indexOf(name);

  const fileNumMatch = filename.match(/(\d{1,6})/);
  const fallbackNum = fileNumMatch ? parseInt(fileNumMatch[1], 10) : 1;

  const extractionNumber = parseInt(meta['ESTRAZIONE_N'] || '', 10) || fallbackNum;
  const cycleNumber = parseInt(meta['CICLO_N'] || '', 10) || 1;
  const turnInCycle = parseInt(meta['TURNO_NEL_CICLO'] || '', 10) || 1;
  const spotCount = Math.max(1, parseInt(meta['POSTI_AUTO'] || '', 10) || 1);
  const shiftStep = Math.max(1, parseInt(meta['PASSO_ROTAZIONE'] || '', 10) || 3);
  const createdAt = meta['DATA_ORA'] || new Date().toISOString();
  const note = meta['NOTA'] || '';
  const rawKind = (meta['TIPO'] || 'step') as ExtractionKind;
  const validKinds: ExtractionKind[] = ['initial', 'step', 'orbit_shift', 'random_cycle'];
  const kind: ExtractionKind = validKinds.includes(rawKind) ? rawKind : 'step';

  const placements: CarPlacement[] = [];
  const basePositions: Record<string, number> = {};

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const carId = r[col('ID_AUTO')];
    if (!carId) continue;

    const slot1Based = parseInt(r[col('POSIZIONE_INDEX')] || '1', 10);
    const slotIndex = Math.max(0, (Number.isNaN(slot1Based) ? 1 : slot1Based) - 1);
    const statoRaw = (r[col('STATO')] || '').toUpperCase();
    const isWaiting = statoRaw === 'IN_ATTESA' || slotIndex >= spotCount;
    const prevRaw = r[col('POSIZIONE_PREC_INDEX')];
    const previousSlotIndex = prevRaw ? Math.max(0, parseInt(prevRaw, 10) - 1) : null;
    const deltaRaw = (r[col('SPOSTAMENTO')] || '').replace('+', '').trim();
    const delta = deltaRaw !== '' && !Number.isNaN(Number(deltaRaw)) ? Number(deltaRaw) : null;
    const baseRaw = r[col('BASE_INDEX_CICLO')];
    basePositions[carId] = baseRaw !== '' && !Number.isNaN(Number(baseRaw)) ? Number(baseRaw) : slotIndex;

    placements.push({
      carId,
      slotIndex,
      isWaiting,
      previousSlotIndex,
      delta,
    });
  }

  if (placements.length === 0) return null;

  const carCount = parseInt(meta['NUMERO_AUTO'] || '', 10) || placements.length;
  const cycleLength = parseInt(meta['LUNGHEZZA_CICLO'] || '', 10) || Math.max(spotCount, carCount);

  const spotToCarId: (string | null)[] = Array(spotCount).fill(null);
  const waiting: { slotIndex: number; carId: string }[] = [];
  for (const p of placements) {
    if (p.slotIndex < spotCount) {
      spotToCarId[p.slotIndex] = p.carId;
    } else {
      waiting.push({ slotIndex: p.slotIndex, carId: p.carId });
    }
  }
  waiting.sort((a, b) => a.slotIndex - b.slotIndex);

  return {
    extractionNumber,
    cycleNumber,
    turnInCycle,
    cycleLength,
    spotCount,
    carCount,
    shiftStep,
    createdAt,
    note,
    kind,
    basePositions,
    placements,
    spotToCarId,
    waitingCarIds: waiting.map((w) => w.carId),
  };
}

/**
 * Imports multiple CSV files (config + numbered extraction CSVs) OR a ZIP archive
 * produced by this application and merges/reconstructs the complete RotationState.
 */
export async function importArchiveFiles(
  files: File[],
  currentState: RotationState
): Promise<{ nextState: RotationState | null; report: ImportReport }> {
  const skippedFiles: string[] = [];
  const warnings: string[] = [];
  let loadedSettings: Partial<AppSettings> = {};
  let loadedCars: CarEntry[] | null = null;
  const loadedExtractions: ExtractionRecord[] = [];
  let configLoaded = false;

  // Support both raw CSV files and ZIP archives
  const csvEntries: { name: string; content: string }[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.zip')) {
      try {
        const zip = await JSZip.loadAsync(file);
        const names = Object.keys(zip.files).sort();
        for (const name of names) {
          const entry = zip.files[name];
          if (!entry.dir && name.toLowerCase().endsWith('.csv')) {
            const content = await entry.async('string');
            csvEntries.push({ name: name.split('/').pop() || name, content });
          }
        }
      } catch {
        skippedFiles.push(file.name);
        warnings.push(`Impossibile aprire l'archivio ZIP: ${file.name}`);
      }
    } else if (lower.endsWith('.csv')) {
      const content = await file.text();
      csvEntries.push({ name: file.name, content });
    } else {
      skippedFiles.push(file.name);
    }
  }

  for (const item of csvEntries) {
    const rows = parseCsvLines(item.content);
    if (rows.length === 0) {
      skippedFiles.push(item.name);
      continue;
    }

    const firstCell = (rows[0][0] || '').toUpperCase();
    const isConfig =
      firstCell.includes('GIROPOSTI_CONFIG') ||
      item.name.toLowerCase().includes('config');
    const isExtraction =
      firstCell.includes('GIROPOSTI_ESTRAZIONE') ||
      rows.some((r) => (r[0] || '').toUpperCase() === 'POSIZIONE_INDEX');

    if (isConfig) {
      const parsed = parseConfigRows(rows);
      loadedSettings = { ...loadedSettings, ...parsed.settings };
      if (parsed.cars.length > 0) {
        loadedCars = parsed.cars;
      }
      configLoaded = true;
    } else if (isExtraction) {
      const rec = parseExtractionRows(rows, item.name);
      if (rec) {
        loadedExtractions.push(rec);
      } else {
        skippedFiles.push(item.name);
        warnings.push(`Struttura non valida in ${item.name}`);
      }
    } else {
      skippedFiles.push(item.name);
    }
  }

  if (!configLoaded && loadedExtractions.length === 0) {
    return {
      nextState: null,
      report: {
        success: false,
        configLoaded: false,
        extractionsLoaded: 0,
        skippedFiles,
        warnings,
        error:
          'Nessun file valido trovato. Seleziona 00_configurazione_auto.csv e/o i file CSV delle estrazioni numerate.',
      },
    };
  }

  // Deduplicate & sort extractions chronologically by extractionNumber
  const dedupedMap = new Map<number, ExtractionRecord>();
  for (const rec of loadedExtractions) {
    dedupedMap.set(rec.extractionNumber, rec);
  }
  const sortedHistory = Array.from(dedupedMap.values()).sort(
    (a, b) => a.extractionNumber - b.extractionNumber
  );

  const nextSettings: AppSettings = {
    condoName: loadedSettings.condoName ?? currentState.settings.condoName,
    spotCount: loadedSettings.spotCount ?? sortedHistory[sortedHistory.length - 1]?.spotCount ?? currentState.settings.spotCount,
    shiftStep: loadedSettings.shiftStep ?? sortedHistory[sortedHistory.length - 1]?.shiftStep ?? currentState.settings.shiftStep,
  };

  let nextCars: CarEntry[] = loadedCars ?? currentState.cars;

  // If no config file was supplied, ensure cars list contains every car referenced in extractions
  if (!loadedCars && sortedHistory.length > 0) {
    const existingIds = new Set(nextCars.map((c) => c.id));
    const missing = new Set<string>();
    for (const rec of sortedHistory) {
      for (const p of rec.placements) {
        if (!existingIds.has(p.carId)) missing.add(p.carId);
      }
    }
    if (missing.size > 0) {
      warnings.push(
        `Alcune auto (${missing.size}) presenti nelle estrazioni non erano nel registro corrente. Carica anche 00_configurazione_auto.csv per nomi e appartamenti completi.`
      );
      nextCars = [
        ...nextCars,
        ...Array.from(missing).map((id, i) => ({
          id,
          label: id,
          plate: '',
          apartment: '—',
          ownerName: 'Da assegnare',
          model: '',
          color: CAR_PALETTE[(nextCars.length + i) % CAR_PALETTE.length],
        })),
      ];
    }
  }

  const nextState: RotationState = {
    version: 1,
    settings: nextSettings,
    cars: nextCars,
    history: sortedHistory.length > 0 ? sortedHistory : currentState.history,
    lastSavedAt: new Date().toISOString(),
  };

  return {
    nextState,
    report: {
      success: true,
      configLoaded,
      extractionsLoaded: sortedHistory.length,
      skippedFiles,
      warnings,
    },
  };
}
