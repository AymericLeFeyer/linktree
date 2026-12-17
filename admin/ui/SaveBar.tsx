import { Notice, cx } from "vibe-design";
import { Button } from "./fields.tsx";
import { useEditor } from "./hooks.ts";

/**
 * Barre d'enregistrement, en bas de l'écran dès qu'il y a quelque chose à
 * enregistrer ou à corriger (au-dessus de la barre du bas sur téléphone).
 */
export function SaveBar() {
  const { dirty, errors, saveErrors, saving, save, reset, inProgress } =
    useEditor();
  const shown = [...errors, ...saveErrors];
  if (!dirty && shown.length === 0 && !saving) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-20 px-3 md:bottom-0 md:left-(--vibe-side) md:px-8 md:pb-4">
      <div className="hud-pop mx-auto max-w-[1400px] p-3 [--origin:bottom_center]">
        {shown.length > 0 && (
          <ul className="text-bad marker:text-bad mb-2.5 max-h-28 list-[square] space-y-0.5 overflow-auto pl-5 text-[12px]">
            {shown.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="label">
            {inProgress
              ? "Publication en cours…"
              : dirty
                ? "Modifications non enregistrées"
                : "Tout est enregistré"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button disabled={!dirty || saving} onClick={reset}>
              Annuler
            </Button>
            <Button
              variant="primary"
              disabled={!dirty || errors.length > 0 || saving || inProgress}
              onClick={() => void save()}
            >
              {saving ? "Enregistrement…" : "Enregistrer et publier"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Suivi de la dernière publication lancée depuis l'admin. */
export function PublishNotice() {
  const { publish } = useEditor();
  if (!publish) return null;
  const running = publish.step === "pipeline" || publish.step === "deploy";
  return (
    <div className={cx(publish.step === "done" && "opacity-80")}>
      <Notice
        tone={publish.step === "error" ? "warn" : "info"}
        action={
          publish.runUrl ? (
            <a
              className="label hover:text-hud shrink-0"
              href={publish.runUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              pipeline →
            </a>
          ) : undefined
        }
      >
        <span className={cx(running && "pulse")}>{publish.message}</span>{" "}
        <span className="num text-muted text-[11px]">
          commit {publish.commit.slice(0, 7)}
        </span>
      </Notice>
    </div>
  );
}

/** Bas de page : de la place pour la barre d'enregistrement. */
export function PageEnd() {
  const { dirty, errors, saveErrors } = useEditor();
  return dirty || errors.length + saveErrors.length > 0 ? (
    <div className="h-28" aria-hidden />
  ) : null;
}
