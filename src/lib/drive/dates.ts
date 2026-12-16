/**
 * Regras puras para descobrir a data de um arquivo do Drive.
 * Ficam separadas do código de rede para poderem ser testadas sem o Google.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** Date -> "AAAA-MM-DD" no fuso do aparelho. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function valid(y: number, m: number, d: number): boolean {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** Data EXIF do Drive ("2024:01:05 14:22:10") -> { day, ts }. */
export function fromExif(s: string | undefined): { day: string; ts: number } | null {
  const m = s?.match(/^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (!valid(y, mo, d)) return null;
  const dt = new Date(y, mo - 1, d, m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0);
  return { day: `${y}-${pad(mo)}-${pad(d)}`, ts: dt.getTime() };
}

/**
 * Data no nome do arquivo. Cobre os nomes mais comuns:
 * IMG_20240105_142210.jpg, VID-20240105-WA0003.mp4, PXL_20240105_..., 2024-01-05 14.22.10.jpg,
 * Screenshot_2024-01-05, WhatsApp Image 2024-01-05 at 14.22.10, foto 05-01-2024.jpg
 */
export function fromFileName(name: string): { day: string; ts: number } | null {
  const tries: [RegExp, (m: RegExpMatchArray) => [number, number, number, number?, number?, number?]][] = [
    // AAAAMMDD_HHMMSS ou AAAA-MM-DD[ _-]HH.MM.SS
    [/(?:^|\D)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?:[ _T-]+(?:at )?(\d{2})[.:\-h]?(\d{2})[.:\-m]?(\d{2}))?(?!\d)/, (m) => [+m[1], +m[2], +m[3], m[4] ? +m[4] : undefined, m[5] ? +m[5] : undefined, m[6] ? +m[6] : undefined]],
    // DD-MM-AAAA
    [/(?:^|\D)(\d{2})[-_.](\d{2})[-_.](20\d{2})(?!\d)/, (m) => [+m[3], +m[2], +m[1]]],
  ];
  for (const [re, pick] of tries) {
    const m = name.match(re);
    if (!m) continue;
    const [y, mo, d, h, mi, s] = pick(m);
    if (!valid(y, mo, d)) continue;
    const okTime = h !== undefined && h < 24 && (mi ?? 0) < 60 && (s ?? 0) < 60;
    const dt = new Date(y, mo - 1, d, okTime ? h : 12, okTime ? mi ?? 0 : 0, okTime ? s ?? 0 : 0);
    return { day: `${y}-${pad(mo)}-${pad(d)}`, ts: dt.getTime() };
  }
  return null;
}

/** Nomes que a câmera inventa e que não servem de legenda. */
export function isCameraName(base: string): boolean {
  return /^(img|vid|pxl|dsc|dscn|dcim|mov|mvi|gopr|photo|video|image|screenshot|captura|whatsapp|signal|telegram|wa\d|\d)/i.test(base) || /^[\d\s_\-.()]+$/.test(base) || /^[0-9a-f-]{20,}$/i.test(base);
}

export function stripExt(name: string): string {
  return name.replace(/\.[a-z0-9]{2,5}$/i, "");
}

export const ULTRASSOM_RE = /ultra|usg|ecograf|morfol[oó]gic|transluc/i;

/** Lê a data de criação do vídeo (átomo mvhd de MP4/MOV). Devolve milissegundos ou null. */
export function mvhdTime(buf: Uint8Array, mvhdStart: number): number | null {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const p = mvhdStart + 8; // depois do cabeçalho do átomo
  if (p + 12 > buf.length) return null;
  const version = v.getUint8(p);
  const secs = version === 1 ? Number(v.getBigUint64(p + 4)) : v.getUint32(p + 4);
  if (!secs) return null;
  const ms = (secs - 2_082_844_800) * 1000; // 1904 -> 1970
  const y = new Date(ms).getFullYear();
  return y >= 2000 && y <= 2100 ? ms : null;
}
