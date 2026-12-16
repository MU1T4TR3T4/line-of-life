export type MomentType = "ultrassom" | "foto" | "video";

export interface Moment {
  id: string;
  /** Data local no formato AAAA-MM-DD */
  date: string;
  type: MomentType;
  caption: string;
  /** Marco importante: aparece maior e sempre visível */
  milestone?: boolean;
  /** Miniatura (no futuro, vinda do Drive/R2) */
  thumbUrl?: string;
  /** Arquivo original (foto grande ou vídeo) */
  url?: string;
  /** Onde a data foi encontrada */
  dateSource: "exif" | "nome-do-arquivo" | "gestacao" | "manual" | "video" | "drive";
  place?: string;
  people?: string[];
  /** Matiz usado na arte de exemplo enquanto não há foto real */
  hue?: number;
  /** Arquivo no Google Drive (quando o momento veio de lá) */
  driveId?: string;
  /** Foto grande vinda do Drive */
  bigUrl?: string;
  /** Link para abrir o arquivo no app do Drive */
  webViewLink?: string;
  /** Vídeo de verdade (um ultrassom também pode ser vídeo) */
  isVideo?: boolean;
  /** Momento exato, para ordenar fotos do mesmo dia */
  ts?: number;
}
