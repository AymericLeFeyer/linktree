import { PageHeader } from "vibe-design";
import { LinksEditor } from "../Editors.tsx";
import { PageEnd, PublishNotice } from "../SaveBar.tsx";
import { useEditor } from "../hooks.ts";
import { useHashScroll } from "./useHashScroll.ts";

export function LinksPage() {
  const { draft, setDraft } = useEditor();
  useHashScroll();
  return (
    <div className="space-y-5">
      <PageHeader
        kicker="links.json"
        title="Liens"
        right={
          <span className="label">dans l’ordre d’affichage sur le site</span>
        }
      />
      <PublishNotice />
      <LinksEditor data={draft} onChange={setDraft} />
      <PageEnd />
    </div>
  );
}
