import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Info,
  Loader2,
  Mic,
  MicOff,
  Search,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import type { MediaAsset, ProjectData } from '../types/studio';
import { extractFramesFromAsset, formatTimecode } from '../utils/media';

interface AIToolsViewProps {
  assets: MediaAsset[];
  projects: ProjectData[];
  onAddTextClip: (text: string, label?: string, duration?: number) => void;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onOpenProject: (project: ProjectData) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
}

type AITab = 'analyze' | 'search' | 'translate';

interface GeneratedTitleItem {
  text: string;
  style: string;
  duration: number;
}

const TARGET_LANGUAGES = [
  { code: 'en', label: 'Inglés' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Francés' },
  { code: 'de', label: 'Alemán' },
  { code: 'pt', label: 'Portugués' },
  { code: 'it', label: 'Italiano' },
  { code: 'ja', label: 'Japonés' },
];

const VOICE_OPTIONS = [
  { value: '', label: 'Espejar voz del hablante (auto)' },
  { value: 'Kore', label: 'Kore' },
  { value: 'Puck', label: 'Puck' },
  { value: 'Charon', label: 'Charon' },
  { value: 'Zephyr', label: 'Zephyr' },
];

function floatTo16BitPCMBase64(input: Float32Array): string {
  const buf = new ArrayBuffer(input.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PCMToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function AIToolsView({
  assets,
  projects,
  onAddTextClip,
  onAddAssetToTimeline,
  onOpenProject,
  onNotify,
}: AIToolsViewProps) {
  const [tab, setTab] = useState<AITab>('analyze');

  // Multimodal analysis (gemini-helium)
  const visualAssets = assets.filter((a) => (a.type === 'video' || a.type === 'image') && !a.missingFile);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [analyzeMode, setAnalyzeMode] = useState<'analyze' | 'titles' | 'script'>('analyze');
  const [prompt, setPrompt] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisText, setAnalysisText] = useState('');
  const [generatedTitles, setGeneratedTitles] = useState<GeneratedTitleItem[]>([]);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Semantic search (gemini-embedding-2)
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; kind: 'asset' | 'project'; label: string; meta: string; score: number }>
  >([]);

  // Live translation (gemini-4-live-translate)
  const [targetLang, setTargetLang] = useState('en');
  const [voicePreset, setVoicePreset] = useState('');
  const [liveActive, setLiveActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState('Inactivo');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [inputTranscript, setInputTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);

  const stopLiveTranslation = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    inCtxRef.current?.close().catch(() => {});
    inCtxRef.current = null;
    outCtxRef.current?.close().catch(() => {});
    outCtxRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    nextPlayTimeRef.current = 0;
    setLiveActive(false);
    setLiveStatus('Inactivo');
  };

  useEffect(() => {
    return () => {
      stopLiveTranslation();
    };
  }, []);

  const handleAnalyze = async () => {
    const asset = visualAssets.find((a) => a.id === selectedAssetId);
    if (!prompt.trim() && !asset) {
      setAnalyzeError('Escribe una instrucción o selecciona un vídeo/imagen de tu biblioteca.');
      return;
    }
    setAnalyzing(true);
    setAnalyzeError(null);
    setAnalysisText('');
    setGeneratedTitles([]);
    try {
      const images = asset ? await extractFramesFromAsset(asset, 4) : undefined;
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          images,
          mode: analyzeMode,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error en el análisis con Gemini.');
      const text = data.text || '';
      if (analyzeMode === 'titles') {
        try {
          const parsed = JSON.parse(text) as { titles?: GeneratedTitleItem[] };
          if (Array.isArray(parsed.titles)) {
            setGeneratedTitles(parsed.titles);
          } else {
            setAnalysisText(text);
          }
        } catch {
          setAnalysisText(text);
        }
      } else {
        setAnalysisText(text);
      }
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'No se pudo completar el análisis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSemanticSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchError('Escribe qué buscas en tu biblioteca o proyectos.');
      return;
    }
    const items: Array<{ id: string; text: string; kind: 'asset' | 'project'; label: string; meta: string }> = [
      ...assets.map((a) => ({
        id: `asset:${a.id}`,
        kind: 'asset' as const,
        label: a.displayName,
        meta: `${a.type.toUpperCase()} · ${formatTimecode(a.duration)}`,
        text: `${a.displayName} ${a.name} tipo ${a.type} ${a.hasAudio ? 'con audio real' : 'sin audio'}`,
      })),
      ...projects.map((p) => ({
        id: `proj:${p.id}`,
        kind: 'project' as const,
        label: p.name,
        meta: `Proyecto · ${p.aspectRatio} · ${p.clips.length} clips`,
        text: `Proyecto ${p.name} formato ${p.aspectRatio} clips ${p.clips.map((c) => c.name).join(' ')}`,
      })),
    ];

    if (items.length === 0) {
      setSearchError('Importa archivos o guarda algún proyecto antes de buscar.');
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch('/api/ai/embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery.trim(),
          items: items.map(({ id, text }) => ({ id, text })),
        }),
      });
      const data = (await res.json()) as {
        results?: Array<{ id: string; score: number }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Error en búsqueda semántica.');
      const itemMap = new Map(items.map((it) => [it.id, it]));
      const ranked = (data.results || [])
        .map((r) => {
          const it = itemMap.get(r.id);
          if (!it) return null;
          return {
            id: r.id,
            kind: it.kind,
            label: it.label,
            meta: it.meta,
            score: r.score,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      setSearchResults(ranked);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'No se pudo realizar la búsqueda.');
    } finally {
      setSearching(false);
    }
  };

  const startLiveTranslation = async () => {
    setLiveError(null);
    setInputTranscript('');
    setOutputTranscript('');
    setLiveStatus('Solicitando micrófono…');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({ target: targetLang });
      if (voicePreset) params.set('voice', voicePreset);
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-translate?${params.toString()}`);
      wsRef.current = ws;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const outCtx = new AudioCtx({ sampleRate: 24000 });
      outCtxRef.current = outCtx;
      nextPlayTimeRef.current = outCtx.currentTime;

      ws.onopen = () => {
        setLiveStatus('Conectando a traducción en vivo…');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            error?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            audio?: string;
            interrupted?: boolean;
            closed?: boolean;
          };
          if (msg.error) {
            setLiveError(msg.error);
            stopLiveTranslation();
            return;
          }
          if (msg.ready) {
            setLiveStatus('Traducción activa · Habla al micrófono');
            setLiveActive(true);

            const inCtx = new AudioCtx({ sampleRate: 16000 });
            inCtxRef.current = inCtx;
            const source = inCtx.createMediaStreamSource(stream);
            const processor = inCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            processor.onaudioprocess = (ev) => {
              if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
              const pcm = floatTo16BitPCMBase64(ev.inputBuffer.getChannelData(0));
              wsRef.current.send(JSON.stringify({ audio: pcm }));
            };
            source.connect(processor);
            processor.connect(inCtx.destination);
          }
          if (msg.inputTranscript) {
            setInputTranscript((prev) => (prev ? `${prev} ${msg.inputTranscript}` : msg.inputTranscript || ''));
          }
          if (msg.outputTranscript) {
            setOutputTranscript((prev) => (prev ? `${prev} ${msg.outputTranscript}` : msg.outputTranscript || ''));
          }
          if (msg.audio && outCtxRef.current) {
            const floatData = base64PCMToFloat32(msg.audio);
            const buffer = outCtxRef.current.createBuffer(1, floatData.length, 24000);
            buffer.copyToChannel(floatData, 0);
            const node = outCtxRef.current.createBufferSource();
            node.buffer = buffer;
            node.connect(outCtxRef.current.destination);
            const startAt = Math.max(outCtxRef.current.currentTime, nextPlayTimeRef.current);
            node.start(startAt);
            nextPlayTimeRef.current = startAt + buffer.duration;
          }
          if (msg.closed) {
            stopLiveTranslation();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setLiveError('Error de conexión WebSocket con el servidor.');
        stopLiveTranslation();
      };
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'No se pudo acceder al micrófono.');
      stopLiveTranslation();
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-5xl space-y-6 pb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#edf1f7]">Herramientas IA</h1>
          <p className="mt-1 text-sm text-[#8b96a9]">
            Funciones reales en servidor: análisis visual de fotogramas, búsqueda semántica y traducción simultánea de voz.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#1e2636]">
          {[
            { id: 'analyze' as const, label: 'Análisis y guiones', icon: Wand2 },
            { id: 'search' as const, label: 'Búsqueda semántica', icon: Search },
            { id: 'translate' as const, label: 'Traducción en vivo', icon: AudioLines },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'text-[#2dd4bf]' : 'text-[#8b96a9] hover:text-[#edf1f7]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-[#2dd4bf]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab: Analyze */}
        {tab === 'analyze' && (
          <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#95a0b3]">
                  Recurso visual de tu biblioteca (opcional)
                </span>
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3 py-2 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                >
                  <option value="">Solo texto / sin archivo</option>
                  {visualAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName} ({a.type === 'video' ? formatTimecode(a.duration) : 'Imagen'})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#95a0b3]">Modo de trabajo</span>
                <select
                  value={analyzeMode}
                  onChange={(e) => setAnalyzeMode(e.target.value as 'analyze' | 'titles' | 'script')}
                  className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3 py-2 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                >
                  <option value="analyze">Análisis de fotogramas y recortes</option>
                  <option value="titles">Proponer 5 títulos listos para línea de tiempo</option>
                  <option value="script">Escribir guión por escenas</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#95a0b3]">Instrucción</span>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ej. Sugiere puntos de corte para un reel de 20 segundos y títulos directos..."
                className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] p-3 text-sm text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none resize-none"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-[#7f8ba0]">
                Modelo: gemini-helium · Extrae fotogramas reales directamente de tus clips.
              </p>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleAnalyze()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2dd4bf] px-5 py-2 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] disabled:opacity-50 transition-colors"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {analyzing ? 'Analizando…' : 'Ejecutar análisis'}
              </button>
            </div>

            {analyzeError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {analyzeError}
              </div>
            )}

            {generatedTitles.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8b96a9]">
                  Títulos sugeridos
                </h3>
                <div className="divide-y divide-[#1a2230] rounded-xl border border-[#222a38] bg-[#0c1017]">
                  {generatedTitles.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#edf1f7]">{item.text}</p>
                        <p className="text-[11px] text-[#7f8ba0]">
                          {item.style} · {item.duration}s
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onAddTextClip(item.text, item.style, item.duration || 4);
                          onNotify('Título añadido a la línea de tiempo', 'ok');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3a52] bg-[#151d2b] px-3 py-1.5 text-xs font-medium text-[#2dd4bf] hover:border-[#2dd4bf]/60"
                      >
                        <Type className="h-3.5 w-3.5" />
                        Añadir a pista
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {analysisText && (
              <div className="rounded-xl border border-[#222a38] bg-[#0c1017] p-4 whitespace-pre-wrap text-sm leading-relaxed text-[#cbd5e1]">
                {analysisText}
              </div>
            )}
          </section>
        )}

        {/* Tab: Semantic Search */}
        {tab === 'search' && (
          <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-5">
            <div className="flex flex-wrap gap-2.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSemanticSearch();
                }}
                placeholder="Describe el archivo o proyecto que buscas (ej. toma con audio para podcast)…"
                className="flex-1 min-w-[220px] rounded-xl border border-[#273144] bg-[#0b0e14] px-4 py-2.5 text-sm text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
              />
              <button
                type="button"
                disabled={searching}
                onClick={() => void handleSemanticSearch()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2dd4bf] px-5 py-2.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] disabled:opacity-50"
              >
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Buscar
              </button>
            </div>

            <p className="text-[11px] text-[#7f8ba0]">
              Modelo: gemini-embedding-2 · Compara tus recursos importados ({assets.length}) y proyectos guardados ({projects.length}) por similitud coseno.
            </p>

            {searchError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {searchError}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="divide-y divide-[#1a2230] rounded-xl border border-[#222a38] bg-[#0c1017]">
                {searchResults.map((res) => (
                  <div key={res.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#edf1f7]">{res.label}</p>
                      <p className="text-[11px] text-[#7f8ba0]">
                        {res.meta} · Similitud {(res.score * 100).toFixed(1)}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (res.kind === 'asset') {
                          const target = assets.find((a) => `asset:${a.id}` === res.id);
                          if (target) {
                            onAddAssetToTimeline(target);
                            onNotify(`"${target.displayName}" añadido a la pista`, 'ok');
                          }
                        } else {
                          const target = projects.find((p) => `proj:${p.id}` === res.id);
                          if (target) onOpenProject(target);
                        }
                      }}
                      className="shrink-0 rounded-lg border border-[#2d3a52] bg-[#151d2b] px-3 py-1.5 text-xs font-medium text-[#38bdf8] hover:border-[#38bdf8]/60"
                    >
                      {res.kind === 'asset' ? 'Añadir a pista' : 'Abrir proyecto'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Live Translate */}
        {tab === 'translate' && (
          <section className="rounded-2xl border border-[#222a38] bg-[#10141d] p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#95a0b3]">Idioma de destino</span>
                <select
                  value={targetLang}
                  disabled={liveActive}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3 py-2 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none disabled:opacity-60"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#95a0b3]">Voz de salida</span>
                <select
                  value={voicePreset}
                  disabled={liveActive}
                  onChange={(e) => setVoicePreset(e.target.value)}
                  className="w-full rounded-xl border border-[#273144] bg-[#0b0e14] px-3 py-2 text-sm text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none disabled:opacity-60"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#202736] bg-[#0c1017] p-4">
              <div>
                <p className="text-sm font-medium text-[#edf1f7]">{liveStatus}</p>
                <p className="text-[11px] text-[#7f8ba0] mt-0.5">
                  Modelo: gemini-4-live-translate · Audio PCM real 16 kHz entrada / 24 kHz salida.
                </p>
              </div>
              {liveActive ? (
                <button
                  type="button"
                  onClick={stopLiveTranslation}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400"
                >
                  <MicOff className="h-4 w-4" />
                  Detener
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startLiveTranslation()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf]"
                >
                  <Mic className="h-4 w-4" />
                  Iniciar traducción
                </button>
              )}
            </div>

            {liveError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {liveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#202736] bg-[#0c1017] p-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7f8ba0]">
                  Transcripción original
                </p>
                <p className="min-h-[84px] text-sm leading-relaxed text-[#cbd5e1]">
                  {inputTranscript || 'Habla por el micrófono para ver la transcripción.'}
                </p>
              </div>
              <div className="rounded-xl border border-[#202736] bg-[#0c1017] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2dd4bf]">
                    Traducción
                  </p>
                  {outputTranscript && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddTextClip(outputTranscript.slice(-110), 'Subtítulo traducido');
                        onNotify('Subtítulo traducido añadido a la línea de tiempo', 'ok');
                      }}
                      className="text-[11px] font-medium text-[#38bdf8] hover:underline"
                    >
                      Añadir como subtítulo
                    </button>
                  )}
                </div>
                <p className="min-h-[84px] text-sm leading-relaxed text-[#edf1f7]">
                  {outputTranscript || 'La traducción aparecerá y se reproducirá en tiempo real.'}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Honest note about paid-only generators (user declined paid API key setup) */}
        <section className="rounded-xl border border-[#202736] bg-[#0d1118] px-4 py-3.5 flex items-start gap-3">
          <Info className="h-4 w-4 text-[#7f8ba0] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-[#8b96a9]">
            Los generadores multimedia avanzados de pago (<span className="text-[#cbd5e1]">gemini-omni-1.2-flash</span> para vídeo,{' '}
            <span className="text-[#cbd5e1]">gemini-nano-banana-3</span> para imagen y{' '}
            <span className="text-[#cbd5e1]">gemini-4-neon</span> para análisis profundo de vídeo) requieren una clave con facturación activa configurada en{' '}
            <strong className="text-[#cbd5e1]">Settings &gt; Secrets</strong>. No se generan recursos simulados.
          </p>
        </section>
      </div>
    </div>
  );
}
