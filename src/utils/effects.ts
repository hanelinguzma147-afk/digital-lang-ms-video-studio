import type {
  ClipFilters,
  ClipKeyframe,
  TimelineClip,
  TransitionType,
} from '../types/studio';

export const DEFAULT_FILTERS: ClipFilters = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  temperature: 0,
  blur: 0,
  vignette: 0,
  grayscale: 0,
  preset: 'none',
};

export interface ColorPreset {
  id: string;
  label: string;
  filters: ClipFilters;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'none', label: 'Original', filters: { ...DEFAULT_FILTERS, preset: 'none' } },
  {
    id: 'cinema',
    label: 'Cine',
    filters: {
      brightness: 96,
      contrast: 118,
      saturate: 88,
      temperature: -10,
      blur: 0,
      vignette: 35,
      grayscale: 0,
      preset: 'cinema',
    },
  },
  {
    id: 'warm',
    label: 'Cálido',
    filters: {
      brightness: 104,
      contrast: 106,
      saturate: 116,
      temperature: 32,
      blur: 0,
      vignette: 12,
      grayscale: 0,
      preset: 'warm',
    },
  },
  {
    id: 'cool',
    label: 'Frío',
    filters: {
      brightness: 100,
      contrast: 108,
      saturate: 92,
      temperature: -34,
      blur: 0,
      vignette: 15,
      grayscale: 0,
      preset: 'cool',
    },
  },
  {
    id: 'vivid',
    label: 'Vívido',
    filters: {
      brightness: 105,
      contrast: 116,
      saturate: 142,
      temperature: 8,
      blur: 0,
      vignette: 0,
      grayscale: 0,
      preset: 'vivid',
    },
  },
  {
    id: 'vintage',
    label: 'Vintage',
    filters: {
      brightness: 98,
      contrast: 92,
      saturate: 72,
      temperature: 26,
      blur: 0,
      vignette: 42,
      grayscale: 18,
      preset: 'vintage',
    },
  },
  {
    id: 'bw',
    label: 'B y N',
    filters: {
      brightness: 102,
      contrast: 124,
      saturate: 0,
      temperature: 0,
      blur: 0,
      vignette: 25,
      grayscale: 100,
      preset: 'bw',
    },
  },
  {
    id: 'dream',
    label: 'Suave',
    filters: {
      brightness: 108,
      contrast: 90,
      saturate: 108,
      temperature: 12,
      blur: 2,
      vignette: 20,
      grayscale: 0,
      preset: 'dream',
    },
  },
];

export const TRANSITION_OPTIONS: Array<{ id: TransitionType; label: string }> = [
  { id: 'none', label: 'Ninguna' },
  { id: 'fade', label: 'Fundido' },
  { id: 'dissolve', label: 'Disolución suave' },
  { id: 'wipe-left', label: 'Barrido izq.' },
  { id: 'wipe-right', label: 'Barrido der.' },
  { id: 'slide-up', label: 'Deslizar arriba' },
  { id: 'slide-left', label: 'Deslizar izq.' },
  { id: 'zoom-in', label: 'Zoom' },
];

