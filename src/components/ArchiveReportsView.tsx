import { useRef, useState } from 'react';
import {
  Download,
  FileDown,
  FileSpreadsheet,
  FolderArchive,
  FolderOpen,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { ImportReport, RotationState } from '../types/parking';
import {
  buildConfigCsv,
  buildExtractionCsv,
  buildFullHistoryCsv,
  downloadArchiveZip,
  downloadCsvString,
  getConfigCsvFilename,
  getExtractionCsvFilename,
  getFullHistoryCsvFilename,
  importArchiveFiles,
} from '../utils/csv';
import { exportExtractionPdf, exportSummaryReportPdf } from '../utils/pdf';
import { formatItalianDateTime } from '../utils/rotation';

interface ArchiveReportsViewProps {
  state: RotationState;
  lastSavedAt: string;
  storageWarning: string | null;
  onReplaceState: (nextState: RotationState) => void;
  onResetTurns: () => void;
  onResetDemoData: () => void;
}

export function ArchiveReportsView({
  state,
  lastSavedAt,
  storageWarning,
  onReplaceState,
  onResetTurns,
  onResetDemoData,
}: ArchiveReportsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [busyZip, setBusyZip] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'none' | 'turns' | 'demo'>('none');

  const latest = state.history[state.history.length - 1];

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const { nextState, report } = await importArchiveFiles(files, state);
    setImportReport(report);
    if (nextState && report.success) {
      onReplaceState(nextState);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExportZip = async () => {
    setBusyZip(true);
    try {
      await downloadArchiveZip(state);
    } finally {
      setBusyZip(false);
    }
  };

  return (
    <div className="space-y-6">
      {storageWarning && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
          {storageWarning}
        </div>
      )}

      {/* Primary Workflow: Export Numbered CSV Folder & Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-[#1B2420]">
              Esporta archivio CSV numerato
            </h2>
            <p className="text-xs text-[#55605B] mt-1 leading-relaxed">
              Scarica l&apos;intera cartella compressa pronta da archiviare o condividere su Google Drive / OneDrive / chiavetta USB, oppure salva solo l&apos;ultimo turno.
            </p>

            {/* Folder structure preview */}
            <div className="mt-4 p-3.5 rounded-md bg-[#E6E9E4] border border-[#C5CCC4] font-mono text-xs text-[#2D3833] space-y-1">
              <div className="font-semibold text-[#1B2420]">giroposti_archivio/</div>
              <div className="pl-4">├── {getConfigCsvFilename()}</div>
              <div className="pl-4">├── {getFullHistoryCsvFilename()}</div>
              <div className="pl-4 text-[#55605B]">└── estrazioni/</div>
              {state.history.slice(0, 2).map((r) => (
                <div key={r.extractionNumber} className="pl-9 text-[#3D4742]">
                  ├── {getExtractionCsvFilename(r)}
                </div>
              ))}
              {state.history.length > 3 && (
                <div className="pl-9 text-[#6B7670]">
                  ├── ... ({state.history.length - 3} file intermedi)
                </div>
              )}
              {state.history.length > 2 && latest && (
                <div className="pl-9 text-blue-800 font-medium">
                  └── {getExtractionCsvFilename(latest)}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportZip}
              disabled={busyZip}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <FolderArchive className="w-4 h-4" />
              {busyZip
                ? 'Preparazione pacchetto ZIP...'
                : `Scarica cartella completa (.zip · ${state.history.length + 2} file)`}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => downloadCsvString(buildConfigCsv(state), getConfigCsvFilename())}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2D3833] bg-[#F8F9F6] border border-[#C5CCC4] rounded-md hover:bg-[#E6E9E4] transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Configurazione</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  latest &&
                  downloadCsvString(
                    buildExtractionCsv(latest, state.cars, state.settings.condoName),
                    getExtractionCsvFilename(latest)
                  )
                }
                disabled={!latest}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2D3833] bg-[#F8F9F6] border border-[#C5CCC4] rounded-md hover:bg-[#E6E9E4] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Ultimo turno</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadCsvString(buildFullHistoryCsv(state), getFullHistoryCsvFilename())
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2D3833] bg-[#F8F9F6] border border-[#C5CCC4] rounded-md hover:bg-[#E6E9E4] transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Storico Excel</span>
              </button>
            </div>
          </div>
        </section>

        {/* Import Multiple CSVs / ZIP */}
        <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-[#1B2420]">
              Carica file CSV o archivio ZIP
            </h2>
            <p className="text-xs text-[#55605B] mt-1 leading-relaxed">
              Seleziona insieme <span className="font-mono text-[#1B2420]">00_configurazione_auto.csv</span> e tutti i fogli numerati dei turni (oppure il file <span className="font-mono text-[#1B2420]">.zip</span>). L&apos;app ricostruisce automaticamente auto, posizioni e cronologia.
            </p>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFilesSelected(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-4 border-2 border-dashed rounded-lg px-4 py-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-[#DDE6F5]/70'
                  : 'border-[#B8C1B7] bg-[#E8EBE5]/70 hover:border-blue-600 hover:bg-[#E2E8EE]/70'
              }`}
            >
              <Upload className="w-6 h-6 text-[#55605B] mx-auto" />
              <p className="mt-2 text-sm font-medium text-[#1B2420]">
                Trascina qui i CSV numerati o il file ZIP
              </p>
              <p className="mt-1 text-xs text-[#55605B]">
                oppure clicca per selezionare più file contemporaneamente
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".csv,.zip"
                onChange={(e) => void handleFilesSelected(e.target.files)}
                className="sr-only"
              />
            </div>

            {importReport && (
              <div
                className={`mt-3 p-3 rounded-md border text-xs ${
                  importReport.success
                    ? 'bg-[#DCECE6] border-teal-300 text-teal-950'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {importReport.success ? (
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Importazione completata:
                      {importReport.configLoaded ? ' configurazione caricata' : ''}
                      {importReport.configLoaded && importReport.extractionsLoaded > 0 ? ' · ' : ''}
                      {importReport.extractionsLoaded > 0
                        ? `${importReport.extractionsLoaded} turni ordinati`
                        : ''}
                    </p>
                    {importReport.warnings.map((w, idx) => (
                      <p key={idx} className="text-amber-900">
                        Nota: {w}
                      </p>
                    ))}
                    {importReport.skippedFiles.length > 0 && (
                      <p className="text-[#4A5550]">
                        File ignorati: {importReport.skippedFiles.join(', ')}
                      </p>
                    )}
                  </div>
                ) : (
                  <p>{importReport.error}</p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1B2420] bg-[#F8F9F6] border border-[#C5CCC4] rounded-md hover:bg-[#E6E9E4] transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            Seleziona file CSV / ZIP dal computer
          </button>
        </section>
      </div>

      {/* PDF Print Reports */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg p-5">
        <h2 className="text-base font-semibold text-[#1B2420]">Report PDF pronti per la stampa</h2>
        <p className="text-xs text-[#55605B] mt-1">
          Esporta documenti impaginati in formato A4 da affiggere in bacheca o inviare all&apos;amministratore.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => latest && exportExtractionPdf(latest, state)}
            disabled={!latest}
            className="flex items-start justify-between gap-4 p-4 rounded-md border border-[#C5CCC4] bg-[#E8EBE5]/65 hover:bg-[#E2E6DF] text-left transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-[#1B2420]">
                Avviso turno corrente (da bacheca)
              </p>
              <p className="text-xs text-[#55605B] mt-1">
                Foglio A4 verticale con l&apos;elenco di tutti i posti, appartamenti, nomi e auto in attesa per il Turno {latest?.turnInCycle ?? 1} di {latest?.cycleLength ?? state.settings.spotCount}.
              </p>
            </div>
            <FileDown className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          </button>

          <button
            type="button"
            onClick={() => exportSummaryReportPdf(state)}
            className="flex items-start justify-between gap-4 p-4 rounded-md border border-[#C5CCC4] bg-[#E8EBE5]/65 hover:bg-[#E2E6DF] text-left transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-[#1B2420]">
                Riepilogo turni e storico completo
              </p>
              <p className="text-xs text-[#55605B] mt-1">
                Documento A4 orizzontale con la matrice di copertura dei turni e la cronologia completa ({state.history.length} registrazioni).
              </p>
            </div>
            <FileDown className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          </button>
        </div>
      </section>

      {/* Local Storage Info + Safe Reset Controls */}
      <section className="bg-[#F3F4F1] border border-[#CED4CD] rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE1DA]">
          <h2 className="text-base font-semibold text-[#1B2420]">
            Salvataggio locale, condivisione e azzeramento
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#55605B]">
            Ultimo salvataggio browser: {formatItalianDateTime(lastSavedAt)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[#4A5550] leading-relaxed">
          <div>
            <p className="font-semibold text-[#1B2420] mb-1">1. Salvataggio automatico locale</p>
            <p>
              Impostazioni, tabella auto e cronologia restano salvate nel <span className="font-mono text-[#1B2420]">localStorage</span> di questo browser.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#1B2420] mb-1">2. Se cancelli i dati o cambi PC</p>
            <p>
              Svuotando la cache del browser i dati locali vengono eliminati e non sono condivisi automaticamente con altri computer.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#1B2420] mb-1">3. Cartella condivisa senza cloud DB</p>
            <p>
              Esporta il pacchetto <strong>.zip</strong> o i CSV numerati in una cartella su Google Drive, OneDrive, Dropbox o chiavetta USB e ricaricali su qualsiasi PC.
            </p>
          </div>
        </div>

        {/* Reset controls: preserve cars vs reload demo */}
        <div className="mt-5 pt-4 border-t border-[#DCE1DA] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#4A5550]">
            Azzerare i turni mantiene intatti nomi, appartamenti, targhe e impostazioni.
          </p>

          {confirmMode === 'none' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode('turns')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100/80 border border-amber-300 rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Azzera turni (mantieni auto)
              </button>

              <button
                type="button"
                onClick={() => setConfirmMode('demo')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-800 bg-[#F8F9F6] border border-red-200 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
              >
                Ripristina dati di esempio
              </button>
            </div>
          )}

          {confirmMode === 'turns' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-900 font-medium">
                Ripartire da Turno 1 (#0001) con ordine casuale mantenendo le tue auto?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetTurns();
                  setConfirmMode('none');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 cursor-pointer"
              >
                Conferma
              </button>
              <button
                type="button"
                onClick={() => setConfirmMode('none')}
                className="px-2.5 py-1.5 text-xs font-medium text-[#4A5550] hover:text-[#1B2420] cursor-pointer"
              >
                Annulla
              </button>
            </div>
          )}

          {confirmMode === 'demo' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-red-800 font-medium">
                Sostituire anche auto e nomi con i 10 di esempio?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmMode('none');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
              >
                Conferma ripristino
              </button>
              <button
                type="button"
                onClick={() => setConfirmMode('none')}
                className="px-2.5 py-1.5 text-xs font-medium text-[#4A5550] hover:text-[#1B2420] cursor-pointer"
              >
                Annulla
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
