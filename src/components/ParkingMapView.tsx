import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  Play,
  RotateCcw,
  RotateCw,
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
import { GardenShrub, GardenTree, HedgeStrip, SteppingPath } from './GardenElements';

interface ParkingMapViewProps {
  state: RotationState;
  activeExtraction: ExtractionRecord;
  isPreviewingPast: boolean;
  selectedCarId: string | null;
  onSelectCar: (carId: string | null) => void;
  onNextRotation: () => void;
  onResetTurns: () => void;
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
  onResetTurns,
  onSelectExtractionIndex,
  onReturnToLatest,
}: ParkingMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(960);
  const [replaying, setReplaying] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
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

  // Compute responsive architectural outdoor courtyard coordinates
  const layout = useMemo(() => {
    const spotCount = displayRecord.spotCount;
    const waitCount = Math.max(0, displayRecord.carCount - spotCount);
    const isNarrow = containerWidth < 640;
    const gardenSideW = isNarrow ? 18 : containerWidth >= 900 ? 64 : 40;
    const gardenTopH = isNarrow ? 44 : 58;
    const gardenBottomH = isNarrow ? 34 : 48;
    const courtPadX = isNarrow ? 10 : 18;
    const courtPadY = isNarrow ? 12 : 16;

    const padX = gardenSideW + courtPadX;
    const innerW = Math.max(240, containerWidth - padX * 2);

    // Choose columns for upper & lower bays (single row if <= 6 spots and wide enough)
    const minBayW = isNarrow ? 74 : 102;
    const maxColsFit = Math.max(2, Math.floor((innerW + 10) / (minBayW + 10)));

    let topCount = spotCount;
    let bottomCount = 0;

    if (spotCount > maxColsFit || (spotCount >= 8 && containerWidth >= 700)) {
      topCount = Math.ceil(spotCount / 2);
      bottomCount = spotCount - topCount;
    }

    const rowCols = Math.min(Math.max(topCount, bottomCount), maxColsFit);
    const gap = isNarrow ? 8 : 12;

    // If even 2 rows exceed maxColsFit, wrap gracefully in grid rows
    const needsMultiGrid = Math.max(topCount, bottomCount) > maxColsFit;
    const bayW = Math.max(
      66,
      Math.min(134, Math.floor((innerW - gap * (rowCols - 1)) / rowCols))
    );
    const bayH = isNarrow ? 124 : 146;
    const laneH = needsMultiGrid ? 24 : bottomCount > 0 ? 58 : 44;

    const slotCoords: Record<number, SlotCoord> = {};
    const courtTop = gardenTopH;
    let totalHeight = courtTop + courtPadY;
    let laneY = totalHeight;
    let minSlotX = containerWidth;
    let maxSlotX = 0;

    if (!needsMultiGrid) {
      // Top parking row (centered horizontally)
      const topWidth = topCount * bayW + (topCount - 1) * gap;
      const topStartX = padX + Math.max(0, (innerW - topWidth) / 2);
      minSlotX = Math.min(minSlotX, topStartX);
      maxSlotX = Math.max(maxSlotX, topStartX + topWidth);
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
        minSlotX = Math.min(minSlotX, botStartX);
        maxSlotX = Math.max(maxSlotX, botStartX + botWidth);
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
      // Large courtyards (>2 rows): clean multi-row grid
      const gridCols = maxColsFit;
      const gridW = gridCols * bayW + (gridCols - 1) * gap;
      const gridStartX = padX + Math.max(0, (innerW - gridW) / 2);
      minSlotX = Math.min(minSlotX, gridStartX);
      maxSlotX = Math.max(maxSlotX, gridStartX + gridW);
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

    const courtBottom = totalHeight + courtPadY;
    const courtLeft = Math.max(gardenSideW - 4, minSlotX - courtPadX);
    const courtRight = Math.min(containerWidth - gardenSideW + 4, maxSlotX + courtPadX);
    const courtWidth = Math.max(220, courtRight - courtLeft);
    const courtHeight = courtBottom - courtTop;

    totalHeight = courtBottom;

    // Waiting gravel pad (when cars > spots)
    let waitSectionY: number | null = null;
    let waitPadRect: { x: number; y: number; width: number; height: number } | null = null;
    if (waitCount > 0) {
      totalHeight += 30;
      const waitTop = totalHeight;
      waitSectionY = waitTop + 10;
      totalHeight += 38; // label clearance inside gravel pad
      const waitCols = Math.min(waitCount, maxColsFit);
      const waitW = Math.min(bayW, Math.max(70, Math.floor((innerW - gap * (waitCols - 1)) / waitCols)));
      const waitH = isNarrow ? 118 : 136;
      const waitRows = Math.ceil(waitCount / waitCols);

      let wMinX = containerWidth;
      let wMaxX = 0;

      for (let w = 0; w < waitCount; w++) {
        const r = Math.floor(w / waitCols);
        const c = w % waitCols;
        const itemsInRow = r === waitRows - 1 ? waitCount - r * waitCols : waitCols;
        const rowW = itemsInRow * waitW + (itemsInRow - 1) * gap;
        const rowStartX = padX + Math.max(0, (innerW - rowW) / 2);
        wMinX = Math.min(wMinX, rowStartX);
        wMaxX = Math.max(wMaxX, rowStartX + rowW);
        slotCoords[spotCount + w] = {
          x: rowStartX + c * (waitW + gap),
          y: totalHeight + r * (waitH + 12),
          width: waitW,
          height: waitH,
          isWaiting: true,
          row: 'wait',
        };
      }
      totalHeight += waitRows * (waitH + 12) + 6;
      const wLeft = Math.max(gardenSideW - 4, Math.min(wMinX, courtLeft + 24) - courtPadX);
      const wRight = Math.min(containerWidth - gardenSideW + 4, Math.max(wMaxX, courtRight - 24) + courtPadX);
      waitPadRect = {
        x: wLeft,
        y: waitTop,
        width: Math.max(200, wRight - wLeft),
        height: totalHeight - waitTop + 10,
      };
      totalHeight += 10;
    }

    return {
      slotCoords,
      totalHeight: totalHeight + gardenBottomH,
      spotCount,
      waitCount,
      laneY,
      laneH,
      showLane: !needsMultiGrid && bottomCount > 0,
      waitSectionY,
      waitPadRect,
      courtRect: { x: courtLeft, y: courtTop, width: courtWidth, height: courtHeight },
      compactCar: bayW < 92,
      isNarrow,
      gardenSideW,
      gardenTopH,
      gardenBottomH,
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

  const allTurnsDone = activeExtraction.turnInCycle >= activeExtraction.cycleLength;

  return (
    <div className="space-y-6">
      {/* Unboxed KPI strip separated by hairlines */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#F3F4F1] border border-[#CED4CD] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#CED4CD]">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#55605B]">Posti / Auto</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#1B2420] font-mono tabular-nums">
            {activeExtraction.spotCount} <span className="text-[#B8C1B7] font-normal">/</span>{' '}
            {activeExtraction.carCount}
          </p>
          <p className="mt-0.5 text-xs text-[#55605B]">{relationLabel}</p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#55605B]">Turno attuale</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#1B2420] font-mono tabular-nums">
            {activeExtraction.turnInCycle} <span className="text-[#B8C1B7] font-normal">/</span>{' '}
            {activeExtraction.cycleLength}
          </p>
          <p className="mt-0.5 text-xs text-[#55605B]">
            Passo +{activeExtraction.shiftStep}
            {!mathInfo.isCoprime && ` · copertura completa`}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#55605B]">Completamento</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#1B2420] font-mono tabular-nums">
              {progressPct}%
            </span>
            <span className="text-xs text-[#55605B]">
              {allTurnsDone ? 'Tutti assegnati' : `${activeExtraction.cycleLength - activeExtraction.turnInCycle} rimasti`}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full bg-[#DCE1DA] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ease-out ${
                allTurnsDone ? 'bg-teal-700' : 'bg-blue-700'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[#55605B]">Estrazione</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#1B2420] font-mono tabular-nums">
            #{String(activeExtraction.extractionNumber).padStart(4, '0')}
          </p>
          <p className="mt-0.5 text-xs text-[#55605B] truncate">
            {getExtractionKindLabel(activeExtraction.kind)}
          </p>
        </div>
      </div>

      {/* Round complete banner */}
      {allTurnsDone && !isPreviewingPast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#DCECE6] border border-teal-300 rounded-lg text-sm text-teal-950">
          <span>
            <strong>Giro completato:</strong> ogni auto ha occupato tutti i{' '}
            {activeExtraction.cycleLength} posti una sola volta. Puoi ripartire con un nuovo ordine casuale.
          </span>
          <button
            type="button"
            onClick={onNextRotation}
            className="px-3.5 py-1.5 text-xs font-semibold bg-teal-800 text-white rounded-md hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riparti (nuovo ordine casuale)
          </button>
        </div>
      )}

      {/* Preview banner when inspecting historical extraction */}
      {isPreviewingPast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          <div className="min-w-0">
            <span className="font-semibold">Anteprima storica:</span> stai visualizzando il Turno{' '}
            {activeExtraction.turnInCycle} (#{String(activeExtraction.extractionNumber).padStart(4, '0')}{' '}
            · {formatItalianDateTime(activeExtraction.createdAt)}).
          </div>
          <button
            type="button"
            onClick={onReturnToLatest}
            className="px-3.5 py-1.5 text-xs font-medium bg-amber-900 text-white rounded-md hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Torna al turno corrente
          </button>
        </div>
      )}

      {/* Config changed hint */}
      {configDiffers && !isPreviewingPast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#DDE6F5] border border-blue-200 rounded-lg text-sm text-blue-950">
          <span>
            Hai modificato i parametri ({state.settings.spotCount} posti, {state.cars.length} auto,
            passo +{state.settings.shiftStep}). Applicando i nuovi parametri si riparte dal Turno 1
            con disposizione casuale.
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

      {/* Primary visual anchor: Animated Outdoor Parking Courtyard */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg overflow-hidden">
        {/* Map toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#CED4CD]">
          <div>
            <h2 className="text-base font-semibold text-[#1B2420]">Mappa parcheggio condominiale</h2>
            <p className="text-xs text-[#55605B]">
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
                  ? 'border-blue-300 bg-[#DDE6F5] text-blue-900'
                  : 'border-[#C5CCC4] bg-[#F8F9F6] text-[#4A5550] hover:bg-[#E6E9E4]'
              }`}
            >
              {showDeltaLabels ? 'Spostamenti visibili' : 'Mostra spostamenti'}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              disabled={!previousExtraction || replaying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#C5CCC4] bg-[#F8F9F6] text-[#2D3833] hover:bg-[#E6E9E4] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Ripeti l'animazione dal turno precedente"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#C5CCC4] bg-[#F8F9F6] text-[#2D3833] hover:bg-[#E6E9E4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={() => exportExtractionPdf(activeExtraction, state)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#C5CCC4] bg-[#F8F9F6] text-[#2D3833] hover:bg-[#E6E9E4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* Outdoor Condominium Parking Courtyard Canvas */}
        <div
          ref={containerRef}
          className="relative w-full overflow-hidden select-none"
          style={{
            height: layout.totalHeight,
            backgroundColor: '#78A860',
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 28px, rgba(34,68,28,0.04) 28px, rgba(34,68,28,0.04) 56px), radial-gradient(circle at 20% 15%, rgba(217,242,175,0.28), transparent 45%), radial-gradient(circle at 82% 85%, rgba(45,86,38,0.22), transparent 50%)',
          }}
        >
          {/* Top condominium garden apron: trimmed hedge + stepping stone entrance walkway */}
          <div
            className="absolute inset-x-0 top-0 flex items-center justify-between px-4 sm:px-8 pointer-events-none"
            style={{ height: layout.gardenTopH }}
          >
            <div className="flex items-center gap-3">
              <HedgeStrip className="w-20 sm:w-36" />
              {!layout.isNarrow && (
                <span className="text-[11px] font-medium text-[#1D3B1A] bg-[#E8F1DC]/85 px-2 py-0.5 rounded border border-[#B8CFA3]/80 shadow-xs">
                  Giardino condominiale
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <SteppingPath count={layout.isNarrow ? 3 : 5} />
              {!layout.isNarrow && (
                <span className="text-[10px] font-semibold tracking-wide text-[#244020] bg-[#EFE9DA]/90 px-2 py-0.5 rounded border border-[#C9C1B0] shadow-xs">
                  Ingresso stabile
                </span>
              )}
            </div>

            <HedgeStrip className="w-16 sm:w-32" />
          </div>

          {/* Perimeter top & corner trees (kept strictly inside garden strips, never blocking cars) */}
          <div className="absolute top-1 left-1 pointer-events-none">
            <GardenTree size={layout.isNarrow ? 40 : 58} variant="oak" />
          </div>
          <div className="absolute top-0.5 right-1 pointer-events-none">
            <GardenTree size={layout.isNarrow ? 38 : 54} variant="blossom" />
          </div>

          {/* Mid-side garden trees & shrubs (desktop/tablet) */}
          {!layout.isNarrow && (
            <>
              <div
                className="absolute left-1 pointer-events-none"
                style={{ top: layout.courtRect.y + layout.courtRect.height * 0.34 }}
              >
                <GardenTree size={50} variant="olive" />
              </div>
              <div
                className="absolute left-3 pointer-events-none"
                style={{ top: layout.courtRect.y + layout.courtRect.height * 0.68 }}
              >
                <GardenShrub size={28} withFlowers />
              </div>

              <div
                className="absolute right-1 pointer-events-none"
                style={{ top: layout.courtRect.y + layout.courtRect.height * 0.22 }}
              >
                <GardenShrub size={30} withFlowers />
              </div>
              <div
                className="absolute right-1 pointer-events-none"
                style={{ top: layout.courtRect.y + layout.courtRect.height * 0.56 }}
              >
                <GardenTree size={52} variant="cypress" />
              </div>
            </>
          )}

          {/* Bottom lawn border shrubs & trees */}
          <div className="absolute bottom-1 left-2 pointer-events-none">
            <GardenTree size={layout.isNarrow ? 34 : 48} variant="olive" />
          </div>
          <div className="absolute bottom-2 left-20 pointer-events-none hidden sm:block">
            <GardenShrub size={26} withFlowers />
          </div>
          <div className="absolute bottom-2 right-20 pointer-events-none hidden sm:block">
            <GardenShrub size={28} withFlowers />
          </div>
          <div className="absolute bottom-1 right-2 pointer-events-none">
            <GardenTree size={layout.isNarrow ? 34 : 46} variant="oak" />
          </div>
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none hidden md:flex items-center gap-4"
          >
            <HedgeStrip className="w-28" />
            <GardenShrub size={24} withFlowers />
            <HedgeStrip className="w-28" />
          </div>

          {/* Main paved asphalt courtyard with travertine concrete curbing */}
          <div
            className="absolute rounded-xl border-[3px] border-[#E3DCCB] shadow-[0_8px_22px_rgba(22,44,20,0.34),inset_0_1px_0_rgba(255,255,255,0.12)] pointer-events-none"
            style={{
              left: layout.courtRect.x,
              top: layout.courtRect.y,
              width: layout.courtRect.width,
              height: layout.courtRect.height,
              backgroundColor: '#48525C',
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.08) 1px, transparent 1px), linear-gradient(180deg, #4E5863 0%, #444E58 100%)',
              backgroundSize: '14px 14px, 19px 19px, 100% 100%',
              backgroundPosition: '0 0, 7px 7px, 0 0',
            }}
          />

          {/* Connector driveway ramp between main lot and gravel waiting area */}
          {layout.waitPadRect && (
            <div
              className="absolute left-1/2 -translate-x-1/2 border-x-[3px] border-[#E3DCCB] pointer-events-none"
              style={{
                top: layout.courtRect.y + layout.courtRect.height - 2,
                height: layout.waitPadRect.y - (layout.courtRect.y + layout.courtRect.height) + 4,
                width: Math.min(110, layout.waitPadRect.width * 0.4),
                backgroundColor: '#56606B',
              }}
            />
          )}

          {/* Driving lane painted markings & directional arrows */}
          {layout.showLane && (
            <div
              className="absolute flex items-center justify-center pointer-events-none"
              style={{
                top: layout.laneY,
                height: layout.laneH,
                left: layout.courtRect.x + 14,
                width: Math.max(120, layout.courtRect.width - 28),
              }}
            >
              <div className="w-full border-t-2 border-dashed border-[#E8DEC0]/65 relative flex items-center justify-between px-4 sm:px-8">
                <span className="bg-[#48525C] px-2.5 -mt-3 text-[11px] font-medium text-[#F2EEE3] tracking-wide">
                  Corsia di manovra · Rotazione +{displayRecord.shiftStep} →
                </span>
                <span className="hidden sm:inline bg-[#48525C] px-2.5 -mt-3 text-[11px] font-medium text-[#DCE3E9]">
                  ↺ Ritorno da {formatSlotShort(displayRecord.spotCount - 1, displayRecord.spotCount)} a P01
                </span>
              </div>
            </div>
          )}

          {/* Permeable gravel / grass-paver waiting pad (when cars > spots) */}
          {layout.waitPadRect && (
            <div
              className="absolute rounded-xl border-[3px] border-[#DFD6C2] shadow-[0_6px_16px_rgba(22,44,20,0.28)] pointer-events-none"
              style={{
                left: layout.waitPadRect.x,
                top: layout.waitPadRect.y,
                width: layout.waitPadRect.width,
                height: layout.waitPadRect.height,
                backgroundColor: '#C9C0AD',
                backgroundImage:
                  'radial-gradient(rgba(94,84,68,0.16) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(180deg, #D4CCB8 0%, #C2B9A5 100%)',
                backgroundSize: '12px 12px, 16px 16px, 100% 100%',
                backgroundPosition: '0 0, 5px 6px, 0 0',
              }}
            />
          )}

          {/* Waiting area label inside gravel pad */}
          {layout.waitSectionY !== null && layout.waitPadRect && (
            <div
              className="absolute flex items-center justify-between px-4 pointer-events-none"
              style={{
                top: layout.waitSectionY,
                left: layout.waitPadRect.x,
                width: layout.waitPadRect.width,
              }}
            >
              <span className="text-xs font-semibold text-[#5C3A0B] bg-[#FEF3C7]/90 px-2 py-0.5 rounded border border-amber-300/80">
                Area sosta in attesa ({layout.waitCount} auto)
              </span>
              <span className="hidden sm:inline text-[11px] font-medium text-[#52493A]">
                Rientrano al prossimo turno
              </span>
            </div>
          )}

          {/* Static parking stalls & gravel waiting slots */}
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
                className={`absolute rounded-md flex flex-col justify-between p-1.5 transition-colors ${
                  coord.isWaiting
                    ? 'bg-[#EAE3D2]/55 border-2 border-dashed border-[#8F7A54]/70'
                    : isEmpty
                      ? 'bg-[#546B5A]/45 border-x-2 border-b-2 border-t-2 border-dashed border-[#E2F0E2]/70'
                      : 'bg-[#3F4852]/75 border-x-2 border-[#F1F5F9]/75'
                } ${
                  !coord.isWaiting && coord.row === 'top' && !isEmpty
                    ? 'border-t-[3px] border-t-[#E6E0D0]'
                    : ''
                } ${
                  !coord.isWaiting && coord.row === 'bottom' && !isEmpty
                    ? 'border-b-[3px] border-b-[#E6E0D0]'
                    : ''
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
                      coord.isWaiting ? 'text-[#5C3A0B]' : 'text-[#F1F5F9]'
                    }`}
                  >
                    {formatSlotShort(slotIdx, displayRecord.spotCount)}
                  </span>
                  {isEmpty && !coord.isWaiting && (
                    <span className="text-[10px] font-semibold text-[#D8F3DC] bg-[#2D6A4F]/85 px-1.5 rounded">
                      Libero
                    </span>
                  )}
                </div>

                {/* Concrete wheel stop near outer garden edge */}
                {!coord.isWaiting && (
                  <div
                    className={`absolute left-1/2 -translate-x-1/2 h-1.5 w-3/5 rounded-full bg-[#D9D4C8]/85 shadow-xs ${
                      coord.row === 'bottom' ? 'bottom-2' : 'top-5'
                    }`}
                    aria-hidden="true"
                  />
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
            const faceSouth = coord.row === 'bottom';

            return (
              <button
                key={car.id}
                type="button"
                onClick={() => onSelectCar(isSelected ? null : car.id)}
                className={`absolute top-0 left-0 car-motion flex flex-col items-center justify-between py-1.5 px-1 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-1 ${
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
                {/* Selection highlight ring */}
                {isSelected && (
                  <span className="absolute inset-0 rounded-md ring-2 ring-sky-300 bg-sky-400/18 shadow-[0_0_0_2px_rgba(14,165,233,0.35)] pointer-events-none" />
                )}

                {/* Movement delta tag */}
                {showDeltaLabels && placement.delta !== null && (
                  <span
                    className={`absolute top-1 right-1 font-mono text-[10px] font-semibold tabular-nums px-1.5 rounded shadow-xs z-10 ${
                      placement.delta === displayRecord.shiftStep
                        ? 'bg-blue-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    +{placement.delta}
                  </span>
                )}

                {/* Vehicle body (bottom row cars face south toward the garden curb) */}
                <div
                  className={`mt-2.5 transition-transform duration-500 ${
                    faceSouth ? 'rotate-180' : ''
                  }`}
                >
                  <CarIcon color={car.color} compact={layout.compactCar} />
                </div>

                {/* High-contrast readable soft stone caption plaque */}
                <div className="w-[92%] px-1.5 py-0.5 rounded bg-[#F3F4F1]/95 border border-[#C9CEC7] shadow-xs text-center leading-tight">
                  <p className="text-[10.5px] font-semibold text-[#1B2420] truncate">
                    {car.apartment || car.label}
                  </p>
                  <p className="text-[9.5px] text-[#4A5550] truncate">
                    {car.ownerName.split(' ').slice(-1)[0] || car.plate || car.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Action & History Playback Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-t border-[#CED4CD] bg-[#E6E9E4]/80">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNextRotation}
              disabled={isPreviewingPast}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              {allTurnsDone
                ? 'Riparti (nuovo ordine casuale)'
                : `Prossimo turno (+${state.settings.shiftStep})`}
            </button>

            {!showResetConfirm ? (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-[#2D3833] bg-[#F8F9F6] border border-[#C5CCC4] rounded-md hover:bg-[#ECEEE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Azzera e riparti
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 bg-[#F8F9F6] border border-amber-300 rounded-md px-3 py-1.5">
                <span className="text-xs font-medium text-[#1B2420]">
                  Azzerare i conteggi e ripartire dal Turno 1 casuale?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetTurns();
                    setShowResetConfirm(false);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-amber-700 rounded hover:bg-amber-800 cursor-pointer"
                >
                  Conferma
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="px-2 py-1 text-xs font-medium text-[#4A5550] hover:text-[#1B2420] cursor-pointer"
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
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#C5CCC4] bg-[#F8F9F6] text-[#2D3833] hover:bg-[#ECEEE9] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Turno precedente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 text-xs font-mono tabular-nums text-[#4A5550] whitespace-nowrap">
              {activeHistoryIndex + 1} / {state.history.length}
            </span>

            <button
              type="button"
              onClick={() =>
                onSelectExtractionIndex(Math.min(state.history.length - 1, activeHistoryIndex + 1))
              }
              disabled={activeHistoryIndex >= state.history.length - 1}
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#C5CCC4] bg-[#F8F9F6] text-[#2D3833] hover:bg-[#ECEEE9] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Turno successivo"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Selected Car Quick Inspector */}
      {selectedCar && selectedCarPlacement && (
        <section className="bg-[#F3F4F1] border border-blue-300 rounded-lg px-5 py-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span
              className="mt-1 w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10"
              style={{ backgroundColor: selectedCar.color }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#1B2420]">
                {selectedCar.ownerName} · {selectedCar.apartment}
              </h3>
              <p className="text-xs text-[#55605B] mt-0.5">
                {selectedCar.label}
                {selectedCar.model ? ` · ${selectedCar.model}` : ''}
                {selectedCar.plate ? ` · Targa ${selectedCar.plate}` : ''}
              </p>
              <p className="text-xs text-[#2D3833] mt-2">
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
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[#4A5550]">
                <span className="font-medium text-[#55605B]">
                  Percorso finora:
                </span>
                {selectedCarVisitedSlots.map((step, i) => (
                  <span key={step.extractionNumber} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="text-[#B8C1B7]">→</span>}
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
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#6B7670] hover:text-[#1B2420] hover:bg-[#E4E8E2] cursor-pointer"
            aria-label="Chiudi dettaglio auto"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Current Assignment Table */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[#CED4CD]">
          <h2 className="text-sm font-semibold text-[#1B2420]">
            Tabella assegnazioni · Turno {activeExtraction.turnInCycle} di {activeExtraction.cycleLength}
          </h2>
          <p className="text-xs text-[#55605B]">
            Clicca su una riga per evidenziare l&apos;auto nella mappa
          </p>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#CED4CD] bg-[#E6E9E4] text-xs font-medium text-[#4A5550]">
                <th className="py-2.5 px-4 whitespace-nowrap">Posizione</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Appartamento</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Nome e Cognome</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Auto / Targa</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Stato</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Provenienza</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Spostamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE1DA] text-sm">
              {tableRows.map((row) => {
                const isSelected = row.car && selectedCarId === row.car.id;
                return (
                  <tr
                    key={`row-${row.slotIndex}`}
                    onClick={() => row.car && onSelectCar(isSelected ? null : row.car.id)}
                    className={`transition-colors ${
                      row.car ? 'cursor-pointer hover:bg-[#E8EBE5]/70' : 'text-[#87928C]'
                    } ${isSelected ? 'bg-[#DDE6F5]/75' : ''}`}
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-[#1B2420] whitespace-nowrap">
                      {formatSlotLabel(row.slotIndex, activeExtraction.spotCount)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#2D3833]">
                      {row.car ? row.car.apartment || '—' : '—'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#1B2420]">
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
                        <span className="font-normal text-[#7B8680]">Posto libero</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#4A5550] text-xs">
                      {row.car ? (
                        <>
                          {row.car.label}
                          {row.car.plate ? (
                            <span className="ml-1.5 font-mono text-[#55605B]">{row.car.plate}</span>
                          ) : null}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                      {!row.car ? (
                        <span className="text-[#7B8680]">Libero</span>
                      ) : row.isWaiting ? (
                        <span className="font-medium text-amber-800">In attesa</span>
                      ) : (
                        <span className="font-medium text-teal-800">Parcheggiato</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[#55605B]">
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
                              ? 'font-semibold text-blue-800'
                              : 'font-semibold text-amber-800'
                          }
                        >
                          +{row.delta}
                        </span>
                      ) : (
                        <span className="text-[#6B7670]">Casuale</span>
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
