import { useRef, useState } from 'react';
import {
  CloudUpload,
  Copy,
  Download,
  Film,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Check,
  X,
} from 'lucide-react';
import type { AspectRatio, ProjectData } from '../types/studio';
import { downloadProjectJson } from '../utils/storage';
import { formatTimecode } from '../utils/media';

interface ProjectsViewProps {
  projects: ProjectData[];
  activeProjectId: string;
  isGoogleSignedIn: boolean;
  onCreateProject: (ratio: AspectRatio) => void;
  onOpenProject: (project: ProjectData) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (project: ProjectData) => void;
  onDeleteProject: (project: ProjectData) => void;
  onImportProjectJson: (file: File) => void;
  onRequestUploadActiveToDrive: () => void;
}

export function ProjectsView({
  projects,
  activeProjectId,
  isGoogleSignedIn,
  onCreateProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportProjectJson,
  onRequestUploadActiveToDrive,
}: ProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const getDuration = (p: ProjectData) =>
    p.clips.length > 0 ? Math.max(...p.clips.map((c) => c.start + c.duration)) : 0;

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      onRenameProject(editingId, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#edf1f7]">Mis proyectos</h1>
            <p className="mt-1 text-sm text-[#8b96a9]">
              Administra tus proyectos locales, importa respaldos JSON o súbelos a Google Drive.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isGoogleSignedIn && (
              <button
                type="button"
                onClick={onRequestUploadActiveToDrive}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2a3447] bg-[#131823] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] hover:border-[#38bdf8]/60 hover:text-white transition-colors"
              >
                <CloudUpload className="h-4 w-4 text-[#38bdf8]" />
                Guardar activo en Drive
              </button>
            )}
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2a3447] bg-[#131823] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] hover:border-[#2dd4bf]/60 hover:text-white transition-colors"
            >
              <Upload className="h-4 w-4 text-[#2dd4bf]" />
              Importar JSON
            </button>
            <button
              type="button"
              onClick={() => onCreateProject('16:9')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors"
            >
              <Plus className="h-4 w-4" />
              Nuevo proyecto
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportProjectJson(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b778d]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar proyectos por nombre…"
            className="w-full rounded-xl border border-[#232b3a] bg-[#0f131c] py-2.5 pl-9 pr-4 text-sm text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#202736] bg-[#0f131b] px-6 py-14 text-center">
            <FolderOpen className="mx-auto h-9 w-9 text-[#4b5870]" />
            <p className="mt-3 text-sm font-medium text-[#cbd5e1]">
              {search ? 'No se encontraron proyectos con ese nombre.' : 'No hay proyectos guardados todavía.'}
            </p>
            <p className="mt-1 text-xs text-[#7f8ba0]">
              Crea un nuevo proyecto o importa un archivo JSON exportado previamente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((proj) => {
              const isCurrent = proj.id === activeProjectId;
              const isEditing = editingId === proj.id;
              return (
                <div
                  key={proj.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-[#10141d] transition-colors ${
                    isCurrent ? 'border-[#2dd4bf]/60' : 'border-[#222a38] hover:border-[#323f56]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="relative aspect-video w-full overflow-hidden bg-[#0a0d13] text-left"
                  >
                    {proj.thumbnail ? (
                      <img src={proj.thumbnail} alt={proj.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#39465c]">
                        <Film className="h-8 w-8" />
                      </div>
                    )}
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-0.5 font-mono-tabular text-[11px] text-[#edf1f7]">
                      {formatTimecode(getDuration(proj))}
                    </span>
                    {isCurrent && (
                      <span className="absolute top-2 left-2 rounded-md bg-[#2dd4bf] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#051412]">
                        Activo
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 rounded-lg border border-[#2dd4bf] bg-[#0b0e14] px-2.5 py-1 text-sm text-[#edf1f7] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={commitRename}
                            aria-label="Guardar nombre"
                            className="rounded-md p-1.5 text-[#2dd4bf] hover:bg-[#1a2433]"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancelar"
                            className="rounded-md p-1.5 text-[#8b96a9] hover:bg-[#1a2433]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="truncate font-display text-sm font-semibold text-[#edf1f7]">
                          {proj.name}
                        </h3>
                      )}
                      <p className="mt-1 text-xs text-[#8290a6]">
                        {proj.aspectRatio} · {proj.clips.length} clips · {proj.assetManifest.length} medios
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#66738a]">{formatDate(proj.updatedAt)}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#1c2330] pt-3">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj)}
                        className="text-xs font-semibold text-[#2dd4bf] hover:text-[#5ce9d6] transition-colors"
                      >
                        Abrir editor
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(proj.id);
                            setDraftName(proj.name);
                          }}
                          title="Renombrar"
                          aria-label="Renombrar proyecto"
                          className="rounded-md p-1.5 text-[#8290a6] hover:bg-[#1a2230] hover:text-white transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(proj)}
                          title="Duplicar"
                          aria-label="Duplicar proyecto"
                          className="rounded-md p-1.5 text-[#8290a6] hover:bg-[#1a2230] hover:text-white transition-colors"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadProjectJson(proj)}
                          title="Exportar JSON"
                          aria-label="Exportar JSON"
                          className="rounded-md p-1.5 text-[#8290a6] hover:bg-[#1a2230] hover:text-[#38bdf8] transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj)}
                          title="Eliminar"
                          aria-label="Eliminar proyecto"
                          className="rounded-md p-1.5 text-[#8290a6] hover:bg-red-500/15 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
