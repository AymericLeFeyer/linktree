import { useRef, useState, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { api, ApiError } from "./api.ts";
import { Button, Field } from "./fields.tsx";
import { prepareImage } from "./image.ts";

/** Champ image : saisie libre (URL, chemin de public/) ou téléversement vers public/links/. */
export function ImageField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const prepared = await prepareImage(file);
      const { path } = await api.upload(prepared.name, prepared.data);
      onChange(path);
    } catch (e) {
      setError(
        e instanceof ApiError && e.errors.length > 0
          ? e.errors.join(" ")
          : e instanceof Error
            ? e.message
            : String(e),
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const preview = value && /^https?:\/\//.test(value) ? value : null;
  return (
    <Field
      label={label}
      hint={error ? <span className="text-bad">{error}</span> : hint}
    >
      <div className="flex gap-2">
        {preview && (
          <img
            src={preview}
            alt=""
            className="border-line h-9 w-9 shrink-0 rounded-md border object-cover"
            onError={(event) => (event.currentTarget.style.display = "none")}
          />
        )}
        <input
          className="num w-full min-w-0 text-sm !tracking-normal"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          className="shrink-0"
          disabled={busy}
          aria-label="Téléverser une image"
          title="Téléverser une image (réduite et convertie en WebP)"
          onClick={(event) => {
            event.preventDefault();
            input.current?.click();
          }}
        >
          <Upload size={14} />
          <span className="hidden sm:inline">
            {busy ? "Envoi…" : "Téléverser"}
          </span>
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </div>
    </Field>
  );
}
