import type {
  AspectRatio,
  ExportFormat,
  MediaAsset,
  TimelineClip,
  TrackType,
} from '../types/studio';
import { ASPECT_DIMENSIONS } from '../types/studio';
import {
  buildCssFilterString,
  evaluateAudioFadeGain,
  evaluateClipKeyframes,
  evaluateClipTransition,
} from './effects';
import { SHADER_VERTEX_SOURCE, getShaderById } from './shaders';

export interface ExportOptions {
  projectName: string;
  aspectRatio: AspectRatio;
  bitrate: number;
  fps?: 24 | 30 | 60;
  preferredFormat?: ExportFormat;
  clips: TimelineClip[];
  assets: MediaAsset[];
  trackStates: Record<TrackType, { muted: boolean; hidden: boolean; locked?: boolean }>;
  trackOrder?: TrackType[];
  masterVolume: number;
  masterMuted: boolean;
  onProgress: (info: { current: number; total: number; phase: string; audioTracks: number; etaSec?: number }) => void;
  signal: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'webm' | 'mp4';
  usedFallbackToWebm: boolean;
  fps: number;
}

function drawVignette(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  intensityPct: number
) {
  const alpha = Math.max(0, Math.min(0.85, (intensityPct / 100) * 0.85));
  if (alpha <= 0.01) return;
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const inner = Math.min(canvasW, canvasH) * 0.28;
  const outer = Math.hypot(cx, cy);
  const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(3)})`);
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();
}

function drawVisualContain(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  canvasW: number,
  canvasH: number,
  clip: TimelineClip,
  localTime: number
) {
  if (!srcW || !srcH) return;
  const kf = evaluateClipKeyframes(clip, localTime);
  const tr = evaluateClipTransition(clip, localTime);

  const fit = Math.min(canvasW / srcW, canvasH / srcH);
  const scale = ((kf.scale || 100) / 100) * tr.scaleMul;
  const drawW = srcW * fit * scale;
  const drawH = srcH * fit * scale;
  const tx =
    canvasW / 2 +
    ((kf.offsetX || 0) / 100) * canvasW * 0.5 +
    (tr.translateXPct / 100) * canvasW;
  const ty =
    canvasH / 2 +
    ((kf.offsetY || 0) / 100) * canvasH * 0.5 +
    (tr.translateYPct / 100) * canvasH;

  const filterStr = buildCssFilterString(clip.filters);

  ctx.save();
  if (tr.wipeLeftInset > 0 || tr.wipeRightInset > 0) {
    const x = canvasW * tr.wipeLeftInset;
    const w = Math.max(0, canvasW * (1 - tr.wipeLeftInset - tr.wipeRightInset));
    ctx.beginPath();
    ctx.rect(x, 0, w, canvasH);
    ctx.clip();
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, kf.opacity * tr.alphaMul));
  if (filterStr !== 'none') {
    ctx.filter = filterStr;
  }
  ctx.translate(tx, ty);
  ctx.rotate(((kf.rotation || 0) * Math.PI) / 180);
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if ((clip.filters?.vignette ?? 0) > 1) {
    drawVignette(ctx, canvasW, canvasH, (clip.filters?.vignette ?? 0) * tr.alphaMul);
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string[] {
  const result: string[] = [];
  for (const paragraph of rawText.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        result.push(current);
        current = words[i];
      }
    }
    result.push(current);
  }
  return result;
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  clip: TimelineClip,
  localTime: number
) {
  const rawText = (clip.text || '').trim();
  if (!rawText) return;

  const kf = evaluateClipKeyframes(clip, localTime);
  const tr = evaluateClipTransition(clip, localTime);

  const scaleFactor = Math.min(canvasW, canvasH) / 720;
  const fontSize = Math.round((clip.fontSize || 42) * scaleFactor);
  const weight = clip.fontWeight || '700';
  const family = clip.fontFamily || 'DM Sans';
  const lineHeight = fontSize * 1.24;

  ctx.save();
  if (tr.wipeLeftInset > 0 || tr.wipeRightInset > 0) {
    const x = canvasW * tr.wipeLeftInset;
    const w = Math.max(0, canvasW * (1 - tr.wipeLeftInset - tr.wipeRightInset));
    ctx.beginPath();
    ctx.rect(x, 0, w, canvasH);
    ctx.clip();
  }

  const finalAlpha = Math.max(0, Math.min(1, kf.opacity * tr.alphaMul));
  ctx.globalAlpha = finalAlpha;
  ctx.font = `${weight} ${fontSize}px "${family}", system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = clip.textAlign || 'center';

  const lines = wrapTextLines(ctx, rawText, canvasW * 0.84);

  const anchorX =
    clip.textAlign === 'left'
      ? canvasW * 0.08
      : clip.textAlign === 'right'
        ? canvasW * 0.92
        : canvasW * 0.5;
  const baseY = canvasH * ((clip.textY ?? 50) / 100);
  const totalTextH = lines.length * lineHeight;
  const startY = baseY - totalTextH / 2 + lineHeight / 2;
  const offsetX =
    ((kf.offsetX || 0) / 100) * canvasW * 0.5 + (tr.translateXPct / 100) * canvasW;
  const offsetY =
    ((kf.offsetY || 0) / 100) * canvasH * 0.5 + (tr.translateYPct / 100) * canvasH;

  if (Math.abs(tr.scaleMul - 1) > 0.001 || Math.abs((kf.scale || 100) - 100) > 0.5 || Math.abs(kf.rotation) > 0.2) {
    ctx.translate(anchorX + offsetX, baseY + offsetY);
    ctx.scale(((kf.scale || 100) / 100) * tr.scaleMul, ((kf.scale || 100) / 100) * tr.scaleMul);
    ctx.rotate(((kf.rotation || 0) * Math.PI) / 180);
    ctx.translate(-(anchorX + offsetX), -(baseY + offsetY));
  }

  const bgOpacity = clip.bgOpacity ?? 0;
  if (bgOpacity > 0.01) {
    let maxW = 0;
    for (const line of lines) {
      maxW = Math.max(maxW, ctx.measureText(line).width);
    }
    const padX = fontSize * 0.45;
    const padY = fontSize * 0.28;
    const boxW = maxW + padX * 2;
    const boxH = totalTextH + padY * 2;
    const boxX =
      (clip.textAlign === 'left'
        ? anchorX - padX
        : clip.textAlign === 'right'
          ? anchorX - maxW - padX
          : anchorX - boxW / 2) + offsetX;
    const boxY = baseY - boxH / 2 + offsetY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, finalAlpha * bgOpacity));
    ctx.fillStyle = clip.bgColor || '#090b0f';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(fontSize * 0.22));
    ctx.fill();
    ctx.restore();
  }

  if (clip.textShadow !== false) {
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = Math.round(fontSize * 0.35);
    ctx.shadowOffsetY = Math.round(fontSize * 0.06);
  }
  ctx.fillStyle = clip.color || '#ffffff';
  lines.forEach((line, idx) => {
    ctx.fillText(line, anchorX + offsetX, startY + idx * lineHeight + offsetY);
  });
  ctx.restore();
}

