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
  onResetDemoData: () => void;
}

export function ArchiveReportsView({
  state,
  lastSavedAt,
  storageWarning,
  onReplaceState,
  onResetDemoData,
}: ArchiveReportsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [busyZip, setBusyZip] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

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

      {/* Primary Workflow: Export Numbered CSV Folder & PDFs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Export Archive & CSVs */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Esporta archivio CSV numerato
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Scarica l&apos;intera cartella compressa pronta da archiviare o condividere su Google Drive / OneDrive / chiavetta USB, oppure salva solo la singola estrazione.
            </p>

            {/* Folder structure preview */}
            <div className="mt-4 p-3.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">giroposti_archivio/</div>
              <div className="pl-4">├── {getConfigCsvFilename()}</div>
              <div className="pl-4">├── {getFullHistoryCsvFilename()}</div>
              <div className="pl-4 text-slate-500">└── estrazioni/</div>
              {state.history.slice(0, 2).map((r) => (
                <div key={r.extractionNumber} className="pl-9 text-slate-600">
                  ├── {getExtractionCsvFilename(r)}
                </div>
              ))}
              {state.history.length > 3 && (
                <div className="pl-9 text-slate-400">
                  ├── ... ({state.history.length - 3} file intermedi)
                </div>
              )}
              {state.history.length > 2 && latest && (
                <div className="pl-9 text-blue-700 font-medium">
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
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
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
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Ultima estrazione</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadCsvString(buildFullHistoryCsv(state), getFullHistoryCsvFilename())
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Storico Excel</span>
              </button>
            </div>
          </div>
        </section>

        {/* Import Multiple CSVs / ZIP */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Carica file CSV o archivio ZIP
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Seleziona insieme <span className="font-mono text-slate-700">00_configurazione_auto.csv</span> e tutti i fogli delle estrazioni numerate (oppure il file <span className="font-mono text-slate-700">.zip</span>). L&apos;app ricostruisce automaticamente auto, storico e cicli.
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
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-blue-500 hover:bg-blue-50/30'
              }`}
            >
              <Upload className="w-6 h-6 text-slate-500 mx-auto" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                Trascina qui i CSV numerati o il file ZIP
              </p>
              <p className="mt-1 text-xs text-slate-500">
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
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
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
                        ? `${importReport.extractionsLoaded} estrazioni ordinate`
                        : ''}
                    </p>
                    {importReport.warnings.map((w, idx) => (
                      <p key={idx} className="text-amber-800">
                        Nota: {w}
                      </p>
                    ))}
                    {importReport.skippedFiles.length > 0 && (
                      <p className="text-slate-600">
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
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            Seleziona file CSV / ZIP dal computer
          </button>
        </section>
      </div>

      {/* PDF Print Reports */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">Report PDF pronti per la stampa</h2>
        <p className="text-xs text-slate-500 mt-1">
          Esporta documenti impaginati in formato A4 da affiggere in bacheca o inviare all&apos;amministratore.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => latest && exportExtractionPdf(latest, state)}
            disabled={!latest}
            className="flex items-start justify-between gap-4 p-4 rounded-md border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 text-left transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Avviso rotazione corrente (da bacheca)
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Foglio A4 verticale con l&apos;elenco di tutti i posti, appartamenti, nomi e auto in attesa per l&apos;estrazione #{String(latest?.extractionNumber ?? 1).padStart(4, '0')}.
              </p>
            </div>
            <FileDown className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          </button>

          <button
            type="button"
            onClick={() => exportSummaryReportPdf(state)}
            className="flex items-start justify-between gap-4 p-4 rounded-md border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 text-left transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Riepilogo cicli e storico completo
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Documento A4 orizzontale con la matrice di copertura del ciclo attivo e la cronologia di tutte le {state.history.length} estrazioni.
              </p>
            </div>
            <FileDown className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          </button>
        </div>
      </section>

      {/* Direct Answer: Local Storage vs Folder CSV Workflow */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            Come funziona il salvataggio locale e la condivisione
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Ultimo salvataggio browser: {formatItalianDateTime(lastSavedAt)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 leading-relaxed">
          <div>
            <p className="font-semibold text-slate-900 mb-1">1. Salvataggio automatico locale</p>
            <p>
              Tutte le impostazioni, la tabella auto e la cronologia vengono salvate automaticamente nel <span className="font-mono text-slate-800">localStorage</span> di questo browser. Se chiudi e riapri la pagina ritrovi tutto com&apos;era.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 mb-1">2. Se cancelli i dati o cambi PC</p>
            <p>
              Sì: svuotando la cache del browser i dati locali vengono eliminati, e non sono condivisi automaticamente con altri computer o condomini.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 mb-1">3. Cartella condivisa senza database cloud</p>
            <p>
              Usa il pulsante <strong>Scarica cartella completa (.zip)</strong> oppure salva ogni nuova estrazione numerata in una cartella su Google Drive, OneDrive, Dropbox o chiavetta USB. Per riprendere il lavoro su un altro PC basta ricaricare insieme i CSV.
            </p>
          </div>
        </div>

        {/* Reset zone */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Vuoi ricominciare da capo con l&apos;esempio iniziale (10 posti, 10 auto, passo +3)?
          </p>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ripristina dati di esempio
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-800 font-medium">
                I dati locali attuali verranno sostituiti.
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
              >
                Conferma ripristino
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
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
