import type { AssetType, MediaAsset } from '../types/studio';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function classifyFile(file: File): AssetType | null {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|ogv|avi)$/.test(name)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(name)) {
    return 'audio';
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/.test(name)) {
    return 'image';
  }
  return null;
}

export function formatTimecode(seconds: number, showTenths = true): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return showTenths ? `${base}.${tenths}` : base;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Decodes REAL audio peaks from an imported audio or video file using Web Audio API.
 * Returns null if the file contains no audio track or cannot be decoded.
 * Never generates fake/synthetic waveforms.
 */
export async function decodeRealWaveform(
  file: File | Blob,
  bars = 360
): Promise<{
  waveform: number[] | null;
  waveformLeft: number[] | null;
  waveformRight: number[] | null;
  channels: number;
  hasAudio: boolean;
}> {
  const empty = {
    waveform: null,
    waveformLeft: null,
    waveformRight: null,
    channels: 0,
    hasAudio: false,
  };
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return empty;
  }
  const ctx = new AudioCtx();
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength === 0) {
      return empty;
    }
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    if (!decoded || decoded.numberOfChannels === 0 || decoded.length === 0) {
      return empty;
    }
    const channels = decoded.numberOfChannels;
    const ch0 = decoded.getChannelData(0);
    const ch1 = channels > 1 ? decoded.getChannelData(1) : null;
    const blockSize = Math.max(1, Math.floor(ch0.length / bars));
    const stride = Math.max(1, Math.floor(blockSize / 64));
    const peaksL: number[] = [];
    const peaksR: number[] = [];
    const peaksCombined: number[] = [];
    let globalMax = 0;

    for (let i = 0; i < bars; i++) {
      const start = i * blockSize;
      const end = Math.min(ch0.length, start + blockSize);
      let peakL = 0;
      let peakR = 0;
      for (let j = start; j < end; j += stride) {
        const sL = Math.abs(ch0[j]);
        if (sL > peakL) peakL = sL;
        if (ch1) {
          const sR = Math.abs(ch1[j]);
          if (sR > peakR) peakR = sR;
        }
      }
      const peakC = ch1 ? Math.max(peakL, peakR) : peakL;
      if (peakC > globalMax) globalMax = peakC;
      peaksL.push(peakL);
      if (ch1) peaksR.push(peakR);
      peaksCombined.push(peakC);
    }

    if (globalMax <= 0.0005) {
      return empty;
    }

    return {
      waveform: peaksCombined.map((p) => p / globalMax),
      waveformLeft: peaksL.map((p) => p / globalMax),
      waveformRight: ch1 ? peaksR.map((p) => p / globalMax) : null,
      channels,
      hasAudio: true,
    };
  } catch {
    return empty;
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Captures a real video frame thumbnail via <canvas> once metadata and frame are ready.
 */
function captureVideoThumbnail(
  url: string,
  duration: number
): Promise<{ thumbnail?: string; width?: number; height?: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve({});
    }, 6000);

    video.onloadedmetadata = () => {
      const width = video.videoWidth || undefined;
      const height = video.videoHeight || undefined;
      const targetTime = duration > 1 ? Math.min(1, duration * 0.15) : 0.05;
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timeout);
        cleanup();
        resolve({ width, height });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      try {
        const w = Math.min(320, video.videoWidth || 320);
        const h = video.videoWidth ? Math.round((video.videoHeight / video.videoWidth) * w) : 180;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, w, h);
        const thumbnail = canvas.toDataURL('image/jpeg', 0.72);
        const width = video.videoWidth || undefined;
        const height = video.videoHeight || undefined;
        cleanup();
        resolve({ thumbnail, width, height });
      } catch {
        cleanup();
        resolve({ width: video.videoWidth || undefined, height: video.videoHeight || undefined });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      resolve({});
    };
  });
}

/**
 * Captures evenly-spaced real video frames for the timeline filmstrip preview.
 */