function createOffscreenShaderRunner(shaderId: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true });
  if (!gl) return null;

  const preset = getShaderById(shaderId);
  const compile = (type: number, source: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, SHADER_VERTEX_SOURCE);
  const fs = compile(gl.FRAGMENT_SHADER, preset.fragment);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  const posLoc = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, 'iResolution');
  const uTime = gl.getUniformLocation(program, 'iTime');
  const uMouse = gl.getUniformLocation(program, 'iMouse');

  return {
    canvas,
    render(t: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uTime) gl.uniform1f(uTime, t);
      if (uMouse) gl.uniform2f(uMouse, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
    },
  };
}

function attachClipAudioChain(
  audioCtx: AudioContext,
  mediaEl: HTMLMediaElement,
  dest: MediaStreamAudioDestinationNode,
  clip: TimelineClip
): { gain: GainNode } {
  const source = audioCtx.createMediaElementSource(mediaEl);
  const low = audioCtx.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 120;
  low.gain.value = clip.eq?.low ?? 0;

  const mid = audioCtx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1000;
  mid.Q.value = 1;
  mid.gain.value = clip.eq?.mid ?? 0;

  const high = audioCtx.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 6000;
  high.gain.value = clip.eq?.high ?? 0;

  const gain = audioCtx.createGain();
  gain.gain.value = 0;

  source.connect(low);
  low.connect(mid);
  mid.connect(high);
  high.connect(gain);
  gain.connect(dest);
  return { gain };
}

