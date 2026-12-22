export type StudioSection =
  | 'home'
  | 'new-project'
  | 'projects'
  | 'library'
  | 'video'
  | 'audio'
  | 'images'
  | 'text'
  | 'elements'
  | 'templates'
  | 'ai'
  | 'settings';

export type AssetType = 'video' | 'image' | 'audio';
export type TrackType = 'video' | 'image' | 'text' | 'effect' | 'audio';
export type AspectRatio = '16:9' | '9:16' | '1:1';
export type BlendMode = 'source-over' | 'screen' | 'lighter' | 'overlay';
export type TransitionType =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'wipe-left'
  | 'wipe-right'
  | 'slide-up'
  | 'slide-left'
  | 'zoom-in';
export type ExportFormat = 'webm' | 'mp4-auto';

export interface ClipFilters {
  brightness: number; // 20..200 (%)
  contrast: number; // 20..200 (%)
  saturate: number; // 0..250 (%)
  temperature: number; // -100..100 (cool..warm)
  blur: number; // 0..12 (px)
  vignette: number; // 0..100 (%)
  grayscale: number; // 0..100 (%)
  preset?: string;
}

export interface ClipKeyframe {
  id: string;
  /** Time offset in seconds relative to clip start (0..duration) */
  time: number;
  scale?: number;
  opacity?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
}

export interface AudioEQ {
  /** Low shelf (120Hz) gain in dB (-12..12) */
  low: number;
  /** Mid peaking (1kHz) gain in dB (-12..12) */
  mid: number;
  /** High shelf (6kHz) gain in dB (-12..12) */
  high: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  displayName: string;
  type: AssetType;
  mimeType: string;
  size: number;
  url: string;
  file?: File;
  thumbnail?: string;
  /** Real captured video frame thumbnails for timeline filmstrip */
  filmstrip?: string[];
  duration: number;
  width?: number;
  height?: number;
  /** Decoded real audio peaks (0..1). Null when silent or unavailable — never synthetic. */
  waveform: number[] | null;
  /** Real decoded Left channel peaks (0..1) */
  waveformLeft?: number[] | null;
  /** Real decoded Right channel peaks (0..1); null when mono */
  waveformRight?: number[] | null;
  /** Real decoded audio channel count (1 = mono, 2+ = stereo) */
  channels?: number;
  hasAudio: boolean;
  fav: boolean;
  addedAt: string;
  source: 'local' | 'drive' | 'template';
  driveFileId?: string;
  /** True when loaded from a saved JSON without local file bytes attached yet */
  missingFile?: boolean;
}

export interface TimelineClip {
  id: string;
  assetId?: string;
  name: string;
  type: TrackType;
  track: TrackType;
  /** Position on the project timeline in seconds */
  start: number;
  /** Duration of the clip on the timeline in seconds */
  duration: number;
  /** Real media start offset (trim in-point) in seconds */
  inPoint: number;
  /** Original full media duration in seconds (for trim clamping) */
  sourceDuration?: number;
  /** Playback speed multiplier */
  speed: number;
  /** Audio volume (0..2, where 1 = 100%) */
  volume: number;
  muted: boolean;
  /** Audio fade-in duration in seconds */
  fadeIn?: number;
  /** Audio fade-out duration in seconds */
  fadeOut?: number;
  /** Real 3-band EQ gains in dB */
  eq?: AudioEQ;
  opacity: number;
  /** Transform controls for visual clips */
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  /** Real color correction & filters */
  filters?: ClipFilters;
  /** Entry/Exit transitions */
  transitionIn?: TransitionType;
  transitionInDuration?: number;
  transitionOut?: TransitionType;
  transitionOutDuration?: number;
  /** Keyframe animations (relative to clip start) */
  keyframes?: ClipKeyframe[];
  /** Text overlay properties */
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: '600' | '700' | '800';
  color?: string;
  bgColor?: string;
  bgOpacity?: number;
  textAlign?: 'left' | 'center' | 'right';
  textY?: number; // percentage 10..90
  textShadow?: boolean;
  /** WebGL Shader Effect properties */
  shaderId?: string;
  blendMode?: BlendMode;
  shaderSpeed?: number;
}

export interface TrackState {
  id: TrackType;
  label: string;
  shortLabel: string;
  muted: boolean;
  hidden: boolean;
  locked?: boolean;
}

export interface ProjectData {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  clips: TimelineClip[];
  /** Asset metadata snapshot (without blob URLs/File objects) for relinking */
  assetManifest: Array<{
    id: string;
    name: string;
    displayName: string;
    type: AssetType;
    duration: number;
    mimeType: string;
    size: number;
    width?: number;
    height?: number;
    source: 'local' | 'drive' | 'template';
    url?: string;
    driveFileId?: string;
  }>;
  trackStates: Record<TrackType, { muted: boolean; hidden: boolean; locked?: boolean }>;
  trackOrder?: TrackType[];
  thumbnail?: string;
  updatedAt: string;
  createdAt: string;
}

export interface StudioSettings {
  defaultAspectRatio: AspectRatio;
  defaultExportBitrate: number;
  defaultExportFps: 24 | 30 | 60;
  defaultExportFormat: ExportFormat;
  snapEnabled: boolean;
  autosaveEnabled: boolean;
}

export interface TextPreset {
  id: string;
  name: string;
  previewText: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: '600' | '700' | '800';
  color: string;
  bgColor: string;
  bgOpacity: number;
  textY: number;
  textShadow: boolean;
}

export type TemplateCategory = 'cinematica' | 'texto-moderno' | 'editorial';

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  aspectRatio: AspectRatio;
  category?: TemplateCategory;
  previewHeadline?: string;
  previewAccent?: string;
  thumbnail: string;
  clips: Omit<TimelineClip, 'id'>[];
  imageAsset?: {
    id: string;
    name: string;
    displayName: string;
    url: string;
    width: number;
    height: number;
  };
}

export const ASPECT_DIMENSIONS: Record<AspectRatio, { width: number; height: number; label: string }> = {
  '16:9': { width: 1920, height: 1080, label: 'Horizontal · 1920 × 1080' },
  '9:16': { width: 1080, height: 1920, label: 'Vertical · 1080 × 1920' },
  '1:1': { width: 1080, height: 1080, label: 'Cuadrado · 1080 × 1080' },
};
