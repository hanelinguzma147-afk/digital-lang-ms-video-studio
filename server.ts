import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY?.trim() || undefined;
}

// Shared standard Gemini client (used for gemini-helium & gemini-embedding-2)
const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta Live API client (required for gemini-4-live-translate)
const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// API Health & Capabilities
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasApiKey: Boolean(getApiKey()) });
});

app.get('/api/ai/capabilities', (_req, res) => {
  const configured = Boolean(getApiKey());
  res.json({
    configured,
    models: {
      analysis: { id: 'gemini-helium', available: configured },
      embeddings: { id: 'gemini-embedding-2', available: configured },
      liveTranslate: { id: 'gemini-4-live-translate', available: configured },
      videoGenPaid: { id: 'gemini-omni-1.2-flash', requiresPaidKey: true },
      imageGenPaid: { id: 'gemini-nano-banana-3', requiresPaidKey: true },
      videoDeepPaid: { id: 'gemini-4-neon', requiresPaidKey: true },
    },
  });
});

// Multimodal Video Frame / Image / Script Analysis using gemini-helium (Interactions API)
app.post('/api/ai/analyze', async (req, res) => {
  try {
    if (!getApiKey()) {
      res.status(400).json({
        error: 'Clave de API no configurada. Configúrala en el panel Settings > Secrets.',
      });
      return;
    }

    const {
      prompt,
      images,
      mode,
    }: {
      prompt?: string;
      images?: Array<{ data: string; mimeType: string; label?: string }>;
      mode?: 'analyze' | 'titles' | 'script';
    } = req.body ?? {};

    const cleanPrompt = (prompt || '').trim();
    if (!cleanPrompt && (!images || images.length === 0)) {
      res.status(400).json({ error: 'Proporciona una instrucción o al menos un fotograma para analizar.' });
      return;
    }

    const systemInstruction =
      mode === 'titles'
        ? 'Eres director creativo de DIGITAL LANG MS VIDEO STUDIO. Responde siempre en español claro y directo. Devuelve JSON válido con una lista de 5 propuestas de títulos breves y profesionales para vídeo.'
        : mode === 'script'
          ? 'Eres guionista y editor senior de vídeo en DIGITAL LANG MS VIDEO STUDIO. Responde siempre en español profesional, con estructura práctica por escenas y tiempos sugeridos.'
          : 'Eres asistente experto en análisis y montaje de vídeo en DIGITAL LANG MS VIDEO STUDIO. Analiza con precisión visual y narrativa en español. Incluye resumen breve, momentos destacados y sugerencias reales de recorte, ritmo y títulos.';

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (Array.isArray(images)) {
      for (const img of images.slice(0, 6)) {
        if (img && typeof img.data === 'string' && img.data.length > 0) {
          const base64 = img.data.includes(',') ? img.data.split(',')[1] : img.data;
          inputParts.push({
            type: 'image',
            mime_type: img.mimeType || 'image/jpeg',
            data: base64,
          });
        }
      }
    }

    inputParts.push({
      type: 'text',
      text:
        cleanPrompt ||
        'Analiza estos fotogramas del vídeo y sugiere un resumen, qué partes conservar/recortar y títulos adecuados.',
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: inputParts,
      store: false,
      ...(mode === 'titles'
        ? {
            response_format: {
              type: 'text' as const,
              mime_type: 'application/json' as const,
              schema: {
                type: 'object',
                properties: {
                  titles: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        text: { type: 'string' },
                        style: { type: 'string' },
                        duration: { type: 'number' },
                      },
                      required: ['text', 'style', 'duration'],
                    },
                  },
                },
                required: ['titles'],
              },
            },
          }
        : {}),
    });

    const outputText = interaction.output_text ?? '';
    res.json({
      text: outputText,
      model: 'gemini-helium',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al procesar con Gemini.';
    console.error('[/api/ai/analyze]', message);
    res.status(500).json({ error: message });
  }
});

