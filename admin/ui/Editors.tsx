import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Empty, Panel, cx } from "vibe-design";
import { parseExpiry } from "../../src/domain/link/services/expiry.ts";
import { viewLinks, type LinkState } from "./control/analysis.ts";
import { Button, Field, TextInput, Toggle } from "./fields.tsx";
import { ImageField } from "./ImageField.tsx";
import {
  SOCIAL_PLATFORMS,
  move,
  type RawLink,
  type RawLinktree,
  type RawSocial,
} from "./model.ts";
import { PLATFORM_ICON, PLATFORM_LABEL } from "./platforms.ts";

interface EditorProps {
  data: RawLinktree;
  onChange: (data: RawLinktree) => void;
}

export function ProfileEditor({ data, onChange }: EditorProps) {
  const set = (patch: Partial<RawLinktree["profile"]>) =>
    onChange({ ...data, profile: { ...data.profile, ...patch } });
  return (
    <Panel title="Profil" accent="var(--hud)">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          label="Nom"
          value={data.profile.name}
          onChange={(name) => set({ name })}
        />
        <TextInput
          label="Accroche"
          value={data.profile.tagline}
          onChange={(tagline) => set({ tagline })}
        />
        <div className="sm:col-span-2">
          <TextInput
            label="Description"
            value={data.profile.description}
            onChange={(description) => set({ description })}
          />
        </div>
        <div className="sm:col-span-2">
          <ImageField
            label="Avatar"
            hint="Photo carrée : URL https, chemin de public/ ou fichier à téléverser."
            value={data.profile.avatar}
            onChange={(avatar) => set({ avatar })}
          />
        </div>
      </div>
    </Panel>
  );
}

