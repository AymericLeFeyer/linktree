import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export interface Session {
  /** Jeton OAuth de l'utilisateur : toutes les écritures GitHub se font avec lui. */
  token: string;
  login: string;
  expiresAt: number;
}

export interface DeviceFlow {
  flowId: string;
  userCode: string;
  verificationUri: string;
  interval: number;
  expiresIn: number;
}

/** Issue d'une connexion : `cookie` = session scellée à poser dans le cookie. */
export type LoginResult =
  | { status: "forbidden"; login: string }
  | { status: "ok"; cookie: string; login: string };

export type PollResult =
  { status: "pending" } | { status: "expired" | "denied" } | LoginResult;

/**
 * `web` : Web Application Flow (bouton, redirection vers GitHub, retour sur
 * /api/auth/callback) ; `device` : Device Flow (code à recopier), le repli quand
 * le secret de l'OAuth App ou l'URL publique ne sont pas configurés.
 */
export type AuthMode = "web" | "device";

interface AuthOptions {
  /** Client ID (public) de l'OAuth App GitHub. */
  clientId: string;
  /** `owner/nom` : il faut y avoir le droit d'écriture pour se connecter. */
  repo: string;
  /** Secret de l'OAuth App : active le Web Application Flow (avec `appUrl`). */
  clientSecret?: string;
  /** URL publique de l'admin, sans slash final. */
  appUrl?: string;
  /** Clé du cookie de session ; défaut : dérivée du secret OAuth (sinon aléatoire, perdue au redémarrage). */
  sessionSecret?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
}

export const SESSION_MS = 8 * 3600_000;
const SCOPE = "repo";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

/**
 * Connexion GitHub de l'admin. L'admin n'accepte que les comptes ayant le droit
 * d'écriture (`permissions.push`) sur le dépôt.
 *
 * La session n'est pas gardée en mémoire : elle voyage dans le cookie,
 * **chiffrée** en AES-256-GCM (pas seulement signée, sinon le jeton GitHub,
 * capable d'écrire sur le dépôt, serait lisible dans le navigateur). Le jeton ne
 * quitte jamais le serveur en clair.
 */
export class AuthService {
  readonly mode: AuthMode;
  private readonly options: Required<
    Pick<AuthOptions, "clientId" | "repo" | "fetchFn" | "now">
  > &
    AuthOptions;
  private readonly key: Buffer;
  private readonly flows = new Map<
    string,
    { deviceCode: string; expiresAt: number }
  >();
  /** Cookies déconnectés avant leur expiration (jusqu'au redémarrage). */
  private readonly revoked = new Map<string, number>();

  constructor(options: AuthOptions) {
    this.options = { fetchFn: fetch, now: () => Date.now(), ...options };
    this.mode = options.clientSecret && options.appUrl ? "web" : "device";
    this.key = options.sessionSecret
      ? createHash("sha256").update(options.sessionSecret).digest()
      : options.clientSecret
        ? // Clé distincte du secret OAuth (HKDF), stable d'un redémarrage à l'autre.
          Buffer.from(
            hkdfSync(
              "sha256",
              options.clientSecret,
              "linktree-admin",
              "session-cookie",
              32,
            ),
          )
        : randomBytes(32);
  }

  /** Le TLS est assuré par le reverse proxy : c'est l'URL publique qui fait foi. */
  // En Device Flow, comportement d'avant (pas de Secure) : l'admin reste
  // utilisable par son adresse http locale même si APP_URL est en https.
  get secureCookies(): boolean {
    return (
      this.mode === "web" &&
      (this.options.appUrl?.startsWith("https://") ?? false)
    );
  }

  /* ─────────────── Web Application Flow ─────────────── */

  /** URL de retour : doit être celle déclarée sur l'OAuth App GitHub. */
  get callbackUrl(): string {
    return `${this.options.appUrl}/api/auth/callback`;
  }

