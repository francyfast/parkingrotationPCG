import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  Play,
  RotateCw,
  Shuffle,
  X,
} from 'lucide-react';
import { CarEntry, ExtractionRecord, RotationState } from '../types/parking';
import {
  computeOrbitMath,
  formatItalianDateTime,
  formatSlotLabel,
  formatSlotShort,
  getExtractionKindLabel,
} from '../utils/rotation';
import { buildExtractionCsv, downloadCsvString, getExtractionCsvFilename } from '../utils/csv';
import { exportExtractionPdf } from '../utils/pdf';
import { CarIcon } from './CarIcon';

interface ParkingMapViewProps {
  state: RotationState;
  activeExtraction: ExtractionRecord;
  isPreviewingPast: boolean;
  selectedCarId: string | null;
  onSelectCar: (carId: string | null) => void;
  onNextRotation: () => void;
  onForceNewCycle: () => void;
  onSelectExtractionIndex: (index: number) => void;
  onReturnToLatest: () => void;
  onOpenArchive: () => void;
}

interface SlotCoord {
  x: number;
  y: number;
  width: number;
  height: number;
  isWaiting: boolean;
  row: 'top' | 'bottom' | 'wait';
}

export function ParkingMapView({
  state,
  activeExtraction,
  isPreviewingPast,
  selectedCarId,
  onSelectCar,
  onNextRotation,
  onForceNewCycle,
  onSelectExtractionIndex,
  onReturnToLatest,
}: ParkingMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(960);
  const [replaying, setReplaying] = useState(false);
  const [showRandomConfirm, setShowRandomConfirm] = useState(false);
  const [showDeltaLabels, setShowDeltaLabels] = useState(true);

  // Override display record briefly when user clicks "Riproduci movimento"
  const [replayRecord, setReplayRecord] = useState<ExtractionRecord | null>(null);
  const displayRecord = replayRecord ?? activeExtraction;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(320, Math.floor(el.getBoundingClientRect().width));
      setContainerWidth(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeHistoryIndex = useMemo(
    () => state.history.findIndex((h) => h.extractionNumber === activeExtraction.extractionNumber),
    [state.history, activeExtraction.extractionNumber]
  );

  const previousExtraction = activeHistoryIndex > 0 ? state.history[activeHistoryIndex - 1] : null;
  const carMap = useMemo(() => new Map(state.cars.map((c) => [c.id, c])), [state.cars]);
  const mathInfo = useMemo(
    () => computeOrbitMath(displayRecord.spotCount, displayRecord.carCount, displayRecord.shiftStep),
    [displayRecord.spotCount, displayRecord.carCount, displayRecord.shiftStep]
  );

  const configDiffers =
    state.settings.spotCount !== state.history[state.history.length - 1]?.spotCount ||
    state.cars.length !== state.history[state.history.length - 1]?.carCount ||
    state.settings.shiftStep !== state.history[state.history.length - 1]?.shiftStep;

  // Replay animation from previous extraction -> current extraction
  const handleReplay = () => {
    if (!previousExtraction || replaying) return;
    setReplaying(true);
    setReplayRecord(previousExtraction);
    window.setTimeout(() => {
      setReplayRecord(null);
      window.setTimeout(() => setReplaying(false), 820);
    }, 520);
  };

  // Compute responsive architectural garage coordinates
  const layout = useMemo(() => {
    const spotCount = displayRecord.spotCount;
    const waitCount = Math.max(0, displayRecord.carCount - spotCount);
    const padX = containerWidth < 640 ? 16 : 28;
    const padTop = 26;
    const innerW = Math.max(260, containerWidth - padX * 2);

    // Choose columns for upper & lower bays (single row if <= 6 spots and wide enough)
    const minBayW = containerWidth < 640 ? 78 : 104;
    const maxColsFit = Math.max(2, Math.floor((innerW + 10) / (minBayW + 10)));

    let topCount = spotCount;
    let bottomCount = 0;

    if (spotCount > maxColsFit || (spotCount >= 8 && containerWidth >= 700)) {
      topCount = Math.ceil(spotCount / 2);
      bottomCount = spotCount - topCount;
    }

    const rowCols = Math.min(Math.max(topCount, bottomCount), maxColsFit);
    const gap = containerWidth < 640 ? 8 : 12;

    // If even 2 rows exceed maxColsFit, wrap gracefully in grid rows
    const needsMultiGrid = Math.max(topCount, bottomCount) > maxColsFit;
    const bayW = Math.max(
      68,
      Math.min(138, Math.floor((innerW - gap * (rowCols - 1)) / rowCols))
    );
    const bayH = containerWidth < 640 ? 114 : 132;
    const laneH = needsMultiGrid ? 24 : bottomCount > 0 ? 54 : 36;

    const slotCoords: Record<number, SlotCoord> = {};
    let totalHeight = padTop;
    let laneY = padTop;

    if (!needsMultiGrid) {
      // Top parking row (centered horizontally)
      const topWidth = topCount * bayW + (topCount - 1) * gap;
      const topStartX = padX + Math.max(0, (innerW - topWidth) / 2);
      for (let i = 0; i < topCount; i++) {
        slotCoords[i] = {
          x: topStartX + i * (bayW + gap),
          y: totalHeight,
          width: bayW,
          height: bayH,
          isWaiting: false,
          row: 'top',
        };
      }
      totalHeight += bayH;

      // Driving lane centerline metadata
      laneY = totalHeight;
      totalHeight += laneH;

      // Bottom parking row
      if (bottomCount > 0) {
        const botWidth = bottomCount * bayW + (bottomCount - 1) * gap;
        const botStartX = padX + Math.max(0, (innerW - botWidth) / 2);
        for (let j = 0; j < bottomCount; j++) {
          slotCoords[topCount + j] = {
            x: botStartX + j * (bayW + gap),
            y: totalHeight,
            width: bayW,
            height: bayH,
            isWaiting: false,
            row: 'bottom',
          };
        }
        totalHeight += bayH;
      }
    } else {
      // Large garages (>2 rows): clean multi-row grid
      const gridCols = maxColsFit;
      const gridW = gridCols * bayW + (gridCols - 1) * gap;
      const gridStartX = padX + Math.max(0, (innerW - gridW) / 2);
      const gridRows = Math.ceil(spotCount / gridCols);
      for (let i = 0; i < spotCount; i++) {
        const r = Math.floor(i / gridCols);
        const c = i % gridCols;
        slotCoords[i] = {
          x: gridStartX + c * (bayW + gap),
          y: totalHeight + r * (bayH + 18),
          width: bayW,
          height: bayH,
          isWaiting: false,
          row: 'top',
        };
      }
      laneY = totalHeight + gridRows * (bayH + 18) - 18;
      totalHeight += gridRows * (bayH + 18) + 8;
    }

    // Waiting zone (when cars > spots)
    let waitSectionY: number | null = null;
    if (waitCount > 0) {
      totalHeight += 32;
      waitSectionY = totalHeight;
      totalHeight += 28; // label clearance
      const waitCols = Math.min(waitCount, maxColsFit);
      const waitW = Math.min(bayW, Math.max(72, Math.floor((innerW - gap * (waitCols - 1)) / waitCols)));
      const waitH = containerWidth < 640 ? 106 : 118;
      const waitRows = Math.ceil(waitCount / waitCols);

      for (let w = 0; w < waitCount; w++) {
        const r = Math.floor(w / waitCols);
        const c = w % waitCols;
        const itemsInRow = r === waitRows - 1 ? waitCount - r * waitCols : waitCols;
        const rowW = itemsInRow * waitW + (itemsInRow - 1) * gap;
        const rowStartX = padX + Math.max(0, (innerW - rowW) / 2);
        slotCoords[spotCount + w] = {
          x: rowStartX + c * (waitW + gap),
          y: totalHeight + r * (waitH + 12),
          width: waitW,
          height: waitH,
          isWaiting: true,
          row: 'wait',
        };
      }
      totalHeight += waitRows * (waitH + 12) + 8;
    }

    return {
      slotCoords,
      totalHeight: totalHeight + 18,
      spotCount,
      waitCount,
      laneY: laneY!,
      laneH,
      showLane: !needsMultiGrid && bottomCount > 0,
      waitSectionY,
      compactCar: bayW < 92,
      padX,
    };
  }, [containerWidth, displayRecord.spotCount, displayRecord.carCount]);

  // Placement lookup by carId for animating each car smoothly
  const placementByCarId = useMemo(() => {
    const map = new Map(displayRecord.placements.map((p) => [p.carId, p]));
    return map;
  }, [displayRecord.placements]);

  // Build sorted table rows for current extraction
  const tableRows = useMemo(() => {
    const rows: {
      slotIndex: number;
      isWaiting: boolean;
      car: CarEntry | null;
      previousSlotIndex: number | null;
      delta: number | null;
    }[] = [];

    for (let s = 0; s < activeExtraction.spotCount; s++) {
      const carId = activeExtraction.spotToCarId[s];
      const car = carId ? carMap.get(carId) ?? null : null;
      const p = carId ? activeExtraction.placements.find((pl) => pl.carId === carId) : null;
      rows.push({
        slotIndex: s,
        isWaiting: false,
        car,
        previousSlotIndex: p?.previousSlotIndex ?? null,
        delta: p?.delta ?? null,
      });
    }

    activeExtraction.waitingCarIds.forEach((carId, idx) => {
      const car = carMap.get(carId) ?? null;
      const p = activeExtraction.placements.find((pl) => pl.carId === carId);
      rows.push({
        slotIndex: activeExtraction.spotCount + idx,
        isWaiting: true,
        car,
        previousSlotIndex: p?.previousSlotIndex ?? null,
        delta: p?.delta ?? null,
      });
    });

    return rows;
  }, [activeExtraction, carMap]);

  const selectedCar = selectedCarId ? carMap.get(selectedCarId) ?? null : null;
  const selectedCarPlacement = selectedCarId
    ? activeExtraction.placements.find((p) => p.carId === selectedCarId) ?? null
    : null;

  // Slots visited by the selected car during the active extraction's cycle
  const selectedCarVisitedSlots = useMemo(() => {
    if (!selectedCarId) return [];
    return state.history
      .filter((h) => h.cycleNumber === activeExtraction.cycleNumber)
      .map((h) => {
        const p = h.placements.find((pl) => pl.carId === selectedCarId);
        return p ? { extractionNumber: h.extractionNumber, slotIndex: p.slotIndex, isWaiting: p.isWaiting } : null;
      })
      .filter(Boolean) as { extractionNumber: number; slotIndex: number; isWaiting: boolean }[];
  }, [selectedCarId, state.history, activeExtraction.cycleNumber]);

  const progressPct = Math.min(
    100,
    Math.round((activeExtraction.turnInCycle / activeExtraction.cycleLength) * 100)
  );
  const diffCount = activeExtraction.spotCount - activeExtraction.carCount;
  const relationLabel =
    diffCount === 0
      ? 'Rapporto 1:1'
      : diffCount > 0
        ? `${diffCount} ${diffCount === 1 ? 'posto libero' : 'posti liberi'}`
        : `${Math.abs(diffCount)} ${Math.abs(diffCount) === 1 ? 'auto in attesa' : 'auto in attesa'}`;

  return (
    <div className="space-y-6">
      {/* Unboxed KPI strip separated by hairlines */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Posti / Auto</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {activeExtraction.spotCount} <span className="text-slate-300 font-normal">/</span>{' '}
            {activeExtraction.carCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{relationLabel}</p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Ciclo attuale</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            Ciclo {activeExtraction.cycleNumber}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Passo +{activeExtraction.shiftStep}
            {!mathInfo.isCoprime && ` · ${mathInfo.orbitCount} orbite`}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Avanzamento ciclo</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {activeExtraction.turnInCycle} / {activeExtraction.cycleLength}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">{progressPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Estrazione</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            #{String(activeExtraction.extractionNumber).padStart(4, '0')}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {getExtractionKindLabel(activeExtraction.kind)}
          </p>
        </div>
      </div>

      {/* Preview banner when inspecting historical extraction */}
      {isPreviewingPast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          <div className="min-w-0">
            <span className="font-semibold">Anteprima storica:</span> stai visualizzando
            l&apos;estrazione #{String(activeExtraction.extractionNumber).padStart(4, '0')} (
            {formatItalianDateTime(activeExtraction.createdAt)}).
          </div>
          <button
            type="button"
            onClick={onReturnToLatest}
            className="px-3.5 py-1.5 text-xs font-medium bg-amber-900 text-white rounded-md hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Torna all&apos;estrazione corrente
          </button>
        </div>
      )}

      {/* Config changed hint */}
      {configDiffers && !isPreviewingPast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-950">
          <span>
            Hai modificato i parametri ({state.settings.spotCount} posti, {state.cars.length} auto,
            passo +{state.settings.shiftStep}). Al prossimo click verrà avviato un nuovo ciclo
            casuale con la nuova configurazione.
          </span>
          <button
            type="button"
            onClick={onNextRotation}
            className="px-3.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Applica ora
          </button>
        </div>
      )}

      {/* Primary visual anchor: Animated Parking Garage Map */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Map toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Mappa parcheggio condominiale</h2>
            <p className="text-xs text-slate-500">
              {formatItalianDateTime(activeExtraction.createdAt)}
              {activeExtraction.note ? ` · ${activeExtraction.note}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDeltaLabels((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showDeltaLabels
                  ? 'border-blue-200 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {showDeltaLabels ? 'Spostamenti visibili' : 'Mostra spostamenti'}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              disabled={!previousExtraction || replaying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Ripeti l'animazione dall'estrazione precedente"
            >
              <Play className="w-3.5 h-3.5" />
              Ripeti movimento
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsvString(
                  buildExtractionCsv(activeExtraction, state.cars, state.settings.condoName),
                  getExtractionCsvFilename(activeExtraction)
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={() => exportExtractionPdf(activeExtraction, state)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* Garage Blueprint Canvas */}
        <div
          ref={containerRef}
          className="relative w-full bg-[#EEF1F5] overflow-hidden select-none"
          style={{ height: layout.totalHeight }}
        >
          {/* Subtle architectural blueprint grid */}
          <div
            className="absolute inset-0 pointer-events-none opacity-60"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          {/* Driving lane divider */}
          {layout.showLane && (
            <div
              className="absolute left-4 right-4 flex items-center justify-center pointer-events-none"
              style={{ top: layout.laneY, height: layout.laneH }}
            >
              <div className="w-full border-t border-dashed border-slate-400/70 relative flex items-center justify-between px-6">
                <span className="bg-[#EEF1F5] px-2.5 -mt-2.5 text-[11px] font-medium text-slate-500">
                  Corsia di manovra · Rotazione +{displayRecord.shiftStep} →
                </span>
                <span className="hidden sm:inline bg-[#EEF1F5] px-2.5 -mt-2.5 text-[11px] font-medium text-slate-500">
                  ↺ Ritorno da {formatSlotShort(displayRecord.spotCount - 1, displayRecord.spotCount)} a P01
                </span>
              </div>
            </div>
          )}

          {/* Waiting area label (when cars > spots) */}
          {layout.waitSectionY !== null && (
            <div
              className="absolute flex items-center justify-between border-t border-dashed border-amber-400/80 pt-3 pointer-events-none"
              style={{
                top: layout.waitSectionY,
                left: layout.padX,
                right: layout.padX,
              }}
            >
              <span className="text-xs font-semibold text-amber-800">
                Area di attesa fuori turno ({layout.waitCount}{' '}
                {layout.waitCount === 1 ? 'auto' : 'auto'})
              </span>
              <span className="hidden sm:inline text-xs text-amber-700/80">
                Rientrano automaticamente al prossimo turno
              </span>
            </div>
          )}

          {/* Static parking bays & waiting slots */}
          {Object.entries(layout.slotCoords).map(([slotKey, coord]) => {
            const slotIdx = Number(slotKey);
            const occupiedCarId =
              slotIdx < displayRecord.spotCount
                ? displayRecord.spotToCarId[slotIdx]
                : displayRecord.waitingCarIds[slotIdx - displayRecord.spotCount] ?? null;
            const isEmpty = !occupiedCarId;

            return (
              <div
                key={`slot-${slotIdx}`}
                className={`absolute rounded-md border flex flex-col justify-between p-1.5 transition-colors ${
                  coord.isWaiting
                    ? 'bg-amber-50/75 border-amber-300/90 border-dashed'
                    : isEmpty
                      ? 'bg-white/60 border-slate-300 border-dashed'
                      : 'bg-white/95 border-slate-300'
                }`}
                style={{
                  transform: `translate3d(${coord.x}px, ${coord.y}px, 0)`,
                  width: coord.width,
                  height: coord.height,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      coord.isWaiting ? 'text-amber-800' : 'text-slate-600'
                    }`}
                  >
                    {formatSlotShort(slotIdx, displayRecord.spotCount)}
                  </span>
                  {isEmpty && !coord.isWaiting && (
                    <span className="text-[10px] font-medium text-slate-400">Libero</span>
                  )}
                </div>

                {/* Bay floor corner stripes */}
                {!coord.isWaiting && (
                  <div className="flex items-center justify-between opacity-35">
                    <span className="w-2 h-0.5 bg-slate-400" />
                    <span className="w-2 h-0.5 bg-slate-400" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Animated vehicles (absolute layer using compositor-only transform!) */}
          {state.cars.map((car) => {
            const placement = placementByCarId.get(car.id);
            if (!placement) return null;
            const coord = layout.slotCoords[placement.slotIndex];
            if (!coord) return null;

            const isSelected = selectedCarId === car.id;
            const isDimmed = selectedCarId !== null && !isSelected;

            return (
              <button
                key={car.id}
                type="button"
                onClick={() => onSelectCar(isSelected ? null : car.id)}
                className={`absolute top-0 left-0 car-motion flex flex-col items-center justify-center rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                  isDimmed ? 'opacity-40' : 'opacity-100'
                }`}
                style={{
                  transform: `translate3d(${coord.x}px, ${coord.y}px, 0)`,
                  width: coord.width,
                  height: coord.height,
                  zIndex: isSelected ? 20 : 10,
                }}
                aria-label={`${car.label}, ${car.ownerName}, ${car.apartment}, ${formatSlotLabel(
                  placement.slotIndex,
                  displayRecord.spotCount
                )}`}
              >
                {/* Selection outline */}
                {isSelected && (
                  <span className="absolute inset-0 rounded-md ring-2 ring-blue-700 bg-blue-500/5 pointer-events-none" />
                )}

                {/* Movement delta tag */}
                {showDeltaLabels && placement.delta !== null && (
                  <span
                    className={`absolute top-1 right-1 font-mono text-[10px] font-semibold tabular-nums px-1 rounded ${
                      placement.delta === displayRecord.shiftStep
                        ? 'bg-blue-700 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    +{placement.delta}
                  </span>
                )}

                <div className="mt-2">
                  <CarIcon color={car.color} compact={layout.compactCar} />
                </div>

                {/* Car caption */}
                <div className="mt-1 px-1.5 w-full text-center leading-tight">
                  <p className="text-[11px] font-semibold text-slate-900 truncate">
                    {car.apartment || car.label}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {car.ownerName.split(' ').slice(-1)[0] || car.plate || car.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Action & History Playback Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-t border-slate-200 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNextRotation}
              disabled={isPreviewingPast}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              {activeExtraction.turnInCycle >= activeExtraction.cycleLength
                ? `Inizia ciclo ${activeExtraction.cycleNumber + 1} (casuale)`
                : `Prossima rotazione (+${state.settings.shiftStep})`}
            </button>

            {!showRandomConfirm ? (
              <button
                type="button"
                onClick={() => setShowRandomConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                Nuovo ciclo casuale
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-white border border-amber-300 rounded-md px-3 py-1.5">
                <span className="text-xs font-medium text-slate-700">Rimescolare tutti i posti?</span>
                <button
                  type="button"
                  onClick={() => {
                    onForceNewCycle();
                    setShowRandomConfirm(false);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-amber-700 rounded hover:bg-amber-800 cursor-pointer"
                >
                  Conferma
                </button>
                <button
                  type="button"
                  onClick={() => setShowRandomConfirm(false)}
                  className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Annulla
                </button>
              </div>
            )}
          </div>

          {/* Stepper through extraction history */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectExtractionIndex(Math.max(0, activeHistoryIndex - 1))}
              disabled={activeHistoryIndex <= 0}
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Estrazione precedente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {activeHistoryIndex + 1} / {state.history.length}
            </span>

            <button
              type="button"
              onClick={() =>
                onSelectExtractionIndex(Math.min(state.history.length - 1, activeHistoryIndex + 1))
              }
              disabled={activeHistoryIndex >= state.history.length - 1}
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Estrazione successiva"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Selected Car Quick Inspector */}
      {selectedCar && selectedCarPlacement && (
        <section className="bg-white border border-blue-200 rounded-lg px-5 py-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span
              className="mt-1 w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10"
              style={{ backgroundColor: selectedCar.color }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">
                {selectedCar.ownerName} · {selectedCar.apartment}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedCar.label}
                {selectedCar.model ? ` · ${selectedCar.model}` : ''}
                {selectedCar.plate ? ` · Targa ${selectedCar.plate}` : ''}
              </p>
              <p className="text-xs text-slate-700 mt-2">
                Posizione attuale:{' '}
                <span className="font-mono font-semibold">
                  {formatSlotLabel(selectedCarPlacement.slotIndex, activeExtraction.spotCount)}
                </span>
                {selectedCarPlacement.previousSlotIndex !== null && (
                  <>
                    {' '}
                    · Precedente:{' '}
                    <span className="font-mono">
                      {formatSlotLabel(
                        selectedCarPlacement.previousSlotIndex,
                        activeExtraction.spotCount
                      )}
                    </span>
                  </>
                )}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span className="font-medium text-slate-500">
                  Percorso nel Ciclo {activeExtraction.cycleNumber}:
                </span>
                {selectedCarVisitedSlots.map((step, i) => (
                  <span key={step.extractionNumber} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="text-slate-300">→</span>}
                    <span
                      className={`font-mono tabular-nums ${
                        step.extractionNumber === activeExtraction.extractionNumber
                          ? 'font-semibold text-blue-700'
                          : ''
                      }`}
                    >
                      {formatSlotShort(step.slotIndex, activeExtraction.spotCount)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectCar(null)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Chiudi dettaglio auto"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Current Assignment Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Tabella assegnazioni · Estrazione #{String(activeExtraction.extractionNumber).padStart(4, '0')}
          </h2>
          <p className="text-xs text-slate-500">
            Clicca su una riga per evidenziare l&apos;auto nella mappa
          </p>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Posizione</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Appartamento</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Nome e Cognome</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Auto / Targa</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Stato</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Provenienza</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Spostamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {tableRows.map((row) => {
                const isSelected = row.car && selectedCarId === row.car.id;
                return (
                  <tr
                    key={`row-${row.slotIndex}`}
                    onClick={() => row.car && onSelectCar(isSelected ? null : row.car.id)}
                    className={`transition-colors ${
                      row.car ? 'cursor-pointer hover:bg-slate-50' : 'text-slate-400'
                    } ${isSelected ? 'bg-blue-50/70' : ''}`}
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatSlotLabel(row.slotIndex, activeExtraction.spotCount)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-700">
                      {row.car ? row.car.apartment || '—' : '—'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium text-slate-900">
                      {row.car ? (
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: row.car.color }}
                            aria-hidden="true"
                          />
                          {row.car.ownerName || 'Da assegnare'}
                        </span>
                      ) : (
                        <span className="font-normal text-slate-400">Posto libero</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-600 text-xs">
                      {row.car ? (
                        <>
                          {row.car.label}
                          {row.car.plate ? (
                            <span className="ml-1.5 font-mono text-slate-500">{row.car.plate}</span>
                          ) : null}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                      {!row.car ? (
                        <span className="text-slate-400">Libero</span>
                      ) : row.isWaiting ? (
                        <span className="font-medium text-amber-700">In attesa</span>
                      ) : (
                        <span className="font-medium text-teal-700">Parcheggiato</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-slate-500">
                      {row.previousSlotIndex !== null
                        ? formatSlotShort(row.previousSlotIndex, activeExtraction.spotCount)
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap font-mono text-xs tabular-nums">
                      {!row.car ? (
                        '—'
                      ) : row.delta !== null ? (
                        <span
                          className={
                            row.delta === activeExtraction.shiftStep
                              ? 'font-semibold text-blue-700'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          +{row.delta}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {activeExtraction.kind === 'random_cycle' ? 'Casuale' : 'Inizio'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
