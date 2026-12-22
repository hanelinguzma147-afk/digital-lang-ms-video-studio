import { useEffect, useRef } from 'react';
import { SHADER_VERTEX_SOURCE, getShaderById } from '../utils/shaders';

interface ShaderCanvasProps {
  shaderId: string;
  timeSeconds: number;
  speed?: number;
  opacity?: number;
  blendMode?: 'source-over' | 'screen' | 'lighter' | 'overlay';
  className?: string;
  /** When true, runs an internal requestAnimationFrame loop (used for library thumbnails) */
  autoPlay?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
}

const CSS_BLEND_MAP: Record<string, React.CSSProperties['mixBlendMode']> = {
  'source-over': 'normal',
  screen: 'screen',
  lighter: 'plus-lighter',
  overlay: 'overlay',
};

export function ShaderCanvas({
  shaderId,
  timeSeconds,
  speed = 1,
  opacity = 1,
  blendMode = 'screen',
  className = '',
  autoPlay = false,
  onCanvasReady,
}: ShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glStateRef = useRef<{
    gl: WebGLRenderingContext;
    program: WebGLProgram;
    uRes: WebGLUniformLocation | null;
    uTime: WebGLUniformLocation | null;
    uMouse: WebGLUniformLocation | null;
  } | null>(null);
  const timeRef = useRef(timeSeconds);
  const speedRef = useRef(speed);

  timeRef.current = timeSeconds;
  speedRef.current = speed;

  useEffect(() => {
    const canvas = canvasRef.current;
    onCanvasReady?.(canvas);
    return () => onCanvasReady?.(null);
  }, [onCanvasReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;

    const preset = getShaderById(shaderId);

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn(`Shader compile warning (${shaderId}):`, gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, SHADER_VERTEX_SOURCE);
    const fs = compile(gl.FRAGMENT_SHADER, preset.fragment);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(`Shader link warning (${shaderId}):`, gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return;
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

    glStateRef.current = {
      gl,
      program,
      uRes: gl.getUniformLocation(program, 'iResolution'),
      uTime: gl.getUniformLocation(program, 'iTime'),
      uMouse: gl.getUniformLocation(program, 'iMouse'),
    };

    const renderFrame = (t: number) => {
      const state = glStateRef.current;
      if (!state) return;
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(160, Math.min(autoPlay ? 260 : 720, Math.round(rect.width || 320)));
      const targetH = Math.max(90, Math.min(autoPlay ? 160 : 720, Math.round(rect.height || 180)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      state.gl.viewport(0, 0, canvas.width, canvas.height);
      state.gl.useProgram(state.program);
      if (state.uRes) state.gl.uniform2f(state.uRes, canvas.width, canvas.height);
      if (state.uTime) state.gl.uniform1f(state.uTime, t * speedRef.current);
      if (state.uMouse) state.gl.uniform2f(state.uMouse, 0, 0);
      state.gl.drawArrays(state.gl.TRIANGLES, 0, 6);
    };

    renderFrame(timeRef.current);

    let rafId = 0;
    const startMs = performance.now();
    if (autoPlay) {
      const loop = (now: number) => {
        renderFrame((now - startMs) / 1000);
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      gl.deleteBuffer(buffer);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      glStateRef.current = null;
    };
  }, [shaderId, autoPlay]);

  useEffect(() => {
    if (autoPlay) return;
    const state = glStateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.max(160, Math.min(720, Math.round(rect.width || 640)));
    const targetH = Math.max(90, Math.min(720, Math.round(rect.height || 360)));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    state.gl.viewport(0, 0, canvas.width, canvas.height);
    state.gl.useProgram(state.program);
    if (state.uRes) state.gl.uniform2f(state.uRes, canvas.width, canvas.height);
    if (state.uTime) state.gl.uniform1f(state.uTime, timeSeconds * speed);
    if (state.uMouse) state.gl.uniform2f(state.uMouse, 0, 0);
    state.gl.drawArrays(state.gl.TRIANGLES, 0, 6);
  }, [timeSeconds, speed, autoPlay]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        opacity,
        mixBlendMode: CSS_BLEND_MAP[blendMode] ?? 'screen',
      }}
    />
  );
}
