import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Menu } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  ASPECT_DIMENSIONS,
  type AspectRatio,
  type ExportFormat,
  type MediaAsset,
  type ProjectData,
  type ProjectTemplate,
  type StudioSection,
  type StudioSettings,
  type TextPreset,
  type TimelineClip,
  type TrackType,
} from './types/studio';
import { createAssetFromFile, generateId } from './utils/media';
import {
  clearAssetBlobs,
  deleteAssetBlob,
  loadAssetBlob,
  saveAssetBlob,
} from './utils/assetStore';
import {
  DEFAULT_TRACK_STATES,
  clearAllStudioStorage,
  deleteProjectById,
  getActiveProjectId,
  loadProjects,
  loadSettings,
  saveSettings,
  upsertProject,
} from './utils/storage';
import { googleSignIn, initAuth, logoutGoogle } from './utils/firebase';
import { uploadJsonToDrive } from './utils/workspaceApi';
import { exportTimelineToWebM } from './utils/exportVideo';
import type { ShaderPreset } from './utils/shaders';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { ProjectsView } from './components/ProjectsView';
import { EditorWorkspace, type LibraryTab } from './components/EditorWorkspace';
import { AIToolsView } from './components/AIToolsView';
import { SettingsView } from './components/SettingsView';
import { WorkspaceView } from './components/WorkspaceView';
import { ConfirmModal } from './components/ConfirmModal';
import { ExportModal } from './components/ExportModal';
import { BrandLogo } from './components/BrandLogo';

const EDITOR_SECTION_TO_TAB: Partial<Record<StudioSection, LibraryTab>> = {
  library: 'all',
  video: 'video',
  audio: 'audio',
  images: 'image',
  text: 'text',
  elements: 'elements',
  templates: 'templates',
};

interface ToastState {
  id: number;
  message: string;
  tone: 'ok' | 'err' | 'info';
}

