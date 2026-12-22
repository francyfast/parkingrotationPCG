import { useMemo } from 'react';
import { RotationState } from '../types/parking';
import { buildCycleCoverage, computeOrbitMath, formatSlotShort } from '../utils/rotation';

interface CoverageMatrixViewProps {
  state: RotationState;
}

export function CoverageMatrixView({ state }: CoverageMatrixViewProps) {
  const latest = state.history[state.history.length - 1];
  const activeRoundId = latest?.cycleNumber ?? 1;

  const coverage = useMemo(
    () => buildCycleCoverage(state, activeRoundId),
    [state, activeRoundId]
  );

  const mathInfo = useMemo(
    () =>
      computeOrbitMath(
        coverage.spotCount,
        latest?.carCount ?? state.cars.length,
        latest?.shiftStep ?? state.settings.shiftStep
      ),
    [coverage.spotCount, latest, state.cars.length, state.settings.shiftStep]
  );

  const slotIndices = Array.from({ length: coverage.cycleLength }, (_, i) => i);
  const completedTurns = coverage.extractionsInCycle.length;
  const remainingTurns = Math.max(0, coverage.cycleLength - completedTurns);

  return (
    <div className="space-y-6">
      {/* Summary & Mathematical Rule */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#1B2420]">
              Verifica copertura posizioni
            </h2>
            <p className="text-xs text-[#55605B] mt-0.5">
              Ogni cella mostra il numero del turno in cui quell&apos;auto ha occupato quel posto una sola volta.
            </p>
          </div>

          <div className="font-mono text-sm font-semibold tabular-nums text-[#1B2420]">
            Turno {completedTurns} / {coverage.cycleLength}
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#DCE1DA] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="text-[#55605B]">Sequenza spostamenti (+{mathInfo.shiftStep})</p>
            <p className="mt-1 font-mono text-[#1B2420] tabular-nums leading-relaxed">
              {mathInfo.offsets.map((o, i) => (
                <span key={i} className="inline-block mr-1.5">
                  <span
                    className={
                      i === completedTurns - 1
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
            <p className="text-[#55605B]">Regola di copertura</p>
            <p className="mt-1 text-[#2D3833] leading-relaxed">
              {mathInfo.isCoprime
                ? `Traslando di +${mathInfo.shiftStep} ad ogni turno, ogni auto occupa tutte le ${mathInfo.cycleLength} posizioni esattamente una volta.`
                : `Con ${mathInfo.cycleLength} posizioni e passo +${mathInfo.shiftStep}, ogni ${mathInfo.orbitLength} turni viene applicato uno slittamento +1 per evitare ripetizioni e coprire tutti i posti una sola volta.`}
            </p>
          </div>

          <div>
            <p className="text-[#55605B]">Avanzamento</p>
            <p className="mt-1 text-[#1B2420] font-medium tabular-nums">
              {completedTurns} di {coverage.cycleLength} turni svolti
            </p>
            <p className="text-[#55605B] mt-0.5">
              {remainingTurns === 0
                ? 'Giro completato: ogni auto ha occupato tutti i posti una volta.'
                : `Mancano ${remainingTurns} ${remainingTurns === 1 ? 'turno' : 'turni'} alla fine del giro.`}
            </p>
          </div>
        </div>
      </section>

      {/* Matrix Table */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#CED4CD] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#1B2420]">
            Matrice auto × posizioni
          </h3>
          <div className="flex items-center gap-4 text-xs text-[#4A5550]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-blue-700 inline-block" />
              Turno attuale
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-teal-100 border border-teal-400 inline-block" />
              Posto assegnato
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-400 inline-block" />
              Attesa assegnata
            </span>
          </div>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#CED4CD] bg-[#E6E9E4] text-[11px] font-medium text-[#4A5550]">
                <th className="py-2.5 px-4 sticky left-0 bg-[#E6E9E4] z-10 border-r border-[#CED4CD] whitespace-nowrap">
                  Auto / Condomino
                </th>
                {slotIndices.map((slotIdx) => (
                  <th
                    key={slotIdx}
                    className={`py-2.5 px-2 text-center font-mono tabular-nums whitespace-nowrap min-w-[44px] ${
                      slotIdx >= coverage.spotCount ? 'text-amber-900 bg-amber-100/60' : ''
                    }`}
                  >
                    {formatSlotShort(slotIdx, coverage.spotCount)}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right whitespace-nowrap border-l border-[#CED4CD]">
                  Parcheggi
                </th>
                {coverage.cycleLength > coverage.spotCount && (
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Attese</th>
                )}
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Copertura</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE1DA] text-xs">
              {state.cars.map((car) => {
                const visited = coverage.matrix[car.id] || {};
                const totalVisited = coverage.totalVisitedByCar[car.id] ?? 0;
                const pct = Math.min(100, Math.round((totalVisited / coverage.cycleLength) * 100));

                return (
                  <tr key={car.id} className="hover:bg-[#E8EBE5]/60">
                    <td className="py-2 px-4 sticky left-0 bg-[#F3F4F1] z-10 border-r border-[#CED4CD] whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: car.color }}
                        />
                        <span className="font-semibold text-[#1B2420]">{car.apartment || car.label}</span>
                        <span className="text-[#55605B]">{car.ownerName}</span>
                      </div>
                    </td>

                    {slotIndices.map((slotIdx) => {
                      const extNum = visited[slotIdx];
                      const matchingRec =
                        extNum !== undefined
                          ? coverage.extractionsInCycle.find((r) => r.extractionNumber === extNum)
                          : undefined;
                      const isCurrent =
                        latest !== undefined && extNum === latest.extractionNumber;
                      const isWaitCol = slotIdx >= coverage.spotCount;

                      return (
                        <td
                          key={slotIdx}
                          className={`py-2 px-1.5 text-center font-mono tabular-nums ${
                            extNum === undefined
                              ? isWaitCol
                                ? 'bg-amber-50/35 text-[#9AA49E]'
                                : 'text-[#9AA49E]'
                              : isCurrent
                                ? 'bg-blue-700 text-white font-semibold'
                                : isWaitCol
                                  ? 'bg-amber-100/80 text-amber-900 font-medium'
                                  : 'bg-[#DCECE6] text-teal-900 font-medium'
                          }`}
                        >
                          {matchingRec ? `T${matchingRec.turnInCycle}` : '·'}
                        </td>
                      );
                    })}

                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#2D3833] border-l border-[#CED4CD]">
                      {coverage.parkedTurnsByCar[car.id] ?? 0}
                    </td>
                    {coverage.cycleLength > coverage.spotCount && (
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-900">
                        {coverage.waitingTurnsByCar[car.id] ?? 0}
                      </td>
                    )}
                    <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#1B2420] whitespace-nowrap">
                      {totalVisited}/{coverage.cycleLength}{' '}
                      <span className="text-[#6B7670] font-normal">({pct}%)</span>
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
