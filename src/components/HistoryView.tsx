import { useMemo, useState } from 'react';
import { Eye, FileDown, FileSpreadsheet, Undo2 } from 'lucide-react';
import { RotationState } from '../types/parking';
import { formatItalianDateTime, getExtractionKindLabel } from '../utils/rotation';
import { buildExtractionCsv, downloadCsvString, getExtractionCsvFilename } from '../utils/csv';
import { exportExtractionPdf } from '../utils/pdf';

interface HistoryViewProps {
  state: RotationState;
  activeExtractionNumber: number;
  onInspectExtraction: (index: number) => void;
  onUpdateNote: (extractionNumber: number, note: string) => void;
  onUndoLatest: () => void;
}

export function HistoryView({
  state,
  activeExtractionNumber,
  onInspectExtraction,
  onUpdateNote,
  onUndoLatest,
}: HistoryViewProps) {
  const [cycleFilter, setCycleFilter] = useState<string>('all');
  const [confirmUndo, setConfirmUndo] = useState(false);

  const cycles = useMemo(() => {
    const s = new Set(state.history.map((h) => h.cycleNumber));
    return Array.from(s).sort((a, b) => b - a);
  }, [state.history]);

  const filteredRows = useMemo(() => {
    const list = state.history
      .map((rec, originalIndex) => ({ rec, originalIndex }))
      .reverse();
    if (cycleFilter === 'all') return list;
    const cyc = Number(cycleFilter);
    return list.filter((item) => item.rec.cycleNumber === cyc);
  }, [state.history, cycleFilter]);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cronologia estrazioni ({state.history.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggiungi una nota (es. &ldquo;Febbraio 2027&rdquo;) o esporta il singolo file CSV numerato.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filtra per ciclo"
              value={cycleFilter}
              onChange={(e) => setCycleFilter(e.target.value)}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Tutti i cicli</option>
              {cycles.map((c) => (
                <option key={c} value={String(c)}>
                  Ciclo {c}
                </option>
              ))}
            </select>

            {!confirmUndo ? (
              <button
                type="button"
                onClick={() => setConfirmUndo(true)}
                disabled={state.history.length <= 1}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Annulla ultima
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-1">
                <span className="text-xs text-red-900 font-medium">
                  Eliminare #{String(state.history[state.history.length - 1].extractionNumber).padStart(4, '0')}?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUndoLatest();
                    setConfirmUndo(false);
                  }}
                  className="px-2 py-1 text-xs font-semibold text-white bg-red-700 rounded hover:bg-red-800 cursor-pointer"
                >
                  Elimina
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUndo(false)}
                  className="px-2 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  Annulla
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Estrazione</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Ciclo / Turno</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Data e ora</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Tipo</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Nota (es. mese)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRows.map(({ rec, originalIndex }) => {
                const isActive = rec.extractionNumber === activeExtractionNumber;
                return (
                  <tr
                    key={rec.extractionNumber}
                    className={`transition-colors hover:bg-slate-50 ${
                      isActive ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      #{String(rec.extractionNumber).padStart(4, '0')}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      C{String(rec.cycleNumber).padStart(2, '0')} · {rec.turnInCycle}/{rec.cycleLength}
                    </td>
                    <td className="py-2.5 px-3 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatItalianDateTime(rec.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                      <span
                        className={
                          rec.kind === 'random_cycle'
                            ? 'text-blue-700 font-medium'
                            : rec.kind === 'orbit_shift'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-600'
                        }
                      >
                        {getExtractionKindLabel(rec.kind)}
                      </span>
                    </td>
                    <td className="py-2 px-3 min-w-[200px]">
                      <input
                        type="text"
                        value={rec.note}
                        onChange={(e) => onUpdateNote(rec.extractionNumber, e.target.value)}
                        placeholder="Aggiungi nota..."
                        className="w-full h-8 px-2 text-xs bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded focus:outline-none text-slate-800"
                      />
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectExtraction(originalIndex)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="Visualizza questa estrazione sulla mappa"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Mappa
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsvString(
                              buildExtractionCsv(rec, state.cars, state.settings.condoName),
                              getExtractionCsvFilename(rec)
                            )
                          }
                          className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                          title={`Scarica ${getExtractionCsvFilename(rec)}`}
                          aria-label={`Scarica CSV estrazione ${rec.extractionNumber}`}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => exportExtractionPdf(rec, state)}
                          className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                          title="Scarica avviso PDF"
                          aria-label={`Scarica PDF estrazione ${rec.extractionNumber}`}
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
