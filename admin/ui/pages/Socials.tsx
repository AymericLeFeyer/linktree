import { PageHeader } from "vibe-design";
import { SocialsEditor } from "../Editors.tsx";
import { PageEnd, PublishNotice } from "../SaveBar.tsx";
import { useEditor } from "../hooks.ts";

export function SocialsPage() {
  const { draft, setDraft } = useEditor();
  return (
    <div className="space-y-5">
      <PageHeader
        kicker="links.json"
        title="Réseaux"
        right={<span className="label">icônes sous le profil</span>}
      />
      <PublishNotice />
      <SocialsEditor data={draft} onChange={setDraft} />
      <PageEnd />
    </div>
  );
}