export function captureVideoFilmstrip(
  url: string,
  duration: number,
  frameCount = 8
): Promise<string[]> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    const frames: string[] = [];
    const safeDur = Math.max(0.5, Number.isFinite(duration) ? duration : 5);
    const total = Math.max(1, Math.min(12, frameCount));
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(overallTimeout);
      cleanup();
      resolve(frames);
    };

    const overallTimeout = window.setTimeout(finish, 9000);

    video.onerror = finish;
    video.onloadedmetadata = async () => {
      const vw = video.videoWidth || 160;
      const vh = video.videoHeight || 90;
      const thumbH = 44;
      const thumbW = Math.max(36, Math.round((vw / vh) * thumbH));
      const canvas = document.createElement('canvas');
      canvas.width = thumbW;
      canvas.height = thumbH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        finish();
        return;
      }

      for (let i = 0; i < total; i++) {
        if (settled) break;
        const target = Math.min(Math.max(0.05, ((i + 0.5) / total) * safeDur), Math.max(0.05, safeDur - 0.05));
        await new Promise<void>((res) => {
          const timer = window.setTimeout(res, 1100);
          video.onseeked = () => {
            window.clearTimeout(timer);
            res();
          };
          try {
            video.currentTime = target;
          } catch {
            window.clearTimeout(timer);
            res();
          }
        });
        try {
          ctx.drawImage(video, 0, 0, thumbW, thumbH);
          frames.push(canvas.toDataURL('image/jpeg', 0.52));
        } catch {
          // ignore tainted/unavailable frame
        }
      }
      finish();
    };
  });
}

/**
 * Decodes a real media File/Blob slice into a compact 16kHz mono WAV (base64) for server-side transcription.
 */
export async function encodeAudioClipToWavBase64(
  source: File | Blob,
  startSec = 0,
  durationSec = 90
): Promise<{ base64: string; mimeType: string; duration: number }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Tu navegador no admite Web Audio API.');
  }
  const ctx = new AudioCtx();
  try {
    const raw = await source.arrayBuffer();
    const decoded = await ctx.decodeAudioData(raw.slice(0));
    if (!decoded || decoded.numberOfChannels === 0 || decoded.length === 0 || decoded.duration <= 0.05) {
      throw new Error('No se detectó pista de audio válida en este clip.');
    }
    const safeStart = Math.max(0, Math.min(Math.max(0, decoded.duration - 0.1), startSec));
    const safeDur = Math.max(0.2, Math.min(90, decoded.duration - safeStart, durationSec));
    const targetRate = 16000;
    const outSamples = Math.max(1, Math.floor(safeDur * targetRate));
    const startSample = Math.floor(safeStart * decoded.sampleRate);
    const ratio = decoded.sampleRate / targetRate;

    const ch0 = decoded.getChannelData(0);
    const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;

    // Build 16-bit PCM WAV buffer
    const byteLength = 44 + outSamples * 2;
    const wav = new ArrayBuffer(byteLength);
    const view = new DataView(wav);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + outSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, outSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < outSamples; i++) {
      const idx = Math.min(ch0.length - 1, Math.floor(startSample + i * ratio));
      const sample = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }

    const bytes = new Uint8Array(wav);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return {
      base64: btoa(binary),
      mimeType: 'audio/wav',
      duration: safeDur,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}

function probeMediaDuration(url: string, type: 'video' | 'audio'): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement(type);
    el.preload = 'metadata';
    el.src = url;
    let settled = false;
    const finish = (val: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      el.removeAttribute('src');
      el.load();
      resolve(val);
    };
    const timeout = window.setTimeout(() => finish(10), 5000);
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 10;
      finish(d);
    };
    el.onerror = () => finish(10);
  });
}

function probeImageDimensions(url: string): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({});
    img.src = url;
  });
}

/**
 * Fully probes an imported File into a real MediaAsset with real duration, thumbnail, and real audio waveform.
 */
