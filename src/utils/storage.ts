import type { ProjectData, StudioSettings, TrackType } from '../types/studio';

const PROJECTS_KEY = 'digital_lang_ms_projects_v2';
const ACTIVE_PROJECT_KEY = 'digital_lang_ms_active_project_v2';
const SETTINGS_KEY = 'digital_lang_ms_settings_v2';

export const DEFAULT_TRACK_STATES: Record<
  TrackType,
  { muted: boolean; hidden: boolean; locked?: boolean }
> = {
  video: { muted: false, hidden: false, locked: false },
  image: { muted: false, hidden: false, locked: false },
  text: { muted: false, hidden: false, locked: false },
  effect: { muted: false, hidden: false, locked: false },
  audio: { muted: false, hidden: false, locked: false },
};

export const DEFAULT_SETTINGS: StudioSettings = {
  defaultAspectRatio: '16:9',
  defaultExportBitrate: 5_000_000,
  defaultExportFps: 30,
  defaultExportFormat: 'webm',
  snapEnabled: true,
  autosaveEnabled: true,
};

export function loadProjects(): ProjectData[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: ProjectData[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch (err) {
    console.warn('No se pudo guardar en localStorage:', err);
  }
}

export function upsertProject(project: ProjectData): ProjectData[] {
  const existing = loadProjects();
  const idx = existing.findIndex((p) => p.id === project.id);
  const updated: ProjectData = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    existing[idx] = updated;
  } else {
    existing.unshift(updated);
  }
  saveProjects(existing);
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, updated.id);
  } catch {
    // ignore
  }
  return existing;
}

export function deleteProjectById(id: string): ProjectData[] {
  const next = loadProjects().filter((p) => p.id !== id);
  saveProjects(next);
  return next;
}

export function getActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function loadSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: StudioSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function downloadProjectJson(project: ProjectData): void {
  const cleanName = project.name
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'proyecto';
  const blob = new Blob([JSON.stringify(project, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `digital-lang-ms-${cleanName}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function estimateStorageUsageBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('digital_lang_ms_')) {
        const val = localStorage.getItem(key) || '';
        total += key.length + val.length;
      }
    }
  } catch {
    // ignore
  }
  return total * 2;
}

export function clearAllStudioStorage(): void {
  try {
    localStorage.removeItem(PROJECTS_KEY);
    localStorage.removeItem(ACTIVE_PROJECT_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // ignore
  }
}
