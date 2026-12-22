import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Copy,
  Diamond,
  Download,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  FolderPlus,
  Frame,
  GripVertical,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Loader2,
  Lock,
  Magnet,
  Maximize2,
  Mic,
  Monitor,
  Music,
  PanelBottomClose,
  PanelBottomOpen,
  PanelTopClose,
  PanelTopOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Search,
  Shapes,
  SkipBack,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AspectRatio,
  AudioEQ,
  BlendMode,
  ClipFilters,
  ClipKeyframe,
  ExportFormat,
  MediaAsset,
  ProjectTemplate,
  StudioSection,
  TextPreset,
  TimelineClip,
  TrackState,
  TrackType,
  TransitionType,
} from '../types/studio';
import { ASPECT_DIMENSIONS } from '../types/studio';
import {
  COLOR_PRESETS,
  DEFAULT_FILTERS,
  TRANSITION_OPTIONS,
  buildCssFilterString,
  evaluateAudioFadeGain,
  evaluateClipKeyframes,
  evaluateClipTransition,
  hasActiveEQ,
} from '../utils/effects';
import { PROJECT_TEMPLATES, TEXT_PRESETS } from '../utils/presets';
import { SHADER_PRESETS, getShaderById, type ShaderPreset } from '../utils/shaders';
import {
  encodeAudioClipToWavBase64,
  formatBytes,
  formatTimecode,
  generateId,
} from '../utils/media';
import { ShaderCanvas } from './ShaderCanvas';
import { StereoWaveform } from './StereoWaveform';

export type LibraryTab = 'all' | 'video' | 'image' | 'audio' | 'text' | 'elements' | 'templates';

interface EditorWorkspaceProps {
  section: StudioSection;
  libraryTab: LibraryTab;
  onChangeLibraryTab: (tab: LibraryTab) => void;
  projectName: string;
  onChangeProjectName: (name: string) => void;
  aspectRatio: AspectRatio;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  assets: MediaAsset[];
  clips: TimelineClip[];
  trackStates: Record<TrackType, { muted: boolean; hidden: boolean; locked?: boolean }>;
  trackOrder: TrackType[];
  onChangeTrackOrder: (order: TrackType[]) => void;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  playTime: number;
  onChangePlayTime: (t: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  masterVolume: number;
  masterMuted: boolean;
  onChangeMasterVolume: (v: number) => void;
  onToggleMasterMute: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  exportBitrate: number;
  onChangeExportBitrate: (b: number) => void;
  exportFps: 24 | 30 | 60;
  onChangeExportFps: (fps: 24 | 30 | 60) => void;
  exportFormat: ExportFormat;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onImportRecordedAudio: (blob: Blob, label?: string) => void;
  onAddSubtitleSegments: (segments: Array<{ start: number; end: number; text: string }>, baseStart?: number) => void;
  onRelinkAsset: (assetId: string, file: File) => void;
  onToggleFavAsset: (assetId: string) => void;
  onDeleteAsset: (assetId: string) => void;
  onAddAssetClip: (asset: MediaAsset, startAt?: number) => void;
  onAddTextPresetClip: (preset: TextPreset, startAt?: number) => void;
  onAddQuickTextClip: () => void;
  onAddShaderClip: (preset: ShaderPreset, startAt?: number) => void;
  onOpenTemplate: (template: ProjectTemplate) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, commitHistory?: boolean) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onToggleTrackMute: (track: TrackType) => void;
  onToggleTrackHide: (track: TrackType) => void;
  onToggleTrackLock: (track: TrackType) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
  onSaveProject: () => void;
  onStartExport: () => void;
  onOpenWorkspace: () => void;
}

const TRACK_META: TrackState[] = [
  { id: 'video', label: 'Vídeo', shortLabel: 'VID', muted: false, hidden: false },
  { id: 'image', label: 'Imágenes', shortLabel: 'IMG', muted: false, hidden: false },
  { id: 'text', label: 'Texto', shortLabel: 'TXT', muted: false, hidden: false },
  { id: 'effect', label: 'Efectos WebGL', shortLabel: 'FX', muted: false, hidden: false },
  { id: 'audio', label: 'Audio real', shortLabel: 'AUD', muted: false, hidden: false },
];

const TRACK_COLORS: Record<TrackType, string> = {
  video: 'bg-[#173038] border-[#2dd4bf]/60 text-[#ccf7f0]',
  image: 'bg-[#17283b] border-[#38bdf8]/60 text-[#d3efff]',
  text: 'bg-[#2a2138] border-[#a78bfa]/60 text-[#ece5ff]',
  effect: 'bg-[#1c2b36] border-[#60a5fa]/60 text-[#dbeafe]',
  audio: 'bg-[#183129] border-[#34d399]/60 text-[#d1fae5]',
};

const LIBRARY_TABS: Array<{ id: LibraryTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'all', label: 'Todos', icon: FolderOpen },
  { id: 'video', label: 'Vídeos', icon: Film },
  { id: 'image', label: 'Imágenes', icon: ImageIcon },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'elements', label: 'Elementos', icon: Shapes },
  { id: 'templates', label: 'Plantillas', icon: LayoutTemplate },
];

type UpperPanelId = 'library' | 'preview' | 'inspector';

const DEFAULT_PANEL_ORDER: UpperPanelId[] = ['library', 'preview', 'inspector'];
const EDITOR_LAYOUT_KEY = 'dlms_editor_layout_v1';

interface EditorLayoutPrefs {
  panelOrder: UpperPanelId[];
  timelinePosition: 'bottom' | 'top';
  libCollapsed: boolean;
  previewCollapsed: boolean;
  inspectorOpen: boolean;
  timelineCollapsed: boolean;
  libraryWidth: number;
  inspectorWidth: number;
  timelineHeight: number;
}

const DEFAULT_LAYOUT: EditorLayoutPrefs = {
  panelOrder: DEFAULT_PANEL_ORDER,
  timelinePosition: 'bottom',
  libCollapsed: false,
  previewCollapsed: false,
  inspectorOpen: true,
  timelineCollapsed: false,
  libraryWidth: 304,
  inspectorWidth: 288,
  timelineHeight: 256,
};

