import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Car,
  FolderArchive,
  Grid3X3,
  History,
  LayoutGrid,
  Menu,
  RotateCw,
  X,
} from 'lucide-react';
import { AppSettings, CarEntry, RotationState, ViewTab } from './types/parking';
import {
  createCarEntry,
  createInitialState,
  createResetTurnState,
  generateNextExtraction,
  resizeCarList,
} from './utils/rotation';
import { clearRotationState, loadRotationState, saveRotationState } from './utils/storage';
import { ParkingMapView } from './components/ParkingMapView';
import { CarsManagerView } from './components/CarsManagerView';
import { CoverageMatrixView } from './components/CoverageMatrixView';
import { HistoryView } from './components/HistoryView';
import { ArchiveReportsView } from './components/ArchiveReportsView';

const NAV_ITEMS: { id: ViewTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'map', label: 'Mappa rotazione', icon: LayoutGrid },
  { id: 'cars', label: 'Auto e parametri', icon: Car },
  { id: 'coverage', label: 'Copertura turni', icon: Grid3X3 },
  { id: 'history', label: 'Cronologia', icon: History },
  { id: 'archive', label: 'Archivio e report', icon: FolderArchive },
];

const VIEW_TITLES: Record<ViewTab, string> = {
  map: 'Mappa rotazione',
  cars: 'Auto e parametri',
  coverage: 'Copertura turni',
  history: 'Cronologia turni',
  archive: 'Archivio CSV e report PDF',
};

