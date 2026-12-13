// Champs de formulaire de l'admin, au style Vibe Design (les champs eux-mêmes
// prennent le style de base du thème : fond, filet, focus cyan).
import { useId, type ReactNode } from "react";
import { cx } from "vibe-design";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="label mb-1.5 block !text-[9.5px]">{label}</span>
      {children}
      {hint && (
        <span className="text-muted mt-1 block text-[11.5px] leading-snug">
          {hint}
        </span>
      )}
    </label>
  );
}

export function TextInput({
  label,
  hint,
  value,
  onChange,
  placeholder,
  mono,
}: {
  label: string;
  hint?: ReactNode;
  value: string | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Police à chasse fixe (URL, dates). */
  mono?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        className={cx("w-full min-w-0 text-sm", mono && "num !tracking-normal")}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** Interrupteur (plutôt qu'une case à cocher). */
export function Toggle({
  label,
  checked,
  onChange,
  color = "var(--hud)",
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  color?: string;
}) {
  const id = useId();
  return (
    <span className="text-text/85 inline-flex items-center gap-2.5 text-sm">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="border-line bg-panel-2 relative h-5 w-9 shrink-0 rounded-full border transition"
        style={
          checked
            ? {
                borderColor: color,
                background: `color-mix(in srgb, ${color} 20%, transparent)`,
              }
            : undefined
        }
      >
        <span
          className="bg-faint absolute top-0.5 left-0.5 h-3.5 w-3.5 rounded-full transition-transform"
          style={
            checked
              ? {
                  transform: "translateX(16px)",
                  background: color,
                  boxShadow: `0 0 8px ${color}`,
                }
              : undefined
          }
        />
      </button>
      <label htmlFor={id} className="cursor-pointer">
        {label}
      </label>
    </span>
  );
}

export function Button({
  variant = "ghost",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
}) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "danger" && "text-bad hover:!border-bad/60 hover:!text-bad",
        props.className,
      )}
    />
  );
}