export function buildCssFilterString(filters?: ClipFilters): string {
  if (!filters) return 'none';
  const parts: string[] = [];
  if (Math.abs((filters.brightness ?? 100) - 100) > 0.5) {
    parts.push(`brightness(${(filters.brightness ?? 100).toFixed(0)}%)`);
  }
  if (Math.abs((filters.contrast ?? 100) - 100) > 0.5) {
    parts.push(`contrast(${(filters.contrast ?? 100).toFixed(0)}%)`);
  }
  if (Math.abs((filters.saturate ?? 100) - 100) > 0.5) {
    parts.push(`saturate(${(filters.saturate ?? 100).toFixed(0)}%)`);
  }
  const temp = filters.temperature ?? 0;
  if (temp > 1) {
    const sepia = Math.min(0.65, (temp / 100) * 0.65);
    parts.push(`sepia(${sepia.toFixed(2)})`);
  } else if (temp < -1) {
    const hue = Math.max(-28, (temp / 100) * 28);
    parts.push(`hue-rotate(${hue.toFixed(1)}deg)`);
  }
  if ((filters.grayscale ?? 0) > 0.5) {
    parts.push(`grayscale(${Math.min(100, filters.grayscale ?? 0).toFixed(0)}%)`);
  }
  if ((filters.blur ?? 0) > 0.05) {
    parts.push(`blur(${(filters.blur ?? 0).toFixed(1)}px)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function easeInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function lerpProp(
  sorted: ClipKeyframe[],
  time: number,
  getter: (k: ClipKeyframe) => number | undefined,
  fallback: number
): number {
  const defined = sorted.filter((k) => typeof getter(k) === 'number');
  if (defined.length === 0) return fallback;
  if (time <= defined[0].time) return getter(defined[0])!;
  if (time >= defined[defined.length - 1].time) return getter(defined[defined.length - 1])!;
  for (let i = 0; i < defined.length - 1; i++) {
    const a = defined[i];
    const b = defined[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const u = easeInOut((time - a.time) / span);
      return getter(a)! + (getter(b)! - getter(a)!) * u;
    }
  }
  return fallback;
}

export interface EvaluatedTransform {
  scale: number;
  opacity: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
}

export function evaluateClipKeyframes(
  clip: TimelineClip,
  localTime: number
): EvaluatedTransform {
  const base: EvaluatedTransform = {
    scale: clip.scale || 100,
    opacity: clip.opacity ?? 1,
    offsetX: clip.offsetX || 0,
    offsetY: clip.offsetY || 0,
    rotation: clip.rotation || 0,
  };
  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) return base;
  const sorted = [...kfs].sort((a, b) => a.time - b.time);
  return {
    scale: lerpProp(sorted, localTime, (k) => k.scale, base.scale),
    opacity: Math.max(0, Math.min(1, lerpProp(sorted, localTime, (k) => k.opacity, base.opacity))),
    offsetX: lerpProp(sorted, localTime, (k) => k.offsetX, base.offsetX),
    offsetY: lerpProp(sorted, localTime, (k) => k.offsetY, base.offsetY),
    rotation: lerpProp(sorted, localTime, (k) => k.rotation, base.rotation),
  };
}

export interface EvaluatedTransition {
  alphaMul: number;
  translateXPct: number;
  translateYPct: number;
  scaleMul: number;
  clipPathCss?: string;
  /** Fraction visible from left (0..1) and right (0..1) for Canvas wipe clipping */
  wipeLeftInset: number;
  wipeRightInset: number;
}

const IDENTITY_TRANSITION: EvaluatedTransition = {
  alphaMul: 1,
  translateXPct: 0,
  translateYPct: 0,
  scaleMul: 1,
  wipeLeftInset: 0,
  wipeRightInset: 0,
};

function applySingleTransition(
  type: TransitionType,
  p: number,
  isOut: boolean
): EvaluatedTransition {
  const eased = easeInOut(p);
  const sign = isOut ? -1 : 1;
  switch (type) {
    case 'fade':
      return { ...IDENTITY_TRANSITION, alphaMul: eased };
    case 'dissolve':
      return {
        ...IDENTITY_TRANSITION,
        alphaMul: eased,
        scaleMul: 1 + (1 - eased) * 0.04,
      };
    case 'wipe-left': {
      const inset = 1 - eased;
      return {
        ...IDENTITY_TRANSITION,
        wipeRightInset: inset,
        clipPathCss: `inset(0 ${(inset * 100).toFixed(2)}% 0 0)`,
      };
    }
    case 'wipe-right': {
      const inset = 1 - eased;
      return {
        ...IDENTITY_TRANSITION,
        wipeLeftInset: inset,
        clipPathCss: `inset(0 0 0 ${(inset * 100).toFixed(2)}%)`,
      };
    }
    case 'slide-up':
      return {
        ...IDENTITY_TRANSITION,
        alphaMul: Math.min(1, eased * 1.25),
        translateYPct: (1 - eased) * 32 * sign,
      };
    case 'slide-left':
      return {
        ...IDENTITY_TRANSITION,
        alphaMul: Math.min(1, eased * 1.25),
        translateXPct: (1 - eased) * 36 * sign,
      };
    case 'zoom-in':
      return {
        ...IDENTITY_TRANSITION,
        alphaMul: eased,
        scaleMul: isOut ? 1 + (1 - eased) * 0.25 : 0.72 + eased * 0.28,
      };
    default:
      return IDENTITY_TRANSITION;
  }
}

export function evaluateClipTransition(
  clip: TimelineClip,
  localTime: number
): EvaluatedTransition {
  const dur = Math.max(0.01, clip.duration);
  const inType = clip.transitionIn || 'none';
  const outType = clip.transitionOut || 'none';
  const inDur = Math.min(dur * 0.5, Math.max(0.05, clip.transitionInDuration ?? 0.6));
  const outDur = Math.min(dur * 0.5, Math.max(0.05, clip.transitionOutDuration ?? 0.6));

  let res = IDENTITY_TRANSITION;

  if (inType !== 'none' && localTime < inDur) {
    res = applySingleTransition(inType, localTime / inDur, false);
  }
  if (outType !== 'none' && localTime > dur - outDur) {
    const outP = (dur - localTime) / outDur;
    const outEval = applySingleTransition(outType, outP, true);
    res = {
      alphaMul: res.alphaMul * outEval.alphaMul,
      translateXPct: res.translateXPct + outEval.translateXPct,
      translateYPct: res.translateYPct + outEval.translateYPct,
      scaleMul: res.scaleMul * outEval.scaleMul,
      wipeLeftInset: Math.max(res.wipeLeftInset, outEval.wipeLeftInset),
      wipeRightInset: Math.max(res.wipeRightInset, outEval.wipeRightInset),
      clipPathCss: outEval.clipPathCss || res.clipPathCss,
    };
  }
  return res;
}

export function evaluateAudioFadeGain(clip: TimelineClip, localTime: number): number {
  const dur = Math.max(0.01, clip.duration);
  const fadeIn = Math.max(0, Math.min(dur, clip.fadeIn ?? 0));
  const fadeOut = Math.max(0, Math.min(dur, clip.fadeOut ?? 0));
  let gain = 1;
  if (fadeIn > 0.01 && localTime < fadeIn) {
    gain *= Math.max(0, Math.min(1, localTime / fadeIn));
  }
  if (fadeOut > 0.01 && localTime > dur - fadeOut) {
    gain *= Math.max(0, Math.min(1, (dur - localTime) / fadeOut));
  }
  return gain;
}

export function hasActiveEQ(clip: TimelineClip): boolean {
  if (!clip.eq) return false;
  return (
    Math.abs(clip.eq.low || 0) > 0.25 ||
    Math.abs(clip.eq.mid || 0) > 0.25 ||
    Math.abs(clip.eq.high || 0) > 0.25
  );
}
