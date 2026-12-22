import { useEffect, useState } from 'react';
import { Cloud, HardDrive, Keyboard, LogOut, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AspectRatio, ExportFormat, StudioSettings } from '../types/studio';
import { estimateStorageUsageBytes } from '../utils/storage';
import { estimateAssetStoreBytes } from '../utils/assetStore';
import { formatBytes } from '../utils/media';

interface SettingsViewProps {
  settings: StudioSettings;
  onUpdateSettings: (next: Partial<StudioSettings>) => void;
  user: User | null;
  onGoogleSignIn: () => void;
  onGoogleLogout: () => void;
  onOpenWorkspace: () => void;
  onRequestClearStorage: () => void;
}

const BITRATE_OPTIONS = [
  { value: 2_500_000, label: '2.5 Mbps · Ligero' },
  { value: 5_000_000, label: '5 Mbps · Estándar' },
  { value: 8_000_000, label: '8 Mbps · Alta calidad' },
  { value: 12_000_000, label: '12 Mbps · Máxima' },
];

const SHORTCUTS = [
  { keys: 'Espacio', desc: 'Reproducir / Pausar vista previa' },
  { keys: 'S', desc: 'Dividir clip seleccionado en el cabezal' },
  { keys: 'Supr / Backspace', desc: 'Eliminar clip seleccionado' },
  { keys: 'Ctrl + Z', desc: 'Deshacer última acción' },
  { keys: 'Ctrl + Y', desc: 'Rehacer acción' },
  { keys: 'Ctrl + S', desc: 'Guardar proyecto localmente' },
  { keys: '← / →', desc: 'Retroceder o avanzar 0.5 segundos' },
];

export function SettingsView({
  settings,
  onUpdateSettings,
  user,
  onGoogleSignIn,
  onGoogleLogout,
  onOpenWorkspace,
  onRequestClearStorage,
}: SettingsViewProps) {
  const usedBytes = estimateStorageUsageBytes();
  const [blobBytes, setBlobBytes] = useState(0);

  useEffect(() => {
    void estimateAssetStoreBytes().then(setBlobBytes);
  }, []);

  return (
    <div className="h-full overflow-y-auto px-5 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-4xl space-y-6 pb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#edf1f7]">Configuración</h1>
          <p className="mt-1 text-sm text-[#8b96a9]">
            Preferencias del editor, exportación WebM, almacenamiento local y conexión con Google Workspace.
          </p>
        </div>

        {/* Editor & export preferences */}
        <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#edf1f7]">
            Preferencias de proyecto y exportación
          </h2>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#95a0b3]">Formato predeterminado</span>
              <select
                value={settings.defaultAspectRatio}
                onChange={(e) =>
                  onUpdateSettings({ defaultAspectRatio: e.target.value as AspectRatio })
                }
                className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3.5 py-2.5 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
              >
                <option value="16:9">16:9 Horizontal (1920 × 1080)</option>
                <option value="9:16">9:16 Vertical (1080 × 1920)</option>
                <option value="1:1">1:1 Cuadrado (1080 × 1080)</option>
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#95a0b3]">Bitrate predeterminado</span>
              <select
                value={settings.defaultExportBitrate}
                onChange={(e) =>
                  onUpdateSettings({ defaultExportBitrate: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3.5 py-2.5 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
              >
                {BITRATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#95a0b3]">Cuadros por segundo (FPS)</span>
              <select
                value={settings.defaultExportFps || 30}
                onChange={(e) =>
                  onUpdateSettings({ defaultExportFps: Number(e.target.value) as 24 | 30 | 60 })
                }
                className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3.5 py-2.5 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
              >
                <option value={24}>24 fps · Cinematográfico</option>
                <option value={30}>30 fps · Estándar</option>
                <option value={60}>60 fps · Fluido</option>
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#95a0b3]">Formato de exportación</span>
              <select
                value={settings.defaultExportFormat || 'webm'}
                onChange={(e) =>
                  onUpdateSettings({ defaultExportFormat: e.target.value as ExportFormat })
                }
                className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3.5 py-2.5 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
              >
                <option value="webm">WebM (VP9 / VP8 · universal)</option>
                <option value="mp4-auto">MP4 si el navegador lo admite (fallback WebM)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#202736] bg-[#0c1017] px-4 py-3 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#edf1f7]">Ajuste magnético (Snap)</p>
                <p className="text-xs text-[#7f8ba0]">Alinea clips al cabezal y bordes vecinos.</p>
              </div>
              <input
                type="checkbox"
                checked={settings.snapEnabled}
                onChange={(e) => onUpdateSettings({ snapEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2dd4bf]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#202736] bg-[#0c1017] px-4 py-3 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#edf1f7]">Guardado automático</p>
                <p className="text-xs text-[#7f8ba0]">Guarda cambios en este navegador al editar.</p>
              </div>
              <input
                type="checkbox"
                checked={settings.autosaveEnabled}
                onChange={(e) => onUpdateSettings({ autosaveEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2dd4bf]"
              />
            </label>
          </div>
        </section>

        {/* Google Workspace account */}
        <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-[#38bdf8]" />
            <h2 className="font-display text-base font-semibold text-[#edf1f7]">
              Google Workspace
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[#8b96a9]">
            Conecta tu cuenta para importar archivos reales de Google Drive, usar guiones de Gmail y
            Google Sheets o revisar mensajes de Google Chat. Los tokens de acceso se mantienen únicamente en memoria.
          </p>

          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#212b3d] bg-[#0c1017] p-4">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Google'}
                    className="h-9 w-9 rounded-full object-cover border border-[#2d384d]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1e293b] text-sm font-bold text-[#2dd4bf]">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#edf1f7]">
                    {user.displayName || 'Cuenta Google conectada'}
                  </p>
                  <p className="truncate text-xs text-[#7f8ba0]">{user.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="rounded-lg border border-[#2b364b] px-3 py-1.5 text-xs font-medium text-[#edf1f7] hover:bg-[#192130] transition-colors"
                >
                  Abrir panel
                </button>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Desconectar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="gsi-material-button"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              Continuar con Google
            </button>
          )}
        </section>

        {/* Keyboard shortcuts */}
        <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-[#2dd4bf]" />
            <h2 className="font-display text-base font-semibold text-[#edf1f7]">
              Atajos de teclado
            </h2>
          </div>
          <div className="divide-y divide-[#1a212e]">
            {SHORTCUTS.map((s) => (
              <div key={s.keys} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <span className="text-[#95a0b3]">{s.desc}</span>
                <kbd className="rounded-md border border-[#2a3447] bg-[#0b0e14] px-2.5 py-1 font-mono-tabular text-xs text-[#edf1f7] whitespace-nowrap">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        {/* Storage */}
        <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#161e2b] text-[#95a0b3]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#edf1f7]">
                Almacenamiento local
              </h2>
              <p className="text-xs text-[#8290a6] font-mono-tabular">
                Proyectos: {formatBytes(usedBytes)} · Archivos guardados (IndexedDB): {formatBytes(blobBytes)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestClearStorage}
            className="inline-flex items-center gap-2 rounded-lg border border-red-500/35 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-500/12 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Borrar proyectos locales
          </button>
        </section>
      </div>
    </div>
  );
}
