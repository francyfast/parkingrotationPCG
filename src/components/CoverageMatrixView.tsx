import { useMemo, useState } from 'react';
import { RotationState } from '../types/parking';
import { buildCycleCoverage, computeOrbitMath, formatSlotShort } from '../utils/rotation';

interface CoverageMatrixViewProps {
  state: RotationState;
}

export function CoverageMatrixView({ state }: CoverageMatrixViewProps) {
  const availableCycles = useMemo(() => {
    const set = new Set(state.history.map((h) => h.cycleNumber));
    return Array.from(set).sort((a, b) => b - a);
  }, [state.history]);

  const [selectedCycle, setSelectedCycle] = useState<number>(availableCycles[0] ?? 1);

  const effectiveCycle = availableCycles.includes(selectedCycle)
    ? selectedCycle
    : availableCycles[0] ?? 1;

  const coverage = useMemo(
    () => buildCycleCoverage(state, effectiveCycle),
    [state, effectiveCycle]
  );

  const latestInCycle = coverage.extractionsInCycle[coverage.extractionsInCycle.length - 1];
  const mathInfo = useMemo(
    () =>
      computeOrbitMath(
        coverage.spotCount,
        latestInCycle?.carCount ?? state.cars.length,
        latestInCycle?.shiftStep ?? state.settings.shiftStep
      ),
    [coverage.spotCount, latestInCycle, state.cars.length, state.settings.shiftStep]
  );

  const slotIndices = Array.from({ length: coverage.cycleLength }, (_, i) => i);

  return (
    <div className="space-y-6">
      {/* Cycle Selector & Mathematical Explanation */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Verifica copertura posizioni
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ogni cella mostra il numero di estrazione in cui quell&apos;auto ha occupato la posizione nel ciclo.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="cycle-select" className="text-xs font-medium text-slate-600">
              Ciclo:
            </label>
            <select
              id="cycle-select"
              value={effectiveCycle}
              onChange={(e) => setSelectedCycle(Number(e.target.value))}
              className="h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {availableCycles.map((cyc) => (
                <option key={cyc} value={cyc}>
                  Ciclo {cyc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="text-slate-500">Sequenza scostamenti del ciclo (+{mathInfo.shiftStep})</p>
            <p className="mt-1 font-mono text-slate-900 tabular-nums leading-relaxed">
              {mathInfo.offsets.map((o, i) => (
                <span key={i} className="inline-block mr-1.5">
                  <span
                    className={
                      i === coverage.extractionsInCycle.length - 1
                        ? 'font-semibold text-blue-700 underline underline-offset-2'
                        : ''
                    }
                  >
                    +{o}
                  </span>
                </span>
              ))}
            </p>
          </div>

          <div>
            <p className="text-slate-500">Regola matematica applicata</p>
            <p className="mt-1 text-slate-800 leading-relaxed">
              {mathInfo.isCoprime
                ? `MCD(${mathInfo.shiftStep}, ${mathInfo.cycleLength}) = 1. Traslando di +${mathInfo.shiftStep} ad ogni turno, ogni auto visita tutte le ${mathInfo.cycleLength} posizioni esattamente una volta.`
                : `MCD(${mathInfo.shiftStep}, ${mathInfo.cycleLength}) = ${mathInfo.gcdValue}. Si alternano ${mathInfo.orbitCount} sotto-orbite da ${mathInfo.orbitLength} turni con uno slittamento +1 automatico tra una e l'altra per garantire copertura 100%.`}
            </p>
          </div>

          <div>
            <p className="text-slate-500">Stato ciclo {effectiveCycle}</p>
            <p className="mt-1 text-slate-900 font-medium tabular-nums">
              {coverage.extractionsInCycle.length} / {coverage.cycleLength} turni completati
            </p>
            <p className="text-slate-500 mt-0.5">
              {coverage.extractionsInCycle.length >= coverage.cycleLength
                ? 'Ciclo completo: il prossimo turno riparte con posizionamento casuale.'
                : `Mancano ${coverage.cycleLength - coverage.extractionsInCycle.length} turni al nuovo posizionamento casuale.`}
            </p>
          </div>
        </div>
      </section>

      {/* Matrix Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Matrice auto × posizioni (Ciclo {effectiveCycle})
          </h3>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-blue-700 inline-block" />
              Turno attuale
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-teal-100 border border-teal-300 inline-block" />
              Posto visitato
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300 inline-block" />
              Attesa visitata
            </span>
          </div>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4 sticky left-0 bg-slate-50 z-10 border-r border-slate-200 whitespace-nowrap">
                  Auto / Condomino
                </th>
                {slotIndices.map((slotIdx) => (
                  <th
                    key={slotIdx}
                    className={`py-2.5 px-2 text-center font-mono tabular-nums whitespace-nowrap min-w-[44px] ${
                      slotIdx >= coverage.spotCount ? 'text-amber-800 bg-amber-50/50' : ''
                    }`}
                  >
                    {formatSlotShort(slotIdx, coverage.spotCount)}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right whitespace-nowrap border-l border-slate-200">
                  Parcheggi
                </th>
                {coverage.cycleLength > coverage.spotCount && (
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Attese</th>
                )}
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Copertura</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.cars.map((car) => {
                const visited = coverage.matrix[car.id] || {};
                const totalVisited = coverage.totalVisitedByCar[car.id] ?? 0;
                const pct = Math.min(100, Math.round((totalVisited / coverage.cycleLength) * 100));

                return (
                  <tr key={car.id} className="hover:bg-slate-50/60">
                    <td className="py-2 px-4 sticky left-0 bg-white z-10 border-r border-slate-200 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: car.color }}
                        />
                        <span className="font-semibold text-slate-900">{car.apartment || car.label}</span>
                        <span className="text-slate-500">{car.ownerName}</span>
                      </div>
                    </td>

                    {slotIndices.map((slotIdx) => {
                      const extNum = visited[slotIdx];
                      const isCurrent =
                        latestInCycle !== undefined && extNum === latestInCycle.extractionNumber;
                      const isWaitCol = slotIdx >= coverage.spotCount;

                      return (
                        <td
                          key={slotIdx}
                          className={`py-2 px-1.5 text-center font-mono tabular-nums ${
                            extNum === undefined
                              ? isWaitCol
                                ? 'bg-amber-50/20 text-slate-300'
                                : 'text-slate-300'
                              : isCurrent
                                ? 'bg-blue-700 text-white font-semibold'
                                : isWaitCol
                                  ? 'bg-amber-100/80 text-amber-900 font-medium'
                                  : 'bg-teal-50 text-teal-800 font-medium'
                          }`}
                        >
                          {extNum !== undefined ? `#${extNum}` : '·'}
                        </td>
                      );
                    })}

                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 border-l border-slate-200">
                      {coverage.parkedTurnsByCar[car.id] ?? 0}
                    </td>
                    {coverage.cycleLength > coverage.spotCount && (
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-800">
                        {coverage.waitingTurnsByCar[car.id] ?? 0}
                      </td>
                    )}
                    <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {totalVisited}/{coverage.cycleLength}{' '}
                      <span className="text-slate-400 font-normal">({pct}%)</span>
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
