"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { forgetToken, getClientId, loadGis, savedToken, setClientId, signIn } from "@/lib/drive/gis";
import { readDrive, subscribeDrive, writeDrive } from "@/lib/drive/store";
import { DriveAuthError, findFolders, folderIdFromLink, getFolder, syncFolder, type DriveFolder, type SyncProgress } from "@/lib/drive/sync";

const GUIDE = "https://github.com/MU1T4TR3T4/line-of-life/blob/main/docs/CONECTAR-DRIVE.md";

export function useDrive() {
  return useSyncExternalStore(subscribeDrive, readDrive, () => null);
}

/** Pega um token válido; se não houver, abre o login (precisa vir de um toque). */
export async function ensureToken(): Promise<string> {
  const t = savedToken();
  if (t) return t;
  // Sem await antes do signIn quando o script já carregou: o Safari só abre a janela no mesmo toque.
  if (!window.google?.accounts?.oauth2) await loadGis();
  return signIn(getClientId());
}

/** Botão flutuante + painel para ligar a linha do tempo a uma pasta do Google Drive. */
export function DriveConnect() {
  const drive = useDrive();
  const [open, setOpen] = useState(false);
  const [clientId, setCid] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [query, setQuery] = useState("Dante");
  const [folders, setFolders] = useState<DriveFolder[] | null>(null);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  useEffect(() => {
    setCid(getClientId());
    setToken(savedToken());
    loadGis().catch(() => {});
  }, []);

  const fail = (e: unknown) => {
    if (e instanceof DriveAuthError) {
      forgetToken();
      setToken(null);
    }
    setError(e instanceof Error ? e.message : String(e));
  };

  const login = async () => {
    setError("");
    try {
      if (!window.google?.accounts?.oauth2) await loadGis();
      const t = await signIn(clientId);
      setToken(t);
      if (drive) sync(t, drive.folder);
      else search(t, query);
    } catch (e) {
      fail(e);
    }
  };

  const search = async (t: string, text: string) => {
    setError("");
    const id = folderIdFromLink(text);
    try {
      setFolders(id ? [await getFolder(t, id)] : await findFolders(t, text.trim()));
    } catch (e) {
      fail(e);
    }
  };

  const sync = async (t: string, folder: DriveFolder) => {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setProgress({ stage: "pastas", files: 0, done: 0 });
    try {
      const moments = await syncFolder(t, folder, setProgress);
      writeDrive({ folder, syncedAt: Date.now(), moments });
      setFolders(null);
      setTimeout(() => setOpen(false), 900);
    } catch (e) {
      fail(e);
    } finally {
      busy.current = false;
      setTimeout(() => setProgress(null), 900);
    }
  };

  /* Já conectado e com login válido nesta aba: atualiza sozinho ao abrir o site. */
  useEffect(() => {
    const t = savedToken();
    const d = readDrive();
    if (t && d && Date.now() - d.syncedAt > 5 * 60_000) sync(t, d.folder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = !clientId ? "client" : !token ? "login" : drive && !folders ? "ligado" : "pasta";
  const count = drive?.moments.length ?? 0;

  return (
    <>
      <button type="button" className={`drv-fab${drive ? " on" : ""}`} onClick={() => setOpen(true)} aria-label="Google Drive">
        <DriveIcon />
        <span>{drive ? `${count} no Drive` : "Conectar Drive"}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div className="drv-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <motion.div
              className="drv-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Conectar Google Drive"
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <button type="button" className="drv-x" onClick={() => setOpen(false)} aria-label="Fechar">
                ✕
              </button>
              <h2>Fotos do Google Drive</h2>

              {progress ? (
                <div className="drv-prog">
                  <p>
                    {progress.stage === "pastas" && `Procurando fotos e vídeos… ${progress.files} encontrados`}
                    {progress.stage === "datas" && `Lendo a data dos vídeos… ${progress.done}`}
                    {progress.stage === "pronto" && `Pronto! ${progress.files} momentos na linha do tempo.`}
                  </p>
                  <div className="drv-bar">
                    <span style={{ width: progress.stage === "pronto" ? "100%" : progress.stage === "datas" ? "70%" : "30%" }} />
                  </div>
                </div>
              ) : step === "client" ? (
                <>
                  <p>Falta só colar o código do seu projeto no Google (o “ID do cliente”, termina em <b>.apps.googleusercontent.com</b>). O passo a passo está no guia.</p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = (new FormData(e.currentTarget).get("cid") as string).trim();
                      if (!/\.apps\.googleusercontent\.com$/.test(v)) return setError("Esse código não parece um ID do cliente do Google.");
                      setClientId(v);
                      setCid(v);
                      setError("");
                    }}
                  >
                    <input id="drv-cid" name="cid" placeholder="123…apps.googleusercontent.com" autoComplete="off" autoCapitalize="none" spellCheck={false} />
                    <button type="submit" className="drv-go">
                      Salvar
                    </button>
                  </form>
                  <a className="drv-link" href={GUIDE} target="_blank" rel="noreferrer">
                    Ver o guia passo a passo
                  </a>
                </>
              ) : step === "login" ? (
                <>
                  <p>{drive ? `Entre com o Google para atualizar a pasta “${drive.folder.name}”.` : "Entre com a conta do Google onde estão as fotos. O site só lê, nunca apaga nem muda nada."}</p>
                  <button type="button" className="drv-go" onClick={login}>
                    Entrar com Google
                  </button>
                </>
              ) : step === "ligado" && drive ? (
                <>
                  <p>
                    Ligado à pasta <b>{drive.folder.name}</b> · {count} momentos.
                    <br />
                    Última leitura: {new Date(drive.syncedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                  <button type="button" className="drv-go" onClick={() => sync(token!, drive.folder)}>
                    Atualizar agora
                  </button>
                  <div className="drv-row">
                    <button type="button" className="drv-ghost" onClick={() => search(token!, query)}>
                      Trocar pasta
                    </button>
                    <button
                      type="button"
                      className="drv-ghost"
                      onClick={() => {
                        writeDrive(null);
                        setFolders(null);
                      }}
                    >
                      Voltar aos exemplos
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>Qual pasta tem as fotos do Dante? Busque pelo nome ou cole o link da pasta (no app do Drive: ⋯ › Copiar link).</p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      search(token!, query);
                    }}
                  >
                    <input id="drv-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome ou link da pasta" autoCapitalize="none" />
                    <button type="submit" className="drv-go">
                      Buscar
                    </button>
                  </form>
                  {folders && (
                    <ul className="drv-list">
                      {folders.length === 0 && <li className="drv-empty">Nenhuma pasta com esse nome.</li>}
                      {folders.map((f) => (
                        <li key={f.id}>
                          <button type="button" onClick={() => sync(token!, f)}>
                            <DriveIcon /> {f.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {error && <p className="drv-err">{error}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export const DriveIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M8.2 3h7.6l6.2 10.6-3.8 6.4H5.8L2 13.6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M8.2 3l5.9 10.6H22M2 13.6h12.1L18.2 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);
