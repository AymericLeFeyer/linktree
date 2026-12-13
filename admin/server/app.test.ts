import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps } from "./app.ts";
import { GitHubConflictError } from "./github.ts";

const VALID = {
  profile: { name: "AyLabs", avatar: "/aylabs.jpg" },
  socials: [],
  links: [{ title: "Doc", url: "https://docs.aylabs.fr" }],
};

let server: Server | undefined;
afterEach(() => server?.close());

async function start(
  overrides: Partial<AppDeps> = {},
  mode: "device" | "web" = "device",
) {
  const github = {
    getFile: vi.fn(async () => ({
      content: JSON.stringify(VALID),
      sha: "blob1",
    })),
    putFile: vi.fn(async () => ({ commit: "commit2", sha: "blob2" })),
    createFile: vi.fn(async () => ({ commit: "img1" })),
    fileExists: vi.fn(async () => true),
    workflowRun: vi.fn(async () => null),
    commits: vi.fn(async () => [
      {
        sha: "c1",
        message: "content: links",
        author: "aymeric",
        date: 1,
        url: "u",
      },
    ]),
    workflowRuns: vi.fn(async () => []),
  };
  const githubFor = vi.fn((token: string) => {
    void token;
    return github;
  });
  const publisher = { state: null, track: vi.fn(async () => undefined) };
  const auth = {
    mode: "device" as "device" | "web",
    secureCookies: false,
    authorizeUrl: vi.fn(
      (state: string) =>
        `https://github.com/login/oauth/authorize?state=${state}`,
    ),
    completeWebLogin: vi.fn(async () => ({
      status: "ok" as "ok" | "forbidden",
      cookie: "sid",
      login: "aymeric",
    })),
    startFlow: vi.fn(async () => ({
      flowId: "f1",
      userCode: "ABCD-1234",
      verificationUri: "https://github.com/login/device",
      interval: 5,
      expiresIn: 900,
    })),
    pollFlow: vi.fn(async () => ({
      status: "ok" as const,
      cookie: "sid",
      login: "aymeric",
    })),
    session: vi.fn((id: string | undefined) =>
      id === "sid"
        ? { token: "gho_user", login: "aymeric", expiresAt: Infinity }
        : undefined,
    ),
    logout: vi.fn(),
  };
  auth.mode = mode;
  auth.secureCookies = mode === "web";
  const app = createApp({
    githubFor,
    auth: auth as unknown as AppDeps["auth"],
    publisher,
    info: { repo: "o/r", branch: "main", deploys: false },
    workflowFile: "release.yml",
    staticDir: "dist-admin",
    ...overrides,
  });
  server = createServer((req, res) => void app(req, res));
  await new Promise<void>((resolve) => server!.listen(0, resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { github, githubFor, publisher, auth, base };
}

const logged = { Cookie: "linktree_admin=sid" };
const put = (
  base: string,
  body: unknown,
  headers: Record<string, string> = logged,
) =>
  fetch(`${base}/api/links`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

describe("admin app", () => {
  it("refuse l'API sans session", async () => {
    const { base, github } = await start();
    expect((await fetch(`${base}/api/links`)).status).toBe(401);
    expect((await put(base, { data: VALID, sha: "x" }, {})).status).toBe(401);
    expect(github.getFile).not.toHaveBeenCalled();
  });

  it("pose le cookie de session à la connexion", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/api/auth/poll`, {
      method: "POST",
      body: JSON.stringify({ flowId: "f1" }),
    });
    expect(await res.json()).toEqual({ status: "ok", login: "aymeric" });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("linktree_admin=sid");
    expect(cookie).toContain("HttpOnly");
  });

  it("ne crée pas de session si le compte n'a pas le droit d'écriture", async () => {
    const { base, auth } = await start();
    auth.pollFlow.mockResolvedValue({
      status: "forbidden",
      login: "intrus",
    } as never);
    const res = await fetch(`${base}/api/auth/poll`, {
      method: "POST",
      body: JSON.stringify({ flowId: "f1" }),
    });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.json()).toEqual({ status: "forbidden", login: "intrus" });
  });

  it("agit avec le jeton de l'utilisateur et renvoie links.json", async () => {
    const { base, githubFor } = await start();
    const res = await fetch(`${base}/api/links`, { headers: logged });
    expect(await res.json()).toEqual({ data: VALID, sha: "blob1" });
    expect(githubFor).toHaveBeenCalledWith("gho_user");
  });

  it("commit un contenu valide et lance le suivi", async () => {
    const { base, github, publisher } = await start();
    const res = await put(base, { data: VALID, sha: "blob1" });
    expect(res.status).toBe(200);
    expect(github.putFile).toHaveBeenCalledWith(
      "links.json",
      `${JSON.stringify(VALID, null, 2)}\n`,
      "blob1",
      "content: links (admin, aymeric)",
    );
    expect(publisher.track).toHaveBeenCalledWith(
      "commit2",
      expect.any(Function),
    );
  });

  it("refuse un contenu invalide sans rien commiter", async () => {
    const { base, github } = await start();
    const res = await put(base, {
      data: { ...VALID, links: [{ title: "", url: "nope" }] },
      sha: "blob1",
    });
    expect(res.status).toBe(422);
    expect(
      ((await res.json()) as { errors: string[] }).errors.length,
    ).toBeGreaterThan(0);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("refuse une image locale absente du dépôt", async () => {
    const { base, github } = await start();
    github.fileExists.mockResolvedValue(false);
    const res = await put(base, { data: VALID, sha: "blob1" });
    expect(res.status).toBe(422);
    expect(github.fileExists).toHaveBeenCalledWith("public/aylabs.jpg");
  });

  it("signale une modification concurrente (409)", async () => {
    const { base, github } = await start();
    github.putFile.mockRejectedValue(new GitHubConflictError());
    expect((await put(base, { data: VALID, sha: "old" })).status).toBe(409);
  });

  const upload = (base: string, name: string, data = "aGVsbG8=") =>
    fetch(`${base}/api/upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...logged },
      body: JSON.stringify({ name, data }),
    });

  it("téléverse une image dans public/links avec un nom nettoyé", async () => {
    const { base, github } = await start();
    github.fileExists.mockResolvedValue(false);
    const res = await upload(base, "Ma Photo é!.WEBP");
    expect(await res.json()).toEqual({ path: "/links/ma-photo-e.webp" });
    expect(github.createFile).toHaveBeenCalledWith(
      "public/links/ma-photo-e.webp",
      "aGVsbG8=",
      expect.stringContaining("aymeric"),
    );
  });

  it("ne remplace jamais une image existante", async () => {
    const { base, github } = await start();
    github.fileExists.mockResolvedValueOnce(true).mockResolvedValue(false);
    const res = await upload(base, "logo.png");
    expect(await res.json()).toEqual({ path: "/links/logo-2.png" });
  });

  it("refuse un format non image", async () => {
    const { base, github } = await start();
    expect((await upload(base, "evil.html")).status).toBe(422);
    expect((await upload(base, "noext")).status).toBe(422);
    expect(github.createFile).not.toHaveBeenCalled();
  });

  it("exige une session pour téléverser", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/api/upload`, {
      method: "POST",
      body: JSON.stringify({ name: "a.png", data: "aGk=" }),
    });
    expect(res.status).toBe(401);
  });

  it("renvoie l'historique de links.json et les pipelines", async () => {
    const { base, github } = await start();
    const res = await fetch(`${base}/api/activity`, { headers: logged });
    expect(await res.json()).toMatchObject({
      commits: [{ sha: "c1" }],
      runs: [],
    });
    expect(github.commits).toHaveBeenCalledWith("links.json");
    expect(github.workflowRuns).toHaveBeenCalledWith("release.yml");
    expect((await fetch(`${base}/api/activity`)).status).toBe(401);
  });

  it("annonce le mode de connexion", async () => {
    const device = await start();
    expect(await (await fetch(`${device.base}/api/info`)).json()).toMatchObject(
      { auth: "device" },
    );
    server?.close();
    const web = await start({}, "web");
    expect(await (await fetch(`${web.base}/api/info`)).json()).toMatchObject({
      auth: "web",
    });
  });
});

describe("connexion Web Application Flow", () => {
  const noFollow = { redirect: "manual" } as const;
  const cookies = (res: Response) => res.headers.getSetCookie();

  async function login() {
    const ctx = await start({}, "web");
    const res = await fetch(`${ctx.base}/api/auth/login`, noFollow);
    const location = res.headers.get("location") ?? "";
    const state = new URL(location).searchParams.get("state") ?? "";
    return { ...ctx, res, location, state };
  }

  const callback = (base: string, query: string, cookie?: string) =>
    fetch(`${base}/api/auth/callback?${query}`, {
      ...noFollow,
      headers: cookie ? { Cookie: cookie } : {},
    });

  it("redirige vers GitHub avec un state gardé dans un cookie éphémère", async () => {
    const { res, location, state } = await login();
    expect(res.status).toBe(302);
    expect(location).toContain("https://github.com/login/oauth/authorize");
    expect(state.length).toBeGreaterThan(20);
    const [cookie] = cookies(res);
    expect(cookie).toContain(`linktree_admin_oauth_state=${state}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Max-Age=600");
  });

  it("ouvre la session au retour de GitHub", async () => {
    const { base, state, auth } = await login();
    const res = await callback(
      base,
      `code=c0de&state=${state}`,
      `linktree_admin_oauth_state=${state}`,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(auth.completeWebLogin).toHaveBeenCalledWith("c0de");
    const set = cookies(res);
    expect(set.find((c) => c.startsWith("linktree_admin=sid"))).toMatch(
      /HttpOnly.*SameSite=Lax.*Secure.*Max-Age=28800/,
    );
    expect(
      set.find((c) => c.startsWith("linktree_admin_oauth_state=;")),
    ).toContain("Max-Age=0");
  });

  it("refuse un state absent ou différent (CSRF)", async () => {
    const { base, state, auth } = await login();
    for (const cookie of [undefined, "linktree_admin_oauth_state=autre"]) {
      const res = await callback(base, `code=c0de&state=${state}`, cookie);
      expect(res.headers.get("location")).toBe("/?erreur=state");
      expect(cookies(res).some((c) => c.startsWith("linktree_admin="))).toBe(
        false,
      );
    }
    expect(auth.completeWebLogin).not.toHaveBeenCalled();
  });

  it("ne crée pas de session sans droit d'écriture", async () => {
    const { base, state, auth } = await login();
    auth.completeWebLogin.mockResolvedValue({
      status: "forbidden",
      login: "intrus",
    } as never);
    const res = await callback(
      base,
      `code=c0de&state=${state}`,
      `linktree_admin_oauth_state=${state}`,
    );
    expect(res.headers.get("location")).toBe("/?erreur=droits");
    expect(cookies(res).some((c) => c.startsWith("linktree_admin="))).toBe(
      false,
    );
  });

  it("gère le refus sur GitHub et l'échec de l'échange", async () => {
    const { base, state, auth } = await login();
    const denied = await callback(base, "error=access_denied");
    expect(denied.headers.get("location")).toBe("/?erreur=refus");
    auth.completeWebLogin.mockRejectedValue(new Error("bad_verification_code"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failed = await callback(
      base,
      `code=c0de&state=${state}`,
      `linktree_admin_oauth_state=${state}`,
    );
    expect(failed.headers.get("location")).toBe("/?erreur=connexion");
  });

  it("ferme le Device Flow quand le Web Flow est actif", async () => {
    const { base, auth } = await start({}, "web");
    const res = await fetch(`${base}/api/auth/device`, { method: "POST" });
    expect(res.status).toBe(404);
    expect(auth.startFlow).not.toHaveBeenCalled();
  });

  it("ferme le Web Flow en mode Device Flow", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/api/auth/login`, noFollow);
    expect(res.status).toBe(404);
  });
});
