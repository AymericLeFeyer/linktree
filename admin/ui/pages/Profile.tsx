import { PageHeader } from "vibe-design";
import { ProfileEditor } from "../Editors.tsx";
import { PageEnd, PublishNotice } from "../SaveBar.tsx";
import { useEditor } from "../hooks.ts";

export function ProfilePage() {
  const { draft, setDraft } = useEditor();
  return (
    <div className="space-y-5">
      <PageHeader kicker="links.json" title="Profil" />
      <PublishNotice />
      <ProfileEditor data={draft} onChange={setDraft} />
      <PageEnd />
    </div>
  );
}