function selectMimeType(preferredFormat: ExportFormat): {
  mimeType: string;
  extension: 'webm' | 'mp4';
  usedFallbackToWebm: boolean;
} {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];

  if (preferredFormat === 'mp4-auto') {
    const mp4Match = mp4Candidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (mp4Match) {
      return { mimeType: mp4Match, extension: 'mp4', usedFallbackToWebm: false };
    }
    const webmFallback = webmCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (webmFallback) {
      return { mimeType: webmFallback, extension: 'webm', usedFallbackToWebm: true };
    }
  } else {
    const webmMatch = webmCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (webmMatch) {
      return { mimeType: webmMatch, extension: 'webm', usedFallbackToWebm: false };
    }
  }
  throw new Error('No se encontró un códec compatible en este navegador.');
}

export async function exportTimelineToWebM(options: ExportOptions): Promise<ExportResult> {
  const {
    aspectRatio,
    bitrate,
    fps = 30,
    preferredFormat = 'webm',
    clips,
    assets,
    trackStates,
    masterVolume,
    masterMuted,
    onProgress,
    signal,
  } = options;

  if (clips.length === 0) {
    throw new Error('No hay clips en la línea de tiempo para exportar.');
  }

  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    throw new Error('Este navegador no admite exportación real de vídeo.');
  }

  const totalDuration = Math.max(0.5, ...clips.map((c) => c.start + c.duration));
  const { width, height } = ASPECT_DIMENSIONS[aspectRatio];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo de exportación.');

  onProgress({
    current: 0,
    total: totalDuration,
    phase: 'Preparando medios, filtros y audio…',
    audioTracks: 0,
  });

  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const imageEls = new Map<string, HTMLImageElement>();
  const videoEls = new Map<string, HTMLVideoElement>();
  const audioEls = new Map<string, HTMLAudioElement>();
  const shaderRunners = new Map<string, ReturnType<typeof createOffscreenShaderRunner>>();

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = AudioCtx ? new AudioCtx() : null;
  const audioDest = audioCtx ? audioCtx.createMediaStreamDestination() : null;
  const gainNodes = new Map<string, GainNode>();
  let connectedAudioCount = 0;
  let activeRecorder: MediaRecorder | null = null;

  try {
    for (const clip of clips) {
      if (clip.type === 'effect' && clip.shaderId && !trackStates.effect.hidden) {
        if (!shaderRunners.has(clip.shaderId)) {
          const sw = Math.min(720, Math.round(width * 0.45));
          const sh = Math.min(720, Math.round(height * 0.45));
          const runner = createOffscreenShaderRunner(clip.shaderId, sw, sh);
          if (runner) shaderRunners.set(clip.shaderId, runner);
        }
        continue;
      }

      if (!clip.assetId) continue;
      const asset = assetMap.get(clip.assetId);
      if (!asset || !asset.url || asset.missingFile) continue;

      if (asset.type === 'image' && !imageEls.has(clip.id)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = asset.url;
        });
        imageEls.set(clip.id, img);
      } else if (asset.type === 'video' && !videoEls.has(clip.id)) {
        const video = document.createElement('video');
        video.src = asset.url;
        video.crossOrigin = 'anonymous';
        video.playsInline = true;
        video.preload = 'auto';
        video.muted = !asset.hasAudio;
        video.volume = 1;
        video.playbackRate = clip.speed || 1;
        await new Promise<void>((resolve) => {
          video.oncanplay = () => resolve();
          video.onerror = () => resolve();
          window.setTimeout(() => resolve(), 3000);
          video.load();
        });
        videoEls.set(clip.id, video);

        if (audioCtx && audioDest && asset.hasAudio && !trackStates.video.muted && !clip.muted) {
          try {
            const { gain } = attachClipAudioChain(audioCtx, video, audioDest, clip);
            gainNodes.set(clip.id, gain);
            connectedAudioCount++;
          } catch {
            // Skip if browser disallows capturing audio for this source
          }
        }
      } else if (asset.type === 'audio' && !audioEls.has(clip.id)) {
        const audio = document.createElement('audio');
        audio.src = asset.url;
        audio.crossOrigin = 'anonymous';
        audio.preload = 'auto';
        audio.playbackRate = clip.speed || 1;
        await new Promise<void>((resolve) => {
          audio.oncanplay = () => resolve();
          audio.onerror = () => resolve();
          window.setTimeout(() => resolve(), 2500);
          audio.load();
        });
        audioEls.set(clip.id, audio);

        if (audioCtx && audioDest && !trackStates.audio.muted && !clip.muted) {
          try {
            const { gain } = attachClipAudioChain(audioCtx, audio, audioDest, clip);
            gainNodes.set(clip.id, gain);
            connectedAudioCount++;
          } catch {
            // ignore
          }
        }
      }
    }

    if (audioCtx && audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }

    const canvasStream = canvas.captureStream(fps);
    if (audioDest && connectedAudioCount > 0) {
      audioDest.stream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    }

    const { mimeType, extension, usedFallbackToWebm } = selectMimeType(preferredFormat);

    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond: bitrate,
    });
    activeRecorder = recorder;
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        if (signal.aborted) {
          reject(new Error('Exportación cancelada por el usuario.'));
          return;
        }
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => reject(new Error('Error durante la grabación de vídeo.'));
    });

    recorder.start(250);
    const startWall = performance.now();

    const drawLoop = () =>
      new Promise<void>((resolve, reject) => {
        const step = () => {
          if (signal.aborted) {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
            reject(new Error('Exportación cancelada por el usuario.'));
            return;
          }

          const t = (performance.now() - startWall) / 1000;
          const clamped = Math.min(totalDuration, t);

          ctx.fillStyle = '#05070b';
          ctx.fillRect(0, 0, width, height);

          // 1. Video track
          if (!trackStates.video.hidden) {
            for (const clip of clips) {
              if (clip.track !== 'video') continue;
              const v = videoEls.get(clip.id);
              const gain = gainNodes.get(clip.id);
              const active = clamped >= clip.start && clamped < clip.start + clip.duration;
              if (v) {
                if (active) {
                  const localTime = clamped - clip.start;
                  const targetMediaT = clip.inPoint + localTime * (clip.speed || 1);
                  if (v.paused) {
                    try {
                      v.currentTime = targetMediaT;
                    } catch {
                      // ignore
                    }
                    v.play().catch(() => {});
                  } else if (Math.abs(v.currentTime - targetMediaT) > 0.35) {
                    try {
                      v.currentTime = targetMediaT;
                    } catch {
                      // ignore
                    }
                  }
                  if (gain) {
                    const fadeMul = evaluateAudioFadeGain(clip, localTime);
                    gain.gain.value =
                      masterMuted || trackStates.video.muted || clip.muted
                        ? 0
                        : masterVolume * (clip.volume ?? 1) * fadeMul;
                  }
                  if (v.readyState >= 2) {
                    drawVisualContain(
                      ctx,
                      v,
                      v.videoWidth,
                      v.videoHeight,
                      width,
                      height,
                      clip,
                      localTime
                    );
                  }
                } else {
                  if (!v.paused) v.pause();
                  if (gain) gain.gain.value = 0;
                }
              }
            }
          }

          // 2. Image overlay track
          if (!trackStates.image.hidden) {
            for (const clip of clips) {
              if (clip.track !== 'image') continue;
              const active = clamped >= clip.start && clamped < clip.start + clip.duration;
              if (!active) continue;
              const img = imageEls.get(clip.id);
              if (img && img.naturalWidth > 0) {
                drawVisualContain(
                  ctx,
                  img,
                  img.naturalWidth,
                  img.naturalHeight,
                  width,
                  height,
                  clip,
                  clamped - clip.start
                );
              }
            }
          }

          // 3. WebGL Shader Effects track
          if (!trackStates.effect.hidden) {
            for (const clip of clips) {
              if (clip.track !== 'effect' || !clip.shaderId) continue;
              const active = clamped >= clip.start && clamped < clip.start + clip.duration;
              if (!active) continue;
              const runner = shaderRunners.get(clip.shaderId);
              if (!runner) continue;
              const localTime = clamped - clip.start;
              const kf = evaluateClipKeyframes(clip, localTime);
              const tr = evaluateClipTransition(clip, localTime);
              runner.render(localTime * (clip.shaderSpeed || 1));
              ctx.save();
              ctx.globalAlpha = Math.max(0, Math.min(1, kf.opacity * tr.alphaMul));
              ctx.globalCompositeOperation = (clip.blendMode || 'screen') as GlobalCompositeOperation;
              ctx.drawImage(runner.canvas, 0, 0, width, height);
              ctx.restore();
            }
          }

          // 4. Audio track synchronization with fades
          for (const clip of clips) {
            if (clip.track !== 'audio') continue;
            const a = audioEls.get(clip.id);
            const gain = gainNodes.get(clip.id);
            const active = clamped >= clip.start && clamped < clip.start + clip.duration;
            if (a) {
              if (active) {
                const localTime = clamped - clip.start;
                const targetMediaT = clip.inPoint + localTime * (clip.speed || 1);
                if (a.paused) {
                  try {
                    a.currentTime = targetMediaT;
                  } catch {
                    // ignore
                  }
                  a.play().catch(() => {});
                } else if (Math.abs(a.currentTime - targetMediaT) > 0.35) {
                  try {
                    a.currentTime = targetMediaT;
                  } catch {
                    // ignore
                  }
                }
                if (gain) {
                  const fadeMul = evaluateAudioFadeGain(clip, localTime);
                  gain.gain.value =
                    masterMuted || trackStates.audio.muted || clip.muted
                      ? 0
                      : masterVolume * (clip.volume ?? 1) * fadeMul;
                }
              } else {
                if (!a.paused) a.pause();
                if (gain) gain.gain.value = 0;
              }
            }
          }

          // 5. Text / Titles track
          if (!trackStates.text.hidden) {
            for (const clip of clips) {
              if (clip.track !== 'text') continue;
              const active = clamped >= clip.start && clamped < clip.start + clip.duration;
              if (!active) continue;
              drawTextOverlay(ctx, width, height, clip, clamped - clip.start);
            }
          }

          const elapsedSec = (performance.now() - startWall) / 1000;
          const remainingSec = Math.max(0, totalDuration - clamped);
          const etaSec = clamped > 0.25 ? Math.max(0, Math.round((elapsedSec / clamped) * remainingSec)) : undefined;

          onProgress({
            current: clamped,
            total: totalDuration,
            phase: `Renderizando ${width}×${height} · ${fps} fps (${extension.toUpperCase()})…`,
            audioTracks: connectedAudioCount,
            etaSec,
          });

          if (t >= totalDuration) {
            try {
              if (recorder.state === 'recording') {
                recorder.requestData();
                recorder.stop();
              }
            } catch {
              // ignore
            }
            resolve();
            return;
          }

          window.requestAnimationFrame(step);
        };
        window.requestAnimationFrame(step);
      });

    await drawLoop();
    const blob = await stoppedPromise;
    return {
      blob,
      mimeType,
      extension,
      usedFallbackToWebm,
      fps,
    };
  } finally {
    if (activeRecorder && activeRecorder.state === 'recording') {
      try {
        activeRecorder.stop();
      } catch {
        // ignore
      }
    }
    videoEls.forEach((v) => {
      v.pause();
      v.removeAttribute('src');
      v.load();
    });
    audioEls.forEach((a) => {
      a.pause();
      a.removeAttribute('src');
      a.load();
    });
    shaderRunners.forEach((r) => r?.dispose());
    audioCtx?.close().catch(() => {});
  }
}
