import { CheckCircle2, Download, Film, Loader2, X, AlertCircle } from 'lucide-react';
import { formatTimecode } from '../utils/media';

interface ExportModalProps {
  open: boolean;
  exporting: boolean;
  progress: number;
  total: number;
  phase: string;
  audioTracks: number;
  resolutionLabel: string;
  formatLabel?: string;
  error: string | null;
  downloadUrl: string | null;
  fileName: string;
  onCancel: () => void;
  onClose: () => void;
}

export function ExportModal({
  open,
  exporting,
  progress,
  total,
  phase,
  audioTracks,
  resolutionLabel,
  formatLabel = 'WebM',
  error,
  downloadUrl,
  fileName,
  onCancel,
  onClose,
}: ExportModalProps) {
  if (!open) return null;

  const pct = total > 0 ? Math.min(100, Math.round((progress / total) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#12161f] border border-[#283142] shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2dd4bf]/12 text-[#2dd4bf]">
              {exporting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : error ? (
                <AlertCircle className="h-5 w-5 text-red-400" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-[#2dd4bf]" />
              )}
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#edf1f7]">
                {exporting
                  ? `Exportando vídeo ${formatLabel}`
                  : error
                    ? 'Error de exportación'
                    : 'Exportación completada'}
              </h2>
              <p className="text-xs text-[#8b96a9] mt-0.5">
                {resolutionLabel} · {audioTracks > 0 ? `${audioTracks} pista(s) de audio real` : 'Sin audio real en pistas'}
              </p>
            </div>
          </div>
          {!exporting && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded-lg p-1.5 text-[#8b96a9] hover:bg-[#1e2431] hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-5">
          {error ? (
            <p className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-3 text-sm text-red-300">
              {error}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-[#95a0b3] mb-2">
                <span>{phase}</span>
                <span className="font-mono-tabular text-[#edf1f7]">
                  {formatTimecode(progress)} / {formatTimecode(total)} ({pct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1e2533]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {exporting && (
                <p className="mt-3 text-xs text-[#7f8ba0] leading-relaxed">
                  El navegador está renderizando y grabando los fotogramas reales (con filtros, transiciones, keyframes y EQ) usando MediaRecorder. Mantén esta pestaña visible hasta terminar.
                </p>
              )}
              {!exporting && downloadUrl && (
                <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#0d1016] border border-[#232a38] p-3">
                  <Film className="h-5 w-5 text-[#38bdf8] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#edf1f7] truncate">{fileName}</p>
                    <p className="text-xs text-[#8b96a9]">
                      Archivo {formatLabel} real generado en tu navegador
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          {exporting ? (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[#2b3446] px-4 py-2 text-sm font-medium text-[#cbd5e1] hover:bg-[#1b2230] transition-colors"
            >
              Cancelar
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#2b3446] px-4 py-2 text-sm font-medium text-[#cbd5e1] hover:bg-[#1b2230] transition-colors"
              >
                Cerrar
              </button>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download={fileName}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-sm font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors"
                >
                  <Download className="h-4 w-4" />
                  Descargar {formatLabel}
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