export function SocialsEditor({ data, onChange }: EditorProps) {
  const set = (socials: RawSocial[]) => onChange({ ...data, socials });
  const update = (index: number, patch: Partial<RawSocial>) =>
    set(data.socials.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  return (
    <Panel
      title={`Réseaux (${data.socials.length})`}
      accent="var(--c-social)"
      right={
        <Button
          onClick={() =>
            set([...data.socials, { platform: "website", url: "https://" }])
          }
        >
          <Plus size={14} />
          Ajouter
        </Button>
      }
    >
      <ul className="space-y-3">
        {data.socials.map((social, index) => {
          const Icon = PLATFORM_ICON[social.platform] ?? PLATFORM_ICON.website;
          return (
            <li
              key={index}
              className="border-line-soft bg-panel-2/40 grid items-end gap-2 rounded-md border p-3 sm:grid-cols-[11rem_1fr_10rem_auto] sm:border-0 sm:bg-transparent sm:p-0"
            >
              <Field label="Plateforme">
                <span className="relative block">
                  <Icon
                    size={14}
                    className="text-social pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
                  />
                  <select
                    className="w-full !pl-8 text-sm"
                    value={social.platform}
                    onChange={(event) =>
                      update(index, { platform: event.target.value })
                    }
                  >
                    {SOCIAL_PLATFORMS.map((platform) => (
                      <option key={platform} value={platform}>
                        {PLATFORM_LABEL[platform] ?? platform}
                      </option>
                    ))}
                  </select>
                </span>
              </Field>
              <TextInput
                label="URL"
                mono
                value={social.url}
                onChange={(url) => update(index, { url })}
              />
              <TextInput
                label="Libellé"
                value={social.label}
                onChange={(label) => update(index, { label })}
              />
              <RowActions
                index={index}
                count={data.socials.length}
                onMove={(to) => set(move(data.socials, index, to))}
                onRemove={() => set(data.socials.filter((_, i) => i !== index))}
              />
            </li>
          );
        })}
        {data.socials.length === 0 && <Empty>Aucun réseau.</Empty>}
      </ul>
    </Panel>
  );
}

const STATE_CHIP: Record<LinkState, { label: string; color: string }> = {
  live: { label: "En ligne", color: "var(--c-link)" },
  temp: { label: "Temporaire", color: "var(--c-temp)" },
  soon: { label: "Fin proche", color: "var(--warn)" },
  expired: { label: "Expiré", color: "var(--bad)" },
  invalid: { label: "Date illisible", color: "var(--bad)" },
};

export function LinksEditor({ data, onChange }: EditorProps) {
  const [now] = useState(Date.now);
  const set = (links: RawLink[]) => onChange({ ...data, links });
  const update = (index: number, patch: Partial<RawLink>) =>
    set(data.links.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  const views = viewLinks(data, now);
  return (
    <Panel
      title={`Liens (${data.links.length})`}
      accent="var(--c-link)"
      right={
        <Button
          variant="primary"
          onClick={() => set([{ title: "", url: "https://" }, ...data.links])}
        >
          <Plus size={14} />
          Nouveau lien
        </Button>
      }
    >
      <ul className="space-y-3">
        {data.links.map((link, index) => {
          const chip = STATE_CHIP[views[index].state];
          return (
            <li
              key={index}
              id={`lien-${index + 1}`}
              className={cx(
                "border-line bg-panel-2/40 scroll-mt-24 rounded-lg border p-3.5 sm:p-4",
                views[index].state === "expired" && "opacity-80",
              )}
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="num border-line text-muted grid h-6 min-w-6 place-items-center rounded border px-1 text-[11px]">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-display text-[15px] font-semibold">
                  {link.title || <span className="text-faint">Sans titre</span>}
                </span>
                {link.featured && (
                  <span
                    className="chip"
                    style={{
                      color: "var(--c-featured)",
                      borderColor:
                        "color-mix(in srgb, var(--c-featured) 45%, transparent)",
                    }}
                  >
                    À la une
                  </span>
                )}
                <span
                  className="chip"
                  style={{
                    color: chip.color,
                    borderColor: `color-mix(in srgb, ${chip.color} 45%, transparent)`,
                  }}
                >
                  {chip.label}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInput
                  label="Titre"
                  value={link.title}
                  onChange={(title) => update(index, { title })}
                />
                <TextInput
                  label="URL"
                  mono
                  value={link.url}
                  onChange={(url) => update(index, { url })}
                />
                <div className="sm:col-span-2">
                  <TextInput
                    label="Description"
                    value={link.description}
                    onChange={(description) => update(index, { description })}
                  />
                </div>
                <ImageField
                  label="Image"
                  hint="URL https, chemin de public/ ou fichier à téléverser."
                  value={link.image}
                  onChange={(image) => update(index, { image })}
                />
                <TextInput
                  label="Fin d’affichage"
                  mono
                  placeholder="2026-12-31 ou 2026-12-31T18:00"
                  hint={<ExpiryHint value={link.expiresAt} now={now} />}
                  value={link.expiresAt ?? ""}
                  onChange={(expiresAt) => update(index, { expiresAt })}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <Toggle
                  label="À la une (grande carte)"
                  color="var(--c-featured)"
                  checked={link.featured === true}
                  onChange={(featured) => update(index, { featured })}
                />
                <RowActions
                  index={index}
                  count={data.links.length}
                  onMove={(to) => set(move(data.links, index, to))}
                  onRemove={() => {
                    if (confirm(`Supprimer « ${link.title || "ce lien"} » ?`)) {
                      set(data.links.filter((_, i) => i !== index));
                    }
                  }}
                />
              </div>
            </li>
          );
        })}
        {data.links.length === 0 && <Empty>Aucun lien.</Empty>}
      </ul>
    </Panel>
  );
}

function RowActions({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex gap-1.5">
      <Button
        aria-label="Monter"
        title="Monter"
        className="!px-2"
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp size={14} />
      </Button>
      <Button
        aria-label="Descendre"
        title="Descendre"
        className="!px-2"
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown size={14} />
      </Button>
      <Button
        variant="danger"
        aria-label="Supprimer"
        title="Supprimer"
        className="!px-2"
        onClick={onRemove}
      >
        <Trash2 size={14} />
      </Button>
    </div>
  );
}

const PARIS_DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

function ExpiryHint({
  value,
  now,
}: {
  value: string | null | undefined;
  now: number;
}) {
  if (!value?.trim()) return <>Vide = le lien reste affiché.</>;
  const instant = parseExpiry(value);
  if (instant === null) {
    return <span className="text-bad">Date illisible.</span>;
  }
  const label = `disparaît le ${PARIS_DATE.format(instant)} (Paris)`;
  return instant <= now ? (
    <span className="text-warn">Déjà expiré : {label}</span>
  ) : (
    <>{label[0].toUpperCase() + label.slice(1)}</>
  );
}
