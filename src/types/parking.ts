export type ViewTab = 'map' | 'cars' | 'coverage' | 'history' | 'archive';

export interface CarEntry {
  id: string;
  label: string; // e.g. "Auto 01"
  plate: string; // e.g. "FR 412 KM"
  apartment: string; // e.g. "Int. 1"
  ownerName: string; // e.g. "Mario Rossi"
  model: string; // e.g. "Fiat Panda"
  color: string; // hex color for visual identification on the map
}

export interface AppSettings {
  condoName: string;
  spotCount: number; // P (1..n)
  shiftStep: number; // default 3
}

/**
 * Represents one car placement within a single extraction.
 * slotIndex:
 *   0 .. spotCount - 1            -> Physical parking spot (Posto 1 .. Posto P)
 *   spotCount .. cycleLength - 1  -> Waiting / off-turn slot (Attesa 1 .. Attesa W)
 */
export interface CarPlacement {
  carId: string;
  slotIndex: number;
  isWaiting: boolean;
  /** Logical previous slotIndex from the immediately preceding extraction (null for first) */
  previousSlotIndex: number | null;
  /** Actual forward displacement mod cycleLength from previous turn (null for start/random) */
  delta: number | null;
}

export type ExtractionKind = 'initial' | 'step' | 'orbit_shift' | 'random_cycle';

export interface ExtractionRecord {
  extractionNumber: number; // Global monotonically increasing ID: 1, 2, 3, ...
  cycleNumber: number; // 1, 2, 3, ...
  turnInCycle: number; // 1 .. cycleLength
  cycleLength: number; // L = max(spotCount, cars.length)
  spotCount: number;
  carCount: number;
  shiftStep: number;
  createdAt: string; // ISO timestamp
  note: string;
  kind: ExtractionKind;
  /**
   * Maps carId -> base starting slot (0 .. cycleLength - 1) for the current cycle.
   * Stored on each extraction so history imports can accurately continue the cycle.
   */
  basePositions: Record<string, number>;
  /** Full list of car placements for this extraction */
  placements: CarPlacement[];
  /** Physical spot snapshot (length === spotCount): spotIndex -> carId | null */
  spotToCarId: (string | null)[];
  /** Waiting car IDs in slot order (length === max(0, carCount - spotCount)) */
  waitingCarIds: string[];
}

export interface RotationState {
  version: number;
  settings: AppSettings;
  cars: CarEntry[];
  history: ExtractionRecord[];
  lastSavedAt: string;
}

export interface OrbitMathInfo {
  cycleLength: number;
  shiftStep: number;
  gcdValue: number;
  orbitLength: number;
  orbitCount: number;
  isCoprime: boolean;
  offsets: number[];
}

export interface ImportReport {
  success: boolean;
  configLoaded: boolean;
  extractionsLoaded: number;
  skippedFiles: string[];
  warnings: string[];
  error?: string;
}
