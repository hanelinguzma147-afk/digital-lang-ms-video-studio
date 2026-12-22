import { useEffect, useRef } from 'react';

interface StereoWaveformProps {
  /** Real decoded left (or combined) peaks 0..1 */
  waveformLeft: number[];
  /** Real decoded right peaks 0..1; null/undefined when mono */
  waveformRight?: number[] | null;
  /** Visible clip width in pixels */
  widthPx: number;
  /** Visible clip height in pixels */
  heightPx: number;
  /** Fraction of source file start offset (0..1) */
  startFrac: number;
  /** Fraction of source file end offset (0..1) */
  endFrac: number;
  /** Current playhead progress across this clip (0..1); values <= 0 mean unplayed, >= 1 fully played */
  progressFrac: number;
  /** Whether the clip is muted */
  muted?: boolean;
}

export function StereoWaveform({
  waveformLeft,
  waveformRight,
  widthPx,
  heightPx,
  startFrac,
  endFrac,
  progressFrac,
  muted = false,
}: StereoWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isStereo = Boolean(waveformRight && waveformRight.length > 0);
  const gutterW = widthPx >= 64 ? 18 : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const drawW = Math.max(1, Math.floor(widthPx));
    const drawH = Math.max(1, Math.floor(heightPx));

    canvas.width = Math.round(drawW * dpr);
    canvas.height = Math.round(drawH * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, drawW, drawH);

    const clampedStart = Math.max(0, Math.min(1, startFrac));
    const clampedEnd = Math.max(clampedStart + 0.001, Math.min(1, endFrac));
    const clampedProg = Math.max(0, Math.min(1, progressFrac));
    const playX = clampedProg * drawW;

    // Translucent cyan highlight behind played portion
    if (clampedProg > 0 && !muted) {
      const grad = ctx.createLinearGradient(0, 0, playX, 0);
      grad.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
      grad.addColorStop(1, 'rgba(34, 211, 238, 0.24)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, playX, drawH);
    }

    // Left gutter background + divider line for L / R labels
    if (gutterW > 0) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.35)';
      ctx.fillRect(0, 0, gutterW, drawH);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gutterW + 0.5, 0);
      ctx.lineTo(gutterW + 0.5, drawH);
      ctx.stroke();
    }

    const waveX = gutterW;
    const waveW = Math.max(1, drawW - gutterW);

    const samplePeak = (arr: number[], x: number): number => {
      if (arr.length === 0) return 0;
      const t = waveX === drawW ? 0 : (x - waveX) / waveW;
      const srcFrac = clampedStart + t * (clampedEnd - clampedStart);
      const exactIdx = Math.max(0, Math.min(arr.length - 1, srcFrac * (arr.length - 1)));
      const i0 = Math.floor(exactIdx);
      const i1 = Math.min(arr.length - 1, i0 + 1);
      const frac = exactIdx - i0;
      return arr[i0] * (1 - frac) + arr[i1] * frac;
    };

    const drawChannel = (peaks: number[], centerY: number, maxAmp: number, label?: string) => {
      // Draw channel label inside left gutter
      if (gutterW > 0 && label) {
        ctx.fillStyle = 'rgba(165, 180, 198, 0.72)';
        ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, gutterW / 2, centerY);
      }

      // Thin horizontal center baselines (cyan left of playhead, slate right)
      if (playX > waveX && !muted) {
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(waveX, Math.round(centerY) + 0.5);
        ctx.lineTo(Math.min(drawW, playX), Math.round(centerY) + 0.5);
        ctx.stroke();
      }
      if (playX < drawW) {
        ctx.strokeStyle = muted ? 'rgba(100, 116, 139, 0.25)' : 'rgba(124, 142, 163, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.max(waveX, playX), Math.round(centerY) + 0.5);
        ctx.lineTo(drawW, Math.round(centerY) + 0.5);
        ctx.stroke();
      }

      const drawContour = (fromX: number, toX: number, fillStyle: string) => {
        if (toX <= fromX) return;
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        const step = 1;
        for (let x = fromX; x <= toX; x += step) {
          const amp = samplePeak(peaks, x) * maxAmp;
          const y = centerY - amp;
          if (x === fromX) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(toX, centerY);
        for (let x = toX; x >= fromX; x -= step) {
          const amp = samplePeak(peaks, x) * maxAmp;
          ctx.lineTo(x, centerY + amp);
        }
        ctx.closePath();
        ctx.fill();
      };

      const startX = Math.floor(waveX);
      const splitX = Math.max(startX, Math.min(drawW, Math.floor(playX)));
      const endX = Math.floor(drawW);

      if (muted) {
        drawContour(startX, endX, 'rgba(100, 116, 139, 0.3)');
      } else {
        // Played portion in electric cyan
        if (splitX > startX) {
          drawContour(startX, splitX, '#22d3ee');
        }
        // Unplayed portion in clean slate gray
        if (endX > splitX) {
          drawContour(splitX, endX, '#7c8ea3');
        }
      }
    };

    if (isStereo && waveformRight) {
      const laneH = drawH / 2;
      const amp = Math.max(4, laneH * 0.41);
      drawChannel(waveformLeft, laneH * 0.5, amp, 'L');
      drawChannel(waveformRight, laneH * 1.5, amp, 'R');
    } else {
      const amp = Math.max(6, drawH * 0.4);
      drawChannel(waveformLeft, drawH * 0.5, amp, 'M');
    }
  }, [waveformLeft, waveformRight, isStereo, gutterW, widthPx, heightPx, startFrac, endFrac, progressFrac, muted]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${Math.max(1, Math.floor(widthPx))}px`, height: `${Math.max(1, Math.floor(heightPx))}px` }}
      className="pointer-events-none block h-full w-full"
    />
  );
}
