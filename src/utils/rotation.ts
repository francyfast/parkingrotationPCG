import {
  AppSettings,
  CarEntry,
  CarPlacement,
  ExtractionKind,
  ExtractionRecord,
  OrbitMathInfo,
  RotationState,
} from '../types/parking';

export const CAR_PALETTE = [
  '#2563EB', // Cobalt
  '#0F766E', // Deep Teal
  '#B45309', // Warm Amber
  '#4F46E5', // Indigo
  '#BE123C', // Crimson
  '#0369A1', // Ocean
  '#4D7C0F', // Olive
  '#7C3AED', // Plum
  '#C2410C', // Rust
  '#334155', // Slate
  '#0E7490', // Cyan Slate
  '#6D28D9', // Violet
];

const DEFAULT_NAMES = [
  { name: 'Marco Bianchi', apt: 'Int. 1', model: 'Fiat Panda', plate: 'FR 412 KM' },
  { name: 'Elena Conti', apt: 'Int. 2', model: 'Volkswagen Golf', plate: 'GE 805 LP' },
  { name: 'Luca Ferrari', apt: 'Int. 3', model: 'Toyota Yaris', plate: 'GB 193 NR' },
  { name: 'Chiara Moretti', apt: 'Int. 4', model: 'Renault Clio', plate: 'GD 527 ST' },
  { name: 'Davide Esposito', apt: 'Int. 5', model: 'Peugeot 208', plate: 'GF 248 BV' },
  { name: 'Sara Lombardi', apt: 'Int. 6', model: 'Dacia Sandero', plate: 'GG 904 WX' },
  { name: 'Matteo Gallo', apt: 'Int. 7', model: 'Hyundai i20', plate: 'EC 331 ZP' },
  { name: 'Giulia Rizzo', apt: 'Int. 8', model: 'Ford Fiesta', plate: 'GA 618 JH' },
  { name: 'Andrea De Luca', apt: 'Int. 9', model: 'Opel Corsa', plate: 'GC 772 MQ' },
  { name: 'Valentina Greco', apt: 'Int. 10', model: 'Lancia Ypsilon', plate: 'GH 159 CD' },
];

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.floor(a));
  let y = Math.abs(Math.floor(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Generates the exact ordered sequence of offsets (length === cycleLength)
 * moving by `shiftStep` modulo `cycleLength`.
 * If gcd(shiftStep, cycleLength) > 1 (e.g. 12 spots with step +3),
 * each sub-orbit shifts by +1 so every car visits EVERY single slot
 * exactly once before the cycle resets with a random layout.
 */
export function computeOrbitMath(spotCount: number, carCount: number, shiftStep: number): OrbitMathInfo {
  const cycleLength = Math.max(1, spotCount, carCount);
  const safeStep = Math.max(1, Math.floor(shiftStep) || 3);
  const effectiveStep = safeStep % cycleLength === 0 ? cycleLength : safeStep % cycleLength;
  const g = gcd(effectiveStep, cycleLength);
  const orbitLength = cycleLength / g;
  const orbitCount = g;

  const offsets: number[] = [];
  for (let t = 0; t < cycleLength; t++) {
    const orbitIdx = Math.floor(t / orbitLength);
    const inOrbitIdx = t % orbitLength;
    const offset = (inOrbitIdx * effectiveStep + orbitIdx) % cycleLength;
    offsets.push(offset);
  }

  return {
    cycleLength,
    shiftStep: safeStep,
    gcdValue: g,
    orbitLength,
    orbitCount,
    isCoprime: g === 1,
    offsets,
  };
}

/**
 * Fisher-Yates unbiased shuffle.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Assigns each car a random unique starting slot inside 0 .. cycleLength - 1.
 */
export function createRandomBasePositions(cars: CarEntry[], spotCount: number): Record<string, number> {
  const cycleLength = Math.max(1, spotCount, cars.length);
  const slots = Array.from({ length: cycleLength }, (_, i) => i);
  const shuffledSlots = shuffleArray(slots);
  const basePositions: Record<string, number> = {};
  cars.forEach((car, idx) => {
    basePositions[car.id] = shuffledSlots[idx];
  });
  return basePositions;
}

/**
 * Formats a physical spot index (0-based) or waiting index into human Italian label.
 */
export function formatSlotLabel(slotIndex: number, spotCount: number): string {
  if (slotIndex < spotCount) {
    return `Posto ${String(slotIndex + 1).padStart(2, '0')}`;
  }
  return `Attesa ${String(slotIndex - spotCount + 1).padStart(2, '0')}`;
}

export function formatSlotShort(slotIndex: number, spotCount: number): string {
  if (slotIndex < spotCount) {
    return `P${String(slotIndex + 1).padStart(2, '0')}`;
  }
  return `A${String(slotIndex - spotCount + 1).padStart(2, '0')}`;
}

/**
 * Builds an ExtractionRecord from explicit base positions and turnInCycle (1-based).
 */
export function buildExtractionRecord(params: {
  extractionNumber: number;
  cycleNumber: number;
  turnInCycle: number;
  settings: AppSettings;
  cars: CarEntry[];
  basePositions: Record<string, number>;
  previousRecord: ExtractionRecord | null;
  kind: ExtractionKind;
  note?: string;
  createdAt?: string;
}): ExtractionRecord {
  const {
    extractionNumber,
    cycleNumber,
    turnInCycle,
    settings,
    cars,
    basePositions,
    previousRecord,
    kind,
    note = '',
    createdAt = new Date().toISOString(),
  } = params;

  const spotCount = Math.max(1, settings.spotCount);
  const carCount = cars.length;
  const math = computeOrbitMath(spotCount, carCount, settings.shiftStep);
  const offsetIndex = Math.min(Math.max(0, turnInCycle - 1), math.offsets.length - 1);
  const offset = math.offsets[offsetIndex];

  const prevSlotByCar: Record<string, number> = {};
  if (previousRecord) {
    for (const p of previousRecord.placements) {
      prevSlotByCar[p.carId] = p.slotIndex;
    }
  }

  const placements: CarPlacement[] = cars.map((car) => {
    const base = basePositions[car.id] ?? 0;
    const slotIndex = (base + offset) % math.cycleLength;
    const prev = prevSlotByCar[car.id] ?? null;
    const isWaiting = slotIndex >= spotCount;

    let delta: number | null = null;
    if (prev !== null && kind !== 'random_cycle' && kind !== 'initial') {
      delta = (slotIndex - prev + math.cycleLength) % math.cycleLength;
    }

    return {
      carId: car.id,
      slotIndex,
      isWaiting,
      previousSlotIndex: prev,
      delta,
    };
  });

  const spotToCarId: (string | null)[] = Array(spotCount).fill(null);
  const waitingEntries: { slotIndex: number; carId: string }[] = [];

  for (const p of placements) {
    if (p.slotIndex < spotCount) {
      spotToCarId[p.slotIndex] = p.carId;
    } else {
      waitingEntries.push({ slotIndex: p.slotIndex, carId: p.carId });
    }
  }

  waitingEntries.sort((a, b) => a.slotIndex - b.slotIndex);

  return {
    extractionNumber,
    cycleNumber,
    turnInCycle,
    cycleLength: math.cycleLength,
    spotCount,
    carCount,
    shiftStep: settings.shiftStep,
    createdAt,
    note,
    kind,
    basePositions: { ...basePositions },
    placements,
    spotToCarId,
    waitingCarIds: waitingEntries.map((w) => w.carId),
  };
}

/**
 * Computes the next extraction from the current state.
 * Automatically detects end-of-cycle and starts a fresh cycle with random placement.
 */
export function generateNextExtraction(
  state: RotationState,
  options?: { forceNewRandomCycle?: boolean; note?: string }
): ExtractionRecord {
  const { settings, cars, history } = state;
  const latest = history.length > 0 ? history[history.length - 1] : null;
  const nextNumber = latest ? latest.extractionNumber + 1 : 1;
  const math = computeOrbitMath(settings.spotCount, cars.length, settings.shiftStep);

  // Check whether configuration changed (spotCount, carCount, shiftStep, or missing car IDs)
  const configChanged =
    !latest ||
    latest.spotCount !== settings.spotCount ||
    latest.carCount !== cars.length ||
    latest.shiftStep !== settings.shiftStep ||
    cars.some((c) => latest.basePositions[c.id] === undefined);

  if (!latest) {
    const basePositions = createRandomBasePositions(cars, settings.spotCount);
    return buildExtractionRecord({
      extractionNumber: nextNumber,
      cycleNumber: 1,
      turnInCycle: 1,
      settings,
      cars,
      basePositions,
      previousRecord: null,
      kind: 'initial',
      note: options?.note ?? 'Partenza casuale · Turno 1',
    });
  }

  const turnsFinished = latest.turnInCycle >= math.cycleLength;
  const restartTurns = Boolean(options?.forceNewRandomCycle) || turnsFinished || configChanged;

  if (restartTurns) {
    const basePositions = createRandomBasePositions(cars, settings.spotCount);
    const defaultNote = options?.forceNewRandomCycle
      ? 'Nuova partenza casuale'
      : configChanged
        ? 'Ripartenza casuale (parametri aggiornati)'
        : 'Nuova partenza casuale (tutti i posti occupati una volta)';

    return buildExtractionRecord({
      extractionNumber: nextNumber,
      cycleNumber: latest.cycleNumber + 1,
      turnInCycle: 1,
      settings,
      cars,
      basePositions,
      previousRecord: latest,
      kind: 'random_cycle',
      note: options?.note ?? defaultNote,
    });
  }

  const nextTurn = latest.turnInCycle + 1;
  const prevOffset = math.offsets[latest.turnInCycle - 1];
  const nextOffset = math.offsets[nextTurn - 1];
  const actualDelta = (nextOffset - prevOffset + math.cycleLength) % math.cycleLength;
  const effectiveStep =
    settings.shiftStep % math.cycleLength === 0
      ? math.cycleLength
      : settings.shiftStep % math.cycleLength;
  const kind: ExtractionKind = actualDelta === effectiveStep ? 'step' : 'orbit_shift';

  const defaultNote =
    kind === 'step'
      ? `Traslazione +${actualDelta} posizioni`
      : `Slittamento +${actualDelta} per coprire tutti i posti`;

  return buildExtractionRecord({
    extractionNumber: nextNumber,
    cycleNumber: latest.cycleNumber,
    turnInCycle: nextTurn,
    settings,
    cars,
    basePositions: latest.basePositions,
    previousRecord: latest,
    kind,
    note: options?.note ?? defaultNote,
  });
}

/**
 * Creates a clean car entry for a given 1-based sequence index.
 */
export function createCarEntry(index1Based: number): CarEntry {
  const padded = String(index1Based).padStart(2, '0');
  const template = DEFAULT_NAMES[index1Based - 1];
  return {
    id: `CAR-${String(index1Based).padStart(3, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    label: `Auto ${padded}`,
    plate: template?.plate ?? '',
    apartment: template?.apt ?? `Int. ${index1Based}`,
    ownerName: template?.name ?? `Condomino ${index1Based}`,
    model: template?.model ?? '',
    color: CAR_PALETTE[(index1Based - 1) % CAR_PALETTE.length],
  };
}

/**
 * Resizes the car array to targetCount while keeping existing resident entries intact.
 */
export function resizeCarList(cars: CarEntry[], targetCount: number): CarEntry[] {
  const clamped = Math.max(1, Math.min(80, Math.floor(targetCount) || 1));
  if (clamped === cars.length) return cars;
  if (clamped < cars.length) return cars.slice(0, clamped);
  const next = [...cars];
  for (let i = cars.length + 1; i <= clamped; i++) {
    next.push(createCarEntry(i));
  }
  return next;
}

/**
 * Default realistic Italian condominium dataset (10 spots, 10 cars, step +3).
 * Note: gcd(3, 10) = 1, so every single click translates +3 and covers all 10 spots in 10 turns!
 */
export function createInitialState(): RotationState {
  const settings: AppSettings = {
    condoName: 'Condominio Parco Verde',
    spotCount: 10,
    shiftStep: 3,
  };

  const cars: CarEntry[] = Array.from({ length: 10 }, (_, idx) => {
    const sample = DEFAULT_NAMES[idx];
    const num = String(idx + 1).padStart(2, '0');
    return {
      id: `CAR-${String(idx + 1).padStart(3, '0')}`,
      label: `Auto ${num}`,
      plate: sample.plate,
      apartment: sample.apt,
      ownerName: sample.name,
      model: sample.model,
      color: CAR_PALETTE[idx % CAR_PALETTE.length],
    };
  });

  // Randomized starting order right from the very first launch
  const basePositions = createRandomBasePositions(cars, settings.spotCount);

  const firstExtraction = buildExtractionRecord({
    extractionNumber: 1,
    cycleNumber: 1,
    turnInCycle: 1,
    settings,
    cars,
    basePositions,
    previousRecord: null,
    kind: 'initial',
    note: 'Partenza casuale · Turno 1',
  });

  return {
    version: 1,
    settings,
    cars,
    history: [firstExtraction],
    lastSavedAt: new Date().toISOString(),
  };
}

/**
 * Resets all turn counts and extraction history back to #0001 (Turno 1)
 * with a fresh random arrangement, while KEEPING settings and all cars/owners intact.
 */
export function createResetTurnState(state: RotationState): RotationState {
  const basePositions = createRandomBasePositions(state.cars, state.settings.spotCount);
  const firstExtraction = buildExtractionRecord({
    extractionNumber: 1,
    cycleNumber: 1,
    turnInCycle: 1,
    settings: state.settings,
    cars: state.cars,
    basePositions,
    previousRecord: null,
    kind: 'initial',
    note: 'Partenza casuale · Turno 1 (azzerato)',
  });

  return {
    ...state,
    history: [firstExtraction],
    lastSavedAt: new Date().toISOString(),
  };
}

/**
 * Builds the coverage matrix for a specific cycle number.
 * Returns for every carId -> map of slotIndex -> extractionNumber when visited in that cycle.
 */
export interface CycleCoverageData {
  cycleNumber: number;
  cycleLength: number;
  spotCount: number;
  extractionsInCycle: ExtractionRecord[];
  matrix: Record<string, Record<number, number>>; // carId -> slotIndex -> extractionNumber
  totalVisitedByCar: Record<string, number>;
  parkedTurnsByCar: Record<string, number>;
  waitingTurnsByCar: Record<string, number>;
}

export function buildCycleCoverage(state: RotationState, cycleNumber: number): CycleCoverageData {
  const extractionsInCycle = state.history.filter((h) => h.cycleNumber === cycleNumber);
  const lastInCycle = extractionsInCycle[extractionsInCycle.length - 1];
  const spotCount = lastInCycle ? lastInCycle.spotCount : state.settings.spotCount;
  const cycleLength = lastInCycle
    ? lastInCycle.cycleLength
    : Math.max(1, state.settings.spotCount, state.cars.length);

  const matrix: Record<string, Record<number, number>> = {};
  const totalVisitedByCar: Record<string, number> = {};
  const parkedTurnsByCar: Record<string, number> = {};
  const waitingTurnsByCar: Record<string, number> = {};

  for (const car of state.cars) {
    matrix[car.id] = {};
    totalVisitedByCar[car.id] = 0;
    parkedTurnsByCar[car.id] = 0;
    waitingTurnsByCar[car.id] = 0;
  }

  for (const rec of extractionsInCycle) {
    for (const p of rec.placements) {
      if (!matrix[p.carId]) {
        matrix[p.carId] = {};
        totalVisitedByCar[p.carId] = 0;
        parkedTurnsByCar[p.carId] = 0;
        waitingTurnsByCar[p.carId] = 0;
      }
      if (matrix[p.carId][p.slotIndex] === undefined) {
        totalVisitedByCar[p.carId] += 1;
      }
      matrix[p.carId][p.slotIndex] = rec.extractionNumber;
      if (p.isWaiting) {
        waitingTurnsByCar[p.carId] += 1;
      } else {
        parkedTurnsByCar[p.carId] += 1;
      }
    }
  }

  return {
    cycleNumber,
    cycleLength,
    spotCount,
    extractionsInCycle,
    matrix,
    totalVisitedByCar,
    parkedTurnsByCar,
    waitingTurnsByCar,
  };
}

export function getExtractionKindLabel(kind: ExtractionKind): string {
  switch (kind) {
    case 'initial':
      return 'Partenza casuale';
    case 'step':
      return 'Traslazione regolare';
    case 'orbit_shift':
      return 'Slittamento copertura (+1)';
    case 'random_cycle':
      return 'Ripartenza casuale';
  }
}

export function formatItalianDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export function formatItalianDate(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso;
  }
}