export default function App() {
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [projects, setProjects] = useState<ProjectData[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => getActiveProjectId() || generateId());
  const [projectName, setProjectName] = useState<string>('Proyecto sin título');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadSettings().defaultAspectRatio);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [trackStates, setTrackStates] = useState<
    Record<TrackType, { muted: boolean; hidden: boolean; locked?: boolean }>
  >(() => ({ ...DEFAULT_TRACK_STATES }));
  const [trackOrder, setTrackOrder] = useState<TrackType[]>([
    'video',
    'image',
    'text',
    'effect',
    'audio',
  ]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [section, setSection] = useState<StudioSection>('home');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarSide, setSidebarSide] = useState<'left' | 'right'>(() => {
    try {
      return localStorage.getItem('dlms_sidebar_side_v1') === 'right' ? 'right' : 'left';
    } catch {
      return 'left';
    }
  });

  // Playback state
  const [playTime, setPlayTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const [masterMuted, setMasterMuted] = useState(false);

  // Undo / redo history
  const [historyPast, setHistoryPast] = useState<TimelineClip[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<TimelineClip[][]>([]);

  // Google Workspace Auth state (token kept strictly in memory)
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);

  // Confirm modal
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    danger?: boolean;
    action: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    action: () => {},
  });

  // Export modal state
  const [exportState, setExportState] = useState<{
    open: boolean;
    exporting: boolean;
    progress: number;
    total: number;
    phase: string;
    audioTracks: number;
    error: string | null;
    downloadUrl: string | null;
    fileName: string;
    formatLabel: string;
  }>({
    open: false,
    exporting: false,
    progress: 0,
    total: 0,
    phase: '',
    audioTracks: 0,
    error: null,
    downloadUrl: null,
    fileName: 'exportacion.webm',
    formatLabel: 'WebM',
  });
  const exportAbortRef = useRef<AbortController | null>(null);

  const notify = useCallback((message: string, tone: 'ok' | 'err' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  // Initialize Firebase Auth listener
  useEffect(() => {
    const unsub = initAuth(
      (u, token) => {
        setUser(u);
        setAccessToken(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
      }
    );
    return () => unsub();
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    try {
      const { user: signedUser, accessToken: token } = await googleSignIn();
      setUser(signedUser);
      setAccessToken(token);
      notify(`Conectado como ${signedUser.email}`, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      notify(msg, 'err');
    }
  }, [notify]);

  const handleGoogleLogout = useCallback(async () => {
    await logoutGoogle();
    setUser(null);
    setAccessToken(null);
    notify('Sesión de Google cerrada', 'info');
  }, [notify]);

  const handleAuthExpired = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    notify('Tu sesión de Google expiró. Vuelve a conectar tu cuenta.', 'err');
  }, [notify]);

  const buildCurrentProjectData = useCallback((): ProjectData => {
    const thumbAsset = assets.find((a) => a.thumbnail && !a.missingFile);
    const existing = projects.find((p) => p.id === activeProjectId);
    return {
      id: activeProjectId,
      name: projectName.trim() || 'Proyecto sin título',
      aspectRatio,
      clips,
      assetManifest: assets.map((a) => ({
        id: a.id,
        name: a.name,
        displayName: a.displayName,
        type: a.type,
        duration: a.duration,
        mimeType: a.mimeType,
        size: a.size,
        width: a.width,
        height: a.height,
        source: a.source,
        url: a.source === 'template' ? a.url : undefined,
        driveFileId: a.driveFileId,
      })),
      trackStates,
      trackOrder,
      thumbnail: thumbAsset?.thumbnail || existing?.thumbnail,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [activeProjectId, projectName, aspectRatio, clips, assets, trackStates, trackOrder, projects]);

  const saveCurrentProject = useCallback(
    (showToast = true) => {
      const data = buildCurrentProjectData();
      const next = upsertProject(data);
      setProjects(next);
      if (showToast) notify('Proyecto guardado localmente', 'ok');
    },
    [buildCurrentProjectData, notify]
  );

  // Debounced autosave
  useEffect(() => {
    if (!settings.autosaveEnabled) return;
    if (clips.length === 0 && assets.length === 0) return;
    const timer = window.setTimeout(() => {
      const data = buildCurrentProjectData();
      setProjects(upsertProject(data));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [clips, assets, projectName, aspectRatio, trackStates, settings.autosaveEnabled, buildCurrentProjectData]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) return;
    const endDuration = Math.max(
      1,
      ...clips.map((c) => c.start + c.duration)
    );
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setPlayTime((prev) => {
        const next = prev + dt;
        if (next >= endDuration) {
          setIsPlaying(false);
          return endDuration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, clips]);

  const pushHistory = useCallback((snapshot: TimelineClip[]) => {
    setHistoryPast((prev) => [...prev.slice(-29), snapshot]);
    setHistoryFuture([]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((future) => [clips, ...future.slice(0, 29)]);
      setClips(previous);
      return past.slice(0, -1);
    });
  }, [clips]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((past) => [...past.slice(-29), clips]);
      setClips(next);
      return future.slice(1);
    });
  }, [clips]);

  const handleUpdateClip = useCallback(
    (id: string, patch: Partial<TimelineClip>, commitHistory = true) => {
      const target = clips.find((c) => c.id === id);
      if (target && trackStates[target.track]?.locked) {
        if (commitHistory) {
          notify('La pista está bloqueada. Desbloquéala para editar este clip.', 'info');
        }
        return;
      }
      if (commitHistory) {
        pushHistory(clips);
      }
      setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    },
    [clips, trackStates, pushHistory, notify]
  );

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      notify(`Procesando ${list.length} archivo(s) real(es)…`, 'info');
      const created: MediaAsset[] = [];
      for (const file of list) {
        const asset = await createAssetFromFile(file, 'local');
        if (asset) {
          created.push(asset);
          void saveAssetBlob(asset.id, file, { name: file.name, type: file.type });
        }
      }
      if (created.length === 0) {
        notify('Ninguno de los archivos seleccionados es compatible.', 'err');
        return;
      }
      setAssets((prev) => [...created, ...prev]);
      notify(`${created.length} archivo(s) guardado(s) en biblioteca local`, 'ok');
      if (section === 'home') {
        setLibraryTab('all');
        setSection('library');
      }
    },
    [notify, section]
  );

  const handleImportRecordedAudio = useCallback(
    async (blob: Blob, label?: string) => {
      const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('wav') ? 'wav' : 'webm';
      const name = label || `voz-en-off-${new Date().toTimeString().slice(0, 8).replace(/:/g, '-')}.${ext}`;
      const file = new File([blob], name, { type: blob.type || 'audio/webm' });
      const asset = await createAssetFromFile(file, 'local');
      if (!asset) {
        notify('No se pudo procesar el audio grabado.', 'err');
        return;
      }
      void saveAssetBlob(asset.id, file, { name: file.name, type: file.type });
      setAssets((prev) => [asset, ...prev]);
      const start = Number(playTime.toFixed(2));
      const newClip: TimelineClip = {
        id: generateId(),
        assetId: asset.id,
        name: asset.displayName,
        type: 'audio',
        track: 'audio',
        start,
        duration: Math.max(0.4, Number(asset.duration.toFixed(2))),
        inPoint: 0,
        sourceDuration: asset.duration,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0,
        fadeOut: 0,
        eq: { low: 0, mid: 0, high: 0 },
        opacity: 1,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      };
      pushHistory(clips);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
      notify('Voz en off añadida a la pista de audio', 'ok');
    },
    [clips, notify, playTime, pushHistory]
  );

  const handleRelinkAsset = useCallback(
    async (assetId: string, file: File) => {
      const fresh = await createAssetFromFile(file, 'local');
      if (!fresh) {
        notify('El archivo seleccionado no es compatible.', 'err');
        return;
      }
      void saveAssetBlob(assetId, file, { name: file.name, type: file.type });
      setAssets((prev) =>
        prev.map((a) =>
          a.id === assetId
            ? {
                ...fresh,
                id: assetId,
                fav: a.fav,
                missingFile: false,
              }
            : a
        )
      );
      notify(`Archivo "${fresh.displayName}" re-vinculado y guardado`, 'ok');
    },
    [notify]
  );

  const handleAddAssetClip = useCallback(
    (asset: MediaAsset, startAt?: number) => {
      const track: TrackType = asset.type;
      const trackClips = clips.filter((c) => c.track === track);
      const defaultStart =
        trackClips.length > 0 ? Math.max(...trackClips.map((c) => c.start + c.duration)) : playTime;
      const start = startAt !== undefined ? startAt : Number(defaultStart.toFixed(2));
      const newClip: TimelineClip = {
        id: generateId(),
        assetId: asset.id,
        name: asset.displayName,
        type: track,
        track,
        start,
        duration: Math.max(0.5, Number(asset.duration.toFixed(2))),
        inPoint: 0,
        sourceDuration: asset.type === 'image' ? undefined : asset.duration,
        speed: 1,
        volume: 1,
        muted: false,
        opacity: 1,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      };
      pushHistory(clips);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    },
    [clips, playTime, pushHistory]
  );

  const handleAddTextPresetClip = useCallback(
    (preset: TextPreset, startAt?: number) => {
      const newClip: TimelineClip = {
        id: generateId(),
        name: preset.name,
        type: 'text',
        track: 'text',
        start: startAt !== undefined ? startAt : Number(playTime.toFixed(2)),
        duration: 4,
        inPoint: 0,
        speed: 1,
        volume: 1,
        muted: false,
        opacity: 1,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        text: preset.previewText,
        fontSize: preset.fontSize,
        fontFamily: preset.fontFamily,
        fontWeight: preset.fontWeight,
        color: preset.color,
        bgColor: preset.bgColor,
        bgOpacity: preset.bgOpacity,
        textAlign: 'center',
        textY: preset.textY,
        textShadow: preset.textShadow,
      };
      pushHistory(clips);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    },
    [clips, playTime, pushHistory]
  );

  const handleAddCustomTextClip = useCallback(
    (text: string, label = 'Título', duration = 4) => {
      const newClip: TimelineClip = {
        id: generateId(),
        name: label,
        type: 'text',
        track: 'text',
        start: Number(playTime.toFixed(2)),
        duration,
        inPoint: 0,
        speed: 1,
        volume: 1,
        muted: false,
        opacity: 1,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        text,
        fontSize: 44,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: '700',
        color: '#ffffff',
        bgColor: '#090b0f',
        bgOpacity: 0.65,
        textAlign: 'center',
        textY: 82,
        textShadow: true,
      };
      pushHistory(clips);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
      if (!EDITOR_SECTION_TO_TAB[section]) {
        setLibraryTab('text');
        setSection('library');
      }
    },
    [clips, playTime, pushHistory, section]
  );

  const handleAddSubtitleSegments = useCallback(
    (segments: Array<{ start: number; end: number; text: string }>, baseStart = 0) => {
      if (!segments.length) return;
      if (trackStates.text.locked) {
        notify('La pista de texto está bloqueada. Desbloquéala para insertar subtítulos.', 'info');
        return;
      }
      const newClips: TimelineClip[] = segments.map((seg, idx) => ({
        id: generateId(),
        name: `Sub ${idx + 1}`,
        type: 'text',
        track: 'text',
        start: Number((baseStart + seg.start).toFixed(2)),
        duration: Math.max(0.4, Number((seg.end - seg.start).toFixed(2))),
        inPoint: 0,
        speed: 1,
        volume: 1,
        muted: false,
        opacity: 1,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        text: seg.text,
        fontSize: 32,
        fontFamily: 'DM Sans',
        fontWeight: '700',
        color: '#ffffff',
        bgColor: '#090b0f',
        bgOpacity: 0.72,
        textAlign: 'center',
        textY: 86,
        textShadow: true,
        transitionIn: 'fade',
        transitionInDuration: 0.2,
        transitionOut: 'fade',
        transitionOutDuration: 0.2,
      }));
      pushHistory(clips);
      setClips((prev) => [...prev, ...newClips]);
      setSelectedClipId(newClips[0].id);
      notify(`${newClips.length} subtítulo(s) añadido(s) a la línea de tiempo`, 'ok');
    },
    [clips, notify, pushHistory, trackStates.text.locked]
  );

  const handleAddShaderClip = useCallback(
    (preset: ShaderPreset, startAt?: number) => {
      const newClip: TimelineClip = {
        id: generateId(),
        name: preset.name,
        type: 'effect',
        track: 'effect',
        start: startAt !== undefined ? startAt : Number(playTime.toFixed(2)),
        duration: 5,
        inPoint: 0,
        speed: 1,
        volume: 1,
        muted: false,
        opacity: 0.55,
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        shaderId: preset.id,
        blendMode: 'screen',
        shaderSpeed: 1,
      };
      pushHistory(clips);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    },
    [clips, playTime, pushHistory]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    const target = selectedClipId
      ? clips.find((c) => c.id === selectedClipId)
      : clips.find((c) => playTime > c.start + 0.1 && playTime < c.start + c.duration - 0.1);
    if (!target) {
      notify('Coloca el cabezal sobre el clip que deseas dividir.', 'info');
      return;
    }
    if (trackStates[target.track]?.locked) {
      notify('La pista está bloqueada. Desbloquéala para dividir el clip.', 'info');
      return;
    }
    if (playTime <= target.start + 0.15 || playTime >= target.start + target.duration - 0.15) {
      notify('El cabezal debe estar dentro del clip para dividirlo.', 'info');
      return;
    }
    const leftDur = Number((playTime - target.start).toFixed(3));
    const rightDur = Number((target.duration - leftDur).toFixed(3));
    const isMedia = target.track === 'video' || target.track === 'audio';
    const rightInPoint = isMedia
      ? Number(((target.inPoint || 0) + leftDur * (target.speed || 1)).toFixed(3))
      : 0;

    const rightClip: TimelineClip = {
      ...target,
      id: generateId(),
      name: `${target.name} (parte 2)`,
      start: Number(playTime.toFixed(3)),
      duration: rightDur,
      inPoint: rightInPoint,
    };

    pushHistory(clips);
    setClips((prev) =>
      prev.flatMap((c) =>
        c.id === target.id ? [{ ...c, duration: leftDur }, rightClip] : [c]
      )
    );
    setSelectedClipId(rightClip.id);
    notify('Clip dividido en el cabezal', 'ok');
  }, [clips, selectedClipId, playTime, trackStates, pushHistory, notify]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClipId) return;
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target) return;
    if (trackStates[target.track]?.locked) {
      notify('La pista está bloqueada. Desbloquéala para duplicar el clip.', 'info');
      return;
    }
    const clone: TimelineClip = {
      ...target,
      id: generateId(),
      name: `${target.name} (copia)`,
      start: Number((target.start + target.duration + 0.2).toFixed(2)),
    };
    pushHistory(clips);
    setClips((prev) => [...prev, clone]);
    setSelectedClipId(clone.id);
  }, [clips, selectedClipId, trackStates, pushHistory, notify]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    const target = clips.find((c) => c.id === selectedClipId);
    if (target && trackStates[target.track]?.locked) {
      notify('La pista está bloqueada. Desbloquéala para eliminar el clip.', 'info');
      return;
    }
    pushHistory(clips);
    setClips((prev) => prev.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
  }, [clips, selectedClipId, trackStates, pushHistory, notify]);

  const handleCreateProject = useCallback(
    (ratio: AspectRatio) => {
      setIsPlaying(false);
      setPlayTime(0);
      setActiveProjectId(generateId());
      setProjectName('Nuevo proyecto');
      setAspectRatio(ratio);
      setClips([]);
      setAssets([]);
      setTrackStates({ ...DEFAULT_TRACK_STATES });
      setTrackOrder(['video', 'image', 'text', 'effect', 'audio']);
      setSelectedClipId(null);
      setHistoryPast([]);
      setHistoryFuture([]);
      setLibraryTab('all');
      setSection('library');
    },
    []
  );

  const handleOpenTemplate = useCallback(
    (tpl: ProjectTemplate) => {
      setIsPlaying(false);
      setPlayTime(0);
      setActiveProjectId(generateId());
      setProjectName(tpl.name);
      setAspectRatio(tpl.aspectRatio);
      const nextAssets: MediaAsset[] = [];
      if (tpl.imageAsset) {
        nextAssets.push({
          id: tpl.imageAsset.id,
          name: tpl.imageAsset.name,
          displayName: tpl.imageAsset.displayName,
          type: 'image',
          mimeType: 'image/jpeg',
          size: 0,
          url: tpl.imageAsset.url,
          thumbnail: tpl.imageAsset.url,
          duration: 10,
          width: tpl.imageAsset.width,
          height: tpl.imageAsset.height,
          waveform: null,
          hasAudio: false,
          fav: false,
          addedAt: new Date().toISOString(),
          source: 'template',
        });
      }
      setAssets(nextAssets);
      setClips(tpl.clips.map((c) => ({ ...c, id: generateId() })));
      setTrackStates({ ...DEFAULT_TRACK_STATES });
      setTrackOrder(['video', 'image', 'text', 'effect', 'audio']);
      setSelectedClipId(null);
      setHistoryPast([]);
      setHistoryFuture([]);
      setLibraryTab('all');
      setSection('library');
      notify(`Plantilla "${tpl.name}" cargada`, 'ok');
    },
    [notify]
  );

  const handleLoadProjectData = useCallback((proj: ProjectData) => {
    setIsPlaying(false);
    setPlayTime(0);
    setActiveProjectId(proj.id);
    setProjectName(proj.name);
    setAspectRatio(proj.aspectRatio || '16:9');
    setClips(proj.clips || []);
    setTrackStates(proj.trackStates || { ...DEFAULT_TRACK_STATES });
    setTrackOrder(
      Array.isArray(proj.trackOrder) && proj.trackOrder.length === 5
        ? proj.trackOrder
        : ['video', 'image', 'text', 'effect', 'audio']
    );
    const restoredAssets: MediaAsset[] = (proj.assetManifest || []).map((m) => ({
      id: m.id,
      name: m.name,
      displayName: m.displayName,
      type: m.type,
      mimeType: m.mimeType,
      size: m.size,
      url: m.source === 'template' && m.url ? m.url : '',
      thumbnail: m.source === 'template' && m.url ? m.url : undefined,
      duration: m.duration,
      width: m.width,
      height: m.height,
      waveform: null,
      hasAudio: false,
      fav: false,
      addedAt: proj.updatedAt,
      source: m.source,
      driveFileId: m.driveFileId,
      missingFile: m.source !== 'template',
    }));
    setAssets(restoredAssets);
    setSelectedClipId(null);
    setHistoryPast([]);
    setHistoryFuture([]);
    setLibraryTab('all');
    setSection('library');

    // Automatically rehydrate local media blobs persisted in IndexedDB
    const localIds = (proj.assetManifest || []).filter((m) => m.source !== 'template').map((m) => m.id);
    if (localIds.length > 0) {
      void (async () => {
        let restoredCount = 0;
        for (const assetId of localIds) {
          const file = await loadAssetBlob(assetId);
          if (!file) continue;
          const fresh = await createAssetFromFile(file, 'local');
          if (!fresh) continue;
          restoredCount++;
          setAssets((prev) =>
            prev.map((a) =>
              a.id === assetId ? { ...fresh, id: assetId, fav: a.fav, missingFile: false } : a
            )
          );
        }
        if (restoredCount > 0) {
          notify(`${restoredCount} archivo(s) local(es) restaurado(s) automáticamente`, 'ok');
        }
      })();
    }
  }, [notify]);

  const handleSelectSection = useCallback(
    (next: StudioSection) => {
      if (next === 'new-project') {
        handleCreateProject(settings.defaultAspectRatio);
        return;
      }
      const mappedTab = EDITOR_SECTION_TO_TAB[next];
      if (mappedTab) {
        setLibraryTab(mappedTab);
      }
      setSection(next);
    },
    [handleCreateProject, settings.defaultAspectRatio]
  );

  const handleStartExport = useCallback(async () => {
    if (clips.length === 0) {
      notify('Añade al menos un clip antes de exportar.', 'info');
      return;
    }
    setIsPlaying(false);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const cleanName =
      projectName
        .toLowerCase()
        .replace(/[^a-z0-9áéíóúñ_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'video-studio';
    const targetFormat = settings.defaultExportFormat || 'webm';
    const targetFps = settings.defaultExportFps || 30;
    const initialExt = targetFormat === 'mp4-auto' ? 'mp4' : 'webm';
    const initialLabel = initialExt.toUpperCase();

    setExportState({
      open: true,
      exporting: true,
      progress: 0,
      total: Math.max(0.5, ...clips.map((c) => c.start + c.duration)),
      phase: `Preparando exportación ${targetFps} fps…`,
      audioTracks: 0,
      error: null,
      downloadUrl: null,
      fileName: `digital-lang-ms-${cleanName}.${initialExt}`,
      formatLabel: initialLabel,
    });

    try {
      const result = await exportTimelineToWebM({
        projectName,
        aspectRatio,
        bitrate: settings.defaultExportBitrate,
        fps: targetFps,
        preferredFormat: targetFormat,
        clips,
        assets,
        trackStates,
        trackOrder,
        masterVolume,
        masterMuted,
        signal: controller.signal,
        onProgress: (info) => {
          setExportState((prev) => ({
            ...prev,
            progress: info.current,
            total: info.total,
            phase: info.phase,
            audioTracks: info.audioTracks,
          }));
        },
      });
      const url = URL.createObjectURL(result.blob);
      const actualLabel = result.extension.toUpperCase();
      setExportState((prev) => ({
        ...prev,
        exporting: false,
        progress: prev.total,
        phase: result.usedFallbackToWebm
          ? 'Tu navegador no codifica MP4 nativo; exportado como WebM real'
          : 'Listo para descargar',
        downloadUrl: url,
        fileName: `digital-lang-ms-${cleanName}.${result.extension}`,
        formatLabel: actualLabel,
      }));
      notify(
        result.usedFallbackToWebm
          ? `Exportado como WebM (${result.fps} fps)`
          : `Exportación ${actualLabel} (${result.fps} fps) completada`,
        'ok'
      );
    } catch (err) {
      setExportState((prev) => ({
        ...prev,
        exporting: false,
        error: err instanceof Error ? err.message : 'No se pudo exportar el vídeo.',
      }));
    } finally {
      exportAbortRef.current = null;
    }
  }, [
    clips,
    projectName,
    aspectRatio,
    settings.defaultExportBitrate,
    settings.defaultExportFps,
    settings.defaultExportFormat,
    assets,
    trackStates,
    trackOrder,
    masterVolume,
    masterMuted,
    notify,
  ]);

  const handleRequestUploadActiveToDrive = useCallback(() => {
    if (!accessToken) {
      setWorkspaceOpen(true);
      return;
    }
    setConfirmState({
      open: true,
      title: 'Guardar proyecto en Google Drive',
      description: `Se creará un archivo JSON con los datos y recortes de "${projectName}" en tu Google Drive.`,
      confirmLabel: 'Subir a Drive',
      action: () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        const data = buildCurrentProjectData();
        const fileName = `digital-lang-ms-${data.name
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/gi, '-')}.json`;
        uploadJsonToDrive(accessToken, fileName, JSON.stringify(data, null, 2))
          .then(() => notify(`"${fileName}" guardado en Google Drive`, 'ok'))
          .catch((err) => {
            notify(
              err instanceof Error ? err.message : 'Error al subir el proyecto a Drive.',
              'err'
            );
          });
      },
    });
  }, [accessToken, projectName, buildCurrentProjectData, notify]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isEditingText) return;

      if (e.code === 'Space' && EDITOR_SECTION_TO_TAB[section]) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && EDITOR_SECTION_TO_TAB[section]) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentProject(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId && EDITOR_SECTION_TO_TAB[section]) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'ArrowLeft' && EDITOR_SECTION_TO_TAB[section]) {
        e.preventDefault();
        setPlayTime((t) => Math.max(0, t - 0.5));
      } else if (e.key === 'ArrowRight' && EDITOR_SECTION_TO_TAB[section]) {
        e.preventDefault();
        setPlayTime((t) => t + 0.5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [section, selectedClipId, handleSplitAtPlayhead, saveCurrentProject, handleUndo, handleRedo, handleDeleteSelected]);

  const inEditorView = Boolean(EDITOR_SECTION_TO_TAB[section]);

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-[#0a0d12] text-[#edf1f7] ${
        sidebarSide === 'right' ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      <Sidebar
        activeSection={section}
        onSelectSection={handleSelectSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        side={sidebarSide}
        onToggleSide={() => {
          setSidebarSide((prev) => {
            const next = prev === 'left' ? 'right' : 'left';
            try {
              localStorage.setItem('dlms_sidebar_side_v1', next);
            } catch {
              // ignore
            }
            return next;
          });
        }}
        user={user}
        onOpenWorkspace={() => setWorkspaceOpen(true)}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onGoogleLogout={() => void handleGoogleLogout()}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#1c2330] bg-[#0c0f15] px-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú"
            className="rounded-lg p-1.5 text-[#cbd5e1] hover:bg-[#192130]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandLogo />
          <button
            type="button"
            onClick={() => setWorkspaceOpen(true)}
            aria-label="Google Workspace"
            className="rounded-lg p-1.5 text-[#38bdf8] hover:bg-[#192130]"
          >
            <Cloud className="h-5 w-5" />
          </button>
        </header>

        {/* Main Content View */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {section === 'home' && (
            <HomeView
              projects={projects}
              defaultAspectRatio={settings.defaultAspectRatio}
              onCreateProject={handleCreateProject}
              onOpenProject={handleLoadProjectData}
              onDeleteProject={(proj) => {
                setConfirmState({
                  open: true,
                  title: 'Eliminar proyecto',
                  description: `¿Seguro que deseas eliminar "${proj.name}" de este navegador? Esta acción no se puede deshacer.`,
                  confirmLabel: 'Eliminar',
                  danger: true,
                  action: () => {
                    setConfirmState((prev) => ({ ...prev, open: false }));
                    setProjects(deleteProjectById(proj.id));
                    notify('Proyecto eliminado', 'info');
                  },
                });
              }}
              onOpenTemplate={handleOpenTemplate}
              onImportFiles={(files) => void handleImportFiles(files)}
              onNavigate={handleSelectSection}
              onOpenWorkspace={() => setWorkspaceOpen(true)}
            />
          )}

          {section === 'projects' && (
            <ProjectsView
              projects={projects}
              activeProjectId={activeProjectId}
              isGoogleSignedIn={Boolean(user && accessToken)}
              onCreateProject={handleCreateProject}
              onOpenProject={handleLoadProjectData}
              onRenameProject={(id, name) => {
                const updated = projects.map((p) =>
                  p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p
                );
                const target = updated.find((p) => p.id === id);
                if (target) setProjects(upsertProject(target));
                if (id === activeProjectId) setProjectName(name);
              }}
              onDuplicateProject={(proj) => {
                const copy: ProjectData = {
                  ...proj,
                  id: generateId(),
                  name: `${proj.name} (copia)`,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };
                setProjects(upsertProject(copy));
                notify('Proyecto duplicado', 'ok');
              }}
              onDeleteProject={(proj) => {
                setConfirmState({
                  open: true,
                  title: 'Eliminar proyecto',
                  description: `¿Seguro que deseas eliminar "${proj.name}" de este navegador? Esta acción no se puede deshacer.`,
                  confirmLabel: 'Eliminar',
                  danger: true,
                  action: () => {
                    setConfirmState((prev) => ({ ...prev, open: false }));
                    setProjects(deleteProjectById(proj.id));
                    notify('Proyecto eliminado', 'info');
                  },
                });
              }}
              onImportProjectJson={(file) => {
                file
                  .text()
                  .then((text) => {
                    const parsed = JSON.parse(text) as ProjectData;
                    if (!parsed.id || !Array.isArray(parsed.clips)) {
                      throw new Error('Formato de proyecto no válido.');
                    }
                    setProjects(upsertProject(parsed));
                    handleLoadProjectData(parsed);
                    notify(`Proyecto "${parsed.name}" importado`, 'ok');
                  })
                  .catch((err) =>
                    notify(err instanceof Error ? err.message : 'JSON inválido.', 'err')
                  );
              }}
              onRequestUploadActiveToDrive={handleRequestUploadActiveToDrive}
            />
          )}

          {inEditorView && (
            <EditorWorkspace
              section={section}
              libraryTab={libraryTab}
              onChangeLibraryTab={setLibraryTab}
              projectName={projectName}
              onChangeProjectName={setProjectName}
              aspectRatio={aspectRatio}
              onChangeAspectRatio={(nextRatio) => {
                setAspectRatio(nextRatio);
                const maxOffsetX = nextRatio === '9:16' ? 50 : nextRatio === '1:1' ? 65 : 85;
                const minY = nextRatio === '9:16' ? 12 : 10;
                const maxY = nextRatio === '9:16' ? 88 : 90;
                setClips((prev) =>
                  prev.map((c) => {
                    if (c.track !== 'text') return c;
                    const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, c.offsetX || 0));
                    const clampedY = Math.max(minY, Math.min(maxY, c.textY ?? 50));
                    if (clampedX === (c.offsetX || 0) && clampedY === (c.textY ?? 50)) return c;
                    return { ...c, offsetX: clampedX, textY: clampedY };
                  })
                );
                notify(`Resolución cambiada a ${nextRatio} (${ASPECT_DIMENSIONS[nextRatio].width}×${ASPECT_DIMENSIONS[nextRatio].height})`, 'info');
              }}
              assets={assets}
              clips={clips}
              trackStates={trackStates}
              selectedClipId={selectedClipId}
              onSelectClip={setSelectedClipId}
              playTime={playTime}
              onChangePlayTime={setPlayTime}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onStop={() => {
                setIsPlaying(false);
                setPlayTime(0);
              }}
              masterVolume={masterVolume}
              masterMuted={masterMuted}
              onChangeMasterVolume={(v) => {
                setMasterVolume(v);
                if (v > 0 && masterMuted) setMasterMuted(false);
              }}
              onToggleMasterMute={() => setMasterMuted((m) => !m)}
              snapEnabled={settings.snapEnabled}
              onToggleSnap={() => {
                const next = { ...settings, snapEnabled: !settings.snapEnabled };
                setSettings(next);
                saveSettings(next);
              }}
              exportBitrate={settings.defaultExportBitrate}
              onChangeExportBitrate={(b) => {
                const next = { ...settings, defaultExportBitrate: b };
                setSettings(next);
                saveSettings(next);
              }}
              exportFps={settings.defaultExportFps || 30}
              onChangeExportFps={(fps) => {
                const next = { ...settings, defaultExportFps: fps };
                setSettings(next);
                saveSettings(next);
              }}
              exportFormat={settings.defaultExportFormat || 'webm'}
              onChangeExportFormat={(fmt: ExportFormat) => {
                const next = { ...settings, defaultExportFormat: fmt };
                setSettings(next);
                saveSettings(next);
              }}
              trackOrder={trackOrder}
              onChangeTrackOrder={setTrackOrder}
              canUndo={historyPast.length > 0}
              canRedo={historyFuture.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onImportFiles={(files) => void handleImportFiles(files)}
              onImportRecordedAudio={(blob, label) => void handleImportRecordedAudio(blob, label)}
              onAddSubtitleSegments={handleAddSubtitleSegments}
              onRelinkAsset={(id, file) => void handleRelinkAsset(id, file)}
              onToggleFavAsset={(id) =>
                setAssets((prev) => prev.map((a) => (a.id === id ? { ...a, fav: !a.fav } : a)))
              }
              onDeleteAsset={(id) => {
                setAssets((prev) => prev.filter((a) => a.id !== id));
                void deleteAssetBlob(id);
                notify('Recurso quitado de la biblioteca', 'info');
              }}
              onAddAssetClip={handleAddAssetClip}
              onAddTextPresetClip={handleAddTextPresetClip}
              onAddQuickTextClip={() => handleAddCustomTextClip('Nuevo título', 'Título')}
              onAddShaderClip={handleAddShaderClip}
              onOpenTemplate={handleOpenTemplate}
              onUpdateClip={handleUpdateClip}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              onToggleTrackMute={(track) =>
                setTrackStates((prev) => ({
                  ...prev,
                  [track]: { ...prev[track], muted: !prev[track].muted },
                }))
              }
              onToggleTrackHide={(track) =>
                setTrackStates((prev) => ({
                  ...prev,
                  [track]: { ...prev[track], hidden: !prev[track].hidden },
                }))
              }
              onToggleTrackLock={(track) =>
                setTrackStates((prev) => ({
                  ...prev,
                  [track]: { ...prev[track], locked: !prev[track].locked },
                }))
              }
              onNotify={notify}
              onSaveProject={() => saveCurrentProject(true)}
              onStartExport={() => void handleStartExport()}
              onOpenWorkspace={() => setWorkspaceOpen(true)}
            />
          )}

          {section === 'ai' && (
            <AIToolsView
              assets={assets}
              projects={projects}
              onAddTextClip={(text, label, duration) =>
                handleAddCustomTextClip(text, label, duration)
              }
              onAddAssetToTimeline={(asset) => {
                handleAddAssetClip(asset);
                setLibraryTab('all');
                setSection('library');
              }}
              onOpenProject={handleLoadProjectData}
              onNotify={notify}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={(patch) => {
                const next = { ...settings, ...patch };
                setSettings(next);
                saveSettings(next);
              }}
              user={user}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleLogout={() => void handleGoogleLogout()}
              onOpenWorkspace={() => setWorkspaceOpen(true)}
              onRequestClearStorage={() => {
                setConfirmState({
                  open: true,
                  title: 'Borrar proyectos locales',
                  description:
                    'Se eliminarán todos los proyectos y preferencias guardadas en este navegador.',
                  confirmLabel: 'Borrar todo',
                  danger: true,
                  action: () => {
                    setConfirmState((prev) => ({ ...prev, open: false }));
                    clearAllStudioStorage();
                    void clearAssetBlobs();
                    setProjects([]);
                    notify('Almacenamiento local y caché IndexedDB limpiados', 'info');
                  },
                });
              }}
            />
          )}
        </div>
      </div>

      {/* Google Workspace Modal */}
      <WorkspaceView
        open={workspaceOpen}
        onClose={() => setWorkspaceOpen(false)}
        user={user}
        accessToken={accessToken}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onGoogleLogout={() => void handleGoogleLogout()}
        onAuthExpired={handleAuthExpired}
        onImportAsset={(asset) => setAssets((prev) => [asset, ...prev])}
        onLoadProjectData={handleLoadProjectData}
        onAddTextClip={(text, label) => handleAddCustomTextClip(text, label)}
        onRequestSaveProjectToDrive={handleRequestUploadActiveToDrive}
        onNotify={notify}
      />

      {/* Export Modal */}
      <ExportModal
        open={exportState.open}
        exporting={exportState.exporting}
        progress={exportState.progress}
        total={exportState.total}
        phase={exportState.phase}
        audioTracks={exportState.audioTracks}
        resolutionLabel={`${ASPECT_DIMENSIONS[aspectRatio].label} · ${settings.defaultExportFps || 30} fps`}
        formatLabel={exportState.formatLabel}
        error={exportState.error}
        downloadUrl={exportState.downloadUrl}
        fileName={exportState.fileName}
        onCancel={() => exportAbortRef.current?.abort()}
        onClose={() => {
          if (exportState.downloadUrl) URL.revokeObjectURL(exportState.downloadUrl);
          setExportState((prev) => ({ ...prev, open: false, downloadUrl: null, error: null }));
        }}
      />

      {/* Reusable Confirm Modal */}
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.action}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-md transition-opacity ${
            toast.tone === 'ok'
              ? 'border-[#2dd4bf]/40 bg-[#0f1f22]/95 text-[#aef7ec]'
              : toast.tone === 'err'
                ? 'border-red-500/40 bg-[#231215]/95 text-red-200'
                : 'border-[#2b364b] bg-[#121722]/95 text-[#e2e8f0]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