export async function createAssetFromFile(
  file: File,
  source: 'local' | 'drive' = 'local',
  driveFileId?: string
): Promise<MediaAsset | null> {
  const type = classifyFile(file);
  if (!type) return null;

  const url = URL.createObjectURL(file);
  const fullName = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const displayName = fullName.split('/').pop() || file.name;

  let duration = 5;
  let width: number | undefined;
  let height: number | undefined;
  let thumbnail: string | undefined;
  let filmstrip: string[] | undefined;
  let waveform: number[] | null = null;
  let waveformLeft: number[] | null = null;
  let waveformRight: number[] | null = null;
  let channels = 0;
  let hasAudio = false;

  if (type === 'image') {
    const dims = await probeImageDimensions(url);
    width = dims.width;
    height = dims.height;
    thumbnail = url;
    duration = 5;
  } else if (type === 'video') {
    duration = await probeMediaDuration(url, 'video');
    const [thumbResult, waveResult, stripResult] = await Promise.all([
      captureVideoThumbnail(url, duration),
      decodeRealWaveform(file, 360),
      captureVideoFilmstrip(url, duration, 8),
    ]);
    thumbnail = thumbResult.thumbnail;
    filmstrip = stripResult.length > 0 ? stripResult : undefined;
    width = thumbResult.width;
    height = thumbResult.height;
    waveform = waveResult.waveform;
    waveformLeft = waveResult.waveformLeft;
    waveformRight = waveResult.waveformRight;
    channels = waveResult.channels;
    hasAudio = waveResult.hasAudio;
  } else if (type === 'audio') {
    duration = await probeMediaDuration(url, 'audio');
    const waveResult = await decodeRealWaveform(file, 360);
    waveform = waveResult.waveform;
    waveformLeft = waveResult.waveformLeft;
    waveformRight = waveResult.waveformRight;
    channels = waveResult.channels;
    hasAudio = waveResult.hasAudio;
  }

  return {
    id: generateId(),
    name: fullName,
    displayName,
    type,
    mimeType: file.type || `${type}/*`,
    size: file.size,
    url,
    file,
    thumbnail,
    filmstrip,
    duration,
    width,
    height,
    waveform,
    waveformLeft,
    waveformRight,
    channels,
    hasAudio,
    fav: false,
    addedAt: new Date().toISOString(),
    source,
    driveFileId,
  };
}

/**
 * Extracts real frames (JPEG base64) from a video or image URL for AI multimodal analysis.
 */
export async function extractFramesFromAsset(
  asset: MediaAsset,
  maxFrames = 4
): Promise<Array<{ data: string; mimeType: string; label: string }>> {
  if (asset.type === 'image') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('No se pudo cargar la imagen para analizar.'));
      img.src = asset.url;
    });
    const maxDim = 896;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return [
      {
        data: canvas.toDataURL('image/jpeg', 0.8),
        mimeType: 'image/jpeg',
        label: asset.displayName,
      },
    ];
  }

  if (asset.type !== 'video') {
    return [];
  }

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.src = asset.url;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('No se pudo leer el vídeo para extraer fotogramas.'));
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : asset.duration;
  const frames: Array<{ data: string; mimeType: string; label: string }> = [];
  const count = Math.max(1, Math.min(maxFrames, Math.ceil(duration)));

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? Math.min(0.5, duration / 2) : (duration * (i + 0.5)) / count;
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.onseeked = done;
      window.setTimeout(done, 1500);
      try {
        video.currentTime = Math.min(Math.max(0, t), Math.max(0, duration - 0.05));
      } catch {
        resolve();
      }
    });
    const maxDim = 768;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
    frames.push({
      data: canvas.toDataURL('image/jpeg', 0.72),
      mimeType: 'image/jpeg',
      label: formatTimecode(t),
    });
  }

  video.removeAttribute('src');
  video.load();
  return frames;
}