function loadEditorLayout(): EditorLayoutPrefs {
  try {
    const raw = localStorage.getItem(EDITOR_LAYOUT_KEY);
    if (!raw) {
      const legacyLib = Number(localStorage.getItem('dlms_library_w_v1'));
      const legacyInsp = Number(localStorage.getItem('dlms_inspector_w_v1'));
      const legacyTime = Number(localStorage.getItem('dlms_timeline_h_v1'));
      return {
        ...DEFAULT_LAYOUT,
        libraryWidth: legacyLib >= 220 && legacyLib <= 520 ? legacyLib : 304,
        inspectorWidth: legacyInsp >= 240 && legacyInsp <= 500 ? legacyInsp : 288,
        timelineHeight: legacyTime >= 160 && legacyTime <= 540 ? legacyTime : 256,
      };
    }
    const p = JSON.parse(raw) as Partial<EditorLayoutPrefs>;
    const validIds: UpperPanelId[] = ['library', 'preview', 'inspector'];
    const order =
      Array.isArray(p.panelOrder) &&
      p.panelOrder.length === 3 &&
      validIds.every((id) => p.panelOrder!.includes(id))
        ? p.panelOrder
        : DEFAULT_PANEL_ORDER;
    return {
      panelOrder: order,
      timelinePosition: p.timelinePosition === 'top' ? 'top' : 'bottom',
      libCollapsed: Boolean(p.libCollapsed),
      previewCollapsed: Boolean(p.previewCollapsed),
      inspectorOpen: p.inspectorOpen !== false,
      timelineCollapsed: Boolean(p.timelineCollapsed),
      libraryWidth:
        typeof p.libraryWidth === 'number' && p.libraryWidth >= 220 && p.libraryWidth <= 520
          ? p.libraryWidth
          : 304,
      inspectorWidth:
        typeof p.inspectorWidth === 'number' && p.inspectorWidth >= 240 && p.inspectorWidth <= 500
          ? p.inspectorWidth
          : 288,
      timelineHeight:
        typeof p.timelineHeight === 'number' && p.timelineHeight >= 160 && p.timelineHeight <= 540
          ? p.timelineHeight
          : 256,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function EditorWorkspace({
  libraryTab,
  onChangeLibraryTab,
  projectName,
  onChangeProjectName,
  aspectRatio,
  onChangeAspectRatio,
  assets,
  clips,
  trackStates,
  trackOrder,
  onChangeTrackOrder,
  selectedClipId,
  onSelectClip,
  playTime,
  onChangePlayTime,
  isPlaying,
  onTogglePlay,
  onStop,
  masterVolume,
  masterMuted,
  onChangeMasterVolume,
  onToggleMasterMute,
  snapEnabled,
  onToggleSnap,
  exportBitrate,
  onChangeExportBitrate,
  exportFps,
  onChangeExportFps,
  exportFormat,
  onChangeExportFormat,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onImportFiles,
  onImportRecordedAudio,
  onAddSubtitleSegments,
  onRelinkAsset,
  onToggleFavAsset,
  onDeleteAsset,
  onAddAssetClip,
  onAddTextPresetClip,
  onAddQuickTextClip,
  onAddShaderClip,
  onOpenTemplate,
  onUpdateClip,
  onSplitAtPlayhead,
  onDuplicateSelected,
  onDeleteSelected,
  onToggleTrackMute,
  onToggleTrackHide,
  onToggleTrackLock,
  onNotify,
  onSaveProject,
  onStartExport,
  onOpenWorkspace,
}: EditorWorkspaceProps) {
  const initialLayout = useMemo(() => loadEditorLayout(), []);
  const [panelOrder, setPanelOrder] = useState<UpperPanelId[]>(initialLayout.panelOrder);
  const [timelinePosition, setTimelinePosition] = useState<'bottom' | 'top'>(
    initialLayout.timelinePosition
  );
  const [libCollapsed, setLibCollapsed] = useState(initialLayout.libCollapsed);
  const [previewCollapsed, setPreviewCollapsed] = useState(initialLayout.previewCollapsed);
  const [inspectorOpen, setInspectorOpen] = useState(initialLayout.inspectorOpen);
  const [timelineCollapsed, setTimelineCollapsed] = useState(initialLayout.timelineCollapsed);
  const [libraryWidth, setLibraryWidth] = useState<number>(initialLayout.libraryWidth);
  const [inspectorWidth, setInspectorWidth] = useState<number>(initialLayout.inspectorWidth);
  const [timelineHeight, setTimelineHeight] = useState<number>(initialLayout.timelineHeight);
  const [activeResize, setActiveResize] = useState<string | null>(null);
  const [draggingPanel, setDraggingPanel] = useState<UpperPanelId | null>(null);
  const [dragOverPanel, setDragOverPanel] = useState<UpperPanelId | null>(null);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 0.75 | 1 | 1.25>('fit');
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'duration' | 'type'>('name-asc');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<'all' | 'cinematica' | 'texto-moderno' | '9:16'>('all');
  const [pxPerSec, setPxPerSec] = useState(48);
  const [dragInfo, setDragInfo] = useState<{
    clipId: string;
    mode: 'move' | 'trim-left' | 'trim-right';
    startClientX: number;
    origStart: number;
    origDuration: number;
    origInPoint: number;
    sourceDuration?: number;
    speed: number;
    track: TrackType;
  } | null>(null);
  const [dragTooltip, setDragTooltip] = useState<string | null>(null);
  const [editingTextClipId, setEditingTextClipId] = useState<string | null>(null);
  const [dragOverTrack, setDragOverTrack] = useState<TrackType | null>(null);
  const [textDrag, setTextDrag] = useState<{
    clipId: string;
    startClientX: number;
    startClientY: number;
    origOffsetX: number;
    origTextY: number;
    origOffsetY: number;
    rectW: number;
    rectH: number;
    snappedX: boolean;
    snappedY: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const relinkInputRef = useRef<HTMLInputElement | null>(null);
  const relinkTargetIdRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const monitorFrameRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const videoElsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const scrubbingRef = useRef(false);

  // Lazy real Web Audio 3-band EQ graph for clips with non-zero EQ
  const eqCtxRef = useRef<AudioContext | null>(null);
  const eqChainRef = useRef<
    Map<string, { low: BiquadFilterNode; mid: BiquadFilterNode; high: BiquadFilterNode }>
  >(new Map());

  // Voiceover recording state (real microphone via MediaRecorder)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // Auto-subtitles state
  const [transcribingClipId, setTranscribingClipId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      recordStreamRef.current?.getTracks().forEach((t) => t.stop());
      eqCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const orderedTrackMeta = useMemo(() => {
    const byId = new Map(TRACK_META.map((t) => [t.id, t]));
    const list: TrackState[] = [];
    for (const id of trackOrder) {
      const m = byId.get(id);
      if (m) list.push(m);
    }
    for (const m of TRACK_META) {
      if (!list.some((x) => x.id === m.id)) list.push(m);
    }
    return list;
  }, [trackOrder]);

  const handleMoveTrackOrder = (trackId: TrackType, dir: -1 | 1) => {
    const order = orderedTrackMeta.map((t) => t.id);
    const idx = order.indexOf(trackId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    onChangeTrackOrder(order);
  };

  const handleToggleVoiceoverRecord = async () => {
    if (recording) {
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      setRecording(false);
      return;
    }

    if (trackStates.audio.locked) {
      onNotify('La pista de audio está bloqueada. Desbloquéala para grabar voz en off.', 'info');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify('Tu navegador no admite grabación de micrófono.', 'err');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          onImportRecordedAudio(blob);
        }
        setRecordSeconds(0);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setRecordSeconds(0);
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
      onNotify('Grabando voz en off… pulsa Detener al terminar.', 'info');
    } catch {
      onNotify('Permiso de micrófono denegado o no disponible.', 'err');
    }
  };

  const handleGenerateAutoSubtitles = async (clip: TimelineClip) => {
    const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
    if (!asset || asset.missingFile || !asset.file) {
      onNotify('Necesitas un archivo de audio o vídeo real vinculado para transcribir.', 'err');
      return;
    }
    if (!asset.hasAudio && clip.track !== 'audio') {
      onNotify('Este clip no contiene una pista de audio detectable.', 'info');
      return;
    }
    setTranscribingClipId(clip.id);
    onNotify('Extrayendo audio y generando subtítulos con IA…', 'info');
    try {
      const encoded = await encodeAudioClipToWavBase64(
        asset.file,
        clip.inPoint || 0,
        Math.min(90, clip.duration * (clip.speed || 1))
      );
      const resp = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: encoded.base64,
          mimeType: encoded.mimeType,
          language: 'es',
          duration: encoded.duration,
        }),
      });
      const data = (await resp.json()) as {
        segments?: Array<{ start: number; end: number; text: string }>;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'No se pudo transcribir el clip.');
      }
      if (!data.segments || data.segments.length === 0) {
        onNotify('No se detectó voz clara en este clip.', 'info');
        return;
      }
      const speed = clip.speed || 1;
      const mapped = data.segments.map((s) => ({
        start: s.start / speed,
        end: s.end / speed,
        text: s.text,
      }));
      onAddSubtitleSegments(mapped, clip.start);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al generar subtítulos.', 'err');
    } finally {
      setTranscribingClipId(null);
    }
  };

  const ensureClipEQ = (clip: TimelineClip, el: HTMLMediaElement) => {
    const existing = eqChainRef.current.get(clip.id);
    if (existing) {
      existing.low.gain.value = clip.eq?.low ?? 0;
      existing.mid.gain.value = clip.eq?.mid ?? 0;
      existing.high.gain.value = clip.eq?.high ?? 0;
      if (eqCtxRef.current?.state === 'suspended') {
        eqCtxRef.current.resume().catch(() => {});
      }
      return;
    }
    if (!hasActiveEQ(clip)) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!eqCtxRef.current) eqCtxRef.current = new AudioCtx();
      const ctx = eqCtxRef.current;
      const source = ctx.createMediaElementSource(el);
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 120;
      low.gain.value = clip.eq?.low ?? 0;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1000;
      mid.Q.value = 1;
      mid.gain.value = clip.eq?.mid ?? 0;

      const high = ctx.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6000;
      high.gain.value = clip.eq?.high ?? 0;

      source.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(ctx.destination);
      eqChainRef.current.set(clip.id, { low, mid, high });
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      // ignore if element already routed
    }
  };

  // Track exact player stage dimensions so containerType: 'size' never collapses aspect ratio
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const cs = window.getComputedStyle(el);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const w = Math.max(0, el.clientWidth - padX);
      const h = Math.max(0, el.clientHeight - padY);
      if (w > 0 && h > 0) {
        setStageSize({ w, h });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [previewCollapsed]);

  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);
  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );
  const selectedAsset = selectedClip?.assetId ? assetMap.get(selectedClip.assetId) : undefined;

  const totalDuration = useMemo(() => {
    const maxEnd = clips.length > 0 ? Math.max(...clips.map((c) => c.start + c.duration)) : 0;
    return Math.max(10, maxEnd);
  }, [clips]);

  const timelineWidthSec = Math.max(30, Math.ceil(totalDuration + 10));
  const timelineWidthPx = Math.max(820, timelineWidthSec * pxPerSec);
  const trackRowHeight = Math.max(30, Math.min(56, Math.floor((timelineHeight - 90) / TRACK_META.length)));
  const audioRowHeight = Math.max(60, Math.min(96, trackRowHeight + 24));

  // Persist flexible editor layout prefs
  useEffect(() => {
    try {
      const payload: EditorLayoutPrefs = {
        panelOrder,
        timelinePosition,
        libCollapsed,
        previewCollapsed,
        inspectorOpen,
        timelineCollapsed,
        libraryWidth,
        inspectorWidth,
        timelineHeight,
      };
      localStorage.setItem(EDITOR_LAYOUT_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [
    panelOrder,
    timelinePosition,
    libCollapsed,
    previewCollapsed,
    inspectorOpen,
    timelineCollapsed,
    libraryWidth,
    inspectorWidth,
    timelineHeight,
  ]);

  const isPanelVisible = (id: UpperPanelId) => {
    if (id === 'library') return !libCollapsed;
    if (id === 'preview') return !previewCollapsed;
    return inspectorOpen;
  };

  const visibleUpperPanels = useMemo(
    () => panelOrder.filter(isPanelVisible),
    [panelOrder, libCollapsed, previewCollapsed, inspectorOpen]
  );

  const getPanelOrderStyle = (id: UpperPanelId): number => {
    const idx = visibleUpperPanels.indexOf(id);
    return idx === -1 ? 0 : idx * 2;
  };

  const movePanelBy = (id: UpperPanelId, delta: -1 | 1) => {
    setPanelOrder((prev) => {
      const idx = prev.indexOf(id);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const reorderPanels = (sourceId: UpperPanelId, targetId: UpperPanelId) => {
    if (sourceId === targetId) return;
    setPanelOrder((prev) => {
      const srcIdx = prev.indexOf(sourceId);
      const tgtIdx = prev.indexOf(targetId);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const next = [...prev];
      [next[srcIdx], next[tgtIdx]] = [next[tgtIdx], next[srcIdx]];
      return next;
    });
  };

  const handleResetLayout = () => {
    setPanelOrder(DEFAULT_PANEL_ORDER);
    setTimelinePosition('bottom');
    setLibCollapsed(false);
    setPreviewCollapsed(false);
    setInspectorOpen(true);
    setTimelineCollapsed(false);
    setLibraryWidth(304);
    setInspectorWidth(288);
    setTimelineHeight(256);
    setPreviewZoom('fit');
  };

  const startResizeBetweenPanels = (
    e: React.PointerEvent,
    leftPanel: UpperPanelId,
    rightPanel: UpperPanelId
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startLibW = libraryWidth;
    const startInspW = inspectorWidth;
    const key = `${leftPanel}-${rightPanel}`;
    setActiveResize(key);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (leftPanel === 'library' && rightPanel === 'preview') {
        setLibraryWidth(Math.max(220, Math.min(520, startLibW + dx)));
      } else if (leftPanel === 'preview' && rightPanel === 'library') {
        setLibraryWidth(Math.max(220, Math.min(520, startLibW - dx)));
      } else if (leftPanel === 'inspector' && rightPanel === 'preview') {
        setInspectorWidth(Math.max(240, Math.min(500, startInspW + dx)));
      } else if (leftPanel === 'preview' && rightPanel === 'inspector') {
        setInspectorWidth(Math.max(240, Math.min(500, startInspW - dx)));
      } else if (leftPanel === 'library' && rightPanel === 'inspector') {
        setLibraryWidth(Math.max(220, Math.min(520, startLibW + dx)));
        setInspectorWidth(Math.max(240, Math.min(500, startInspW - dx)));
      } else if (leftPanel === 'inspector' && rightPanel === 'library') {
        setInspectorWidth(Math.max(240, Math.min(500, startInspW + dx)));
        setLibraryWidth(Math.max(220, Math.min(520, startLibW - dx)));
      }
    };
    const onUp = () => {
      setActiveResize(null);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const resetDividerSizes = (leftPanel: UpperPanelId, rightPanel: UpperPanelId) => {
    if (leftPanel === 'library' || rightPanel === 'library') setLibraryWidth(304);
    if (leftPanel === 'inspector' || rightPanel === 'inspector') setInspectorWidth(288);
  };

  const startResizeTimeline = (e: React.PointerEvent) => {
    e.preventDefault();
    if (timelineCollapsed) setTimelineCollapsed(false);
    const startY = e.clientY;
    const startH = timelineCollapsed ? 180 : timelineHeight;
    setActiveResize('timeline');
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const delta = timelinePosition === 'bottom' ? startY - ev.clientY : ev.clientY - startY;
      const next = Math.max(160, Math.min(540, startH + delta));
      setTimelineHeight(next);
    };
    const onUp = () => {
      setActiveResize(null);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handlePanelDragStart = (e: React.DragEvent, id: UpperPanelId) => {
    setDraggingPanel(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-dlms-panel', id);
  };

  const handlePanelDragOver = (e: React.DragEvent, targetId: UpperPanelId) => {
    if (!draggingPanel || draggingPanel === targetId) return;
    if (!e.dataTransfer.types.includes('application/x-dlms-panel')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverPanel !== targetId) setDragOverPanel(targetId);
  };

  const handlePanelDrop = (e: React.DragEvent, targetId: UpperPanelId) => {
    const src = e.dataTransfer.getData('application/x-dlms-panel') as UpperPanelId;
    if (src && ['library', 'preview', 'inspector'].includes(src)) {
      e.preventDefault();
      reorderPanels(src, targetId);
    }
    setDraggingPanel(null);
    setDragOverPanel(null);
  };

  const handleFitTimelineZoom = () => {
    const el = timelineScrollRef.current;
    const availW = el ? el.clientWidth - 36 : 800;
    const span = Math.max(5, totalDuration);
    const ideal = Math.max(14, Math.min(160, Math.floor(availW / span)));
    setPxPerSec(ideal);
  };

  const findPreviousClipEnd = (clip: TimelineClip): number | null => {
    const earlier = clips
      .filter((c) => c.track === clip.track && c.id !== clip.id && c.start < clip.start)
      .sort((a, b) => b.start + b.duration - (a.start + a.duration));
    if (earlier.length === 0) return 0;
    return Number((earlier[0].start + earlier[0].duration).toFixed(3));
  };

  // Sync live <video> and <audio> elements to timeline playTime and real trim inPoint
  useEffect(() => {
    const activeVideoIds = new Set<string>();
    const activeAudioIds = new Set<string>();

    clips.forEach((clip) => {
      const isActive = playTime >= clip.start && playTime < clip.start + clip.duration;
      const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
      if (!asset || asset.missingFile) return;

      if (clip.track === 'video' && !trackStates.video.hidden) {
        activeVideoIds.add(clip.id);
        const el = videoElsRef.current.get(clip.id);
        if (!el) return;
        const speed = clip.speed || 1;
        const localTime = Math.max(0, playTime - clip.start);
        const fadeMul = evaluateAudioFadeGain(clip, localTime);
        const target = Math.max(0, clip.inPoint + localTime * speed);
        const maxT = asset.duration || clip.sourceDuration || target + 1;
        const clamped = Math.min(maxT, target);
        el.playbackRate = speed;
        el.volume = Math.max(0, Math.min(1, masterVolume * (clip.volume ?? 1) * fadeMul));
        el.muted =
          masterMuted ||
          trackStates.video.muted ||
          clip.muted ||
          !asset.hasAudio ||
          !isActive;
        if (isActive && asset.hasAudio) ensureClipEQ(clip, el);

        if (isActive) {
          if (Math.abs(el.currentTime - clamped) > (isPlaying ? 0.3 : 0.04)) {
            try {
              el.currentTime = clamped;
            } catch {
              // ignore seek before ready
            }
          }
          if (isPlaying && el.paused) {
            el.play().catch(() => {});
          } else if (!isPlaying && !el.paused) {
            el.pause();
          }
        } else if (!el.paused) {
          el.pause();
        }
      }

      if (clip.track === 'audio') {
        activeAudioIds.add(clip.id);
        const el = audioElsRef.current.get(clip.id);
        if (!el) return;
        const speed = clip.speed || 1;
        const localTime = Math.max(0, playTime - clip.start);
        const fadeMul = evaluateAudioFadeGain(clip, localTime);
        const target = Math.max(0, clip.inPoint + localTime * speed);
        const clamped = Math.min(asset.duration || target + 1, target);
        el.playbackRate = speed;
        el.volume = Math.max(0, Math.min(1, masterVolume * (clip.volume ?? 1) * fadeMul));
        el.muted = masterMuted || trackStates.audio.muted || clip.muted || !isActive;
        if (isActive) ensureClipEQ(clip, el);

        if (isActive) {
          if (Math.abs(el.currentTime - clamped) > (isPlaying ? 0.3 : 0.04)) {
            try {
              el.currentTime = clamped;
            } catch {
              // ignore
            }
          }
          if (isPlaying && el.paused) {
            el.play().catch(() => {});
          } else if (!isPlaying && !el.paused) {
            el.pause();
          }
        } else if (!el.paused) {
          el.pause();
        }
      }
    });

    videoElsRef.current.forEach((el, id) => {
      if (!activeVideoIds.has(id) && !el.paused) el.pause();
    });
    audioElsRef.current.forEach((el, id) => {
      if (!activeAudioIds.has(id) && !el.paused) el.pause();
    });
  }, [playTime, isPlaying, clips, assetMap, trackStates, masterVolume, masterMuted]);

  // Global mouse listeners for clip move / left-trim / right-trim
  useEffect(() => {
    if (!dragInfo) return;

    const getSnapTargets = (excludeId: string) => {
      const targets = [0, playTime];
      clips.forEach((c) => {
        if (c.id === excludeId) return;
        targets.push(c.start, c.start + c.duration);
      });
      return targets;
    };

    const snapValue = (val: number, excludeId: string) => {
      if (!snapEnabled) return val;
      const thresholdSec = 8 / pxPerSec;
      for (const target of getSnapTargets(excludeId)) {
        if (Math.abs(val - target) <= thresholdSec) return target;
      }
      return val;
    };

    const onMove = (e: PointerEvent) => {
      const deltaSec = (e.clientX - dragInfo.startClientX) / pxPerSec;
      const minDur = 0.2;
      const isMedia = dragInfo.track === 'video' || dragInfo.track === 'audio';
      const maxSource = isMedia ? dragInfo.sourceDuration : undefined;

      if (dragInfo.mode === 'move') {
        const rawStart = Math.max(0, dragInfo.origStart + deltaSec);
        const snapped = snapValue(rawStart, dragInfo.clipId);
        onUpdateClip(dragInfo.clipId, { start: Number(snapped.toFixed(3)) }, false);
        setDragTooltip(`Inicio ${formatTimecode(snapped)}`);
      } else if (dragInfo.mode === 'trim-left') {
        let dt = deltaSec;
        const maxDt = dragInfo.origDuration - minDur;
        const minDtByStart = -dragInfo.origStart;
        const minDtByInPoint = isMedia ? -dragInfo.origInPoint / dragInfo.speed : -Infinity;
        dt = Math.min(maxDt, Math.max(minDtByStart, minDtByInPoint, dt));

        const newStart = snapValue(dragInfo.origStart + dt, dragInfo.clipId);
        const appliedDt = newStart - dragInfo.origStart;
        const finalDuration = Math.max(minDur, dragInfo.origDuration - appliedDt);
        const finalInPoint = isMedia
          ? Math.max(0, dragInfo.origInPoint + appliedDt * dragInfo.speed)
          : 0;

        onUpdateClip(
          dragInfo.clipId,
          {
            start: Number(Math.max(0, newStart).toFixed(3)),
            duration: Number(finalDuration.toFixed(3)),
            inPoint: Number(finalInPoint.toFixed(3)),
          },
          false
        );
        setDragTooltip(`IN ${formatTimecode(finalInPoint)} · DUR ${formatTimecode(finalDuration)}`);
      } else if (dragInfo.mode === 'trim-right') {
        let newDur = Math.max(minDur, dragInfo.origDuration + deltaSec);
        if (maxSource && maxSource > 0) {
          const maxTimelineDur = Math.max(minDur, (maxSource - dragInfo.origInPoint) / dragInfo.speed);
          newDur = Math.min(newDur, maxTimelineDur);
        }
        const snappedEnd = snapValue(dragInfo.origStart + newDur, dragInfo.clipId);
        if (snappedEnd - dragInfo.origStart >= minDur) {
          newDur = snappedEnd - dragInfo.origStart;
          if (maxSource && maxSource > 0) {
            const maxTimelineDur = Math.max(minDur, (maxSource - dragInfo.origInPoint) / dragInfo.speed);
            newDur = Math.min(newDur, maxTimelineDur);
          }
        }
        onUpdateClip(dragInfo.clipId, { duration: Number(newDur.toFixed(3)) }, false);
        setDragTooltip(`DUR ${formatTimecode(newDur)}`);
      }
    };

    const onUp = () => {
      setDragInfo(null);
      setDragTooltip(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragInfo, pxPerSec, snapEnabled, playTime, clips, onUpdateClip]);

  // Direct drag positioning for text overlays on the preview monitor (touch + mouse, 1:1 synced with WebM export)
  useEffect(() => {
    if (!textDrag) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - textDrag.startClientX;
      const dy = e.clientY - textDrag.startClientY;
      // Preview X uses offsetX * 0.5%, so 100% offsetX = 50% monitor width
      const rawOffsetX = textDrag.origOffsetX + (dx / Math.max(1, textDrag.rectW)) * 200;
      const startEffectiveY = textDrag.origTextY + textDrag.origOffsetY * 0.5;
      const rawTextY = startEffectiveY + (dy / Math.max(1, textDrag.rectH)) * 100;

      const clampedX = Math.max(-90, Math.min(90, rawOffsetX));
      const clampedY = Math.max(8, Math.min(92, rawTextY));

      const snapX = Math.abs(clampedX) < 4;
      const snapY = Math.abs(clampedY - 50) < 2.5;
      const finalX = snapX ? 0 : Number(clampedX.toFixed(1));
      const finalY = snapY ? 50 : Number(clampedY.toFixed(1));

      setTextDrag((prev) => (prev ? { ...prev, snappedX: snapX, snappedY: snapY } : null));
      onUpdateClip(
        textDrag.clipId,
        { offsetX: finalX, textY: finalY, offsetY: 0 },
        false
      );
      setDragTooltip(`Posición X ${finalX}% · Y ${finalY}%`);
    };
    const onUp = () => {
      setTextDrag(null);
      setDragTooltip(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [textDrag, onUpdateClip]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => {
        if (libraryTab === 'video' && a.type !== 'video') return false;
        if (libraryTab === 'image' && a.type !== 'image') return false;
        if (libraryTab === 'audio' && a.type !== 'audio') return false;
        if (onlyFavs && !a.fav) return false;
        if (q && !a.displayName.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name-asc') return a.displayName.localeCompare(b.displayName);
        if (sortBy === 'name-desc') return b.displayName.localeCompare(a.displayName);
        if (sortBy === 'duration') return b.duration - a.duration;
        return a.type.localeCompare(b.type);
      });
  }, [assets, libraryTab, search, onlyFavs, sortBy]);

  const targetRatio = aspectRatio === '9:16' ? 9 / 16 : aspectRatio === '1:1' ? 1 : 16 / 9;
  const fittedFrame = useMemo(() => {
    if (stageSize.w <= 0 || stageSize.h <= 0) return null;
    let w = stageSize.w;
    let h = w / targetRatio;
    if (h > stageSize.h) {
      h = stageSize.h;
      w = h * targetRatio;
    }
    return { w: Math.max(1, Math.floor(w)), h: Math.max(1, Math.floor(h)) };
  }, [stageSize.w, stageSize.h, targetRatio]);

  const monitorAspectStyle: React.CSSProperties = {
    aspectRatio:
      aspectRatio === '9:16' ? '9 / 16' : aspectRatio === '1:1' ? '1 / 1' : '16 / 9',
    ...(fittedFrame
      ? {
          width: `${fittedFrame.w}px`,
          height: `${fittedFrame.h}px`,
        }
      : {
          maxWidth: '100%',
          maxHeight: '100%',
          width: aspectRatio === '16:9' ? '100%' : 'auto',
          height: aspectRatio === '16:9' ? 'auto' : '100%',
        }),
    ...(previewZoom !== 'fit'
      ? {
          transform: `scale(${previewZoom})`,
          transformOrigin: 'center center',
        }
      : {}),
  };

  const handleRulerPointer = (clientX: number, targetEl: HTMLElement) => {
    const rect = targetEl.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    onChangePlayTime(Math.max(0, Math.min(timelineWidthSec, x / pxPerSec)));
  };

  const handleTrackDrop = (e: React.DragEvent, trackEl: HTMLElement, trackId: TrackType) => {
    e.preventDefault();
    if (trackStates[trackId].locked) {
      onNotify('Esta pista está bloqueada. Desbloquéala para soltar clips.', 'info');
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
      return;
    }
    const raw = e.dataTransfer.getData('application/x-dlms-item');
    if (!raw) return;
    const rect = trackEl.getBoundingClientRect();
    const dropSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
    try {
      const payload = JSON.parse(raw) as { kind: 'asset' | 'shader' | 'text'; id: string };
      if (payload.kind === 'asset') {
        const asset = assets.find((a) => a.id === payload.id);
        if (asset) onAddAssetClip(asset, Number(dropSec.toFixed(2)));
      } else if (payload.kind === 'shader') {
        const preset = SHADER_PRESETS.find((s) => s.id === payload.id);
        if (preset) onAddShaderClip(preset, Number(dropSec.toFixed(2)));
      } else if (payload.kind === 'text') {
        const preset = TEXT_PRESETS.find((t) => t.id === payload.id);
        if (preset) onAddTextPresetClip(preset, Number(dropSec.toFixed(2)));
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const rulerTicks = useMemo(() => {
    const step = pxPerSec < 28 ? 5 : pxPerSec < 60 ? 2 : 1;
    const ticks: number[] = [];
    for (let s = 0; s <= timelineWidthSec; s += step) {
      ticks.push(s);
    }
    return ticks;
  }, [timelineWidthSec, pxPerSec]);

  const isLibraryFlexFill = previewCollapsed && !inspectorOpen;
  const isInspectorFlexFill = previewCollapsed && inspectorOpen;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0a0d12]">
      {/* Editor top bar (3-zone studio structure) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#1c2330] bg-[#0d1016] px-2.5 md:px-4">
        {/* Left: library toggle + project title + active resolution readout */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setLibCollapsed((v) => !v)}
            title={libCollapsed ? 'Mostrar biblioteca' : 'Ocultar biblioteca'}
            aria-label={libCollapsed ? 'Mostrar biblioteca' : 'Ocultar biblioteca'}
            className={`rounded-lg border p-1.5 transition-colors ${
              !libCollapsed
                ? 'border-[#2dd4bf]/40 bg-[#132128] text-[#2dd4bf]'
                : 'border-transparent text-[#8b96a9] hover:bg-[#19202e] hover:text-white'
            }`}
          >
            {libCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={projectName}
            onChange={(e) => onChangeProjectName(e.target.value)}
            aria-label="Nombre del proyecto"
            className="w-28 sm:w-44 md:w-52 truncate rounded-md border border-transparent bg-transparent px-2 py-1 font-display text-sm font-semibold text-[#edf1f7] hover:border-[#253044] focus:border-[#2dd4bf] focus:bg-[#090b0f] focus:outline-none"
          />
          <span className="hidden lg:inline-flex items-center rounded-md border border-[#222b3b] bg-[#12161f] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[#8b96a9]">
            {ASPECT_DIMENSIONS[aspectRatio].width}×{ASPECT_DIMENSIONS[aspectRatio].height}
          </span>
        </div>

        {/* Center: segmented format switcher */}
        <div className="hidden sm:flex items-center gap-0.5 rounded-lg border border-[#232a38] bg-[#090b0f] p-0.5">
          <button
            type="button"
            onClick={() => {
              if (previewCollapsed) setPreviewCollapsed(false);
              if (aspectRatio !== '16:9') onChangeAspectRatio('16:9');
            }}
            title="Horizontal 1920×1080 (16:9)"
            aria-label="Cambiar tamaño a 1920×1080 (16:9)"
            aria-pressed={!previewCollapsed && aspectRatio === '16:9'}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              !previewCollapsed && aspectRatio === '16:9'
                ? 'bg-[#171c27] text-[#38bdf8] shadow-sm'
                : 'text-[#6d7b92] hover:bg-[#12161f] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (previewCollapsed) setPreviewCollapsed(false);
              if (aspectRatio !== '9:16') onChangeAspectRatio('9:16');
            }}
            title="Vertical 1080×1920 (9:16 · TikTok / Reels)"
            aria-label="Cambiar tamaño a 1080×1920 (9:16)"
            aria-pressed={!previewCollapsed && aspectRatio === '9:16'}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              !previewCollapsed && aspectRatio === '9:16'
                ? 'bg-[#171c27] text-[#2dd4bf] shadow-sm'
                : 'text-[#6d7b92] hover:bg-[#12161f] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (previewCollapsed) setPreviewCollapsed(false);
              if (aspectRatio !== '1:1') onChangeAspectRatio('1:1');
            }}
            title="Cuadrado 1080×1080 (1:1)"
            aria-label="Cambiar tamaño a 1080×1080 (1:1)"
            aria-pressed={!previewCollapsed && aspectRatio === '1:1'}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              !previewCollapsed && aspectRatio === '1:1'
                ? 'bg-[#171c27] text-[#2dd4bf] shadow-sm'
                : 'text-[#6d7b92] hover:bg-[#12161f] hover:text-white'
            }`}
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right: layout controls + Save + Inspector + Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-0.5 rounded-lg border border-[#1f2838] bg-[#090b0f] p-0.5 mr-0.5">
            <button
              type="button"
              onClick={() => setTimelineCollapsed((v) => !v)}
              title={timelineCollapsed ? 'Expandir línea de tiempo' : 'Contraer línea de tiempo'}
              aria-label={timelineCollapsed ? 'Expandir línea de tiempo' : 'Contraer línea de tiempo'}
              className={`rounded-md p-1.5 transition-colors ${
                !timelineCollapsed
                  ? 'bg-[#171c27] text-[#2dd4bf]'
                  : 'text-[#6d7b92] hover:bg-[#12161f] hover:text-white'
              }`}
            >
              {timelinePosition === 'top' ? (
                timelineCollapsed ? (
                  <PanelTopOpen className="h-3.5 w-3.5" />
                ) : (
                  <PanelTopClose className="h-3.5 w-3.5" />
                )
              ) : timelineCollapsed ? (
                <PanelBottomOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelBottomClose className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTimelinePosition((p) => (p === 'bottom' ? 'top' : 'bottom'))}
              title={
                timelinePosition === 'bottom'
                  ? 'Mover línea de tiempo arriba'
                  : 'Mover línea de tiempo abajo'
              }
              aria-label="Mover línea de tiempo arriba o abajo"
              className="rounded-md p-1.5 text-[#8b96a9] hover:bg-[#161e2b] hover:text-[#38bdf8] transition-colors"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetLayout}
              title="Restablecer diseño de paneles"
              aria-label="Restablecer diseño de paneles"
              className="rounded-md p-1.5 text-[#8b96a9] hover:bg-[#161e2b] hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onSaveProject}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#253044] bg-[#121722] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-[#2dd4bf]/50 hover:text-white transition-colors"
          >
            Guardar
          </button>
          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            title="Propiedades"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorOpen
                ? 'border-[#2dd4bf]/45 bg-[#15222b] text-[#2dd4bf]'
                : 'border-[#253044] bg-[#121722] text-[#95a0b3] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Propiedades</span>
          </button>
          <button
            type="button"
            onClick={onStartExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3.5 py-1.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              Exportar {exportFormat === 'mp4-auto' ? 'MP4 / WebM' : 'WebM'}
            </span>
            <span className="sm:hidden">Exportar</span>
          </button>
        </div>
      </header>

      {/* Main flexible vertical dock (Upper Workspace <-> Horizontal Divider <-> Timeline) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Upper workspace: Movable, Resizable & Collapsible Library + Preview + Inspector */}
      <div
        style={{ order: timelinePosition === 'top' ? 2 : 0 }}
        className="relative flex min-h-0 flex-1 overflow-hidden bg-[#080a0f]"
      >
        {/* All upper panels collapsed recovery bar */}
        {visibleUpperPanels.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-xs text-[#8b96a9]">Todos los paneles superiores están ocultos.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setLibCollapsed(false)}
                className="rounded-lg border border-[#253044] bg-[#121722] px-3 py-1.5 text-xs text-[#e2e8f0] hover:border-[#2dd4bf]/60"
              >
                Mostrar Biblioteca
              </button>
              <button
                type="button"
                onClick={() => setPreviewCollapsed(false)}
                className="rounded-lg border border-[#253044] bg-[#121722] px-3 py-1.5 text-xs text-[#38bdf8] hover:border-[#38bdf8]/60"
              >
                Mostrar Vista previa
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen(true)}
                className="rounded-lg border border-[#253044] bg-[#121722] px-3 py-1.5 text-xs text-[#e2e8f0] hover:border-[#2dd4bf]/60"
              >
                Mostrar Propiedades
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Flexbox Dividers strictly between visible adjacent upper panels */}
        {visibleUpperPanels.slice(0, -1).map((leftId, idx) => {
          const rightId = visibleUpperPanels[idx + 1];
          const key = `${leftId}-${rightId}`;
          const isActive = activeResize === key;
          return (
            <div
              key={`div-${key}`}
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar paneles"
              style={{ order: idx * 2 + 1 }}
              onPointerDown={(e) => startResizeBetweenPanels(e, leftId, rightId)}
              onDoubleClick={() => resetDividerSizes(leftId, rightId)}
              title="Arrastra para redimensionar · Doble clic para restablecer"
              className={`group hidden md:flex w-1.5 shrink-0 items-center justify-center bg-[#090c11] border-x border-[#161e2b] select-none touch-none transition-colors cursor-col-resize z-20 ${
                isActive ? 'bg-[#2dd4bf]/25 border-[#2dd4bf]/40' : 'hover:bg-[#2dd4bf]/15'
              }`}
            >
              <div
                className={`w-[3px] rounded-full transition-all duration-150 ${
                  isActive
                    ? 'h-16 bg-[#2dd4bf]'
                    : 'h-9 bg-[#273247] group-hover:h-14 group-hover:bg-[#2dd4bf]'
                }`}
              />
            </div>
          );
        })}

        {/* Media Library Panel (Resizable, Collapsible & Movable) */}
        {!libCollapsed && (
          <aside
            style={{
              order: getPanelOrderStyle('library'),
              width: isLibraryFlexFill ? undefined : `${libraryWidth}px`,
            }}
            onDragOver={(e) => handlePanelDragOver(e, 'library')}
            onDragLeave={() => dragOverPanel === 'library' && setDragOverPanel(null)}
            onDrop={(e) => handlePanelDrop(e, 'library')}
            className={`fixed left-0 top-12 bottom-0 z-40 md:relative md:top-auto md:bottom-auto md:left-auto md:z-auto flex shrink-0 flex-col bg-[#0d1017] shadow-2xl md:shadow-none max-w-[90vw] ${
              isLibraryFlexFill ? 'flex-1 min-w-[220px] max-w-none' : ''
            } ${activeResize ? '' : 'transition-[width] duration-200 ease-out'} ${
              dragOverPanel === 'library' ? 'ring-2 ring-inset ring-[#2dd4bf]/75' : ''
            } ${draggingPanel === 'library' ? 'opacity-65' : ''}`}
          >
            {/* Panel header bar (drag handle + move + collapse) */}
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#18202e] bg-[#0b0e15] px-2 select-none">
              <div
                draggable
                onDragStart={(e) => handlePanelDragStart(e, 'library')}
                onDragEnd={() => {
                  setDraggingPanel(null);
                  setDragOverPanel(null);
                }}
                title="Arrastra para mover este panel de posición"
                className="flex items-center gap-1 min-w-0 cursor-grab active:cursor-grabbing text-[#7f8ba0] hover:text-[#edf1f7] transition-colors"
              >
                <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#56637a]" />
                <span className="truncate text-[10px] font-semibold uppercase tracking-[0.12em]">
                  Biblioteca
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={panelOrder.indexOf('library') === 0}
                  onClick={() => movePanelBy('library', -1)}
                  title="Mover panel a la izquierda"
                  aria-label="Mover biblioteca a la izquierda"
                  className="hidden md:inline-flex rounded p-0.5 text-[#6c788e] hover:bg-[#192130] hover:text-[#38bdf8] disabled:opacity-25 transition-colors"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={panelOrder.indexOf('library') === panelOrder.length - 1}
                  onClick={() => movePanelBy('library', 1)}
                  title="Mover panel a la derecha"
                  aria-label="Mover biblioteca a la derecha"
                  className="hidden md:inline-flex rounded p-0.5 text-[#6c788e] hover:bg-[#192130] hover:text-[#38bdf8] disabled:opacity-25 transition-colors"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setLibCollapsed(true)}
                  title="Ocultar biblioteca"
                  aria-label="Cerrar biblioteca"
                  className="rounded p-0.5 text-[#7f8ba0] hover:bg-[#192130] hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {/* Tabs */}
            <div className="flex gap-0.5 overflow-x-auto border-b border-[#1b2230] px-2 pt-2 pb-1">
              {LIBRARY_TABS.map((t) => {
                const Icon = t.icon;
                const active = libraryTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeLibraryTab(t.id)}
                    title={t.label}
                    className={`flex shrink-0 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium transition-colors ${
                      active
                        ? 'bg-[#172130] text-[#2dd4bf]'
                        : 'text-[#7f8ba0] hover:bg-[#141a24] hover:text-[#e2e8f0]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Media tabs toolbar */}
            {['all', 'video', 'image', 'audio'].includes(libraryTab) && (
              <div className="space-y-2 border-b border-[#1a212e] p-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16202e] border border-[#283549] py-1.5 text-xs font-medium text-[#edf1f7] hover:border-[#2dd4bf]/60 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#2dd4bf]" />
                    Importar
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    title="Importar carpeta"
                    aria-label="Importar carpeta"
                    className="rounded-lg border border-[#253044] bg-[#121722] p-1.5 text-[#95a0b3] hover:text-white transition-colors"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    title="Importar desde Google Drive"
                    aria-label="Importar desde Google Drive"
                    className="rounded-lg border border-[#253044] bg-[#121722] p-1.5 text-[#38bdf8] hover:border-[#38bdf8]/50 transition-colors"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#657187]" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar medio…"
                      className="w-full rounded-lg border border-[#222b3b] bg-[#0a0d12] py-1.5 pl-7 pr-2 text-xs text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyFavs((v) => !v)}
                    title="Solo favoritos"
                    aria-label="Filtrar favoritos"
                    className={`rounded-lg border p-1.5 transition-colors ${
                      onlyFavs
                        ? 'border-amber-400/50 bg-amber-400/12 text-amber-300'
                        : 'border-[#222b3b] bg-[#0a0d12] text-[#7f8ba0] hover:text-white'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                </div>

                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'name-asc' | 'name-desc' | 'duration' | 'type')
                  }
                  aria-label="Ordenar recursos"
                  className="w-full rounded-lg border border-[#222b3b] bg-[#0a0d12] px-2.5 py-1 text-[11px] text-[#cbd5e1] focus:border-[#2dd4bf] focus:outline-none"
                >
                  <option value="name-asc">Ordenar: Nombre A–Z</option>
                  <option value="name-desc">Ordenar: Nombre Z–A</option>
                  <option value="duration">Ordenar: Duración</option>
                  <option value="type">Ordenar: Tipo</option>
                </select>
              </div>
            )}

            {/* Library content */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {['all', 'video', 'image', 'audio'].includes(libraryTab) && (
                <>
                  {filteredAssets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#242e40] px-4 py-8 text-center">
                      <p className="text-xs text-[#8b96a9]">
                        {assets.length === 0
                          ? 'Importa vídeos, imágenes o audio real desde tu equipo o Google Drive.'
                          : 'Ningún recurso coincide con el filtro actual.'}
                      </p>
                    </div>
                  ) : (
                    filteredAssets.map((asset) => (
                      <div
                        key={asset.id}
                        draggable={!asset.missingFile}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/x-dlms-item',
                            JSON.stringify({ kind: 'asset', id: asset.id })
                          );
                        }}
                        className="group flex items-center gap-2.5 rounded-xl border border-[#1f2634] bg-[#11151f] p-2 hover:border-[#2dd4bf]/45 transition-colors cursor-grab active:cursor-grabbing"
                      >
                        <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-[#090c11]">
                          {asset.thumbnail ? (
                            <img
                              src={asset.thumbnail}
                              alt={asset.displayName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#56637a]">
                              {asset.type === 'audio' ? (
                                <Music className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Film className="h-4 w-4" />
                              )}
                            </div>
                          )}
                          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 font-mono-tabular text-[9px] text-[#edf1f7]">
                            {formatTimecode(asset.duration, false)}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#edf1f7]">
                            {asset.displayName}
                          </p>
                          <p className="text-[10px] text-[#7f8ba0]">
                            {asset.type.toUpperCase()}
                            {asset.hasAudio ? ' · Audio' : ''}
                            {asset.size > 0 ? ` · ${formatBytes(asset.size)}` : ''}
                          </p>
                          {asset.missingFile && (
                            <button
                              type="button"
                              onClick={() => {
                                relinkTargetIdRef.current = asset.id;
                                relinkInputRef.current?.click();
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-amber-300 hover:underline"
                            >
                              <Link2 className="h-3 w-3" />
                              Re-vincular archivo
                            </button>
                          )}
                        </div>

                        <div className="flex flex-col items-center gap-1">
                          {!asset.missingFile && (
                            <button
                              type="button"
                              onClick={() => onAddAssetClip(asset)}
                              title="Añadir a la línea de tiempo"
                              aria-label="Añadir a la línea de tiempo"
                              className="rounded-md bg-[#1a2434] p-1 text-[#2dd4bf] hover:bg-[#2dd4bf] hover:text-[#051412] transition-colors"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onToggleFavAsset(asset.id)}
                              aria-label="Favorito"
                              className={`p-0.5 ${
                                asset.fav ? 'text-amber-400' : 'text-[#5c697f] hover:text-amber-300'
                              }`}
                            >
                              <Star className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAsset(asset.id)}
                              aria-label="Quitar recurso"
                              className="p-0.5 text-[#5c697f] hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {libraryTab === 'text' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onAddQuickTextClip}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2dd4bf] py-2 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir título personalizado
                  </button>
                  {TEXT_PRESETS.map((preset) => (
                    <div
                      key={preset.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-dlms-item',
                          JSON.stringify({ kind: 'text', id: preset.id })
                        );
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#202736] bg-[#11151f] p-3 hover:border-[#a78bfa]/50 cursor-grab transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#edf1f7]">{preset.name}</p>
                        <p
                          className="mt-0.5 truncate text-[11px]"
                          style={{ color: preset.color }}
                        >
                          {preset.previewText}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddTextPresetClip(preset)}
                        className="shrink-0 rounded-md bg-[#1d2433] p-1.5 text-[#a78bfa] hover:bg-[#a78bfa] hover:text-[#0b0d12]"
                        aria-label={`Añadir ${preset.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {libraryTab === 'elements' && (
                <div className="grid grid-cols-1 gap-2.5">
                  {SHADER_PRESETS.map((shader) => (
                    <div
                      key={shader.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-dlms-item',
                          JSON.stringify({ kind: 'shader', id: shader.id })
                        );
                      }}
                      className="overflow-hidden rounded-xl border border-[#202736] bg-[#11151f] hover:border-[#38bdf8]/60 cursor-grab transition-colors"
                    >
                      <div className="relative h-24 w-full bg-black overflow-hidden">
                        <ShaderCanvas
                          shaderId={shader.id}
                          timeSeconds={1.5}
                          autoPlay
                          blendMode="source-over"
                          className="h-full w-full block"
                        />
                        <button
                          type="button"
                          onClick={() => onAddShaderClip(shader)}
                          className="absolute top-2 right-2 rounded-lg bg-black/75 p-1.5 text-[#2dd4bf] hover:bg-[#2dd4bf] hover:text-[#051412] transition-colors"
                          title="Añadir efecto a la línea de tiempo"
                          aria-label={`Añadir efecto ${shader.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-semibold text-[#edf1f7]">{shader.name}</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-[#7f8ba0]">
                          {shader.category} · {shader.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {libraryTab === 'templates' && (() => {
                const filteredTemplates = PROJECT_TEMPLATES.filter((tpl) => {
                  if (templateFilter === 'all') return true;
                  if (templateFilter === '9:16') return tpl.aspectRatio === '9:16';
                  return tpl.category === templateFilter;
                });
                const filterOptions: Array<{ id: 'all' | 'cinematica' | 'texto-moderno' | '9:16'; label: string }> = [
                  { id: 'all', label: 'Todas' },
                  { id: 'cinematica', label: 'Cinemática' },
                  { id: 'texto-moderno', label: 'Texto moderno' },
                  { id: '9:16', label: '1080×1920' },
                ];
                return (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {filterOptions.map((opt) => {
                          const active = templateFilter === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setTemplateFilter(opt.id)}
                              className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                                active
                                  ? 'border-[#2dd4bf]/70 bg-[#172830] text-[#2dd4bf]'
                                  : 'border-[#232c3d] bg-[#111622] text-[#8b96a9] hover:border-[#33415a] hover:text-[#edf1f7]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-[#6d7a90]">
                        {filteredTemplates.length} plantilla{filteredTemplates.length === 1 ? '' : 's'} · listas para editar
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {filteredTemplates.map((tpl) => {
                        const isVertical = tpl.aspectRatio === '9:16';
                        const categoryLabel =
                          tpl.category === 'cinematica'
                            ? 'Cinemática'
                            : tpl.category === 'texto-moderno'
                              ? 'Texto moderno'
                              : 'Editorial';
                        return (
                          <div
                            key={tpl.id}
                            className="overflow-hidden rounded-xl border border-[#202736] bg-[#11151f] transition-colors hover:border-[#2e3b52]"
                          >
                            <div
                              className={`relative w-full overflow-hidden bg-[#07090e] ${
                                isVertical ? 'h-40' : 'h-24'
                              }`}
                            >
                              <img
                                src={tpl.thumbnail}
                                alt={tpl.name}
                                className="h-full w-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#090b0f]/90 via-[#090b0f]/35 to-[#090b0f]/45" />
                              <div className="absolute top-2 left-2 flex items-center gap-1">
                                <span className="rounded bg-[#090b0f]/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#edf1f7] border border-[#2c374c]">
                                  {isVertical ? '1080×1920' : tpl.aspectRatio}
                                </span>
                                <span className="rounded bg-[#090b0f]/80 px-1.5 py-0.5 text-[9px] font-medium text-[#2dd4bf] border border-[#2dd4bf]/30">
                                  {categoryLabel}
                                </span>
                              </div>
                              {tpl.previewHeadline && (
                                <div className="absolute inset-x-3 bottom-3 text-center pointer-events-none">
                                  <p
                                    className="font-display text-xs font-extrabold uppercase tracking-[0.06em] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] line-clamp-2"
                                    style={{ color: tpl.previewAccent || '#edf1f7' }}
                                  >
                                    {tpl.previewHeadline}
                                  </p>
                                </div>
                              )}
                            </div>
                            <div className="p-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-semibold text-[#edf1f7]">
                                  {tpl.name}
                                </p>
                                <span className="shrink-0 text-[10px] font-medium text-[#7f8ba0]">
                                  {tpl.clips.length} capas
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#7f8ba0]">
                                {tpl.description}
                              </p>
                              <button
                                type="button"
                                onClick={() => onOpenTemplate(tpl)}
                                className="mt-2.5 w-full rounded-lg border border-[#2a3447] bg-[#161e2b] py-1.5 text-[11px] font-medium text-[#edf1f7] hover:border-[#2dd4bf]/60 hover:bg-[#1a2536] transition-colors"
                              >
                                Cargar plantilla
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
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
            <input
              ref={relinkInputRef}
              type="file"
              accept="video/*,audio/*,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && relinkTargetIdRef.current) {
                  onRelinkAsset(relinkTargetIdRef.current, file);
                }
                relinkTargetIdRef.current = null;
                e.target.value = '';
              }}
            />
          </aside>
        )}

        {/* Borderless Touchscreen Player + Transport (Kept Mounted for Audio/Video Sync) */}
        <main
          style={{ order: getPanelOrderStyle('preview') }}
          onDragOver={(e) => handlePanelDragOver(e, 'preview')}
          onDragLeave={() => dragOverPanel === 'preview' && setDragOverPanel(null)}
          onDrop={(e) => handlePanelDrop(e, 'preview')}
          className={
            previewCollapsed
              ? 'hidden'
              : `flex min-w-[200px] flex-1 flex-col bg-black overflow-hidden ${
                  dragOverPanel === 'preview' ? 'ring-2 ring-inset ring-[#2dd4bf]/75' : ''
                } ${draggingPanel === 'preview' ? 'opacity-65' : ''}`
          }
        >
          <div
            ref={stageRef}
            className="group/stage relative flex min-h-0 flex-1 items-center justify-center bg-[#06080c] bg-[radial-gradient(ellipse_at_center,_rgba(45,212,191,0.06)_0%,_rgba(6,8,12,1)_68%)] p-2 md:p-3 overflow-hidden select-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                if (editingTextClipId) {
                  setEditingTextClipId(null);
                } else if (clips.length > 0) {
                  onTogglePlay();
                }
              }
            }}
          >
            <div
              ref={monitorFrameRef}
              style={{ ...monitorAspectStyle, containerType: 'size' }}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  if (editingTextClipId) {
                    setEditingTextClipId(null);
                  } else if (clips.length > 0) {
                    onTogglePlay();
                  }
                }
              }}
              className={`relative shrink-0 overflow-hidden bg-black cursor-pointer ${
                activeResize ? 'transition-none' : 'transition-[width,height,transform] duration-200 ease-out'
              }`}
            >
              {/* Video clips layer */}
              {!trackStates.video.hidden &&
                clips
                  .filter((c) => c.track === 'video')
                  .map((clip) => {
                    const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                    if (!asset || asset.missingFile) return null;
                    const active = playTime >= clip.start && playTime < clip.start + clip.duration;
                    const localTime = Math.max(0, playTime - clip.start);
                    const kf = evaluateClipKeyframes(clip, localTime);
                    const tr = evaluateClipTransition(clip, localTime);
                    const filterStr = buildCssFilterString(clip.filters);
                    const vig = clip.filters?.vignette ?? 0;
                    return (
                      <div
                        key={clip.id}
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          display: active ? 'block' : 'none',
                          opacity: Math.max(0, Math.min(1, kf.opacity * tr.alphaMul)),
                          clipPath: tr.clipPathCss,
                        }}
                      >
                        <video
                          ref={(el) => {
                            if (el) videoElsRef.current.set(clip.id, el);
                            else videoElsRef.current.delete(clip.id);
                          }}
                          src={asset.url}
                          playsInline
                          preload="auto"
                          className="h-full w-full object-contain"
                          style={{
                            filter: filterStr !== 'none' ? filterStr : undefined,
                            transform: `translate(${(kf.offsetX || 0) * 0.5 + tr.translateXPct}%, ${(kf.offsetY || 0) * 0.5 + tr.translateYPct}%) scale(${((kf.scale || 100) / 100) * tr.scaleMul}) rotate(${kf.rotation || 0}deg)`,
                          }}
                        />
                        {vig > 1 && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `radial-gradient(circle, rgba(0,0,0,0) 32%, rgba(0,0,0,${((vig / 100) * 0.85).toFixed(3)}) 100%)`,
                            }}
                          />
                        )}
                      </div>
                    );
                  })}

              {/* Image clips layer */}
              {!trackStates.image.hidden &&
                clips
                  .filter((c) => c.track === 'image')
                  .map((clip) => {
                    const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                    if (!asset || asset.missingFile) return null;
                    const active = playTime >= clip.start && playTime < clip.start + clip.duration;
                    if (!active) return null;
                    const localTime = Math.max(0, playTime - clip.start);
                    const kf = evaluateClipKeyframes(clip, localTime);
                    const tr = evaluateClipTransition(clip, localTime);
                    const filterStr = buildCssFilterString(clip.filters);
                    const vig = clip.filters?.vignette ?? 0;
                    return (
                      <div
                        key={clip.id}
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          opacity: Math.max(0, Math.min(1, kf.opacity * tr.alphaMul)),
                          clipPath: tr.clipPathCss,
                        }}
                      >
                        <img
                          src={asset.url}
                          alt={clip.name}
                          className="h-full w-full object-contain"
                          style={{
                            filter: filterStr !== 'none' ? filterStr : undefined,
                            transform: `translate(${(kf.offsetX || 0) * 0.5 + tr.translateXPct}%, ${(kf.offsetY || 0) * 0.5 + tr.translateYPct}%) scale(${((kf.scale || 100) / 100) * tr.scaleMul}) rotate(${kf.rotation || 0}deg)`,
                          }}
                        />
                        {vig > 1 && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `radial-gradient(circle, rgba(0,0,0,0) 32%, rgba(0,0,0,${((vig / 100) * 0.85).toFixed(3)}) 100%)`,
                            }}
                          />
                        )}
                      </div>
                    );
                  })}

              {/* WebGL Shader Effects layer */}
              {!trackStates.effect.hidden &&
                clips
                  .filter((c) => c.track === 'effect' && c.shaderId)
                  .map((clip) => {
                    const active = playTime >= clip.start && playTime < clip.start + clip.duration;
                    if (!active) return null;
                    const localTime = Math.max(0, playTime - clip.start);
                    const kf = evaluateClipKeyframes(clip, localTime);
                    const tr = evaluateClipTransition(clip, localTime);
                    return (
                      <ShaderCanvas
                        key={clip.id}
                        shaderId={clip.shaderId || 'grid-3d'}
                        timeSeconds={localTime}
                        speed={clip.shaderSpeed ?? 1}
                        opacity={Math.max(0, Math.min(1, kf.opacity * tr.alphaMul))}
                        blendMode={clip.blendMode ?? 'screen'}
                        className="absolute inset-0 h-full w-full pointer-events-none"
                      />
                    );
                  })}

              {/* Center snap guides while dragging a text overlay */}
              {textDrag?.snappedX && (
                <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-40 w-px border-l border-dashed border-[#2dd4bf]/85" />
              )}
              {textDrag?.snappedY && (
                <div className="pointer-events-none absolute left-0 right-0 top-1/2 z-40 h-px border-t border-dashed border-[#2dd4bf]/85" />
              )}

              {/* Interactive, draggable & inline-editable Text overlays layer */}
              {!trackStates.text.hidden &&
                clips
                  .filter((c) => c.track === 'text')
                  .map((clip) => {
                    const active = playTime >= clip.start && playTime < clip.start + clip.duration;
                    if (!active) return null;
                    const localTime = Math.max(0, playTime - clip.start);
                    const kf = evaluateClipKeyframes(clip, localTime);
                    const tr = evaluateClipTransition(clip, localTime);
                    const isSelected = clip.id === selectedClipId;
                    const isInlineEditing = clip.id === editingTextClipId;
                    const alignClass =
                      clip.textAlign === 'left'
                        ? 'items-start text-left pl-[8%]'
                        : clip.textAlign === 'right'
                          ? 'items-end text-right pr-[8%]'
                          : 'items-center text-center px-[6%]';
                    const bgHex = clip.bgColor || '#090b0f';
                    const bgOp = clip.bgOpacity ?? 0;
                    const r = parseInt(bgHex.slice(1, 3) || '9', 16);
                    const g = parseInt(bgHex.slice(3, 5) || '11', 16);
                    const b = parseInt(bgHex.slice(5, 7) || '15', 16);

                    return (
                      <div
                        key={clip.id}
                        className={`pointer-events-none absolute inset-x-0 z-30 flex flex-col ${alignClass}`}
                        style={{
                          top: `${clip.textY ?? 50}%`,
                          transform: `translate(${(kf.offsetX || 0) * 0.5 + tr.translateXPct}%, calc(-50% + ${(kf.offsetY || 0) * 0.5 + tr.translateYPct}%)) scale(${((kf.scale || 100) / 100) * tr.scaleMul}) rotate(${kf.rotation || 0}deg)`,
                          opacity: Math.max(0, Math.min(1, kf.opacity * tr.alphaMul)),
                          clipPath: tr.clipPathCss,
                        }}
                      >
                        {isInlineEditing ? (
                          <textarea
                            autoFocus
                            rows={Math.max(1, (clip.text || '').split('\n').length)}
                            value={clip.text || ''}
                            onChange={(e) =>
                              onUpdateClip(
                                clip.id,
                                { text: e.target.value, name: e.target.value.slice(0, 28) || 'Texto' },
                                false
                              )
                            }
                            onBlur={() => setEditingTextClipId(null)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Escape') {
                                setEditingTextClipId(null);
                              } else if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                setEditingTextClipId(null);
                              }
                            }}
                            className="pointer-events-auto min-w-[120px] max-w-[88%] resize-none rounded-lg border-2 border-[#2dd4bf] bg-black/75 px-3 py-1.5 text-center leading-tight break-words focus:outline-none"
                            style={{
                              fontFamily: `"${clip.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                              fontWeight: clip.fontWeight || '700',
                              fontSize: `max(9px, ${(((clip.fontSize || 48) / 720) * 100).toFixed(3)}cqmin)`,
                              color: clip.color || '#ffffff',
                              textAlign: clip.textAlign || 'center',
                              overflowWrap: 'break-word',
                            }}
                          />
                        ) : (
                          <div
                            title="Arrastra para mover · Doble clic para editar texto"
                            onPointerDown={(e) => {
                              if (trackStates.text.locked) return;
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              setInspectorOpen(true);
                              const rect = monitorFrameRef.current?.getBoundingClientRect();
                              if (!rect) return;
                              setTextDrag({
                                clipId: clip.id,
                                startClientX: e.clientX,
                                startClientY: e.clientY,
                                origOffsetX: clip.offsetX || 0,
                                origTextY: clip.textY ?? 50,
                                origOffsetY: clip.offsetY || 0,
                                rectW: rect.width,
                                rectH: rect.height,
                                snappedX: false,
                                snappedY: false,
                              });
                            }}
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => {
                              if (trackStates.text.locked) return;
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              setInspectorOpen(true);
                              setEditingTextClipId(clip.id);
                            }}
                            className={`pointer-events-auto relative max-w-[88%] whitespace-pre-wrap break-words leading-tight rounded-lg cursor-move select-none touch-none transition-[outline-color,font-size] duration-150 ${
                              isSelected
                                ? 'outline-2 outline-dashed outline-[#2dd4bf]/90 outline-offset-4'
                                : 'hover:outline-1 hover:outline-dashed hover:outline-[#38bdf8]/70 hover:outline-offset-4'
                            }`}
                            style={{
                              fontFamily: `"${clip.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                              fontWeight: clip.fontWeight || '700',
                              fontSize: `max(9px, ${(((clip.fontSize || 48) / 720) * 100).toFixed(3)}cqmin)`,
                              color: clip.color || '#ffffff',
                              textShadow:
                                clip.textShadow !== false
                                  ? '0 2px 14px rgba(0,0,0,0.88)'
                                  : 'none',
                              backgroundColor: bgOp > 0.01 ? `rgba(${r},${g},${b},${bgOp})` : 'transparent',
                              padding: bgOp > 0.01 ? '0.28em 0.5em' : 0,
                              minWidth: (clip.text || '').trim() ? undefined : '80px',
                              overflowWrap: 'break-word',
                            }}
                          >
                            {(clip.text || '').trim() ? clip.text : 'Escribe aquí'}
                          </div>
                        )}
                      </div>
                    );
                  })}

              {/* Empty state hint */}
              {clips.length === 0 && (
                <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center text-center p-6">
                  <Film className="h-10 w-10 text-[#283244]" />
                  <p className="mt-3 text-xs font-medium text-[#7f8ba0]">
                    Arrastra tus archivos, títulos o efectos WebGL a la línea de tiempo
                  </p>
                </div>
              )}

              {/* Real TikTok 9:16 Safe-Zone Guide Overlay (visual only, never exported) */}
              {showSafeZones && aspectRatio === '9:16' && (
                <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between">
                  {/* Top status & tabs safe strip */}
                  <div className="flex h-[11%] items-end justify-center border-b border-dashed border-[#2dd4bf]/45 bg-black/25 pb-1.5">
                    <span className="font-mono-tabular text-[9px] uppercase tracking-[0.14em] text-[#2dd4bf]/85">
                      Zona superior · Siguiendo / Para ti
                    </span>
                  </div>

                  {/* Center vertical/horizontal guides */}
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-1/2 w-px border-l border-dashed border-white/15" />
                    <div className="absolute inset-x-0 top-1/2 h-px border-t border-dashed border-white/15" />
                    {/* Right TikTok action column safe zone */}
                    <div className="absolute right-0 bottom-0 top-[28%] flex w-[16%] flex-col items-center justify-end gap-2.5 border-l border-dashed border-[#38bdf8]/45 bg-black/20 pb-3">
                      <span className="h-5 w-5 rounded-full border border-white/45 bg-white/10" />
                      <span className="h-4 w-4 rounded-full border border-white/40" />
                      <span className="h-4 w-4 rounded-full border border-white/40" />
                      <span className="h-4 w-4 rounded-full border border-white/40" />
                      <span className="h-4 w-4 rounded-full border border-white/40" />
                    </div>
                  </div>

                  {/* Bottom user caption & audio safe strip */}
                  <div className="flex h-[20%] flex-col justify-center gap-1 border-t border-dashed border-[#2dd4bf]/45 bg-black/30 px-3">
                    <div className="h-2 w-24 rounded bg-white/25" />
                    <div className="h-1.5 w-40 rounded bg-white/15" />
                    <span className="mt-0.5 font-mono-tabular text-[8px] uppercase tracking-[0.12em] text-[#2dd4bf]/80">
                      Zona segura inferior · Texto y sonido
                    </span>
                  </div>
                </div>
              )}

              {/* Hidden real audio track elements */}
              {clips
                .filter((c) => c.track === 'audio')
                .map((clip) => {
                  const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                  if (!asset || asset.missingFile) return null;
                  return (
                    <audio
                      key={clip.id}
                      ref={(el) => {
                        if (el) audioElsRef.current.set(clip.id, el);
                        else audioElsRef.current.delete(clip.id);
                      }}
                      src={asset.url}
                      preload="auto"
                      className="hidden"
                    />
                  );
                })}
            </div>

            {/* Floating aspect & preview zoom bar (revealed on hover/focus to keep player borderless) */}
            <div className="absolute bottom-2.5 right-3 z-20 flex items-center gap-1 rounded-lg border border-[#222c3f]/70 bg-[#0d1118]/75 px-2 py-1 backdrop-blur-md opacity-0 group-hover/stage:opacity-100 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
              {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  title={ASPECT_DIMENSIONS[ratio].label}
                  onClick={() => onChangeAspectRatio(ratio)}
                  className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium transition-colors ${
                    aspectRatio === ratio
                      ? 'bg-[#1c2c38] text-[#2dd4bf]'
                      : 'text-[#8b96a9] hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
              <span className="hidden sm:inline px-1 font-mono-tabular text-[9px] text-[#6d7b92]">
                {ASPECT_DIMENSIONS[aspectRatio].width}×{ASPECT_DIMENSIONS[aspectRatio].height}
              </span>
              <div className="mx-1 h-3 w-px bg-[#253044]" />
              {(
                [
                  { id: 'fit', label: 'Ajustar' },
                  { id: 0.75, label: '75%' },
                  { id: 1, label: '100%' },
                  { id: 1.25, label: '125%' },
                ] as const
              ).map((z) => (
                <button
                  key={String(z.id)}
                  type="button"
                  onClick={() => setPreviewZoom(z.id)}
                  className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium transition-colors ${
                    previewZoom === z.id
                      ? 'bg-[#1c2c38] text-[#38bdf8]'
                      : 'text-[#8b96a9] hover:text-white'
                  }`}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>

          {/* Transport Bar */}
          <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-t border-[#1c2330] bg-[#0c1017] px-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangePlayTime(0)}
                title="Ir al inicio"
                aria-label="Ir al inicio"
                className="rounded-lg p-1.5 text-[#95a0b3] hover:bg-[#19202e] hover:text-white"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangePlayTime(Math.max(0, playTime - 0.1))}
                title="Retroceder 0.1s"
                className="rounded-md px-1.5 py-1 font-mono-tabular text-[11px] text-[#95a0b3] hover:bg-[#19202e] hover:text-white"
              >
                −0.1
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2dd4bf] text-[#051412] hover:bg-[#49e3cf] transition-colors"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => onChangePlayTime(Math.min(timelineWidthSec, playTime + 0.1))}
                title="Avanzar 0.1s"
                className="rounded-md px-1.5 py-1 font-mono-tabular text-[11px] text-[#95a0b3] hover:bg-[#19202e] hover:text-white"
              >
                +0.1
              </button>
              <button
                type="button"
                onClick={onStop}
                title="Detener"
                aria-label="Detener"
                className="rounded-lg p-1.5 text-[#95a0b3] hover:bg-[#19202e] hover:text-white"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="font-mono-tabular text-xs text-[#edf1f7]">
                <span>{formatTimecode(playTime)}</span>
                <span className="mx-1.5 text-[#56637a]">/</span>
                <span className="text-[#8b96a9]">{formatTimecode(totalDuration)}</span>
              </div>
              {aspectRatio === '9:16' && (
                <button
                  type="button"
                  onClick={() => setShowSafeZones((v) => !v)}
                  title="Mostrar/ocultar guías de zona segura TikTok 9:16 (no se exportan)"
                  aria-pressed={showSafeZones}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                    showSafeZones
                      ? 'border-[#2dd4bf]/60 bg-[#14262b] text-[#2dd4bf]'
                      : 'border-[#232a38] bg-[#12161f] text-[#8b96a9] hover:text-white'
                  }`}
                >
                  <Frame className="h-3 w-3" />
                  <span className="hidden md:inline">Guías TikTok</span>
                </button>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMasterMute}
                aria-label={masterMuted ? 'Activar audio' : 'Silenciar audio'}
                className="rounded-lg p-1 text-[#95a0b3] hover:text-white"
              >
                {masterMuted || masterVolume <= 0 ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={masterMuted ? 0 : masterVolume}
                onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
                aria-label="Volumen maestro"
                className="studio-slider w-20"
              />
            </div>
          </div>
        </main>

        {/* Right Properties Inspector (Resizable, Collapsible & Movable) */}
        {inspectorOpen && (
          <aside
            style={{
              order: getPanelOrderStyle('inspector'),
              width: isInspectorFlexFill ? undefined : `${inspectorWidth}px`,
            }}
            onDragOver={(e) => handlePanelDragOver(e, 'inspector')}
            onDragLeave={() => dragOverPanel === 'inspector' && setDragOverPanel(null)}
            onDrop={(e) => handlePanelDrop(e, 'inspector')}
            className={`fixed right-0 top-12 bottom-0 z-40 md:relative md:top-auto md:bottom-auto md:right-auto md:z-auto flex shrink-0 flex-col bg-[#0d1017] shadow-2xl md:shadow-none max-w-[90vw] overflow-hidden ${
              isInspectorFlexFill ? 'flex-1 min-w-[240px] max-w-none' : ''
            } ${activeResize ? '' : 'transition-[width] duration-200 ease-out'} ${
              dragOverPanel === 'inspector' ? 'ring-2 ring-inset ring-[#2dd4bf]/75' : ''
            } ${draggingPanel === 'inspector' ? 'opacity-65' : ''}`}
          >
            {/* Panel header bar (drag handle + move + collapse) */}
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#18202e] bg-[#0b0e15] px-2 select-none">
              <div
                draggable
                onDragStart={(e) => handlePanelDragStart(e, 'inspector')}
                onDragEnd={() => {
                  setDraggingPanel(null);
                  setDragOverPanel(null);
                }}
                title="Arrastra para mover este panel de posición"
                className="flex items-center gap-1 min-w-0 cursor-grab active:cursor-grabbing text-[#7f8ba0] hover:text-[#edf1f7] transition-colors"
              >
                <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#56637a]" />
                <span className="truncate text-[10px] font-semibold uppercase tracking-[0.12em]">
                  Propiedades
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={panelOrder.indexOf('inspector') === 0}
                  onClick={() => movePanelBy('inspector', -1)}
                  title="Mover propiedades a la izquierda"
                  aria-label="Mover propiedades a la izquierda"
                  className="hidden md:inline-flex rounded p-0.5 text-[#6c788e] hover:bg-[#192130] hover:text-[#38bdf8] disabled:opacity-25 transition-colors"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={panelOrder.indexOf('inspector') === panelOrder.length - 1}
                  onClick={() => movePanelBy('inspector', 1)}
                  title="Mover propiedades a la derecha"
                  aria-label="Mover propiedades a la derecha"
                  className="hidden md:inline-flex rounded p-0.5 text-[#6c788e] hover:bg-[#192130] hover:text-[#38bdf8] disabled:opacity-25 transition-colors"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  title="Ocultar propiedades"
                  aria-label="Cerrar propiedades"
                  className="rounded p-0.5 text-[#7f8ba0] hover:bg-[#192130] hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!selectedClip ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#8b96a9]">
                    Proyecto y exportación
                  </h3>
                  <p className="mt-1 text-xs text-[#6f7c93]">
                    Selecciona un clip en la línea de tiempo para editar sus recortes, audio o estilo.
                  </p>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#95a0b3]">Relación de aspecto</span>
                  <select
                    value={aspectRatio}
                    onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
                    className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-3 py-2 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                  >
                    {(Object.keys(ASPECT_DIMENSIONS) as AspectRatio[]).map((key) => (
                      <option key={key} value={key}>
                        {key} · {ASPECT_DIMENSIONS[key].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#95a0b3]">Calidad / Bitrate</span>
                  <select
                    value={exportBitrate}
                    onChange={(e) => onChangeExportBitrate(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-3 py-2 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                  >
                    <option value={2_500_000}>2.5 Mbps · Ligero</option>
                    <option value={5_000_000}>5 Mbps · Estándar</option>
                    <option value={8_000_000}>8 Mbps · Alta calidad</option>
                    <option value={12_000_000}>12 Mbps · Máxima</option>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#95a0b3]">FPS</span>
                    <select
                      value={exportFps}
                      onChange={(e) => onChangeExportFps(Number(e.target.value) as 24 | 30 | 60)}
                      className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2.5 py-2 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                    >
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#95a0b3]">Formato</span>
                    <select
                      value={exportFormat}
                      onChange={(e) => onChangeExportFormat(e.target.value as ExportFormat)}
                      className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2.5 py-2 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                    >
                      <option value="webm">WebM</option>
                      <option value="mp4-auto">MP4 (auto)</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={onStartExport}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2dd4bf] py-2.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors"
                >
                  <Download className="h-4 w-4" />
                  Exportar {exportFormat === 'mp4-auto' ? 'MP4 / WebM' : 'WebM'} ({exportFps} fps)
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate font-display text-sm font-semibold text-[#edf1f7]">
                    {selectedClip.name}
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onDuplicateSelected}
                      title="Duplicar clip"
                      aria-label="Duplicar clip"
                      className="rounded-md p-1 text-[#8b96a9] hover:bg-[#192130] hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteSelected}
                      title="Eliminar clip"
                      aria-label="Eliminar clip"
                      className="rounded-md p-1 text-[#8b96a9] hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Smart context quick actions */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, { start: Number(playTime.toFixed(3)) })
                    }
                    className="rounded-md border border-[#253044] bg-[#121722] px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:border-[#2dd4bf]/60 hover:text-[#2dd4bf] transition-colors"
                  >
                    Al cabezal
                  </button>
                  <button
                    type="button"
                    onClick={onSplitAtPlayhead}
                    className="rounded-md border border-[#253044] bg-[#121722] px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:border-[#2dd4bf]/60 hover:text-[#2dd4bf] transition-colors"
                  >
                    Dividir aquí
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prevEnd = findPreviousClipEnd(selectedClip);
                      if (prevEnd !== null) {
                        onUpdateClip(selectedClip.id, { start: prevEnd });
                      }
                    }}
                    className="rounded-md border border-[#253044] bg-[#121722] px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:border-[#38bdf8]/60 hover:text-[#38bdf8] transition-colors"
                  >
                    Unir anterior
                  </button>
                </div>

                {(selectedClip.track === 'text' ||
                  selectedClip.track === 'effect' ||
                  selectedClip.track === 'image') && (
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="text-[#7f8ba0] mr-1">Duración rápida:</span>
                    {[3, 5, 8, 12].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateClip(selectedClip.id, { duration: sec })}
                        className={`rounded border px-1.5 py-0.5 font-mono-tabular transition-colors ${
                          Math.abs(selectedClip.duration - sec) < 0.05
                            ? 'border-[#2dd4bf] bg-[#16272b] text-[#2dd4bf]'
                            : 'border-[#222b3b] bg-[#0b0e14] text-[#95a0b3] hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                )}

                {selectedAsset?.missingFile && (
                  <button
                    type="button"
                    onClick={() => {
                      relinkTargetIdRef.current = selectedAsset.id;
                      relinkInputRef.current?.click();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/18"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Re-vincular archivo original
                  </button>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8b96a9]">Nombre</span>
                  <input
                    type="text"
                    value={selectedClip.name}
                    onChange={(e) => onUpdateClip(selectedClip.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2.5 py-1.5 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8b96a9]">Inicio (s)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={selectedClip.start}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          start: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1.5 font-mono-tabular text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8b96a9]">Duración (s)</span>
                    <input
                      type="number"
                      min={0.2}
                      step={0.1}
                      value={selectedClip.duration}
                      onChange={(e) => {
                        let d = Math.max(0.2, Number(e.target.value) || 0.2);
                        if (
                          (selectedClip.track === 'video' || selectedClip.track === 'audio') &&
                          selectedClip.sourceDuration
                        ) {
                          const maxD = Math.max(
                            0.2,
                            (selectedClip.sourceDuration - selectedClip.inPoint) / (selectedClip.speed || 1)
                          );
                          d = Math.min(d, maxD);
                        }
                        onUpdateClip(selectedClip.id, { duration: Number(d.toFixed(3)) });
                      }}
                      className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1.5 font-mono-tabular text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                    />
                  </label>
                </div>

                {(selectedClip.track === 'video' || selectedClip.track === 'audio') && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#2dd4bf]">Recorte inicio (s)</span>
                      <input
                        type="number"
                        min={0}
                        max={selectedClip.sourceDuration ? Math.max(0, selectedClip.sourceDuration - 0.2) : undefined}
                        step={0.1}
                        value={selectedClip.inPoint}
                        onChange={(e) => {
                          const rawIn = Math.max(0, Number(e.target.value) || 0);
                          const maxIn = selectedClip.sourceDuration
                            ? Math.max(0, selectedClip.sourceDuration - 0.2)
                            : rawIn;
                          const inPt = Math.min(maxIn, rawIn);
                          const maxD = selectedClip.sourceDuration
                            ? Math.max(0.2, (selectedClip.sourceDuration - inPt) / (selectedClip.speed || 1))
                            : selectedClip.duration;
                          onUpdateClip(selectedClip.id, {
                            inPoint: Number(inPt.toFixed(3)),
                            duration: Number(Math.min(selectedClip.duration, maxD).toFixed(3)),
                          });
                        }}
                        className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1.5 font-mono-tabular text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8b96a9]">Original (s)</span>
                      <input
                        type="text"
                        readOnly
                        value={selectedClip.sourceDuration ? selectedClip.sourceDuration.toFixed(2) : '—'}
                        className="w-full rounded-lg border border-[#1d2534] bg-[#0a0d12] px-2 py-1.5 font-mono-tabular text-xs text-[#7f8ba0]"
                      />
                    </label>
                  </div>
                )}

                {/* Audio controls */}
                {(selectedClip.track === 'video' || selectedClip.track === 'audio') && (
                  <div className="space-y-2 border-t border-[#1b2230] pt-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#8b96a9]">Volumen del clip</span>
                      <span className="font-mono-tabular text-[#edf1f7]">
                        {Math.round((selectedClip.volume ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={selectedClip.volume ?? 1}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, { volume: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                    <label className="flex items-center justify-between text-xs text-[#cbd5e1] cursor-pointer">
                      <span>Silenciar este clip</span>
                      <input
                        type="checkbox"
                        checked={selectedClip.muted}
                        onChange={(e) => onUpdateClip(selectedClip.id, { muted: e.target.checked })}
                        className="accent-[#2dd4bf]"
                      />
                    </label>
                    <label className="block space-y-1 pt-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#8b96a9]">Velocidad</span>
                        <span className="font-mono-tabular text-[#edf1f7]">
                          {(selectedClip.speed || 1).toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={selectedClip.speed || 1}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, { speed: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </label>

                    {/* Fade In / Fade Out */}
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#8b96a9]">Fade in (s)</span>
                          <span className="font-mono-tabular text-[#22d3ee]">
                            {(selectedClip.fadeIn ?? 0).toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.min(5, Math.max(0.5, selectedClip.duration / 2))}
                          step={0.1}
                          value={selectedClip.fadeIn ?? 0}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, { fadeIn: Number(e.target.value) })
                          }
                          className="studio-slider w-full"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#8b96a9]">Fade out (s)</span>
                          <span className="font-mono-tabular text-[#22d3ee]">
                            {(selectedClip.fadeOut ?? 0).toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.min(5, Math.max(0.5, selectedClip.duration / 2))}
                          step={0.1}
                          value={selectedClip.fadeOut ?? 0}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, { fadeOut: Number(e.target.value) })
                          }
                          className="studio-slider w-full"
                        />
                      </label>
                    </div>

                    {/* Real 3-Band EQ */}
                    <div className="space-y-1.5 border-t border-[#18202e] pt-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#22d3ee]">
                          Ecualizador (3 bandas)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, { eq: { low: 0, mid: 0, high: 0 } })
                          }
                          className="text-[10px] text-[#7f8ba0] hover:text-white"
                        >
                          0 dB
                        </button>
                      </div>
                      {(
                        [
                          { key: 'low', label: 'Bajos (120Hz)' },
                          { key: 'mid', label: 'Medios (1kHz)' },
                          { key: 'high', label: 'Agudos (6kHz)' },
                        ] as Array<{ key: keyof AudioEQ; label: string }>
                      ).map((band) => {
                        const val = selectedClip.eq?.[band.key] ?? 0;
                        return (
                          <div key={band.key} className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[#8b96a9]">{band.label}</span>
                              <span className="font-mono-tabular text-[#edf1f7]">
                                {val > 0 ? `+${val}` : val} dB
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={1}
                              value={val}
                              onChange={(e) =>
                                onUpdateClip(selectedClip.id, {
                                  eq: {
                                    low: selectedClip.eq?.low ?? 0,
                                    mid: selectedClip.eq?.mid ?? 0,
                                    high: selectedClip.eq?.high ?? 0,
                                    [band.key]: Number(e.target.value),
                                  },
                                })
                              }
                              className="studio-slider w-full"
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* Auto-subtitles button (real server-side transcription via gemini-helium) */}
                    <button
                      type="button"
                      disabled={transcribingClipId === selectedClip.id}
                      onClick={() => void handleGenerateAutoSubtitles(selectedClip)}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#a78bfa]/45 bg-[#201930] py-2 text-[11px] font-medium text-[#e9d5ff] hover:border-[#a78bfa] disabled:opacity-50 transition-colors"
                    >
                      {transcribingClipId === selectedClip.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Captions className="h-3.5 w-3.5" />
                      )}
                      {transcribingClipId === selectedClip.id
                        ? 'Transcribiendo audio…'
                        : 'Auto-subtítulos desde este clip'}
                    </button>
                  </div>
                )}

                {/* Visual transform */}
                {selectedClip.track !== 'audio' && (
                  <div className="space-y-2.5 border-t border-[#1b2230] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7f8ba0]">
                        Transformación
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(selectedClip.id, {
                            scale: 100,
                            offsetX: 0,
                            offsetY: 0,
                            rotation: 0,
                            opacity: 1,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[10px] text-[#38bdf8] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restablecer
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#8b96a9]">Opacidad</span>
                        <span className="font-mono-tabular text-[#edf1f7]">
                          {Math.round((selectedClip.opacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={selectedClip.opacity ?? 1}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, { opacity: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>

                    {(selectedClip.track === 'video' || selectedClip.track === 'image') && (
                      <>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[#8b96a9]">Escala</span>
                            <span className="font-mono-tabular text-[#edf1f7]">
                              {selectedClip.scale || 100}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={250}
                            step={1}
                            value={selectedClip.scale || 100}
                            onChange={(e) =>
                              onUpdateClip(selectedClip.id, { scale: Number(e.target.value) })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="text-[11px] text-[#8b96a9]">Pos X (%)</span>
                            <input
                              type="number"
                              value={selectedClip.offsetX || 0}
                              onChange={(e) =>
                                onUpdateClip(selectedClip.id, { offsetX: Number(e.target.value) || 0 })
                              }
                              className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 font-mono-tabular text-xs text-[#edf1f7]"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] text-[#8b96a9]">Pos Y (%)</span>
                            <input
                              type="number"
                              value={selectedClip.offsetY || 0}
                              onChange={(e) =>
                                onUpdateClip(selectedClip.id, { offsetY: Number(e.target.value) || 0 })
                              }
                              className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 font-mono-tabular text-xs text-[#edf1f7]"
                            />
                          </label>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[#8b96a9]">Rotación</span>
                            <span className="font-mono-tabular text-[#edf1f7]">
                              {selectedClip.rotation || 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={selectedClip.rotation || 0}
                            onChange={(e) =>
                              onUpdateClip(selectedClip.id, { rotation: Number(e.target.value) })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Text overlay editor */}
                {selectedClip.track === 'text' && (
                  <div className="space-y-3 border-t border-[#1b2230] pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a78bfa]">
                      Texto y estilo
                    </span>
                    <textarea
                      rows={3}
                      value={selectedClip.text || ''}
                      onChange={(e) => onUpdateClip(selectedClip.id, { text: e.target.value })}
                      className="w-full rounded-lg border border-[#242f42] bg-[#090c12] p-2 text-xs text-[#edf1f7] focus:border-[#a78bfa] focus:outline-none resize-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#8b96a9]">Tamaño</span>
                        <input
                          type="number"
                          min={16}
                          max={120}
                          value={selectedClip.fontSize || 48}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              fontSize: Math.max(16, Math.min(120, Number(e.target.value) || 48)),
                            })
                          }
                          className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 font-mono-tabular text-xs text-[#edf1f7]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#8b96a9]">Color</span>
                        <input
                          type="color"
                          value={selectedClip.color || '#ffffff'}
                          onChange={(e) => onUpdateClip(selectedClip.id, { color: e.target.value })}
                          className="h-7 w-full cursor-pointer rounded-md border border-[#242f42] bg-[#090c12]"
                        />
                      </label>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#8b96a9]">Posición vertical</span>
                        <span className="font-mono-tabular text-[#edf1f7]">
                          {selectedClip.textY ?? 50}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        value={selectedClip.textY ?? 50}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, { textY: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#8b96a9]">Fondo</span>
                        <input
                          type="color"
                          value={selectedClip.bgColor || '#090b0f'}
                          onChange={(e) => onUpdateClip(selectedClip.id, { bgColor: e.target.value })}
                          className="h-7 w-full cursor-pointer rounded-md border border-[#242f42] bg-[#090c12]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#8b96a9]">Opacidad fondo</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={selectedClip.bgOpacity ?? 0}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, { bgOpacity: Number(e.target.value) })
                          }
                          className="studio-slider w-full mt-1.5"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={selectedClip.textAlign || 'center'}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, {
                            textAlign: e.target.value as 'left' | 'center' | 'right',
                          })
                        }
                        className="flex-1 rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 text-xs text-[#edf1f7]"
                      >
                        <option value="left">Izquierda</option>
                        <option value="center">Centrado</option>
                        <option value="right">Derecha</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                        <input
                          type="checkbox"
                          checked={selectedClip.textShadow !== false}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, { textShadow: e.target.checked })
                          }
                          className="accent-[#2dd4bf]"
                        />
                        Sombra
                      </label>
                    </div>
                  </div>
                )}

                {/* WebGL shader controls */}
                {selectedClip.track === 'effect' && (
                  <div className="space-y-3 border-t border-[#1b2230] pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38bdf8]">
                      Efecto WebGL
                    </span>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8b96a9]">Shader GLSL</span>
                      <select
                        value={selectedClip.shaderId || 'grid-3d'}
                        onChange={(e) => {
                          const s = getShaderById(e.target.value);
                          onUpdateClip(selectedClip.id, { shaderId: s.id, name: s.name });
                        }}
                        className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1.5 text-xs text-[#edf1f7]"
                      >
                        {SHADER_PRESETS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8b96a9]">Modo de fusión</span>
                      <select
                        value={selectedClip.blendMode || 'screen'}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, { blendMode: e.target.value as BlendMode })
                        }
                        className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1.5 text-xs text-[#edf1f7]"
                      >
                        <option value="screen">Trama (Screen)</option>
                        <option value="lighter">Aditivo (Lighter)</option>
                        <option value="overlay">Superponer (Overlay)</option>
                        <option value="source-over">Normal</option>
                      </select>
                    </label>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#8b96a9]">Velocidad animación</span>
                        <span className="font-mono-tabular text-[#edf1f7]">
                          {(selectedClip.shaderSpeed ?? 1).toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={2.5}
                        step={0.05}
                        value={selectedClip.shaderSpeed ?? 1}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, { shaderSpeed: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Color Grading & Filters (video / image) */}
                {(selectedClip.track === 'video' || selectedClip.track === 'image') && (() => {
                  const f: ClipFilters = { ...DEFAULT_FILTERS, ...(selectedClip.filters || {}) };
                  const updateFilter = (patch: Partial<ClipFilters>) =>
                    onUpdateClip(selectedClip.id, { filters: { ...f, ...patch, preset: 'custom' } });
                  return (
                    <div className="space-y-2.5 border-t border-[#1b2230] pt-3">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2dd4bf]">
                          <Sparkles className="h-3 w-3" />
                          Color y filtros
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateClip(selectedClip.id, { filters: { ...DEFAULT_FILTERS } })}
                          className="text-[10px] text-[#38bdf8] hover:underline"
                        >
                          Original
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {COLOR_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              onUpdateClip(selectedClip.id, { filters: { ...p.filters } })
                            }
                            className={`rounded-md border px-1.5 py-1 text-[10px] font-medium truncate transition-colors ${
                              (f.preset || 'none') === p.id
                                ? 'border-[#2dd4bf] bg-[#16282e] text-[#2dd4bf]'
                                : 'border-[#222c3f] bg-[#0b0e15] text-[#95a0b3] hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      {(
                        [
                          { key: 'brightness', label: 'Brillo', min: 40, max: 180, unit: '%' },
                          { key: 'contrast', label: 'Contraste', min: 40, max: 180, unit: '%' },
                          { key: 'saturate', label: 'Saturación', min: 0, max: 220, unit: '%' },
                          { key: 'temperature', label: 'Temperatura', min: -100, max: 100, unit: '' },
                          { key: 'vignette', label: 'Viñeta', min: 0, max: 100, unit: '%' },
                          { key: 'blur', label: 'Desenfoque', min: 0, max: 10, unit: 'px' },
                          { key: 'grayscale', label: 'Escala grises', min: 0, max: 100, unit: '%' },
                        ] as const
                      ).map((ctrl) => (
                        <div key={ctrl.key} className="space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span className="text-[#8b96a9]">{ctrl.label}</span>
                            <span className="font-mono-tabular text-[#edf1f7]">
                              {f[ctrl.key]}
                              {ctrl.unit}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            step={ctrl.key === 'blur' ? 0.5 : 1}
                            value={f[ctrl.key]}
                            onChange={(e) => updateFilter({ [ctrl.key]: Number(e.target.value) })}
                            className="studio-slider w-full"
                          />
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* Entry & Exit Transitions */}
                {selectedClip.track !== 'audio' && (
                  <div className="space-y-2.5 border-t border-[#1b2230] pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38bdf8]">
                      Transiciones
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[10px] text-[#8b96a9]">Entrada</span>
                        <select
                          value={selectedClip.transitionIn || 'none'}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              transitionIn: e.target.value as TransitionType,
                              transitionInDuration: selectedClip.transitionInDuration ?? 0.6,
                            })
                          }
                          className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 text-[11px] text-[#edf1f7]"
                        >
                          {TRANSITION_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] text-[#8b96a9]">Dur. entrada (s)</span>
                        <input
                          type="number"
                          min={0.1}
                          max={3}
                          step={0.1}
                          value={selectedClip.transitionInDuration ?? 0.6}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              transitionInDuration: Math.max(0.1, Math.min(3, Number(e.target.value) || 0.6)),
                            })
                          }
                          className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 font-mono-tabular text-[11px] text-[#edf1f7]"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[10px] text-[#8b96a9]">Salida</span>
                        <select
                          value={selectedClip.transitionOut || 'none'}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              transitionOut: e.target.value as TransitionType,
                              transitionOutDuration: selectedClip.transitionOutDuration ?? 0.6,
                            })
                          }
                          className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 text-[11px] text-[#edf1f7]"
                        >
                          {TRANSITION_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] text-[#8b96a9]">Dur. salida (s)</span>
                        <input
                          type="number"
                          min={0.1}
                          max={3}
                          step={0.1}
                          value={selectedClip.transitionOutDuration ?? 0.6}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              transitionOutDuration: Math.max(0.1, Math.min(3, Number(e.target.value) || 0.6)),
                            })
                          }
                          className="w-full rounded-lg border border-[#242f42] bg-[#090c12] px-2 py-1 font-mono-tabular text-[11px] text-[#edf1f7]"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Keyframe Animations */}
                {selectedClip.track !== 'audio' && (
                  <div className="space-y-2 border-t border-[#1b2230] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                        <Diamond className="h-3 w-3" />
                        Animación (Keyframes)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const rel = Number(
                            Math.max(0, Math.min(selectedClip.duration, playTime - selectedClip.start)).toFixed(2)
                          );
                          const existing = selectedClip.keyframes || [];
                          const nextKf: ClipKeyframe = {
                            id: generateId(),
                            time: rel,
                            scale: selectedClip.scale || 100,
                            opacity: selectedClip.opacity ?? 1,
                            offsetX: selectedClip.offsetX || 0,
                            offsetY: selectedClip.offsetY || 0,
                            rotation: selectedClip.rotation || 0,
                          };
                          const merged = [...existing.filter((k) => Math.abs(k.time - rel) > 0.08), nextKf].sort(
                            (a, b) => a.time - b.time
                          );
                          onUpdateClip(selectedClip.id, { keyframes: merged });
                          onNotify(`Clave guardada en ${rel.toFixed(2)}s`, 'ok');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/20"
                      >
                        <Plus className="h-2.5 w-2.5" />
                        Clave aquí
                      </button>
                    </div>
                    {(!selectedClip.keyframes || selectedClip.keyframes.length === 0) ? (
                      <p className="text-[10px] text-[#6f7c93]">
                        Mueve el cabezal dentro del clip, ajusta escala/posición/opacidad y pulsa «Clave aquí» para animar.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {selectedClip.keyframes.map((k) => (
                          <div
                            key={k.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-[#222c3f] bg-[#0b0e15] px-2 py-1 text-[10px]"
                          >
                            <button
                              type="button"
                              onClick={() => onChangePlayTime(selectedClip.start + k.time)}
                              className="flex items-center gap-1.5 font-mono-tabular text-amber-200 hover:underline truncate"
                              title="Saltar a este keyframe"
                            >
                              <Diamond className="h-2.5 w-2.5 shrink-0 fill-amber-300 text-amber-300" />
                              {k.time.toFixed(2)}s · {Math.round((k.opacity ?? 1) * 100)}% · {k.scale ?? 100}%
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateClip(selectedClip.id, {
                                  keyframes: (selectedClip.keyframes || []).filter((x) => x.id !== k.id),
                                })
                              }
                              aria-label="Eliminar keyframe"
                              className="text-[#6d7b92] hover:text-red-400"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            </div>
          </aside>
        )}
      </div>

      {/* Horizontal Flexbox Divider between Upper Workspace & Timeline */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Redimensionar línea de tiempo"
        style={{ order: 1 }}
        onPointerDown={startResizeTimeline}
        onDoubleClick={() => {
          if (timelineCollapsed) setTimelineCollapsed(false);
          else setTimelineHeight(256);
        }}
        title={
          timelineCollapsed
            ? 'Arrastra o haz doble clic para expandir la línea de tiempo'
            : 'Arrastra para cambiar altura · Doble clic para restablecer'
        }
        className={`group flex h-1.5 shrink-0 items-center justify-center bg-[#090c11] border-y border-[#1a2232] cursor-row-resize select-none touch-none transition-colors z-30 ${
          activeResize === 'timeline' ? 'bg-[#2dd4bf]/25 border-[#2dd4bf]/40' : 'hover:bg-[#2dd4bf]/15'
        }`}
      >
        <div
          className={`h-[3px] rounded-full transition-all duration-150 ${
            activeResize === 'timeline'
              ? 'w-20 bg-[#2dd4bf]'
              : 'w-12 bg-[#273247] group-hover:w-20 group-hover:bg-[#2dd4bf]'
          }`}
        />
      </div>

      {/* Real Multi-Track Timeline (Resizable, Collapsible & Dockable Top/Bottom) */}
      <section
        style={{
          order: timelinePosition === 'top' ? 0 : 2,
          height: timelineCollapsed ? '40px' : `${timelineHeight}px`,
        }}
        className={`relative flex shrink-0 flex-col bg-[#090b0f] border-t border-[#1c2330] overflow-hidden ${
          activeResize === 'timeline' ? '' : 'transition-[height] duration-200 ease-out'
        }`}
      >
        {/* Timeline toolbar */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[#19202e] px-3 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
              className="rounded-md p-1.5 text-[#95a0b3] hover:bg-[#18202e] hover:text-white disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Rehacer (Ctrl+Y)"
              aria-label="Rehacer"
              className="rounded-md p-1.5 text-[#95a0b3] hover:bg-[#18202e] hover:text-white disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-[#212a3a]" />
            <button
              type="button"
              onClick={onSplitAtPlayhead}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#e2e8f0] hover:bg-[#18202e]"
            >
              <Scissors className="h-3.5 w-3.5 text-[#2dd4bf]" />
              <span>Dividir</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={onDuplicateSelected}
              title="Duplicar seleccionado"
              aria-label="Duplicar seleccionado"
              className="rounded-md p-1.5 text-[#95a0b3] hover:bg-[#18202e] hover:text-white disabled:opacity-35"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={onDeleteSelected}
              title="Eliminar seleccionado"
              aria-label="Eliminar seleccionado"
              className="rounded-md p-1.5 text-[#95a0b3] hover:bg-red-500/15 hover:text-red-400 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-[#212a3a]" />
            <button
              type="button"
              onClick={onAddQuickTextClip}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#cbd5e1] hover:bg-[#18202e]"
            >
              <Type className="h-3.5 w-3.5 text-[#a78bfa]" />
              <span className="hidden sm:inline">+ Texto</span>
            </button>
            <button
              type="button"
              onClick={() => void handleToggleVoiceoverRecord()}
              title={recording ? 'Detener grabación de voz en off' : 'Grabar voz en off con micrófono'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                recording
                  ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                  : 'text-[#cbd5e1] hover:bg-[#18202e]'
              }`}
            >
              <Mic className={`h-3.5 w-3.5 ${recording ? 'text-red-400 animate-pulse' : 'text-[#22d3ee]'}`} />
              <span className="hidden sm:inline font-mono-tabular">
                {recording ? `● ${formatTimecode(recordSeconds, false)}` : 'Voz'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dragTooltip ? (
              <span className="font-mono-tabular text-[11px] font-semibold text-[#2dd4bf]">
                {dragTooltip}
              </span>
            ) : (
              <span className="hidden md:inline font-mono-tabular text-[11px] text-[#6d7b92]">
                {clips.length} clips · {formatTimecode(totalDuration)}
              </span>
            )}
            <button
              type="button"
              onClick={handleFitTimelineZoom}
              title="Ajustar vista al proyecto"
              aria-label="Ajustar vista al proyecto"
              className="rounded-md p-1.5 text-[#95a0b3] hover:bg-[#18202e] hover:text-[#2dd4bf] transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleSnap}
              title="Ajuste magnético"
              aria-label="Ajuste magnético"
              className={`rounded-md p-1.5 transition-colors ${
                snapEnabled
                  ? 'bg-[#172830] text-[#2dd4bf]'
                  : 'text-[#7f8ba0] hover:text-white'
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.max(14, z - 12))}
              aria-label="Alejar zoom"
              className="rounded-md p-1 text-[#95a0b3] hover:bg-[#18202e] hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.min(160, z + 12))}
              aria-label="Acercar zoom"
              className="rounded-md p-1 text-[#95a0b3] hover:bg-[#18202e] hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-[#212a3a]" />
            <button
              type="button"
              onClick={() => setTimelinePosition((p) => (p === 'bottom' ? 'top' : 'bottom'))}
              title={
                timelinePosition === 'bottom'
                  ? 'Acoplar línea de tiempo arriba'
                  : 'Acoplar línea de tiempo abajo'
              }
              aria-label="Cambiar posición de línea de tiempo"
              className="rounded-md p-1 text-[#95a0b3] hover:bg-[#18202e] hover:text-[#38bdf8] transition-colors"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimelineCollapsed((v) => !v)}
              title={timelineCollapsed ? 'Expandir línea de tiempo' : 'Contraer línea de tiempo'}
              aria-label={timelineCollapsed ? 'Expandir línea de tiempo' : 'Contraer línea de tiempo'}
              className="rounded-md p-1 text-[#95a0b3] hover:bg-[#18202e] hover:text-[#2dd4bf] transition-colors"
            >
              {timelineCollapsed ? (
                timelinePosition === 'top' ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )
              ) : timelinePosition === 'top' ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Tracks area */}
        <div className="flex min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {/* Track headers (reorderable + lock + mute + hide) */}
          <div className="flex w-32 sm:w-40 shrink-0 flex-col border-r border-[#1a2230] bg-[#0c0f16] select-none">
            <div className="h-7 shrink-0 border-b border-[#19202e]" />
            {orderedTrackMeta.map((tm, tIdx) => {
              const st = trackStates[tm.id];
              const supportsAudio = tm.id === 'video' || tm.id === 'audio';
              const supportsVis = tm.id !== 'audio';
              const rowH = tm.id === 'audio' ? audioRowHeight : trackRowHeight;
              return (
                <div
                  key={tm.id}
                  style={{ height: `${rowH}px` }}
                  className="flex shrink-0 items-center justify-between gap-1 border-b border-[#151c28] px-2 text-[11px]"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <div className="flex flex-col shrink-0">
                      <button
                        type="button"
                        disabled={tIdx === 0}
                        onClick={() => handleMoveTrackOrder(tm.id, -1)}
                        aria-label={`Subir pista ${tm.label}`}
                        className="text-[#56637a] hover:text-[#38bdf8] disabled:opacity-20 leading-none"
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={tIdx === orderedTrackMeta.length - 1}
                        onClick={() => handleMoveTrackOrder(tm.id, 1)}
                        aria-label={`Bajar pista ${tm.label}`}
                        className="text-[#56637a] hover:text-[#38bdf8] disabled:opacity-20 leading-none"
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                    </div>
                    <span className="truncate font-medium text-[#cbd5e1]">{tm.label}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleTrackLock(tm.id)}
                      title={st.locked ? 'Desbloquear pista' : 'Bloquear pista'}
                      aria-label={st.locked ? `Desbloquear pista ${tm.label}` : `Bloquear pista ${tm.label}`}
                      className={`rounded p-0.5 ${
                        st.locked ? 'text-amber-400' : 'text-[#6c788e] hover:text-white'
                      }`}
                    >
                      {st.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    </button>
                    {supportsAudio && (
                      <button
                        type="button"
                        onClick={() => onToggleTrackMute(tm.id)}
                        aria-label={`Silenciar pista ${tm.label}`}
                        className={`rounded p-0.5 ${
                          st.muted ? 'text-red-400' : 'text-[#6c788e] hover:text-white'
                        }`}
                      >
                        {st.muted ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </button>
                    )}
                    {supportsVis && (
                      <button
                        type="button"
                        onClick={() => onToggleTrackHide(tm.id)}
                        aria-label={`Ocultar pista ${tm.label}`}
                        className={`rounded p-0.5 ${
                          st.hidden ? 'text-amber-400' : 'text-[#6c788e] hover:text-white'
                        }`}
                      >
                        {st.hidden ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scrollable ruler + lanes */}
          <div
            ref={timelineScrollRef}
            className="relative flex-1 overflow-x-auto overflow-y-hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) onSelectClip(null);
            }}
          >
            <div style={{ width: `${timelineWidthPx}px` }} className="relative h-full">
              {/* Time ruler (touch + mouse Pointer Events) */}
              <div
                onPointerDown={(e) => {
                  scrubbingRef.current = true;
                  handleRulerPointer(e.clientX, e.currentTarget);
                  const target = e.currentTarget;
                  const onMove = (ev: PointerEvent) => {
                    if (scrubbingRef.current) handleRulerPointer(ev.clientX, target);
                  };
                  const onUp = () => {
                    scrubbingRef.current = false;
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                  window.addEventListener('pointercancel', onUp);
                }}
                className="relative h-7 cursor-ew-resize border-b border-[#1c2433] bg-[#0d1118] select-none touch-none"
              >
                {rulerTicks.map((sec) => (
                  <div
                    key={sec}
                    className="pointer-events-none absolute top-0 bottom-0 border-l border-[#222c3f]"
                    style={{ left: `${sec * pxPerSec}px` }}
                  >
                    <span className="ml-1 font-mono-tabular text-[9px] text-[#6e7b91]">
                      {formatTimecode(sec, false)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Reorderable Track Lanes */}
              {orderedTrackMeta.map((tm) => {
                const trackClips = clips.filter((c) => c.track === tm.id);
                const isDropTarget = dragOverTrack === tm.id;
                const isLocked = Boolean(trackStates[tm.id].locked);
                const rowH = tm.id === 'audio' ? audioRowHeight : trackRowHeight;
                return (
                  <div
                    key={tm.id}
                    style={{ height: `${rowH}px` }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isLocked && dragOverTrack !== tm.id) setDragOverTrack(tm.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTrack === tm.id) setDragOverTrack(null);
                    }}
                    onDrop={(e) => {
                      setDragOverTrack(null);
                      handleTrackDrop(e, e.currentTarget, tm.id);
                    }}
                    onDoubleClick={(e) => {
                      if (tm.id === 'text' && !isLocked && e.target === e.currentTarget) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const dropSec = Math.max(0, Number(((e.clientX - rect.left) / pxPerSec).toFixed(2)));
                        onChangePlayTime(dropSec);
                        onAddTextPresetClip(TEXT_PRESETS[0], dropSec);
                        setInspectorOpen(true);
                      }
                    }}
                    title={
                      isLocked
                        ? 'Pista bloqueada'
                        : tm.id === 'text'
                          ? 'Doble clic en la pista para añadir texto aquí · Doble clic en un clip de texto para editarlo en pantalla'
                          : undefined
                    }
                    className={`relative border-b border-[#151c28] transition-colors ${
                      isDropTarget
                        ? 'bg-[#13222b] outline-1 outline-dashed outline-[#2dd4bf]/60'
                        : isLocked
                          ? 'bg-[#090c11] opacity-75'
                          : 'bg-[#0b0e14]'
                    }`}
                  >
                    {tm.id === 'text' && trackClips.length === 0 && (
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-[#4b5870]">
                        Doble clic para crear texto editable
                      </span>
                    )}
                    {trackClips.map((clip) => {
                      const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                      const isSelected = clip.id === selectedClipId;
                      const widthPx = Math.max(16, clip.duration * pxPerSec);
                      const peaks = asset?.waveform ?? null;
                      const peaksL = asset?.waveformLeft ?? peaks;
                      const peaksR = asset?.waveformRight ?? null;
                      const isAudioTrack = clip.track === 'audio';
                      const isVideoTrack = clip.track === 'video';
                      const filmstrip = isVideoTrack ? asset?.filmstrip : undefined;
                      const srcDur = Math.max(0.01, clip.sourceDuration || asset?.duration || clip.duration);
                      const speed = clip.speed || 1;
                      const startFrac = Math.max(0, Math.min(1, (clip.inPoint || 0) / srcDur));
                      const endFrac = Math.max(
                        startFrac + 0.001,
                        Math.min(1, ((clip.inPoint || 0) + clip.duration * speed) / srcDur)
                      );
                      const progressFrac =
                        clip.duration > 0 ? (playTime - clip.start) / clip.duration : 0;
                      const isClipMuted =
                        Boolean(clip.muted) ||
                        Boolean(masterMuted) ||
                        Boolean(trackStates[clip.track].muted);
                      const clipInnerH = Math.max(20, rowH - 8);
                      const fadeInPct =
                        clip.duration > 0 && (clip.fadeIn ?? 0) > 0
                          ? Math.min(50, ((clip.fadeIn ?? 0) / clip.duration) * 100)
                          : 0;
                      const fadeOutPct =
                        clip.duration > 0 && (clip.fadeOut ?? 0) > 0
                          ? Math.min(50, ((clip.fadeOut ?? 0) / clip.duration) * 100)
                          : 0;

                      return (
                        <div
                          key={clip.id}
                          style={{
                            left: `${clip.start * pxPerSec}px`,
                            width: `${widthPx}px`,
                          }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectClip(clip.id);
                            if (isLocked) return;
                            setDragInfo({
                              clipId: clip.id,
                              mode: 'move',
                              startClientX: e.clientX,
                              origStart: clip.start,
                              origDuration: clip.duration,
                              origInPoint: clip.inPoint || 0,
                              sourceDuration: clip.sourceDuration || asset?.duration,
                              speed: clip.speed || 1,
                              track: clip.track,
                            });
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onSelectClip(clip.id);
                            setInspectorOpen(true);
                            if (clip.track === 'text' && !isLocked) {
                              const targetT =
                                playTime >= clip.start && playTime < clip.start + clip.duration
                                  ? playTime
                                  : clip.start + Math.min(0.2, clip.duration / 2);
                              onChangePlayTime(targetT);
                              setEditingTextClipId(clip.id);
                            }
                          }}
                          title={
                            isLocked
                              ? `${clip.name} · Pista bloqueada`
                              : clip.track === 'text'
                                ? 'Doble clic para editar y mover este texto en la vista previa'
                                : isAudioTrack
                                  ? `${clip.name} · ${peaksR ? 'Estéreo L/R' : peaksL ? 'Mono' : 'Sin onda de audio'}`
                                  : undefined
                          }
                          className={`group absolute top-[3px] bottom-[3px] flex items-center overflow-hidden rounded-lg border select-none touch-none ${
                            isLocked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                          } ${
                            isAudioTrack
                              ? `p-0 bg-[#141b25] ${
                                  isSelected
                                    ? 'border-[#22d3ee] ring-1 ring-[#22d3ee]/60 shadow-[0_0_12px_rgba(34,211,238,0.25)] z-10'
                                    : 'border-[#22d3ee]/55 hover:border-[#22d3ee]/90'
                                }`
                              : `px-2 ${TRACK_COLORS[clip.track]} ${
                                  isSelected ? 'ring-2 ring-[#2dd4bf] z-10' : ''
                                }`
                          }`}
                        >
                          {/* Real video filmstrip background */}
                          {filmstrip && filmstrip.length > 0 && (
                            <div className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-55">
                              {filmstrip.map((src, i) => (
                                <img
                                  key={i}
                                  src={src}
                                  alt=""
                                  className="h-full flex-1 object-cover min-w-0"
                                  draggable={false}
                                />
                              ))}
                              <div className="absolute inset-0 bg-[#0b1318]/35" />
                            </div>
                          )}

                          {/* Dedicated real L/R stereo waveform canvas for Audio clips */}
                          {isAudioTrack && peaksL && peaksL.length > 0 ? (
                            <>
                              <StereoWaveform
                                waveformLeft={peaksL}
                                waveformRight={peaksR}
                                widthPx={widthPx}
                                heightPx={clipInnerH}
                                startFrac={startFrac}
                                endFrac={endFrac}
                                progressFrac={progressFrac}
                                muted={isClipMuted}
                              />
                              <span className="pointer-events-none absolute top-1 left-6 z-10 max-w-[calc(100%-28px)] truncate rounded bg-[#0a0f17]/75 px-1.5 py-0.5 text-[9px] font-medium text-[#cbd5e1]">
                                {clip.name}
                              </span>
                            </>
                          ) : (
                            <>
                              {peaks && peaks.length > 0 && (
                                <div className="pointer-events-none absolute inset-0 flex items-center gap-[1px] px-0.5 opacity-45">
                                  {peaks
                                    .slice(0, Math.min(peaks.length, Math.max(8, Math.floor(widthPx / 3))))
                                    .map((p, idx) => (
                                      <span
                                        key={idx}
                                        className="flex-1 rounded-full bg-current"
                                        style={{ height: `${Math.max(10, Math.round(p * 86))}%` }}
                                      />
                                    ))}
                                </div>
                              )}
                              <span
                                className={`relative z-10 truncate text-[10px] font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                                  isAudioTrack ? 'px-2 text-[#94a3b8]' : ''
                                }`}
                              >
                                {clip.name}
                              </span>
                            </>
                          )}

                          {/* Audio fade-in / fade-out visual ramps */}
                          {fadeInPct > 0 && (
                            <div
                              className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 bg-gradient-to-r from-black/65 to-transparent border-r border-[#22d3ee]/40"
                              style={{ width: `${fadeInPct}%` }}
                            />
                          )}
                          {fadeOutPct > 0 && (
                            <div
                              className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 bg-gradient-to-l from-black/65 to-transparent border-l border-[#22d3ee]/40"
                              style={{ width: `${fadeOutPct}%` }}
                            />
                          )}

                          {/* Keyframe diamond markers */}
                          {clip.keyframes &&
                            clip.keyframes.length > 0 &&
                            clip.keyframes.map((k) => {
                              const pct =
                                clip.duration > 0
                                  ? Math.max(2, Math.min(98, (k.time / clip.duration) * 100))
                                  : 0;
                              return (
                                <span
                                  key={k.id}
                                  style={{ left: `${pct}%` }}
                                  className="pointer-events-none absolute bottom-1 z-20 h-2 w-2 -translate-x-1/2 rotate-45 bg-amber-300 shadow-[0_0_4px_rgba(251,191,36,0.9)]"
                                />
                              );
                            })}

                          {/* Left real trim handle (touch + mouse Pointer Events) */}
                          {!isLocked && (
                            <div
                              title="Recortar inicio"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onSelectClip(clip.id);
                                setDragInfo({
                                  clipId: clip.id,
                                  mode: 'trim-left',
                                  startClientX: e.clientX,
                                  origStart: clip.start,
                                  origDuration: clip.duration,
                                  origInPoint: clip.inPoint || 0,
                                  sourceDuration: clip.sourceDuration || asset?.duration,
                                  speed: clip.speed || 1,
                                  track: clip.track,
                                });
                              }}
                              className="absolute left-0 top-0 bottom-0 z-20 w-2.5 cursor-ew-resize bg-white/0 hover:bg-[#2dd4bf]/70 transition-colors touch-none"
                            />
                          )}

                          {/* Right real trim handle (touch + mouse Pointer Events) */}
                          {!isLocked && (
                            <div
                              title="Recortar final"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onSelectClip(clip.id);
                                setDragInfo({
                                  clipId: clip.id,
                                  mode: 'trim-right',
                                  startClientX: e.clientX,
                                  origStart: clip.start,
                                  origDuration: clip.duration,
                                  origInPoint: clip.inPoint || 0,
                                  sourceDuration: clip.sourceDuration || asset?.duration,
                                  speed: clip.speed || 1,
                                  track: clip.track,
                                });
                              }}
                              className="absolute right-0 top-0 bottom-0 z-20 w-2.5 cursor-ew-resize bg-white/0 hover:bg-[#2dd4bf]/70 transition-colors touch-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Playhead line + glowing cyan timecode pill badge */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(34,211,238,0.85)]"
                style={{ left: `${playTime * pxPerSec}px` }}
              >
                <div className="absolute top-[2px] left-1/2 -translate-x-1/2 flex flex-col items-center">
                  <div className="rounded-md border border-[#22d3ee] bg-[#0b1922]/95 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold leading-none text-[#e0f9ff] shadow-[0_0_10px_rgba(34,211,238,0.5)] whitespace-nowrap">
                    {formatTimecode(playTime, false)}
                  </div>
                  <div className="h-0 w-0 border-l-[4px] border-r-[4px] border-t-[4px] border-l-transparent border-r-transparent border-t-[#22d3ee]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
