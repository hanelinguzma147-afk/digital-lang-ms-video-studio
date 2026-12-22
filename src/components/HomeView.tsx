import { useRef, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  Film,
  FolderOpen,
  FolderPlus,
  LayoutTemplate,
  Plus,
  Shapes,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AspectRatio, ProjectData, ProjectTemplate, StudioSection } from '../types/studio';
import { HERO_BACKDROP_URL, PROJECT_TEMPLATES } from '../utils/presets';
import { formatTimecode } from '../utils/media';

interface HomeViewProps {
  projects: ProjectData[];
  defaultAspectRatio: AspectRatio;
  onCreateProject: (aspectRatio: AspectRatio) => void;
  onOpenProject: (project: ProjectData) => void;
  onDeleteProject: (project: ProjectData) => void;
  onOpenTemplate: (template: ProjectTemplate) => void;
  onImportFiles: (files: FileList | File[]) => void;
  onNavigate: (section: StudioSection) => void;
  onOpenWorkspace: () => void;
}

const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string; hint: string }> = [
  { value: '16:9', label: '16:9', hint: 'Horizontal' },
  { value: '9:16', label: '9:16', hint: 'Vertical' },
  { value: '1:1', label: '1:1', hint: 'Cuadrado' },
];

export function HomeView({
  projects,
  defaultAspectRatio,
  onCreateProject,
  onOpenProject,
  onDeleteProject,
  onOpenTemplate,
  onImportFiles,
  onNavigate,
  onOpenWorkspace,
}: HomeViewProps) {
  const [selectedRatio, setSelectedRatio] = useState<AspectRatio>(defaultAspectRatio);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const getProjectDuration = (p: ProjectData) =>
    p.clips.length > 0 ? Math.max(...p.clips.map((c) => c.start + c.duration)) : 0;

  return (
    <div className="h-full overflow-y-auto px-5 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-6xl space-y-10">
        {/* Hero welcome banner */}
        <section className="relative overflow-hidden rounded-2xl border border-[#232b3a] bg-[#0f131b]">
          <img
            src={HERO_BACKDROP_URL}
            alt="Estudio de edición Digital Lang MS"
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090c12]/95 via-[#090c12]/80 to-[#090c12]/35" />
          <div className="relative z-10 flex flex-col justify-between gap-8 p-7 md:p-10 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2dd4bf]">
                DIGITAL LANG MS VIDEO STUDIO
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#f1f5f9] md:text-4xl">
                Edición multipista real, directa en tu navegador
              </h1>
              <p className="text-sm leading-relaxed text-[#a8b3c5] md:text-[15px]">
                Importa tus propios vídeos, imágenes y pistas de audio reales. Recorta con precisión,
                aplica efectos WebGL en tiempo real, añade títulos y exporta directamente a WebM.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onCreateProject(selectedRatio)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Crear nuevo proyecto
                </button>

                <div
                  className="inline-flex items-center rounded-xl border border-[#283244] bg-[#0c1018]/90 p-1"
                  role="group"
                  aria-label="Formato inicial"
                >
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedRatio(opt.value)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        selectedRatio === opt.value
                          ? 'bg-[#1e293b] text-[#edf1f7]'
                          : 'text-[#8b96a9] hover:text-[#e2e8f0]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 text-xs text-[#95a0b3] font-mono-tabular">
              <div>
                <p className="text-xl font-bold text-[#edf1f7]">{projects.length}</p>
                <p className="text-[#7e8a9f]">Proyectos</p>
              </div>
              <div className="h-8 w-px bg-[#263042]" />
              <div>
                <p className="text-xl font-bold text-[#edf1f7]">5</p>
                <p className="text-[#7e8a9f]">Pistas reales</p>
              </div>
              <div className="h-8 w-px bg-[#263042]" />
              <div>
                <p className="text-xl font-bold text-[#edf1f7]">9</p>
                <p className="text-[#7e8a9f]">Shaders GLSL</p>
              </div>
            </div>
          </div>
        </section>

        {/* Dropzone + Quick shortcuts */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`lg:col-span-7 flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center transition-colors ${
              isDragging
                ? 'border-[#2dd4bf] bg-[#2dd4bf]/8'
                : 'border-[#2a3447] bg-[#10141d] hover:border-[#3b4963]'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#161e2b] text-[#38bdf8]">
              <Upload className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-base font-semibold text-[#edf1f7]">
              Importa tus archivos o carpetas multimedia
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#8b96a9]">
              Arrastra archivos MP4, WebM, MOV, MP3, WAV, PNG o JPG aquí. Se leen la duración,
              miniatura y onda de audio real directamente desde tu equipo.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2c374c] bg-[#161c28] px-4 py-2 text-xs font-medium text-[#e2e8f0] hover:border-[#2dd4bf]/60 hover:text-white transition-colors"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#2dd4bf]" />
                Seleccionar archivos
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2c374c] bg-transparent px-4 py-2 text-xs font-medium text-[#cbd5e1] hover:bg-[#171d29] transition-colors"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#38bdf8]" />
                Importar carpeta
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="video/*,audio/*,image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onImportFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onImportFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            {[
              {
                title: 'Biblioteca multimedia',
                desc: 'Organiza vídeos, imágenes y audio real.',
                icon: Film,
                accent: 'text-[#2dd4bf]',
                action: () => onNavigate('library'),
              },
              {
                title: 'Efectos WebGL',
                desc: '9 shaders GLSL listos para superponer.',
                icon: Shapes,
                accent: 'text-[#38bdf8]',
                action: () => onNavigate('elements'),
              },
              {
                title: 'Herramientas IA',
                desc: 'Análisis, búsqueda semántica y traducción.',
                icon: Sparkles,
                accent: 'text-[#2dd4bf]',
                action: () => onNavigate('ai'),
              },
              {
                title: 'Google Workspace',
                desc: 'Drive, Gmail, Sheets y Chat en vivo.',
                icon: Cloud,
                accent: 'text-[#38bdf8]',
                action: onOpenWorkspace,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.action}
                  className="group flex flex-col justify-between rounded-2xl border border-[#222938] bg-[#10141d] p-4 text-left hover:border-[#34425b] hover:bg-[#131823] transition-colors"
                >
                  <Icon className={`h-5 w-5 ${card.accent}`} />
                  <div className="mt-5">
                    <p className="font-display text-sm font-semibold text-[#edf1f7] group-hover:text-white">
                      {card.title}
                    </p>
                    <p className="mt-1 text-xs leading-snug text-[#8290a6]">{card.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent projects */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#edf1f7]">
                Proyectos recientes
              </h2>
              <p className="text-xs text-[#8290a6]">
                Guardados localmente en este navegador con opción de respaldo en JSON o Google Drive.
              </p>
            </div>
            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2dd4bf] hover:text-[#5ce9d6] transition-colors"
              >
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-[#202736] bg-[#0e121a] px-6 py-8 text-center">
              <p className="text-sm text-[#95a0b3]">
                Todavía no tienes proyectos guardados. Crea uno nuevo o abre una plantilla base para empezar.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.slice(0, 6).map((proj) => (
                <div
                  key={proj.id}
                  className="group relative overflow-hidden rounded-2xl border border-[#222a38] bg-[#10141d] text-left hover:border-[#2dd4bf]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="w-full text-left"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#0a0d13]">
                      {proj.thumbnail ? (
                        <img
                          src={proj.thumbnail}
                          alt={proj.name}
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#39465c]">
                          <Film className="h-8 w-8" />
                        </div>
                      )}
                      <div className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-0.5 font-mono-tabular text-[11px] text-[#edf1f7]">
                        {formatTimecode(getProjectDuration(proj))}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-start justify-between gap-2 p-4">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-display text-sm font-semibold text-[#edf1f7]">
                        {proj.name}
                      </p>
                      <p className="mt-1 text-xs text-[#8290a6]">
                        {proj.aspectRatio} · {proj.clips.length} clips · {formatDate(proj.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(proj);
                      }}
                      title="Eliminar proyecto"
                      aria-label={`Eliminar ${proj.name}`}
                      className="shrink-0 rounded-lg p-1.5 text-[#7f8ba0] hover:bg-red-500/15 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Starter templates */}
        <section className="space-y-4 pb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LayoutTemplate className="h-4 w-4 text-[#38bdf8]" />
              <h2 className="font-display text-lg font-semibold text-[#edf1f7]">
                Plantillas listas para editar
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {PROJECT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#222a38] bg-[#10141d]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#0a0d13]">
                  <img
                    src={tpl.thumbnail}
                    alt={tpl.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-[11px] font-medium text-[#2dd4bf]">
                      {tpl.aspectRatio} · {tpl.clips.length} capas
                    </p>
                    <h3 className="mt-1 font-display text-sm font-semibold text-[#edf1f7]">
                      {tpl.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8b96a9]">
                      {tpl.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTemplate(tpl)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#2a3447] bg-[#151b26] px-3 py-2 text-xs font-medium text-[#edf1f7] hover:border-[#2dd4bf]/60 hover:bg-[#192231] transition-colors"
                  >
                    Abrir plantilla
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
