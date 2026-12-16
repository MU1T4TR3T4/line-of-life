/**
 * Lê uma pasta do Google Drive (e as subpastas) e transforma cada foto/vídeo em um momento
 * da linha do tempo, com a data mais confiável que conseguir achar.
 */
import type { Moment } from "@/lib/types";
import { CHILD } from "@/config";
import { ULTRASSOM_RE, fromExif, fromFileName, isCameraName, localDay, mvhdTime, stripExt } from "./dates";

const API = "https://www.googleapis.com/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const FIELDS =
  "nextPageToken,files(id,name,mimeType,createdTime,modifiedTime,starred,description,thumbnailLink,webViewLink,size,imageMediaMetadata(time),videoMediaMetadata(durationMillis))";

export interface DriveFolder {
  id: string;
  name: string;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  modifiedTime: string;
  starred?: boolean;
  description?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  size?: string;
  imageMediaMetadata?: { time?: string };
  videoMediaMetadata?: { durationMillis?: string };
}

export class DriveAuthError extends Error {}

async function api<T>(token: string, path: string, params: Record<string, string> = {}, init: RequestInit = {}): Promise<T> {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  const r = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (r.status === 401) throw new DriveAuthError("O acesso ao Google expirou. Entre de novo.");
  if (!r.ok) {
    const body = await r.text().catch(() => "");
    if (r.status === 403 && /accessNotConfigured|SERVICE_DISABLED/.test(body))
      throw new Error("A Google Drive API não está ativada no projeto do Google Cloud (passo 2 do guia).");
    throw new Error(`O Drive respondeu ${r.status}. ${body.slice(0, 160)}`);
  }
  return r.json() as Promise<T>;
}

/** Aceita o link da pasta copiado do app do Drive ou só o id. */
export function folderIdFromLink(s: string): string | null {
  const m = s.match(/folders\/([\w-]{10,})/) ?? s.match(/[?&]id=([\w-]{10,})/) ?? s.trim().match(/^([\w-]{20,})$/);
  return m ? m[1] : null;
}

export async function findFolders(token: string, text: string): Promise<DriveFolder[]> {
  const esc = text.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `mimeType='${FOLDER}' and trashed=false${esc ? ` and name contains '${esc}'` : ""}`;
  const r = await api<{ files: DriveFolder[] }>(token, "/files", {
    q,
    pageSize: "30",
    orderBy: "modifiedTime desc",
    fields: "files(id,name)",
    includeItemsFromAllDrives: "true",
    supportsAllDrives: "true",
  });
  return r.files;
}

export async function getFolder(token: string, id: string): Promise<DriveFolder> {
  return api<DriveFolder>(token, `/files/${id}`, { fields: "id,name", supportsAllDrives: "true" });
}

