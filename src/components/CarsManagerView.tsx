import { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCw, Search, Trash2 } from 'lucide-react';
import { AppSettings, CarEntry, RotationState } from '../types/parking';
import { CAR_PALETTE, computeOrbitMath } from '../utils/rotation';

interface CarsManagerViewProps {
  state: RotationState;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResizeCars: (newCount: number) => void;
  onAddCar: () => void;
  onUpdateCar: (carId: string, partial: Partial<CarEntry>) => void;
  onDeleteCar: (carId: string) => void;
  onApplyAndStartNewCycle: () => void;
}

export function CarsManagerView({
  state,
  onUpdateSettings,
  onResizeCars,
  onAddCar,
  onUpdateCar,
  onDeleteCar,
  onApplyAndStartNewCycle,
}: CarsManagerViewProps) {
  const [search, setSearch] = useState('');
  const [pendingSpotCount, setPendingSpotCount] = useState<string>(String(state.settings.spotCount));
  const [pendingCarCount, setPendingCarCount] = useState<string>(String(state.cars.length));

  useEffect(() => {
    setPendingSpotCount(String(state.settings.spotCount));
  }, [state.settings.spotCount]);

  useEffect(() => {
    setPendingCarCount(String(state.cars.length));
  }, [state.cars.length]);

  const latest = state.history[state.history.length - 1];
  const mathInfo = useMemo(
    () => computeOrbitMath(state.settings.spotCount, state.cars.length, state.settings.shiftStep),
    [state.settings.spotCount, state.cars.length, state.settings.shiftStep]
  );

  const configDiffers =
    latest &&
    (latest.spotCount !== state.settings.spotCount ||
      latest.carCount !== state.cars.length ||
      latest.shiftStep !== state.settings.shiftStep);

  const filteredCars = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.cars;
    return state.cars.filter(
      (c) =>
        c.ownerName.toLowerCase().includes(q) ||
        c.apartment.toLowerCase().includes(q) ||
        c.plate.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.model.toLowerCase().includes(q)
    );
  }, [state.cars, search]);

  const commitSpotCount = () => {
    const num = Math.max(1, Math.min(80, parseInt(pendingSpotCount, 10) || 1));
    setPendingSpotCount(String(num));
    onUpdateSettings({ spotCount: num });
  };

  const commitCarCount = () => {
    const num = Math.max(1, Math.min(80, parseInt(pendingCarCount, 10) || 1));
    setPendingCarCount(String(num));
    onResizeCars(num);
  };

  return (
    <div className="space-y-6">
      {/* Parametric Configuration Section */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Parametri del condominio</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Il numero di auto può essere uguale, superiore o inferiore al numero di posti disponibili.
            </p>
          </div>
          {configDiffers && (
            <button
              type="button"
              onClick={onApplyAndStartNewCycle}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Avvia nuovo ciclo casuale
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          <div>
            <label htmlFor="condo-name" className="block text-xs font-medium text-slate-600 mb-1.5">
              Nome condominio
            </label>
            <input
              id="condo-name"
              type="text"
              value={state.settings.condoName}
              onChange={(e) => onUpdateSettings({ condoName: e.target.value })}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              placeholder="Es. Condominio Parco Verde"
            />
          </div>

          <div>
            <label htmlFor="spot-count" className="block text-xs font-medium text-slate-600 mb-1.5">
              Numero posti auto (P)
            </label>
            <div className="flex gap-2">
              <input
                id="spot-count"
                type="number"
                min={1}
                max={80}
                value={pendingSpotCount}
                onChange={(e) => setPendingSpotCount(e.target.value)}
                onBlur={commitSpotCount}
                onKeyDown={(e) => e.key === 'Enter' && commitSpotCount()}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="car-count" className="block text-xs font-medium text-slate-600 mb-1.5">
              Numero auto (N)
            </label>
            <input
              id="car-count"
              type="number"
              min={1}
              max={80}
              value={pendingCarCount}
              onChange={(e) => setPendingCarCount(e.target.value)}
              onBlur={commitCarCount}
              onKeyDown={(e) => e.key === 'Enter' && commitCarCount()}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="shift-step" className="block text-xs font-medium text-slate-600 mb-1.5">
              Passo di rotazione
            </label>
            <select
              id="shift-step"
              value={state.settings.shiftStep}
              onChange={(e) => onUpdateSettings({ shiftStep: Number(e.target.value) })}
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  +{n} {n === 1 ? 'posizione' : 'posizioni'}
                  {n === 3 ? ' (predefinito)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dynamic math note */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
          <span>
            Lunghezza ciclo:{' '}
            <strong className="font-mono tabular-nums text-slate-900">
              {mathInfo.cycleLength} turni
            </strong>
          </span>
          <span>
            Rapporto:{' '}
            <strong className="text-slate-900">
              {state.settings.spotCount === state.cars.length
                ? '1 auto per posto'
                : state.settings.spotCount > state.cars.length
                  ? `${state.settings.spotCount - state.cars.length} posti liberi a turno`
                  : `${state.cars.length - state.settings.spotCount} auto in attesa a turno`}
            </strong>
          </span>
          <span>
            {mathInfo.isCoprime
              ? `Ogni click trasla tutte le auto esattamente di +${mathInfo.shiftStep} e copre tutti i ${mathInfo.cycleLength} posti senza ripetizioni.`
              : `Con ${mathInfo.cycleLength} posizioni e passo +${mathInfo.shiftStep} (multiplo comune ${mathInfo.gcdValue}), ogni ${mathInfo.orbitLength} turni viene applicato uno slittamento aggiuntivo (+1) per visitare tutte le posizioni.`}
          </span>
        </div>
      </section>

      {/* Cars & Owners Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Anagrafica auto e condomini ({state.cars.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Le modifiche ai nomi, appartamenti o targhe si salvano automaticamente nel browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca nome, interno o targa"
                className="h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 focus:border-blue-600 w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onAddCar();
                setPendingCarCount(String(state.cars.length + 1));
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Aggiungi auto
            </button>
          </div>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 w-12">Colore</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Etichetta</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Appartamento</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Nome e Cognome</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Targa</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Modello</th>
                <th className="py-2.5 px-4 w-12 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredCars.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Nessuna auto trovata con &ldquo;{search}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredCars.map((car) => (
                  <tr key={car.id} className="hover:bg-slate-50/60">
                    <td className="py-2 px-4">
                      <select
                        aria-label={`Colore per ${car.label}`}
                        value={car.color}
                        onChange={(e) => onUpdateCar(car.id, { color: e.target.value })}
                        className="w-7 h-7 rounded cursor-pointer border border-black/15 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-600"
                        style={{ backgroundColor: car.color }}
                      >
                        {CAR_PALETTE.map((hex) => (
                          <option
                            key={hex}
                            value={hex}
                            style={{ backgroundColor: hex, color: '#fff' }}
                          >
                            {hex}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={car.label}
                        onChange={(e) => onUpdateCar(car.id, { label: e.target.value })}
                        className="w-24 h-8 px-2 text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-900"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={car.apartment}
                        onChange={(e) => onUpdateCar(car.id, { apartment: e.target.value })}
                        placeholder="Es. Int. 1"
                        className="w-24 h-8 px-2 text-sm bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-900"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={car.ownerName}
                        onChange={(e) => onUpdateCar(car.id, { ownerName: e.target.value })}
                        placeholder="Nome e Cognome"
                        className="w-full min-w-[160px] h-8 px-2 text-sm font-medium bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-900"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={car.plate}
                        onChange={(e) =>
                          onUpdateCar(car.id, { plate: e.target.value.toUpperCase() })
                        }
                        placeholder="AA 000 AA"
                        className="w-28 h-8 px-2 text-xs font-mono uppercase bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-700"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={car.model}
                        onChange={(e) => onUpdateCar(car.id, { model: e.target.value })}
                        placeholder="Modello auto"
                        className="w-36 h-8 px-2 text-sm bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-700"
                      />
                    </td>
                    <td className="py-2 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (state.cars.length <= 1) return;
                          onDeleteCar(car.id);
                          setPendingCarCount(String(Math.max(1, state.cars.length - 1)));
                        }}
                        disabled={state.cars.length <= 1}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Rimuovi auto"
                        aria-label={`Rimuovi ${car.label}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