  /** Page d'autorisation GitHub ; `state` est vérifié au retour (anti-CSRF). */
  authorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.options.clientId,
      redirect_uri: this.callbackUrl,
      scope: SCOPE,
      state,
      allow_signup: "false",
    });
    return `https://github.com/login/oauth/authorize?${params}`;
  }

  /** Échange le code reçu sur /api/auth/callback contre un jeton, puis vérifie les droits. */
  async completeWebLogin(code: string): Promise<LoginResult> {
    if (this.mode !== "web") throw new Error("Web Application Flow inactif.");
    const data = await this.post<{
      access_token?: string;
      error?: string;
      error_description?: string;
    }>("https://github.com/login/oauth/access_token", {
      client_secret: this.options.clientSecret!,
      code,
      redirect_uri: this.callbackUrl,
    });
    if (!data.access_token) {
      throw new Error(
        data.error_description || data.error || "Échange du code OAuth refusé.",
      );
    }
    return this.grant(data.access_token);
  }

  /* ─────────────── Device Flow (repli) ─────────────── */

  async startFlow(): Promise<DeviceFlow> {
    const data = await this.post<{
      device_code: string;
      user_code: string;
      verification_uri: string;
      interval: number;
      expires_in: number;
    }>("https://github.com/login/device/code", { scope: SCOPE });
    const flowId = randomBytes(16).toString("hex");
    this.flows.set(flowId, {
      deviceCode: data.device_code,
      expiresAt: this.options.now() + data.expires_in * 1000,
    });
    return {
      flowId,
      userCode: data.user_code,
      verificationUri: data.verification_uri,
      interval: data.interval,
      expiresIn: data.expires_in,
    };
  }

  async pollFlow(flowId: string): Promise<PollResult> {
    const flow = this.flows.get(flowId);
    if (!flow || flow.expiresAt < this.options.now()) {
      this.flows.delete(flowId);
      return { status: "expired" };
    }
    const data = await this.post<{ access_token?: string; error?: string }>(
      "https://github.com/login/oauth/access_token",
      {
        device_code: flow.deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      },
    );
    if (!data.access_token) {
      if (
        data.error === "authorization_pending" ||
        data.error === "slow_down"
      ) {
        return { status: "pending" };
      }
      this.flows.delete(flowId);
      return { status: data.error === "access_denied" ? "denied" : "expired" };
    }
    this.flows.delete(flowId);
    return this.grant(data.access_token);
  }

  /* ─────────────── Session ─────────────── */

  /** Session portée par la valeur du cookie, si elle est intacte, valide et non déconnectée. */
  session(cookie: string | undefined): Session | undefined {
    if (!cookie || this.revoked.has(cookie)) return undefined;
    const plain = this.decrypt(cookie);
    if (!plain) return undefined;
    try {
      const session = JSON.parse(plain) as Session;
      if (
        typeof session.token !== "string" ||
        typeof session.login !== "string" ||
        !(session.expiresAt > this.options.now())
      ) {
        return undefined;
      }
      return session;
    } catch {
      return undefined;
    }
  }

  /** Le cookie ne sert plus, même s'il n'a pas expiré (jusqu'au redémarrage du serveur). */
  logout(cookie: string | undefined): void {
    const now = this.options.now();
    for (const [value, expiresAt] of this.revoked) {
      if (expiresAt < now) this.revoked.delete(value);
    }
    const session = this.session(cookie);
    if (cookie && session) this.revoked.set(cookie, session.expiresAt);
  }

  /** Vérifie le droit d'écriture et scelle la session dans un cookie. */
  private async grant(token: string): Promise<LoginResult> {
    const user = await this.api<{ login: string }>(token, "/user");
    const repo = await this.api<{
      permissions?: { push?: boolean; admin?: boolean };
    }>(token, `/repos/${this.options.repo}`).catch(() => null);
    if (!repo?.permissions?.push && !repo?.permissions?.admin) {
      return { status: "forbidden", login: user.login };
    }
    const session: Session = {
      token,
      login: user.login,
      expiresAt: this.options.now() + SESSION_MS,
    };
    return {
      status: "ok",
      cookie: this.encrypt(JSON.stringify(session)),
      login: user.login,
    };
  }

  private encrypt(plain: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
  }

  private decrypt(payload: string): string | null {
    try {
      const raw = Buffer.from(payload, "base64url");
      if (raw.length <= IV_LENGTH + TAG_LENGTH) return null;
      const decipher = createDecipheriv(
        "aes-256-gcm",
        this.key,
        raw.subarray(0, IV_LENGTH),
      );
      decipher.setAuthTag(raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH));
      return Buffer.concat([
        decipher.update(raw.subarray(IV_LENGTH + TAG_LENGTH)),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      // Cookie corrompu, forgé, ou chiffré avec une autre clé.
      return null;
    }
  }

  private async post<T>(url: string, params: Record<string, string>) {
    const res = await this.options.fetchFn(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "linktree-admin",
      },
      body: JSON.stringify({ client_id: this.options.clientId, ...params }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} sur ${url}.`);
    return (await res.json()) as T;
  }

  private async api<T>(token: string, path: string): Promise<T> {
    const res = await this.options.fetchFn(`https://api.github.com${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "linktree-admin",
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} sur ${path}.`);
    return (await res.json()) as T;
  }
}

/** `state` OAuth : aléatoire, gardé dans un cookie éphémère. */
export const newState = (): string => randomBytes(32).toString("base64url");

/** Compare le `state` reçu à celui du cookie, en temps constant. */
export function sameState(
  expected: string | undefined,
  received: string | null,
): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
