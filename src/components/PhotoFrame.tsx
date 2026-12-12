"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Moment } from "@/lib/types";
import { ageSentence, formatLong, parseDate } from "@/lib/dates";
import { CHILD } from "@/config";
import { PhotoArt } from "./PhotoArt";

/* ---------- Opções ---------- */

const FRAMES = [
  { key: "madeira", label: "Madeira" },
  { key: "branca", label: "Branca com paspatur" },
  { key: "dourada", label: "Dourada" },
  { key: "preta", label: "Galeria preta" },
  { key: "polaroid", label: "Polaroid" },
  { key: "nenhuma", label: "Sem moldura" },
] as const;

type FrameKey = (typeof FRAMES)[number]["key"];
type Order = "cronologica" | "aleatoria";
type Fit = "inteira" | "preencher";

interface Settings {
  frame: FrameKey;
  order: Order;
  seconds: number;
  fit: Fit;
  caption: boolean;
  clock: boolean;
  sound: boolean;
}

const DEFAULTS: Settings = {
  frame: "madeira",
  order: "cronologica",
  seconds: 8,
  fit: "inteira",
  caption: true,
  clock: false,
  sound: false,
};

const SECONDS = [5, 8, 12, 20, 30, 60];
/** Vídeo muito longo não trava o quadro: depois disso passa para a próxima. */
const MAX_VIDEO_SECONDS = 90;
const STORAGE = "quadro:v1";

type Row = {
  key: keyof Settings | "fullscreen";
  label: string;
  value: (s: Settings) => string;
  step: (s: Settings, d: 1 | -1) => Partial<Settings>;
};

const cycle = <T,>(list: readonly T[], cur: T, d: number) => list[(list.indexOf(cur) + d + list.length) % list.length];
const yesNo = (b: boolean) => (b ? "Ligado" : "Desligado");

const ROWS: Row[] = [
  {
    key: "frame",
    label: "Moldura",
    value: (s) => FRAMES.find((f) => f.key === s.frame)!.label,
    step: (s, d) => ({ frame: cycle(FRAMES.map((f) => f.key), s.frame, d) }),
  },
  {
    key: "order",
    label: "Ordem",
    value: (s) => (s.order === "cronologica" ? "Do nascimento até hoje" : "Aleatória"),
    step: (s) => ({ order: s.order === "cronologica" ? "aleatoria" : "cronologica" }),
  },
  {
    key: "seconds",
    label: "Tempo de cada foto",
    value: (s) => `${s.seconds} segundos`,
    step: (s, d) => ({ seconds: cycle(SECONDS, s.seconds, d) }),
  },
  {
    key: "fit",
    label: "Enquadramento",
    value: (s) => (s.fit === "inteira" ? "Foto inteira" : "Preencher a moldura"),
    step: (s) => ({ fit: s.fit === "inteira" ? "preencher" : "inteira" }),
  },
  { key: "caption", label: "Legenda e idade", value: (s) => yesNo(s.caption), step: (s) => ({ caption: !s.caption }) },
  { key: "clock", label: "Relógio", value: (s) => yesNo(s.clock), step: (s) => ({ clock: !s.clock }) },
  { key: "sound", label: "Som dos vídeos", value: (s) => yesNo(s.sound), step: (s) => ({ sound: !s.sound }) },
  { key: "fullscreen", label: "Tela cheia", value: () => "Entrar / sair", step: () => ({}) },
];

function loadSettings(): Settings {
  let s: Settings = { ...DEFAULTS };
  try {
    s = { ...s, ...JSON.parse(localStorage.getItem(STORAGE) || "{}") };
  } catch {}
  // Parâmetros na URL ganham: dá para deixar um favorito pronto na TV, ex. /quadro?moldura=dourada&ordem=aleatoria&tempo=12
  const q = new URLSearchParams(window.location.search);
  const frame = q.get("moldura");
  if (frame && FRAMES.some((f) => f.key === frame)) s.frame = frame as FrameKey;
  const order = q.get("ordem");
  if (order === "cronologica" || order === "aleatoria") s.order = order;
  const t = Number(q.get("tempo"));
  if (t >= 3 && t <= 600) s.seconds = t;
  if (!SECONDS.includes(s.seconds) && !t) s.seconds = DEFAULTS.seconds;
  return s;
}

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- Teclas do controle remoto ---------- */

