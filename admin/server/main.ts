import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { AuthService } from "./auth.ts";
import { loadConfig } from "./config.ts";
import { deployStack } from "./dockhand.ts";
import { GitHubClient } from "./github.ts";
import { Publisher } from "./publisher.ts";

const config = loadConfig();
const settings = { repo: config.repo, branch: config.branch };
const { dockhand } = config;
const publisher = new Publisher({
  deploy: dockhand ? () => deployStack(dockhand) : undefined,
});

const auth = new AuthService({
  clientId: config.githubClientId,
  clientSecret: config.githubClientSecret,
  appUrl: config.appUrl,
  sessionSecret: config.sessionSecret,
  repo: config.repo,
});
if (auth.mode === "web") {
  console.log(
    `Connexion GitHub : Web Application Flow (retour sur ${auth.callbackUrl})`,
  );
} else {
  console.log(
    config.githubClientSecret
      ? "Connexion GitHub : Device Flow (GITHUB_CLIENT_SECRET défini mais APP_URL absent : le Web Flow a besoin des deux)"
      : "Connexion GitHub : Device Flow (définir GITHUB_CLIENT_SECRET et APP_URL pour le Web Application Flow)",
  );
}

const app = createApp({
  githubFor: (token) => new GitHubClient({ ...settings, token }),
  auth,
  publisher,
  info: { repo: config.repo, branch: config.branch, deploys: !!dockhand },
  workflowFile: config.workflowFile,
  staticDir: config.staticDir,
});

createServer((req, res) => void app(req, res)).listen(config.port, () => {
  console.log(
    `Admin linktree : http://localhost:${config.port} → ${config.repo}@${config.branch}`,
  );
});
