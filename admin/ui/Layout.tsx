// Cadre de l'admin : celui de Vibe Design, avec la navigation et l'état de la publication.
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Gauge, Link2, LogOut, Share2, UserRound } from "lucide-react";
import {
  AppShell,
  SidebarSection,
  SourceRow,
  StatusRow,
  type NavItem,
  type Tone,
} from "vibe-design";
import { api, type Info } from "./api.ts";
import { publication } from "./control/analysis.ts";
import { useActivity, usePublish } from "./hooks.ts";

const NAV: NavItem[] = [
  { to: "/", label: "Contrôle", icon: Gauge, end: true },
  { to: "/liens", label: "Liens", icon: Link2 },
  { to: "/profil", label: "Profil", icon: UserRound },
  { to: "/reseaux", label: "Réseaux", icon: Share2 },
];

const SIDE_TONE: Record<string, Tone> = {
  good: "good",
  ok: "info",
  warn: "warn",
  bad: "bad",
  none: "off",
};

export function Layout({
  info,
  login,
  children,
}: {
  info: Info;
  login: string;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const { data: activity, error } = useActivity();
  const publish = usePublish();
  const pub = publication(activity, publish, info.deploys);
  const repoName = info.repo.split("/").pop();

  const logout = async () => {
    await api.logout().catch(() => undefined);
    qc.clear();
    qc.setQueryData(["session"], null);
  };
  const out = (compact: boolean) => (
    <div className="text-muted flex items-center gap-2 text-[12px]">
      <span className="min-w-0 truncate" title={`Connecté à GitHub : ${login}`}>
        {login}
      </span>
      <button
        type="button"
        onClick={() => void logout()}
        aria-label="Se déconnecter"
        title="Se déconnecter"
        className="hover:text-text ml-auto flex shrink-0 items-center gap-1.5 transition"
      >
        <LogOut size={14} />
        {!compact && "Se déconnecter"}
      </button>
    </div>
  );

  return (
    <AppShell
      brand={{
        name: "Linktree",
        tagline: "admin des liens",
        icon: "/linktree.svg",
      }}
      nav={NAV}
      sidebar={
        <>
          <SidebarSection title="Publication">
            <StatusRow
              label="Dépôt"
              value={`${repoName}@${info.branch}`}
              tone="info"
              title={`${info.repo}, branche ${info.branch}`}
            />
            <SourceRow
              label="links.json"
              at={activity?.commits[0]?.date ?? null}
              error={error ? error.message : null}
              stale={30 * 86_400_000}
            />
            <StatusRow
              label="Pipeline"
              value={pub.word}
              tone={SIDE_TONE[pub.tone]}
              pulse={pub.tone === "ok"}
              title={pub.text}
            />
            <StatusRow
              label="Déploiement"
              value={info.deploys ? "Dockhand" : "manuel"}
              tone={info.deploys ? "good" : "off"}
              title={
                info.deploys
                  ? "La stack du site est redéployée après une pipeline verte."
                  : "Dockhand n'est pas configuré : redéploiement manuel du site."
              }
            />
          </SidebarSection>
          {out(true)}
        </>
      }
      more={out(false)}
    >
      {children}
    </AppShell>
  );
}