async function listChildren(token: string, folderId: string): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = "";
  do {
    const r = await api<{ files: DriveFile[]; nextPageToken?: string }>(token, "/files", {
      q: `'${folderId}' in parents and trashed=false`,
      pageSize: "1000",
      fields: FIELDS,
      includeItemsFromAllDrives: "true",
      supportsAllDrives: "true",
      ...(pageToken ? { pageToken } : {}),
    });
    out.push(...r.files);
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

async function range(token: string, id: string, start: number, len: number): Promise<Uint8Array> {
  const r = await fetch(`${API}/files/${id}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}`, Range: `bytes=${start}-${start + len - 1}` },
  });
  if (r.status === 401) throw new DriveAuthError("O acesso ao Google expirou. Entre de novo.");
  if (!r.ok) throw new Error(`range ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

const typeAt = (b: Uint8Array, p: number) => String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
function sizeAt(b: Uint8Array, p: number): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const s = v.getUint32(p);
  return s === 1 ? Number(v.getBigUint64(p + 8)) : s;
}

/** Procura o átomo moov > mvhd lendo só alguns kilobytes do vídeo (sem baixar o arquivo). */
export async function videoCreationTime(token: string, id: string, fileSize: number): Promise<number | null> {
  let pos = 0;
  for (let hops = 0; hops < 12 && pos + 8 <= fileSize; hops++) {
    const head = await range(token, id, pos, 16);
    if (head.length < 8) return null;
    let size = sizeAt(head, 0);
    if (size === 0) size = fileSize - pos;
    if (size < 8) return null;
    if (typeAt(head, 0) === "moov") {
      const moov = await range(token, id, pos, Math.min(size, 8192));
      let p = 8;
      while (p + 8 <= moov.length) {
        const s = sizeAt(moov, p);
        if (typeAt(moov, p) === "mvhd") return mvhdTime(moov, p);
        if (s < 8) break;
        p += s;
      }
      return null;
    }
    pos += size;
  }
  return null;
}

/** Guarda a data já descoberta de cada vídeo para não ler de novo na próxima sincronização. */
type VideoCache = Record<string, { mod: string; ms: number | null }>;
const VKEY = "dante.drive.videoDates";
const readVideoCache = (): VideoCache => {
  try {
    return JSON.parse(localStorage.getItem(VKEY) ?? "{}");
  } catch {
    return {};
  }
};

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

const fmtCap = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" });
const bigThumb = (link: string | undefined, px: number) => (link ? link.replace(/=s\d+$/, `=s${px}`) : undefined);

export interface SyncProgress {
  stage: "pastas" | "datas" | "pronto";
  files: number;
  done: number;
}

interface Found {
  f: DriveFile;
  folderPath: string;
}

/** Sincroniza a pasta inteira e devolve os momentos já ordenados do mais antigo ao mais novo. */
export async function syncFolder(token: string, root: DriveFolder, onProgress: (p: SyncProgress) => void): Promise<Moment[]> {
  // 1. Percorre a pasta e as subpastas
  const found: Found[] = [];
  const queue: { id: string; path: string }[] = [{ id: root.id, path: "" }];
  while (queue.length) {
    const { id, path } = queue.shift()!;
    for (const f of await listChildren(token, id)) {
      if (f.mimeType === FOLDER) queue.push({ id: f.id, path: path ? `${path}/${f.name}` : f.name });
      else if (/^(image|video)\//.test(f.mimeType)) found.push({ f, folderPath: path });
    }
    onProgress({ stage: "pastas", files: found.length, done: 0 });
  }

  // 2. Vídeos: lê a data gravada dentro do arquivo (só quando o nome não tem data)
  const vcache = readVideoCache();
  const videos = found.filter(({ f }) => f.mimeType.startsWith("video/") && !fromFileName(f.name) && !(vcache[f.id]?.mod === f.modifiedTime));
  let done = 0;
  onProgress({ stage: "datas", files: found.length, done });
  await pool(videos, 4, async ({ f }) => {
    let ms: number | null = null;
    try {
      ms = await videoCreationTime(token, f.id, Number(f.size ?? 0));
    } catch (e) {
      if (e instanceof DriveAuthError) throw e;
    }
    vcache[f.id] = { mod: f.modifiedTime, ms };
    onProgress({ stage: "datas", files: found.length, done: ++done });
  });
  try {
    localStorage.setItem(VKEY, JSON.stringify(vcache));
  } catch {
    /* sem espaço: tudo bem, lê de novo da próxima vez */
  }

  // 3. Monta os momentos
  const rows = found.map(({ f, folderPath }) => {
    const isVideo = f.mimeType.startsWith("video/");
    let when: { day: string; ts: number } | null = null;
    let source: Moment["dateSource"] = "drive";
    const exif = isVideo ? null : fromExif(f.imageMediaMetadata?.time);
    const named = fromFileName(f.name);
    const vms = isVideo ? vcache[f.id]?.ms : null;
    if (exif) [when, source] = [exif, "exif"];
    else if (vms) [when, source] = [{ day: localDay(new Date(vms)), ts: vms }, "video"];
    else if (named) [when, source] = [named, "nome-do-arquivo"];
    else {
      // Sem data no arquivo: usa a mais antiga entre "criado" e "modificado" no Drive.
      const ts = Math.min(Date.parse(f.createdTime), Date.parse(f.modifiedTime));
      when = { day: localDay(new Date(ts)), ts };
    }

    const base = stripExt(f.name);
    const folderName = folderPath.split("/").pop() ?? "";
    const ultra = ULTRASSOM_RE.test(`${folderPath}/${f.name}`);
    const caption =
      f.description?.trim().split("\n")[0] ||
      (!isCameraName(base) ? base : "") ||
      (folderName && !/^(fotos?|v[ií]deos?|dante|camera|câmera|dcim)$/i.test(folderName) ? folderName : "") ||
      fmtCap.format(new Date(when.ts)).replace(/ de /g, " ").replace(".", "");

    const m: Moment = {
      id: `d_${f.id}`,
      driveId: f.id,
      date: when.day,
      type: ultra ? "ultrassom" : isVideo ? "video" : "foto",
      isVideo,
      caption,
      milestone: !!f.starred || when.day === CHILD.birth,
      thumbUrl: bigThumb(f.thumbnailLink, 640),
      bigUrl: isVideo ? undefined : bigThumb(f.thumbnailLink, 1600),
      webViewLink: f.webViewLink,
      dateSource: source,
      place: folderName || undefined,
      ts: when.ts,
    };
    return m;
  });
  rows.sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
  onProgress({ stage: "pronto", files: rows.length, done: rows.length });
  return rows;
}

/** Baixa o vídeo inteiro para tocar (o player do iPhone não consegue mandar o login do Google). */
export async function videoBlobUrl(token: string, driveId: string, onBytes?: (got: number, total: number) => void): Promise<string> {
  const r = await fetch(`${API}/files/${driveId}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401) throw new DriveAuthError("O acesso ao Google expirou. Entre de novo.");
  if (!r.ok || !r.body) throw new Error(`O Drive respondeu ${r.status}.`);
  const total = Number(r.headers.get("content-length") ?? 0);
  const reader = r.body.getReader();
  const parts: BlobPart[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onBytes?.(got, total);
  }
  return URL.createObjectURL(new Blob(parts, { type: r.headers.get("content-type") ?? "video/mp4" }));
}
