import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  ExternalLink,
  FileJson,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Music,
  RefreshCw,
  Search,
  Table2,
  Type,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MediaAsset, ProjectData } from '../types/studio';
import {
  WorkspaceAuthError,
  downloadDriveFileAsBlob,
  getGmailMessageBody,
  getSheetValues,
  getSpreadsheetMetadata,
  listChatMessages,
  listChatSpaces,
  listDriveFiles,
  listGmailMessages,
  type ChatMessage,
  type ChatSpace,
  type DriveFile,
  type GmailMessageSummary,
  type SheetMetadata,
} from '../utils/workspaceApi';
import { createAssetFromFile, formatBytes } from '../utils/media';
import { FIREBASE_PROJECT_ID } from '../utils/firebase';

interface WorkspaceViewProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  accessToken: string | null;
  onGoogleSignIn: () => void;
  onGoogleLogout: () => void;
  onAuthExpired: () => void;
  onImportAsset: (asset: MediaAsset) => void;
  onLoadProjectData: (data: ProjectData) => void;
  onAddTextClip: (text: string, label?: string) => void;
  onRequestSaveProjectToDrive: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
}

type WsTab = 'drive' | 'gmail' | 'sheets' | 'chat';

const CHAT_CONSOLE_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`;

export function WorkspaceView({
  open,
  onClose,
  user,
  accessToken,
  onGoogleSignIn,
  onGoogleLogout,
  onAuthExpired,
  onImportAsset,
  onLoadProjectData,
  onAddTextClip,
  onRequestSaveProjectToDrive,
  onNotify,
}: WorkspaceViewProps) {
  const [tab, setTab] = useState<WsTab>('drive');

  // Drive state
  const [driveMode, setDriveMode] = useState<'all' | 'media' | 'projects' | 'sheets'>('all');
  const [driveQuery, setDriveQuery] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveBusyId, setDriveBusyId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Gmail state
  const [gmailQuery, setGmailQuery] = useState('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<GmailMessageSummary | null>(null);
  const [msgBodyLoading, setMsgBodyLoading] = useState(false);

  // Sheets state
  const [sheetFiles, setSheetFiles] = useState<DriveFile[]>([]);
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [sheetMeta, setSheetMeta] = useState<SheetMetadata | null>(null);
  const [activeSheetName, setActiveSheetName] = useState('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);

  // Chat state
  const [chatSpaces, setChatSpaces] = useState<ChatSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<ChatSpace | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<{ status?: number; message: string } | null>(null);

  const handleWsError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        onAuthExpired();
        return 'Tu sesión de Google expiró. Vuelve a iniciar sesión.';
      }
      return err instanceof Error ? err.message : fallback;
    },
    [onAuthExpired]
  );

  const loadDrive = useCallback(async () => {
    if (!accessToken) return;
    setDriveLoading(true);
    setDriveError(null);
    try {
      const files = await listDriveFiles(accessToken, driveQuery, driveMode);
      setDriveFiles(files);
    } catch (err) {
      setDriveError(handleWsError(err, 'No se pudieron leer los archivos de Drive.'));
    } finally {
      setDriveLoading(false);
    }
  }, [accessToken, driveQuery, driveMode, handleWsError]);

  const loadGmail = useCallback(async () => {
    if (!accessToken) return;
    setGmailLoading(true);
    setGmailError(null);
    try {
      const list = await listGmailMessages(accessToken, gmailQuery);
      setMessages(list);
    } catch (err) {
      setGmailError(handleWsError(err, 'No se pudieron cargar los mensajes de Gmail.'));
    } finally {
      setGmailLoading(false);
    }
  }, [accessToken, gmailQuery, handleWsError]);

  const loadSheetsList = useCallback(async () => {
    if (!accessToken) return;
    setSheetsLoading(true);
    setSheetsError(null);
    try {
      const files = await listDriveFiles(accessToken, '', 'sheets');
      setSheetFiles(files);
    } catch (err) {
      setSheetsError(handleWsError(err, 'No se pudieron listar las hojas de cálculo.'));
    } finally {
      setSheetsLoading(false);
    }
  }, [accessToken, handleWsError]);

  const loadChatSpacesList = useCallback(async () => {
    if (!accessToken) return;
    setChatLoading(true);
    setChatError(null);
    try {
      const spaces = await listChatSpaces(accessToken);
      setChatSpaces(spaces);
    } catch (err) {
      const status = err instanceof WorkspaceAuthError ? err.status : undefined;
      setChatError({
        status,
        message: handleWsError(err, 'No se pudo consultar Google Chat.'),
      });
    } finally {
      setChatLoading(false);
    }
  }, [accessToken, handleWsError]);

  useEffect(() => {
    if (!open || !accessToken) return;
    if (tab === 'drive') void loadDrive();
    if (tab === 'gmail') void loadGmail();
    if (tab === 'sheets') void loadSheetsList();
    if (tab === 'chat') void loadChatSpacesList();
  }, [open, accessToken, tab, loadDrive, loadGmail, loadSheetsList, loadChatSpacesList]);

  if (!open) return null;

  const handleImportDriveFile = async (df: DriveFile) => {
    if (!accessToken) return;
    setDriveBusyId(df.id);
    try {
      const blob = await downloadDriveFileAsBlob(accessToken, df.id);
      if (df.mimeType === 'application/json' || df.name.endsWith('.json')) {
        const text = await blob.text();
        const parsed = JSON.parse(text) as ProjectData;
        if (!parsed.id || !Array.isArray(parsed.clips)) {
          throw new Error('El JSON no corresponde a un proyecto de DIGITAL LANG MS.');
        }
        onLoadProjectData(parsed);
        onNotify(`Proyecto "${parsed.name}" cargado desde Drive`, 'ok');
        onClose();
        return;
      }

      const file = new File([blob], df.name, { type: df.mimeType });
      const asset = await createAssetFromFile(file, 'drive', df.id);
      if (!asset) {
        throw new Error('Tipo de archivo multimedia no compatible con el editor.');
      }
      onImportAsset(asset);
      onNotify(`"${df.name}" importado desde Google Drive`, 'ok');
    } catch (err) {
      onNotify(handleWsError(err, 'No se pudo importar el archivo desde Drive.'), 'err');
    } finally {
      setDriveBusyId(null);
    }
  };

  const handleSelectGmailMessage = async (m: GmailMessageSummary) => {
    setSelectedMsg(m);
    if (!accessToken || m.bodyText !== undefined) return;
    setMsgBodyLoading(true);
    try {
      const body = await getGmailMessageBody(accessToken, m.id);
      const updated = { ...m, bodyText: body };
      setSelectedMsg(updated);
      setMessages((prev) => prev.map((item) => (item.id === m.id ? updated : item)));
    } catch (err) {
      onNotify(handleWsError(err, 'No se pudo leer el contenido del correo.'), 'err');
    } finally {
      setMsgBodyLoading(false);
    }
  };

  const handleOpenSpreadsheet = async (spreadsheetId: string) => {
    const cleanId = spreadsheetId.trim();
    if (!accessToken || !cleanId) return;
    setSheetsLoading(true);
    setSheetsError(null);
    setSheetRows([]);
    try {
      const meta = await getSpreadsheetMetadata(accessToken, cleanId);
      setSheetMeta(meta);
      const firstTab = meta.sheets[0] || '';
      setActiveSheetName(firstTab);
      if (firstTab) {
        const rows = await getSheetValues(accessToken, cleanId, firstTab);
        setSheetRows(rows);
      }
    } catch (err) {
      setSheetsError(handleWsError(err, 'No se pudo abrir la hoja de cálculo.'));
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleChangeSheetTab = async (title: string) => {
    if (!accessToken || !sheetMeta) return;
    setActiveSheetName(title);
    setSheetsLoading(true);
    setSheetsError(null);
    try {
      const rows = await getSheetValues(accessToken, sheetMeta.spreadsheetId, title);
      setSheetRows(rows);
    } catch (err) {
      setSheetsError(handleWsError(err, 'No se pudieron leer las filas de la pestaña.'));
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleSelectChatSpace = async (space: ChatSpace) => {
    if (!accessToken) return;
    setSelectedSpace(space);
    setChatLoading(true);
    setChatError(null);
    try {
      const msgs = await listChatMessages(accessToken, space.name);
      setChatMessages(msgs);
    } catch (err) {
      const status = err instanceof WorkspaceAuthError ? err.status : undefined;
      setChatError({
        status,
        message: handleWsError(err, 'No se pudieron leer los mensajes del espacio.'),
      });
    } finally {
      setChatLoading(false);
    }
  };

  const renderDriveIcon = (mime: string) => {
    if (mime.startsWith('video/')) return <Film className="h-4 w-4 text-[#2dd4bf]" />;
    if (mime.startsWith('image/')) return <ImageIcon className="h-4 w-4 text-[#38bdf8]" />;
    if (mime.startsWith('audio/')) return <Music className="h-4 w-4 text-amber-400" />;
    if (mime === 'application/json') return <FileJson className="h-4 w-4 text-emerald-400" />;
    if (mime === 'application/vnd.google-apps.spreadsheet') {
      return <Table2 className="h-4 w-4 text-emerald-400" />;
    }
    return <FolderOpen className="h-4 w-4 text-[#8b96a9]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Google Workspace"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#253044] bg-[#0e121a] shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-[#1f2736] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#38bdf8]/12 text-[#38bdf8]">
              <Cloud className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[#edf1f7] truncate">
                Google Workspace
              </h2>
              <p className="text-[11px] text-[#7f8ba0] truncate">
                {user
                  ? `Conectado como ${user.email}`
                  : 'Conecta Drive, Gmail, Sheets y Chat con tu cuenta de Google'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={onGoogleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#273247] px-2.5 py-1.5 text-xs text-[#95a0b3] hover:text-red-300 hover:border-red-500/35 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel"
              className="rounded-lg p-1.5 text-[#8b96a9] hover:bg-[#1a2230] hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {!user || !accessToken ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="max-w-md space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#151d2b] text-[#38bdf8]">
                <Cloud className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[#edf1f7]">
                  Conecta tu espacio de Google Workspace
                </h3>
                <p className="text-sm leading-relaxed text-[#95a0b3]">
                  Accede a tus recursos reales de <strong className="text-[#edf1f7]">Google Drive</strong>,{' '}
                  <strong className="text-[#edf1f7]">Gmail</strong>,{' '}
                  <strong className="text-[#edf1f7]">Google Sheets</strong> y{' '}
                  <strong className="text-[#edf1f7]">Google Chat</strong> directamente dentro del editor.
                </p>
              </div>
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  className="gsi-material-button"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                    <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                    <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                    <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                  </svg>
                  Continuar con Google
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-[#6b7890]">
                El token de acceso se conserva únicamente en la memoria de esta pestaña y no se almacena en el navegador.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1d2534] bg-[#0b0e15] px-4">
              {[
                { id: 'drive' as const, label: 'Google Drive', icon: FolderOpen },
                { id: 'gmail' as const, label: 'Gmail', icon: Mail },
                { id: 'sheets' as const, label: 'Google Sheets', icon: Table2 },
                { id: 'chat' as const, label: 'Google Chat', icon: MessageSquare },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`relative flex items-center gap-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap ${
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

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {/* DRIVE */}
              {tab === 'drive' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6b778d]" />
                        <input
                          type="search"
                          value={driveQuery}
                          onChange={(e) => setDriveQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void loadDrive();
                          }}
                          placeholder="Buscar en Drive…"
                          className="w-56 rounded-lg border border-[#253044] bg-[#0b0e14] py-1.5 pl-8 pr-3 text-xs text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
                        />
                      </div>
                      <select
                        value={driveMode}
                        onChange={(e) =>
                          setDriveMode(e.target.value as 'all' | 'media' | 'projects' | 'sheets')
                        }
                        className="rounded-lg border border-[#253044] bg-[#0b0e14] px-3 py-1.5 text-xs text-[#edf1f7] focus:border-[#2dd4bf] focus:outline-none"
                      >
                        <option value="all">Todos</option>
                        <option value="media">Vídeo, imagen y audio</option>
                        <option value="projects">Proyectos JSON</option>
                        <option value="sheets">Hojas de cálculo</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void loadDrive()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#273247] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#171e2b]"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${driveLoading ? 'animate-spin' : ''}`} />
                        Actualizar
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={onRequestSaveProjectToDrive}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3.5 py-1.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf] transition-colors"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      Guardar proyecto en Drive
                    </button>
                  </div>

                  {driveError && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                      {driveError}
                    </div>
                  )}

                  {driveLoading ? (
                    <div className="flex items-center justify-center py-14 text-sm text-[#8b96a9]">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2dd4bf]" />
                      Consultando Google Drive…
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <p className="py-12 text-center text-sm text-[#7f8ba0]">
                      No se encontraron archivos en Drive con ese filtro.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#1a2230] rounded-xl border border-[#222a38] bg-[#111621]">
                      {driveFiles.map((df) => {
                        const importable =
                          df.mimeType.startsWith('video/') ||
                          df.mimeType.startsWith('image/') ||
                          df.mimeType.startsWith('audio/') ||
                          df.mimeType === 'application/json' ||
                          df.name.endsWith('.json');
                        return (
                          <div
                            key={df.id}
                            className="flex items-center justify-between gap-4 px-4 py-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {renderDriveIcon(df.mimeType)}
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#edf1f7]">
                                  {df.name}
                                </p>
                                <p className="text-[11px] text-[#7f8ba0]">
                                  {df.size ? formatBytes(Number(df.size)) : df.mimeType}
                                </p>
                              </div>
                            </div>
                            {importable ? (
                              <button
                                type="button"
                                disabled={driveBusyId === df.id}
                                onClick={() => void handleImportDriveFile(df)}
                                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#2d3a52] bg-[#161e2d] px-3 py-1.5 text-xs font-medium text-[#edf1f7] hover:border-[#2dd4bf]/60 disabled:opacity-50"
                              >
                                {driveBusyId === df.id && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                {df.mimeType === 'application/json' || df.name.endsWith('.json')
                                  ? 'Cargar proyecto'
                                  : 'Importar'}
                              </button>
                            ) : df.mimeType === 'application/vnd.google-apps.spreadsheet' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setTab('sheets');
                                  setSheetIdInput(df.id);
                                  void handleOpenSpreadsheet(df.id);
                                }}
                                className="shrink-0 rounded-lg border border-[#2d3a52] px-3 py-1.5 text-xs text-[#38bdf8] hover:bg-[#192233]"
                              >
                                Abrir hoja
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* GMAIL */}
              {tab === 'gmail' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex gap-2">
                      <input
                        type="search"
                        value={gmailQuery}
                        onChange={(e) => setGmailQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void loadGmail();
                        }}
                        placeholder="Filtrar correos (ej. guión)…"
                        className="flex-1 rounded-lg border border-[#253044] bg-[#0b0e14] px-3 py-1.5 text-xs text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void loadGmail()}
                        className="rounded-lg border border-[#273247] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#171e2b]"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${gmailLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    {gmailError && (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        {gmailError}
                      </div>
                    )}
                    <div className="max-h-[58vh] overflow-y-auto divide-y divide-[#1a2230] rounded-xl border border-[#222a38] bg-[#111621]">
                      {gmailLoading ? (
                        <div className="flex items-center justify-center py-10 text-xs text-[#8b96a9]">
                          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2dd4bf]" />
                          Cargando correos…
                        </div>
                      ) : messages.length === 0 ? (
                        <p className="py-10 text-center text-xs text-[#7f8ba0]">Sin mensajes.</p>
                      ) : (
                        messages.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => void handleSelectGmailMessage(m)}
                            className={`w-full px-3.5 py-3 text-left transition-colors ${
                              selectedMsg?.id === m.id
                                ? 'bg-[#182231]'
                                : 'hover:bg-[#151c29]'
                            }`}
                          >
                            <p className="truncate text-xs font-semibold text-[#edf1f7]">
                              {m.subject}
                            </p>
                            <p className="truncate text-[11px] text-[#7f8ba0] mt-0.5">{m.from}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-xl border border-[#222a38] bg-[#111621] p-4 flex flex-col">
                    {!selectedMsg ? (
                      <p className="m-auto text-sm text-[#7f8ba0]">
                        Selecciona un correo para leerlo y convertir su contenido en título o guión.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-3 border-b border-[#1d2534] pb-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-semibold text-[#edf1f7]">
                              {selectedMsg.subject}
                            </h3>
                            <p className="text-[11px] text-[#7f8ba0] mt-0.5">{selectedMsg.from}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const text = (selectedMsg.subject || selectedMsg.snippet).slice(0, 90);
                              onAddTextClip(text, 'Título Gmail');
                              onNotify('Título añadido a la línea de tiempo', 'ok');
                            }}
                            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3 py-1.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf]"
                          >
                            <Type className="h-3.5 w-3.5" />
                            Usar como título
                          </button>
                        </div>
                        <div className="mt-3 max-h-[48vh] overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#cbd5e1]">
                          {msgBodyLoading ? (
                            <span className="inline-flex items-center text-[#8b96a9]">
                              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                              Leyendo contenido…
                            </span>
                          ) : (
                            selectedMsg.bodyText || selectedMsg.snippet
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* SHEETS */}
              {tab === 'sheets' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={sheetIdInput}
                      onChange={(e) => setSheetIdInput(e.target.value)}
                      placeholder="ID de la hoja de cálculo…"
                      className="flex-1 min-w-[200px] rounded-lg border border-[#253044] bg-[#0b0e14] px-3 py-1.5 text-xs text-[#edf1f7] placeholder-[#657187] focus:border-[#2dd4bf] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleOpenSpreadsheet(sheetIdInput)}
                      className="rounded-lg bg-[#2dd4bf] px-3.5 py-1.5 text-xs font-semibold text-[#051412] hover:bg-[#49e3cf]"
                    >
                      Cargar hoja
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadSheetsList()}
                      className="rounded-lg border border-[#273247] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#171e2b]"
                    >
                      Listar de Drive
                    </button>
                  </div>

                  {sheetsError && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                      {sheetsError}
                    </div>
                  )}

                  {!sheetMeta && sheetFiles.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {sheetFiles.map((sf) => (
                        <button
                          key={sf.id}
                          type="button"
                          onClick={() => {
                            setSheetIdInput(sf.id);
                            void handleOpenSpreadsheet(sf.id);
                          }}
                          className="flex items-center gap-2.5 rounded-xl border border-[#222a38] bg-[#111621] p-3 text-left hover:border-[#2dd4bf]/50 transition-colors"
                        >
                          <Table2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          <span className="truncate text-xs font-medium text-[#edf1f7]">{sf.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {sheetsLoading && (
                    <div className="flex items-center justify-center py-10 text-xs text-[#8b96a9]">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2dd4bf]" />
                      Leyendo Google Sheets…
                    </div>
                  )}

                  {sheetMeta && !sheetsLoading && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-semibold text-[#edf1f7]">
                          {sheetMeta.title}
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {sheetMeta.sheets.map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void handleChangeSheetTab(st)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                                activeSheetName === st
                                  ? 'bg-[#1f2c3f] text-[#2dd4bf]'
                                  : 'text-[#8b96a9] hover:text-white'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {sheetRows.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#7f8ba0]">
                          La pestaña seleccionada no tiene filas visibles.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-[#222a38] bg-[#111621]">
                          <table className="w-full text-left text-xs">
                            <tbody className="divide-y divide-[#1a2230]">
                              {sheetRows.slice(0, 40).map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-[#161e2b]">
                                  <td className="px-3 py-2 font-mono-tabular text-[10px] text-[#657187]">
                                    {rIdx + 1}
                                  </td>
                                  {row.slice(0, 6).map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="max-w-[200px] truncate px-3 py-2 text-[#cbd5e1]"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                  <td className="px-3 py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const text = row.filter(Boolean).slice(0, 2).join(' · ');
                                        if (text) {
                                          onAddTextClip(text.slice(0, 90), `Fila ${rIdx + 1}`);
                                          onNotify('Texto añadido a la línea de tiempo', 'ok');
                                        }
                                      }}
                                      className="text-[11px] font-medium text-[#2dd4bf] hover:text-[#5ce9d6] whitespace-nowrap"
                                    >
                                      Añadir título
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* CHAT */}
              {tab === 'chat' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#95a0b3]">
                      Espacios de Google Chat disponibles para tu cuenta.
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadChatSpacesList()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#273247] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#171e2b]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${chatLoading ? 'animate-spin' : ''}`} />
                      Actualizar
                    </button>
                  </div>

                  {chatError && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2 text-xs text-amber-200">
                      <p className="font-semibold">
                        {chatError.status === 404
                          ? 'Google Chat API requiere configuración previa en Google Cloud Console.'
                          : chatError.message}
                      </p>
                      <p className="leading-relaxed text-amber-100/80">
                        Ten en cuenta que Google Chat API solo funciona con cuentas{' '}
                        <strong>Business o Enterprise de Google Workspace</strong> (las cuentas personales @gmail.com no están soportadas) y requiere configurar la app de Chat una vez en Cloud Console.
                      </p>
                      <a
                        href={CHAT_CONSOLE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#38bdf8] hover:underline font-medium"
                      >
                        Abrir configuración de Google Chat API
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="lg:col-span-4 space-y-1.5 rounded-xl border border-[#222a38] bg-[#111621] p-2">
                      {chatLoading && chatSpaces.length === 0 ? (
                        <div className="flex items-center justify-center py-8 text-xs text-[#8b96a9]">
                          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2dd4bf]" />
                          Cargando…
                        </div>
                      ) : chatSpaces.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#7f8ba0]">
                          Sin espacios disponibles.
                        </p>
                      ) : (
                        chatSpaces.map((sp) => (
                          <button
                            key={sp.name}
                            type="button"
                            onClick={() => void handleSelectChatSpace(sp)}
                            className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                              selectedSpace?.name === sp.name
                                ? 'bg-[#1a2535] text-[#2dd4bf]'
                                : 'text-[#cbd5e1] hover:bg-[#161e2b]'
                            }`}
                          >
                            {sp.displayName || sp.name}
                          </button>
                        ))
                      )}
                    </div>

                    <div className="lg:col-span-8 rounded-xl border border-[#222a38] bg-[#111621] p-4 max-h-[54vh] overflow-y-auto space-y-3">
                      {!selectedSpace ? (
                        <p className="py-12 text-center text-xs text-[#7f8ba0]">
                          Selecciona un espacio para leer los mensajes recientes.
                        </p>
                      ) : chatMessages.length === 0 ? (
                        <p className="py-12 text-center text-xs text-[#7f8ba0]">
                          No hay mensajes en este espacio.
                        </p>
                      ) : (
                        chatMessages.map((msg) => (
                          <div
                            key={msg.name}
                            className="rounded-lg border border-[#1d2636] bg-[#0d1118] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#38bdf8]">
                                {msg.sender?.displayName || 'Miembro'}
                              </span>
                              {msg.text && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAddTextClip((msg.text || '').slice(0, 90), 'Nota Chat');
                                    onNotify('Mensaje añadido como título', 'ok');
                                  }}
                                  className="text-[11px] text-[#2dd4bf] hover:underline"
                                >
                                  Usar como título
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#cbd5e1]">
                              {msg.text || '(Mensaje sin texto plano)'}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