const BACK_CODES = new Set([10009 /* Samsung Tizen */, 461 /* LG webOS */, 8 /* Android TV Backspace */]);

function keyOf(e: KeyboardEvent): string {
  if (BACK_CODES.has(e.keyCode) || ["Escape", "GoBack", "BrowserBack", "Backspace"].includes(e.key)) return "back";
  if (e.key === "Enter" || e.key === "OK" || e.key === "Select" || e.keyCode === 13) return "ok";
  if (e.key === " " || e.key === "MediaPlayPause" || e.key === "MediaPlay" || e.key === "MediaPause" || e.keyCode === 415 || e.keyCode === 19) return "pause";
  if (e.key === "ContextMenu" || e.key === "m" || e.key === "M" || e.keyCode === 18 /* Tizen menu */) return "menu";
  if (e.key === "ArrowRight" || e.key === "MediaTrackNext" || e.key === "MediaFastForward") return "right";
  if (e.key === "ArrowLeft" || e.key === "MediaTrackPrevious" || e.key === "MediaRewind") return "left";
  if (e.key === "ArrowUp") return "up";
  if (e.key === "ArrowDown") return "down";
  return "";
}

/* ---------- Componente ---------- */

interface Slide {
  m: Moment;
  n: number;
}

export function PhotoFrame({ moments }: { moments: Moment[] }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [queue, setQueue] = useState<Moment[]>([]);
  const [pos, setPos] = useState(0);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [row, setRow] = useState(0);
  const [hint, setHint] = useState(true);
  const [idle, setIdle] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const counter = useRef(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const menuTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const chrono = useMemo(() => [...moments].sort((a, b) => a.date.localeCompare(b.date)), [moments]);

  // Carrega as preferências salvas neste aparelho.
  useEffect(() => setSettings(loadSettings()), []);
  useEffect(() => {
    if (settings) localStorage.setItem(STORAGE, JSON.stringify(settings));
  }, [settings]);

  // Monta a fila quando a ordem muda. Ao trocar de ordem, continua da foto que está na tela.
  const order = settings?.order;
  useEffect(() => {
    if (!order || !chrono.length) return;
    const current = slides.at(-1)?.m;
    const q = order === "aleatoria" ? shuffle(chrono) : chrono;
    setQueue(q);
    setPos(current ? Math.max(0, q.findIndex((m) => m.id === current.id)) : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, chrono]);

  // Mostra o slide da posição atual com uma transição suave por cima do anterior.
  const current = queue[pos];
  useEffect(() => {
    if (!current) return;
    const n = ++counter.current;
    setSlides((s) => [...s.slice(-1), { m: current, n }]);
    const t = setTimeout(() => setSlides((s) => s.filter((x) => x.n >= n)), 1600);
    return () => clearTimeout(t);
  }, [current]);

  const go = useCallback(
    (d: 1 | -1) => {
      if (!queue.length) return;
      const next = pos + d;
      if (next >= queue.length && settings?.order === "aleatoria") {
        // Fim da rodada aleatória: embaralha de novo sem repetir a última foto logo em seguida.
        let q = shuffle(chrono);
        if (q.length > 1 && q[0].id === queue[pos].id) q = [...q.slice(1), q[0]];
        setQueue(q);
        setPos(0);
        return;
      }
      setPos((next + queue.length) % queue.length);
    },
    [queue, pos, settings?.order, chrono],
  );

  // Temporizador das fotos. Vídeos com arquivo avançam quando terminam.
  const isPlayableVideo = current?.type === "video" && !!current.url;
  useEffect(() => {
    if (!settings || !current || paused) return;
    const ms = isPlayableVideo ? MAX_VIDEO_SECONDS * 1000 : settings.seconds * 1000;
    const t = setTimeout(() => go(1), ms);
    return () => clearTimeout(t);
  }, [settings, current, pos, paused, isPlayableVideo, go]);

  // Relógio.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  // Dica inicial some sozinha.
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 7000);
    return () => clearTimeout(t);
  }, []);

  // Mantém a tela acesa (Wake Lock) enquanto o quadro está aberto.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = async () => {
      try {
        if (document.visibilityState === "visible" && nav.wakeLock) lock = await nav.wakeLock.request("screen");
      } catch {}
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, []);

  // Esconde o cursor parado (TV com mouse/air mouse).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3000);
    };
    wake();
    window.addEventListener("pointermove", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", wake);
    };
  }, []);

  // O menu fecha sozinho depois de um tempo sem mexer, para o quadro voltar a ficar limpo.
  const touchMenu = useCallback(() => {
    clearTimeout(menuTimer.current);
    menuTimer.current = setTimeout(() => setMenu(false), 20_000);
  }, []);
  const openMenu = useCallback(() => {
    setMenu(true);
    setHint(false);
    touchMenu();
  }, [touchMenu]);

  const toggleFullscreen = useCallback(() => {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    if (document.fullscreenElement || doc.webkitFullscreenElement) (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else el.webkitRequestFullscreen?.();
  }, []);

  const change = useCallback(
    (i: number, d: 1 | -1) => {
      const r = ROWS[i];
      touchMenu();
      if (r.key === "fullscreen") return toggleFullscreen();
      setSettings((s) => (s ? { ...s, ...r.step(s, d) } : s));
    },
    [touchMenu, toggleFullscreen],
  );

  // Controle remoto / teclado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyOf(e);
      if (!k) return;
      if (menu) {
        if (k === "back" || k === "menu") setMenu(false);
        else if (k === "up") setRow((r) => (r - 1 + ROWS.length) % ROWS.length);
        else if (k === "down") setRow((r) => (r + 1) % ROWS.length);
        else if (k === "left") change(row, -1);
        else if (k === "right" || k === "ok") change(row, 1);
        else if (k === "pause") setPaused((p) => !p);
        touchMenu();
      } else {
        if (k === "back") {
          // No app da TV Samsung, "voltar" fecha o quadro. No navegador, deixa o comportamento normal.
          const tz = (window as unknown as { tizen?: { application: { getCurrentApplication: () => { exit: () => void } } } }).tizen;
          if (!tz) return;
          tz.application.getCurrentApplication().exit();
        }
        if (k === "ok" || k === "menu" || k === "up" || k === "down") openMenu();
        else if (k === "right") go(1);
        else if (k === "left") go(-1);
        else if (k === "pause") setPaused((p) => !p);
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, row, change, go, openMenu, touchMenu]);

  if (!settings) return <div className="qd qd-wall" />;
  if (!chrono.length) return <div className="qd qd-wall qd-empty">Nenhuma foto ainda.</div>;

  const s = settings;
  const top = slides.at(-1);
  const time = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const weekday = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const today = weekday.charAt(0).toUpperCase() + weekday.slice(1);

  return (
    <div
      className={`qd qd-wall frame-${s.frame} fit-${s.fit}${idle && !menu ? " qd-idle" : ""}`}
      onClick={(e) => {
        if (menu && (e.target as HTMLElement).closest(".qd-menu")) return;
        if (menu) setMenu(false);
        else openMenu();
      }}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t0 = touch.current;
        touch.current = null;
        if (!t0 || menu) return;
        const dx = e.changedTouches[0].clientX - t0.x;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - t0.y)) {
          e.preventDefault(); // não abre o menu num deslize
          go(dx < 0 ? 1 : -1);
        }
      }}
    >
      <div className="qd-frame">
        <div className="qd-mat">
          <div className="qd-photo">
            {slides.map((sl) => (
              <SlideView
                key={sl.n}
                slide={sl}
                settings={s}
                active={sl.n === top?.n}
                paused={paused}
                onEnded={() => sl.n === top?.n && go(1)}
              />
            ))}
            {s.caption && s.frame !== "polaroid" && top && <Caption key={top.n} m={top.m} />}
            {s.clock && (
              <div className="qd-clock" aria-label="Relógio">
                <b>{time}</b>
                <span>{today}</span>
              </div>
            )}
          </div>
          {s.frame === "polaroid" && top && (
            <div className="qd-pola-text" key={top.n}>
              {s.caption && (
                <>
                  <b>{top.m.caption}</b>
                  <span>
                    {ageSentence(parseDate(top.m.date))} · {formatLong(parseDate(top.m.date))}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {paused && !menu && <div className="qd-badge">Pausado</div>}

      {hint && !menu && (
        <div className="qd-hint">
          <span>
            <kbd>OK</kbd> opções
          </span>
          <span>
            <kbd>◀</kbd> <kbd>▶</kbd> trocar foto
          </span>
          <span>
            <kbd>⏯</kbd> pausar
          </span>
        </div>
      )}

      {menu && (
        <div className="qd-menu" role="dialog" aria-label="Opções do porta-retrato">
          <h2>
            Porta-retrato <small>{CHILD.name}</small>
          </h2>
          <ul>
            {ROWS.map((r, i) => (
              <li key={r.key} className={i === row ? "on" : ""} onMouseEnter={() => setRow(i)}>
                <span className="qd-row-label">{r.label}</span>
                <span className="qd-row-ctl">
                  {r.key !== "fullscreen" && (
                    <button aria-label={`${r.label}: anterior`} onClick={() => (setRow(i), change(i, -1))}>
                      ‹
                    </button>
                  )}
                  <button className="qd-row-value" onClick={() => (setRow(i), change(i, 1))}>
                    {r.value(s)}
                  </button>
                  {r.key !== "fullscreen" && (
                    <button aria-label={`${r.label}: próximo`} onClick={() => (setRow(i), change(i, 1))}>
                      ›
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="qd-menu-foot">
            ▲▼ escolher · ◀▶ mudar · Voltar fecha
            <button onClick={() => setPaused((p) => !p)}>{paused ? "▶ Continuar" : "❚❚ Pausar"}</button>
          </p>
        </div>
      )}
    </div>
  );
}

function SlideView({
  slide,
  settings,
  active,
  paused,
  onEnded,
}: {
  slide: Slide;
  settings: Settings;
  active: boolean;
  paused: boolean;
  onEnded: () => void;
}) {
  const { m, n } = slide;
  const video = useRef<HTMLVideoElement>(null);
  const src = m.type === "video" ? undefined : m.url ?? m.thumbUrl;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !settings.sound;
    if (paused || !active) v.pause();
    else v.play().catch(() => {
      // Navegador bloqueou som automático: toca mudo.
      v.muted = true;
      v.play().catch(() => {});
    });
  }, [settings.sound, paused, active]);

  return (
    <div
      className={`qd-slide${active ? " in" : " out"}${n % 2 ? " kb-a" : " kb-b"}`}
      style={{ ["--kb" as string]: `${settings.seconds + 2}s` }}
    >
      {m.type === "video" && m.url ? (
        <>
          <video className="qd-back" src={m.url} muted playsInline aria-hidden />
          <video ref={video} className="qd-media" src={m.url} poster={m.thumbUrl} playsInline autoPlay muted onEnded={onEnded} />
        </>
      ) : src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="qd-back" src={src} alt="" aria-hidden />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="qd-media kb" src={src} alt={m.caption} />
        </>
      ) : (
        <>
          <div className="qd-media kb qd-art">
            <PhotoArt m={m} big />
          </div>
          <span className="qd-sample">{m.type === "video" ? "vídeo de exemplo" : "foto de exemplo"}</span>
        </>
      )}
    </div>
  );
}

function Caption({ m }: { m: Moment }) {
  const d = parseDate(m.date);
  return (
    <div className="qd-cap">
      <b>{m.caption}</b>
      <span>
        {ageSentence(d)} · {formatLong(d)}
        {m.place ? ` · ${m.place}` : ""}
      </span>
    </div>
  );
}
