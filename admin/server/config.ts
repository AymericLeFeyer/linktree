export interface AdminConfig {
  port: number;
  /** Client ID de l'OAuth App GitHub : sert à la connexion. */
  githubClientId: string;
  /**
   * Secret de l'OAuth App. Présent (avec `appUrl`) = connexion « Web
   * Application Flow » (bouton, redirection, retour sur /api/auth/callback) ;
   * absent = repli sur le Device Flow (code à recopier sur github.com).
   */
  githubClientSecret?: string;
  /** URL publique de l'admin, sans slash final (callback OAuth = `<appUrl>/api/auth/callback`). */
  appUrl?: string;
  /** Clé de chiffrement du cookie de session ; absente = dérivée du secret OAuth. */
  sessionSecret?: string;
  /** `owner/nom` du dépôt qui porte links.json. */
  repo: string;
  branch: string;
  /** Workflow dont on attend la fin avant de redéployer. */
  workflowFile: string;
  /** Dockhand : absent = on s'arrête une fois l'image publiée. */
  dockhand?: { url: string; stack: string; env: string };
  staticDir: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AdminConfig {
  const githubClientId = env.GITHUB_CLIENT_ID?.trim();
  if (!githubClientId) {
    throw new Error(
      "GITHUB_CLIENT_ID manquant (Client ID de l'OAuth App GitHub de l'admin).",
    );
  }
  const appUrl = env.APP_URL?.trim().replace(/\/+$/, "") || undefined;
  if (appUrl && !/^https?:\/\/[^/]+/.test(appUrl)) {
    throw new Error(
      `APP_URL doit être une URL http(s) (reçu : « ${appUrl} »).`,
    );
  }
  const dockhandUrl = env.DOCKHAND_URL?.trim().replace(/\/+$/, "");
  return {
    port: Number(env.PORT) || 8083,
    githubClientId,
    githubClientSecret: env.GITHUB_CLIENT_SECRET?.trim() || undefined,
    appUrl,
    sessionSecret: env.SESSION_SECRET?.trim() || undefined,
    repo: env.GITHUB_REPO?.trim() || "AymericLeFeyer/linktree",
    branch: env.GITHUB_BRANCH?.trim() || "main",
    workflowFile: env.GITHUB_WORKFLOW?.trim() || "release.yml",
    dockhand: dockhandUrl
      ? {
          url: dockhandUrl,
          stack: env.DOCKHAND_STACK?.trim() || "linktree",
          env: env.DOCKHAND_ENV?.trim() || "1",
        }
      : undefined,
    staticDir: env.STATIC_DIR?.trim() || "dist-admin",
  };
}
