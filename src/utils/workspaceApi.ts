export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  iconLink?: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyText?: string;
}

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: string[];
}

export interface ChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
  type?: string;
}

export interface ChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; name?: string };
}

class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function wsFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError('Tu sesión de Google expiró. Vuelve a iniciar sesión.', 401);
  }
  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // ignore
    }
    throw new WorkspaceAuthError(detail, res.status);
  }
  return res.json() as Promise<T>;
}

export async function listDriveFiles(token: string, queryText = '', mode: 'all' | 'media' | 'projects' | 'sheets' = 'all'): Promise<DriveFile[]> {
  const clauses: string[] = ['trashed = false'];
  if (mode === 'media') {
    clauses.push("(mimeType contains 'video/' or mimeType contains 'image/' or mimeType contains 'audio/')");
  } else if (mode === 'projects') {
    clauses.push("(mimeType = 'application/json' or name contains 'digital-lang-ms')");
  } else if (mode === 'sheets') {
    clauses.push("mimeType = 'application/vnd.google-apps.spreadsheet'");
  }
  if (queryText.trim()) {
    const safe = queryText.replace(/'/g, "\\'");
    clauses.push(`name contains '${safe}'`);
  }
  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: '30',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,thumbnailLink,iconLink)',
  });
  const data = await wsFetch<{ files?: DriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token
  );
  return data.files ?? [];
}

export async function downloadDriveFileAsBlob(token: string, fileId: string): Promise<Blob> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError('Tu sesión de Google expiró. Vuelve a iniciar sesión.', 401);
  }
  if (!res.ok) {
    throw new WorkspaceAuthError(`No se pudo descargar el archivo (HTTP ${res.status}).`, res.status);
  }
  return res.blob();
}

export async function uploadJsonToDrive(token: string, fileName: string, jsonContent: string): Promise<DriveFile> {
  const metadata = {
    name: fileName.endsWith('.json') ? fileName : `${fileName}.json`,
    mimeType: 'application/json',
  };
  const boundary = 'dlms_boundary_' + Date.now();
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError('Tu sesión de Google expiró. Vuelve a iniciar sesión.', 401);
  }
  if (!res.ok) {
    throw new WorkspaceAuthError(`Error al subir proyecto a Drive (HTTP ${res.status}).`, res.status);
  }
  return res.json() as Promise<DriveFile>;
}

function getHeader(headers: Array<{ name?: string; value?: string }> | undefined, target: string): string {
  return headers?.find((h) => h.name?.toLowerCase() === target.toLowerCase())?.value || '';
}

function decodeBase64Url(data: string): string {
  try {
    const padded = data.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function extractPlainText(payload: Record<string, unknown> | undefined): string {
  if (!payload) return '';
  const body = payload.body as { data?: string } | undefined;
  const mimeType = typeof payload.mimeType === 'string' ? payload.mimeType : '';
  if (mimeType === 'text/plain' && body?.data) {
    return decodeBase64Url(body.data);
  }
  const parts = payload.parts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(parts)) {
    for (const part of parts) {
      const text = extractPlainText(part);
      if (text) return text;
    }
  }
  if (body?.data && mimeType.startsWith('text/')) {
    return decodeBase64Url(body.data).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

export async function listGmailMessages(token: string, query = ''): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: '15' });
  if (query.trim()) params.set('q', query.trim());
  const list = await wsFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    token
  );
  const items = list.messages ?? [];
  const results = await Promise.all(
    items.slice(0, 12).map(async (m) => {
      const full = await wsFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        payload?: {
          headers?: Array<{ name?: string; value?: string }>;
          mimeType?: string;
          body?: { data?: string };
          parts?: Array<Record<string, unknown>>;
        };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      );
      return {
        id: full.id,
        threadId: full.threadId,
        subject: getHeader(full.payload?.headers, 'Subject') || '(Sin asunto)',
        from: getHeader(full.payload?.headers, 'From') || 'Desconocido',
        date: getHeader(full.payload?.headers, 'Date'),
        snippet: full.snippet || '',
      };
    })
  );
  return results;
}

export async function getGmailMessageBody(token: string, messageId: string): Promise<string> {
  const full = await wsFetch<{
    snippet?: string;
    payload?: Record<string, unknown>;
  }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`, token);
  return extractPlainText(full.payload) || full.snippet || '';
}

export async function getSpreadsheetMetadata(token: string, spreadsheetId: string): Promise<SheetMetadata> {
  const data = await wsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    token
  );
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Hoja de cálculo',
    sheets: (data.sheets ?? []).map((s) => s.properties?.title || 'Hoja').filter(Boolean),
  };
}

export async function getSheetValues(token: string, spreadsheetId: string, sheetTitle: string): Promise<string[][]> {
  const range = `'${sheetTitle.replace(/'/g, "''")}'!A1:J100`;
  const data = await wsFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    token
  );
  return data.values ?? [];
}

export async function listChatSpaces(token: string): Promise<ChatSpace[]> {
  const data = await wsFetch<{ spaces?: ChatSpace[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=25',
    token
  );
  return data.spaces ?? [];
}

export async function listChatMessages(token: string, spaceName: string): Promise<ChatMessage[]> {
  const data = await wsFetch<{ messages?: ChatMessage[] }>(
    `https://chat.googleapis.com/v1/${spaceName}/messages?pageSize=25`,
    token
  );
  return data.messages ?? [];
}

export { WorkspaceAuthError };
