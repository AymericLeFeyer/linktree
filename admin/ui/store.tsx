// État partagé par les pages : links.json tel qu'il est sur GitHub, le brouillon
// en cours d'édition (gardé quand on change de page), l'enregistrement et le
// suivi de la publication.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseLinktree } from "../../src/domain/link/services/parseLinktree.ts";
import { api, ApiError, type Info, type PublishState } from "./api.ts";
import {
  EditorContext,
  useOnUnauthorized,
  usePublish,
  type Editor,
  type Loaded,
} from "./hooks.ts";
import { cleanForSave, type RawLinktree } from "./model.ts";

export function EditorProvider({
  info,
  login,
  file,
  children,
}: {
  info: Info;
  login: string;
  file: Loaded;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const unauthorized = useOnUnauthorized();
  const [saved, setSaved] = useState<Loaded>(file);
  const [draft, setDraft] = useState<RawLinktree>(file.data);
  const [saving, setSaving] = useState(false);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);

  const publish = usePublish();
  const inProgress = publish?.step === "pipeline" || publish?.step === "deploy";

  // Fin de la publication : un toast, et l'activité GitHub relue.
  const previous = useRef(publish?.step);
  useEffect(() => {
    const before = previous.current;
    previous.current = publish?.step;
    if (!publish || before === publish.step) return;
    if (before !== "pipeline" && before !== "deploy") return;
    if (publish.step === "done") toast.success(publish.message);
    if (publish.step === "error") toast.error(publish.message);
    void qc.invalidateQueries({ queryKey: ["activity"] });
  }, [publish, qc]);

  const cleaned = useMemo(() => cleanForSave(draft), [draft]);
  const dirty =
    JSON.stringify(cleaned) !== JSON.stringify(cleanForSave(saved.data));
  const errors = useMemo(() => {
    const result = parseLinktree(cleaned);
    return result.ok ? [] : result.errors;
  }, [cleaned]);

  const save = useCallback(async () => {
    setSaving(true);
    setSaveErrors([]);
    try {
      const result = await api.save(cleaned, saved.sha);
      setSaved({ data: cleaned, sha: result.sha });
      qc.setQueryData<PublishState>(["publish"], {
        commit: result.commit,
        step: "pipeline",
        message: "Commit poussé, en attente de la pipeline GitHub…",
      });
      toast.success("links.json enregistré sur GitHub");
      void qc.invalidateQueries({ queryKey: ["activity"] });
    } catch (error) {
      if (unauthorized(error)) return;
      if (error instanceof ApiError) {
        setSaveErrors(error.errors.length > 0 ? error.errors : [error.message]);
      } else {
        setSaveErrors([String(error)]);
      }
    } finally {
      setSaving(false);
    }
  }, [cleaned, saved.sha, qc, unauthorized]);

  const value: Editor = {
    info,
    login,
    saved,
    draft,
    setDraft,
    dirty,
    errors,
    saveErrors,
    saving,
    save,
    reset: () => {
      setDraft(saved.data);
      setSaveErrors([]);
    },
    publish,
    inProgress,
  };
  return (
    <EditorContext.Provider value={value}>{children}</EditorContext.Provider>
  );
}
