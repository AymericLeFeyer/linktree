import { describe, expect, it } from "vitest";
import { AuthService, sameState } from "./auth.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

type Handler = (url: string, body: Record<string, string>) => Response;

function service(
  handler: Handler,
  options: {
    now?: () => number;
    clientSecret?: string;
    appUrl?: string;
    sessionSecret?: string;
  } = {},
) {
  return new AuthService({
    clientId: "cid",
    repo: "o/r",
    now: options.now ?? (() => 0),
    clientSecret: options.clientSecret,
    appUrl: options.appUrl,
    sessionSecret: options.sessionSecret,
    fetchFn: async (url, init) =>
      handler(String(url), init?.body ? JSON.parse(String(init.body)) : {}),
  });
}

const DEVICE = {
  device_code: "dc",
  user_code: "ABCD-1234",
  verification_uri: "https://github.com/login/device",
  interval: 5,
  expires_in: 900,
};

/** GitHub simulé : jeton « tok », compte `login`, droit d'écriture `push`. */
const github =
  (login = "aymeric", push = true): Handler =>
  (url) => {
    if (url.endsWith("/device/code")) return json(DEVICE);
    if (url.endsWith("/access_token")) return json({ access_token: "tok" });
    if (url.endsWith("/user")) return json({ login });
    return json({ permissions: { push } });
  };

const WEB = {
  clientSecret: "secret",
  appUrl: "https://linktree-admin.example.fr",
};

describe("AuthService (Device Flow)", () => {
  it("se replie sur le Device Flow sans secret ni URL publique", () => {
    expect(service(github()).mode).toBe("device");
    expect(service(github(), { clientSecret: "s" }).mode).toBe("device");
    expect(service(github(), { appUrl: WEB.appUrl }).mode).toBe("device");
  });

  it("connecte un compte avec droit d'écriture", async () => {
    const auth = service(github());
    const flow = await auth.startFlow();
    expect(flow.userCode).toBe("ABCD-1234");
    const result = await auth.pollFlow(flow.flowId);
    expect(result).toMatchObject({ status: "ok", login: "aymeric" });
    if (result.status !== "ok") throw new Error();
    expect(auth.session(result.cookie)).toMatchObject({
      token: "tok",
      login: "aymeric",
    });
    auth.logout(result.cookie);
    expect(auth.session(result.cookie)).toBeUndefined();
  });

  it("refuse un compte sans droit d'écriture", async () => {
    const auth = service(github("intrus", false));
    const flow = await auth.startFlow();
    expect(await auth.pollFlow(flow.flowId)).toEqual({
      status: "forbidden",
      login: "intrus",
    });
  });

  it("reste en attente tant que l'utilisateur n'a pas validé", async () => {
    const auth = service((url) =>
      url.endsWith("/device/code")
        ? json(DEVICE)
        : json({ error: "authorization_pending" }),
    );
    const flow = await auth.startFlow();
    expect(await auth.pollFlow(flow.flowId)).toEqual({ status: "pending" });
  });

  it("expire une session après 8 h", async () => {
    let t = 0;
    const auth = service(github(), { now: () => t });
    const flow = await auth.startFlow();
    const result = await auth.pollFlow(flow.flowId);
    if (result.status !== "ok") throw new Error();
    t = 7 * 3600_000;
    expect(auth.session(result.cookie)).toBeDefined();
    t = 8 * 3600_000 + 1;
    expect(auth.session(result.cookie)).toBeUndefined();
  });
});

describe("AuthService (Web Application Flow)", () => {
  it("s'active avec le secret et l'URL publique", () => {
    const auth = service(github(), WEB);
    expect(auth.mode).toBe("web");
    expect(auth.secureCookies).toBe(true);
    expect(auth.callbackUrl).toBe(
      "https://linktree-admin.example.fr/api/auth/callback",
    );
  });

  it("envoie vers GitHub avec le state et l'URL de retour", () => {
    const url = new URL(service(github(), WEB).authorizeUrl("st4te"));
    expect(url.origin + url.pathname).toBe(
      "https://github.com/login/oauth/authorize",
    );
    expect(url.searchParams.get("client_id")).toBe("cid");
    expect(url.searchParams.get("state")).toBe("st4te");
    expect(url.searchParams.get("scope")).toBe("repo");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://linktree-admin.example.fr/api/auth/callback",
    );
  });

  it("échange le code avec le secret et ouvre une session chiffrée", async () => {
    let exchange: Record<string, string> = {};
    const auth = service((url, body) => {
      if (url.endsWith("/access_token")) exchange = body;
      return github()(url, body);
    }, WEB);
    const result = await auth.completeWebLogin("c0de");
    expect(exchange).toMatchObject({
      client_id: "cid",
      client_secret: "secret",
      code: "c0de",
    });
    if (result.status !== "ok") throw new Error();
    // Le jeton n'apparaît pas en clair dans le cookie.
    expect(result.cookie).not.toContain("tok");
    expect(Buffer.from(result.cookie, "base64url").toString()).not.toContain(
      "tok",
    );
    expect(auth.session(result.cookie)?.token).toBe("tok");
  });

  it("refuse un compte sans droit d'écriture", async () => {
    const auth = service(github("intrus", false), WEB);
    expect(await auth.completeWebLogin("c0de")).toEqual({
      status: "forbidden",
      login: "intrus",
    });
  });

  it("signale un code refusé par GitHub", async () => {
    const auth = service(
      () =>
        json({
          error: "bad_verification_code",
          error_description: "The code passed is incorrect or expired.",
        }),
      WEB,
    );
    await expect(auth.completeWebLogin("vieux")).rejects.toThrow(
      /incorrect or expired/,
    );
  });

  it("rejette un cookie modifié ou chiffré avec une autre clé", async () => {
    const auth = service(github(), WEB);
    const result = await auth.completeWebLogin("c0de");
    if (result.status !== "ok") throw new Error();
    const raw = Buffer.from(result.cookie, "base64url");
    raw[raw.length - 1] ^= 1;
    expect(auth.session(raw.toString("base64url"))).toBeUndefined();
    expect(auth.session("n'importe quoi")).toBeUndefined();
    const other = service(github(), { ...WEB, clientSecret: "autre" });
    expect(other.session(result.cookie)).toBeUndefined();
  });

  it("garde les sessions d'un redémarrage à l'autre (clé dérivée du secret)", async () => {
    const result = await service(github(), WEB).completeWebLogin("c0de");
    if (result.status !== "ok") throw new Error();
    expect(service(github(), WEB).session(result.cookie)?.login).toBe(
      "aymeric",
    );
  });

  it("utilise SESSION_SECRET quand il est défini", async () => {
    const withKey = { ...WEB, sessionSecret: "clé" };
    const result = await service(github(), withKey).completeWebLogin("c0de");
    if (result.status !== "ok") throw new Error();
    expect(service(github(), withKey).session(result.cookie)).toBeDefined();
    expect(service(github(), WEB).session(result.cookie)).toBeUndefined();
  });
});

describe("sameState", () => {
  it("compare le state du cookie et celui du retour", () => {
    expect(sameState("abc", "abc")).toBe(true);
    expect(sameState("abc", "abd")).toBe(false);
    expect(sameState("abc", "abcd")).toBe(false);
    expect(sameState(undefined, "abc")).toBe(false);
    expect(sameState("abc", null)).toBe(false);
  });
});
