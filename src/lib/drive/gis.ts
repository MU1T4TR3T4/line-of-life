/**
 * Login com Google direto no navegador (Google Identity Services).
 * Só leitura do Drive. Nada passa por servidor nosso: o token fica na memória da aba.
 */

export const SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const KEY_CLIENT = "dante.googleClientId";
const KEY_TOKEN = "dante.googleToken";

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(c: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }): TokenClient;
        };
      };
    };
  }
}

const safe = <T,>(f: () => T, fallback: T): T => {
  try {
    return f();
  } catch {
    return fallback;
  }
};

/** Client ID: o embutido na publicação ou o colado pela própria pessoa na tela de conexão. */
export function getClientId(): string {
  return (
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    safe(() => localStorage.getItem(KEY_CLIENT) ?? "", "")
  ).trim();
}
export function setClientId(id: string) {
  safe(() => localStorage.setItem(KEY_CLIENT, id.trim()), undefined);
}

export function savedToken(): string | null {
  const raw = safe(() => sessionStorage.getItem(KEY_TOKEN), null);
  if (!raw) return null;
  const { t, exp } = JSON.parse(raw) as { t: string; exp: number };
  return Date.now() < exp - 60_000 ? t : null;
}
export function forgetToken() {
  safe(() => sessionStorage.removeItem(KEY_TOKEN), undefined);
}

let loading: Promise<void> | null = null;
/** Carrega o script do Google uma vez. Chame cedo para o clique abrir o login na hora. */
export function loadGis(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  loading ??= new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => {
      loading = null;
      fail(new Error("Não deu para carregar o login do Google. Confira a internet."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Abre o login do Google. Precisa ser chamado direto de um toque/clique
 * (o Safari do iPhone bloqueia a janela se não for).
 */
export function signIn(clientId: string): Promise<string> {
  return new Promise((ok, fail) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) return fail(new Error("O login do Google ainda está carregando. Toque de novo em 1 segundo."));
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token) return fail(new Error(r.error_description || r.error || "Login cancelado."));
        const exp = Date.now() + (r.expires_in ?? 3600) * 1000;
        safe(() => sessionStorage.setItem(KEY_TOKEN, JSON.stringify({ t: r.access_token, exp })), undefined);
        ok(r.access_token);
      },
      error_callback: (e) =>
        fail(new Error(e.type === "popup_closed" ? "A janela do Google foi fechada antes de terminar." : e.message || e.type)),
    });
    client.requestAccessToken({ prompt: "" });
  });
}