// Real audio transcription into timestamped subtitle segments (gemini-helium)
app.post('/api/ai/transcribe', async (req, res) => {
  try {
    if (!getApiKey()) {
      res.status(400).json({
        error: 'Clave de API no configurada. Configúrala en el panel Settings > Secrets.',
      });
      return;
    }

    const {
      audioBase64,
      mimeType,
      language,
      duration,
    }: {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
      duration?: number;
    } = req.body ?? {};

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'No se recibió audio para transcribir.' });
      return;
    }

    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const safeLang = (language || 'es').slice(0, 10);
    const maxDur = Number.isFinite(duration) && (duration || 0) > 0 ? Number(duration) : 60;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Eres transcriptor profesional de subtítulos para edición de vídeo. Transcribe fielmente lo que se escucha en el audio y divídelo en subtítulos cortos y legibles con marcas de tiempo en segundos (start y end dentro de la duración del audio). Devuelve solo JSON válido.',
      input: [
        {
          type: 'audio',
          mime_type: mimeType || 'audio/wav',
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `Transcribe este audio (idioma preferido: ${safeLang}, duración aproximada: ${maxDur.toFixed(1)}s) en segmentos cortos de subtítulos con start y end en segundos. Si no hay voz clara, devuelve un arreglo vacío.`,
        },
      ],
      store: false,
      response_format: {
        type: 'text' as const,
        mime_type: 'application/json' as const,
        schema: {
          type: 'object',
          properties: {
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  start: { type: 'number' },
                  end: { type: 'number' },
                  text: { type: 'string' },
                },
                required: ['start', 'end', 'text'],
              },
            },
          },
          required: ['segments'],
        },
      },
    });

    let segments: Array<{ start: number; end: number; text: string }> = [];
    try {
      const parsed = JSON.parse(interaction.output_text || '{}') as {
        segments?: Array<{ start?: number; end?: number; text?: string }>;
      };
      if (Array.isArray(parsed.segments)) {
        segments = parsed.segments
          .map((s) => ({
            start: Math.max(0, Math.min(maxDur, Number(s.start) || 0)),
            end: Math.max(0.2, Math.min(maxDur, Number(s.end) || 0)),
            text: String(s.text || '').trim(),
          }))
          .filter((s) => s.text.length > 0 && s.end > s.start);
      }
    } catch {
      segments = [];
    }

    res.json({ segments, model: 'gemini-helium' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al transcribir el audio.';
    console.error('[/api/ai/transcribe]', message);
    res.status(500).json({ error: message });
  }
});

// Semantic Search & Similarity Matching using gemini-embedding-2
app.post('/api/ai/embeddings', async (req, res) => {
  try {
    if (!getApiKey()) {
      res.status(400).json({
        error: 'Clave de API no configurada. Configúrala en el panel Settings > Secrets.',
      });
      return;
    }

    const {
      query,
      items,
    }: {
      query?: string;
      items?: Array<{ id: string; text: string; imageBase64?: string; imageMimeType?: string }>;
    } = req.body ?? {};

    const cleanQuery = (query || '').trim();
    if (!cleanQuery || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Se requiere una consulta y al menos un recurso para comparar.' });
      return;
    }

    const cappedItems = items.slice(0, 30);

    const queryResult = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [cleanQuery],
    });
    const queryVec = queryResult.embeddings?.[0]?.values;
    if (!queryVec || queryVec.length === 0) {
      res.status(500).json({ error: 'No se pudo generar el vector de búsqueda.' });
      return;
    }

    const contentsPayload = cappedItems.map((item) => {
      if (item.imageBase64 && item.imageMimeType) {
        const cleanData = item.imageBase64.includes(',')
          ? item.imageBase64.split(',')[1]
          : item.imageBase64;
        return {
          parts: [
            { text: item.text },
            { inlineData: { data: cleanData, mimeType: item.imageMimeType } },
          ],
        };
      }
      return { parts: [{ text: item.text }] };
    });

    const itemsResult = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: contentsPayload,
    });

    const embeddings = itemsResult.embeddings ?? [];
    const ranked = cappedItems
      .map((item, idx) => {
        const vec = embeddings[idx]?.values ?? [];
        const score = vec.length > 0 ? cosineSimilarity(queryVec, vec) : 0;
        return { id: item.id, score: Number(score.toFixed(4)) };
      })
      .sort((a, b) => b.score - a.score);

    res.json({ results: ranked, model: 'gemini-embedding-2' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al calcular similitud semántica.';
    console.error('[/api/ai/embeddings]', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const server = http.createServer(app);

  // WebSocket bridge for Live Speech-to-Speech Translation (gemini-4-live-translate)
  const wss = new WebSocketServer({ server, path: '/ws/live-translate' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const url = new URL(req.url || '/ws/live-translate', `http://${req.headers.host || 'localhost'}`);
    const targetLanguageCode = (url.searchParams.get('target') || 'en').slice(0, 10);
    const voiceName = (url.searchParams.get('voice') || '').trim();

    if (!getApiKey()) {
      clientWs.send(
        JSON.stringify({
          error: 'Clave de API no configurada para traducción en vivo.',
        })
      );
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;

    try {
      const config: {
        responseModalities: Modality[];
        inputAudioTranscription: Record<string, never>;
        outputAudioTranscription: Record<string, never>;
        translationConfig: {
          targetLanguageCode: string;
          echoTargetLanguage: boolean;
        };
        speechConfig?: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: string;
            };
          };
        };
      } = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode,
          echoTargetLanguage: false,
        },
      };

      if (voiceName) {
        config.speechConfig = {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        };
      }

      session = await liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config,
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (event) => {
            console.error('[live-translate error]', event);
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: 'Error en la sesión de traducción en vivo.',
                })
              );
            }
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ closed: true }));
            }
          },
        },
      });

      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, targetLanguageCode }));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo conectar a traducción en vivo.';
      console.error('[live-translate connect]', message);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DIGITAL LANG MS VIDEO STUDIO activo en http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