export default function App() {
  const [state, setState] = useState<RotationState>(() => loadRotationState());
  const [activeTab, setActiveTab] = useState<ViewTab>('map');
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Auto-persist every state change in localStorage
  useEffect(() => {
    const result = saveRotationState(state);
    if (!result.ok) {
      setStorageWarning(result.error ?? 'Impossibile salvare nello spazio locale del browser.');
    } else if (storageWarning) {
      setStorageWarning(null);
    }
  }, [state, storageWarning]);

  const latestIndex = state.history.length - 1;
  const effectiveIndex =
    previewIndex !== null && previewIndex >= 0 && previewIndex <= latestIndex
      ? previewIndex
      : latestIndex;
  const activeExtraction = state.history[effectiveIndex];
  const isPreviewingPast = effectiveIndex < latestIndex;

  const commitState = useCallback((updater: (prev: RotationState) => RotationState) => {
    setState((prev) => ({
      ...updater(prev),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const handleNextRotation = useCallback(() => {
    const next = generateNextExtraction(state);
    commitState((prev) => ({
      ...prev,
      history: [...prev.history, next],
    }));
    setPreviewIndex(null);
    setActiveTab('map');
    if (next.kind === 'random_cycle') {
      showToast('Nuova partenza casuale: tutte le auto rimescolate (Turno 1)');
    } else if (next.kind === 'orbit_shift') {
      showToast(`Turno ${next.turnInCycle}/${next.cycleLength}: slittamento +1 per coprire tutti i posti`);
    } else {
      showToast(`Turno ${next.turnInCycle}/${next.cycleLength}: traslazione +${next.shiftStep} completata`);
    }
  }, [state, commitState, showToast]);

  const handleForceNewCycle = useCallback(() => {
    const next = generateNextExtraction(state, { forceNewRandomCycle: true });
    commitState((prev) => ({
      ...prev,
      history: [...prev.history, next],
    }));
    setPreviewIndex(null);
    setActiveTab('map');
    showToast('Nuova partenza casuale dal Turno 1');
  }, [state, commitState, showToast]);

  const handleResetTurns = useCallback(() => {
    const reset = createResetTurnState(state);
    setState(reset);
    setPreviewIndex(null);
    setSelectedCarId(null);
    setActiveTab('map');
    showToast('Conteggi azzerati: si riparte da Turno 1 con ordine casuale');
  }, [state, showToast]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      commitState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
    },
    [commitState]
  );

  const handleResizeCars = useCallback(
    (newCount: number) => {
      commitState((prev) => ({
        ...prev,
        cars: resizeCarList(prev.cars, newCount),
      }));
    },
    [commitState]
  );

  const handleAddCar = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      cars: [...prev.cars, createCarEntry(prev.cars.length + 1)],
    }));
    showToast('Nuova auto aggiunta all\'elenco');
  }, [commitState, showToast]);

  const handleUpdateCar = useCallback(
    (carId: string, partial: Partial<CarEntry>) => {
      commitState((prev) => ({
        ...prev,
        cars: prev.cars.map((c) => (c.id === carId ? { ...c, ...partial } : c)),
      }));
    },
    [commitState]
  );

  const handleDeleteCar = useCallback(
    (carId: string) => {
      commitState((prev) => {
        if (prev.cars.length <= 1) return prev;
        return {
          ...prev,
          cars: prev.cars.filter((c) => c.id !== carId),
        };
      });
      if (selectedCarId === carId) setSelectedCarId(null);
    },
    [commitState, selectedCarId]
  );

  const handleUpdateNote = useCallback(
    (extractionNumber: number, note: string) => {
      commitState((prev) => ({
        ...prev,
        history: prev.history.map((h) =>
          h.extractionNumber === extractionNumber ? { ...h, note } : h
        ),
      }));
    },
    [commitState]
  );

  const handleUndoLatest = useCallback(() => {
    commitState((prev) => {
      if (prev.history.length <= 1) return prev;
      return {
        ...prev,
        history: prev.history.slice(0, -1),
      };
    });
    setPreviewIndex(null);
    showToast('Ultima estrazione rimossa');
  }, [commitState, showToast]);

  const handleReplaceState = useCallback(
    (nextState: RotationState) => {
      setState(nextState);
      setPreviewIndex(null);
      setSelectedCarId(null);
      showToast('Archivio CSV importato correttamente');
    },
    [showToast]
  );

  const handleResetDemoData = useCallback(() => {
    clearRotationState();
    const fresh = createInitialState();
    setState(fresh);
    setPreviewIndex(null);
    setSelectedCarId(null);
    setActiveTab('map');
    showToast('Dati di esempio ripristinati');
  }, [showToast]);

  const latestExtraction = state.history[latestIndex];
  const cycleComplete = useMemo(
    () => latestExtraction && latestExtraction.turnInCycle >= latestExtraction.cycleLength,
    [latestExtraction]
  );

  return (
    <div className="min-h-screen flex bg-[#EAECE8] text-[#1B2420]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Architectural Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#F3F4F1] border-r border-[#CED4CD] flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 lg:static lg:z-auto ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-[60px] px-5 border-b border-[#CED4CD] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('map');
              setMobileMenuOpen(false);
            }}
            className="text-lg font-bold tracking-tight text-[#1B2420] whitespace-nowrap shrink-0 cursor-pointer"
          >
            GiroPosti
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-slate-600 hover:bg-[#E4E8E2] cursor-pointer"
            aria-label="Chiudi menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#DDE6F5] text-blue-900'
                    : 'text-[#4A5550] hover:text-[#1B2420] hover:bg-[#E4E8E2]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-800' : 'text-[#6B7670]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Condominium Summary Footer in Sidebar */}
        <div className="p-4 border-t border-[#CED4CD] text-xs text-[#55605B] space-y-1">
          <p className="font-semibold text-[#1B2420] truncate">{state.settings.condoName}</p>
          <p className="font-mono tabular-nums">
            {state.settings.spotCount} posti · {state.cars.length} auto · +{state.settings.shiftStep}
          </p>
          <p className="font-mono tabular-nums text-[#6B7670]">
            Turno {latestExtraction.turnInCycle} / {latestExtraction.cycleLength}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-[60px] bg-[#F3F4F1] border-b border-[#CED4CD] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#CED4CD] text-[#2F3A35] hover:bg-[#E4E8E2] shrink-0 cursor-pointer"
              aria-label="Apri menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-[#1B2420] truncate">
              {VIEW_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleNextRotation}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              <span className="hidden sm:inline">
                {cycleComplete
                  ? 'Riparti (nuovo ordine casuale)'
                  : `Prossimo turno (+${state.settings.shiftStep})`}
              </span>
              <span className="sm:hidden">
                {cycleComplete ? 'Riparti' : `Ruota +${state.settings.shiftStep}`}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1320px] w-full mx-auto">
          {activeTab === 'map' && (
            <ParkingMapView
              state={state}
              activeExtraction={activeExtraction}
              isPreviewingPast={isPreviewingPast}
              selectedCarId={selectedCarId}
              onSelectCar={setSelectedCarId}
              onNextRotation={handleNextRotation}
              onResetTurns={handleResetTurns}
              onSelectExtractionIndex={(idx) => setPreviewIndex(idx)}
              onReturnToLatest={() => setPreviewIndex(null)}
              onOpenArchive={() => setActiveTab('archive')}
            />
          )}

          {activeTab === 'cars' && (
            <CarsManagerView
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onResizeCars={handleResizeCars}
              onAddCar={handleAddCar}
              onUpdateCar={handleUpdateCar}
              onDeleteCar={handleDeleteCar}
              onApplyAndStartNewCycle={handleForceNewCycle}
            />
          )}

          {activeTab === 'coverage' && <CoverageMatrixView state={state} />}

          {activeTab === 'history' && (
            <HistoryView
              state={state}
              activeExtractionNumber={activeExtraction.extractionNumber}
              onInspectExtraction={(idx) => {
                setPreviewIndex(idx);
                setActiveTab('map');
              }}
              onUpdateNote={handleUpdateNote}
              onUndoLatest={handleUndoLatest}
            />
          )}

          {activeTab === 'archive' && (
            <ArchiveReportsView
              state={state}
              lastSavedAt={state.lastSavedAt}
              storageWarning={storageWarning}
              onReplaceState={handleReplaceState}
              onResetTurns={handleResetTurns}
              onResetDemoData={handleResetDemoData}
            />
          )}
        </main>
      </div>

      {/* Transient Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg border border-slate-700"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
