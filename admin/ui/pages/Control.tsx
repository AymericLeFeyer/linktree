// Centre de contrôle : le scan de l'arbre (links.json tel qu'il est sur GitHub),
// « En bref », les indices et l'activité récente.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  CalendarClock,
  Eraser,
  ImageOff,
  Radio,
  Share2,
  type LucideIcon,
} from "lucide-react";
import {
  BriefTag,
  HudPop,
  Indices,
  Notice,
  PageHeader,
  Panel,
  STATUS,
  ago,
  cx,
  useDismiss,
  useMedia,
  type HudTone,
} from "vibe-design";
import {
  freshness,
  health,
  profileFields,
  publication,
  regularity,
  socialCoverage,
  viewLinks,
} from "../control/analysis.ts";
import { editLink, lastDay, until } from "../control/format.ts";
import { TreeScan, type ScanModel } from "../control/TreeScan.tsx";
import { useActivity, useEditor } from "../hooks.ts";

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n > 1 ? many : one}`;

export function ControlPage() {
  const { saved, info, publish, dirty } = useEditor();
  const { data: activity } = useActivity();
  const [now] = useState(Date.now);
  const data = saved.data;

  const model: ScanModel = useMemo(
    () => ({
      data,
      views: viewLinks(data, now),
      now,
      pub: publication(activity, publish, info.deploys),
      activity,
      info,
    }),
    [data, now, activity, publish, info],
  );
  const { views, pub } = model;

  const commitDates = activity?.commits.map((c) => c.date) ?? [];
  const last = activity?.commits[0] ?? null;
  const fresh = freshness(last?.date ?? null, now);
  const heal = health(views);
  const reg = regularity(commitDates, now);

  // « En bref » → zone ouverte sur le scan
  const [focus, setFocus] = useState<string | null>(null);
  const [pin, setPin] = useState<{ key: string; n: number } | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const pick = (zone: string | null) => {
    setPin(zone ? { key: zone, n: Date.now() } : null);
    const r = scanRef.current?.getBoundingClientRect();
    if (zone && r && (r.bottom < 120 || r.top > window.innerHeight - 120)) {
      scanRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const runs = (activity?.runs ?? []).slice(0, 12).reverse();
  const temp = views
    .filter((v) => v.state === "temp" || v.state === "soon")
    .sort((a, b) => a.end! - b.end!);

  return (
    <div className="space-y-5 lg:space-y-4">
      <PageHeader
        kicker="Centre de contrôle"
        title={data.profile.name || "Linktree"}
        right={
          <Link to="/liens" className="label hover:text-hud">
            modifier les liens →
          </Link>
        }
      />
      {dirty && (
        <Notice tone="warn">
          Des modifications ne sont pas encore enregistrées : le scan montre
          links.json tel qu’il est sur GitHub.
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr] lg:gap-4 [&>*]:min-w-0">
        <div ref={scanRef} className="scroll-mt-20">
          <Panel className="h-full overflow-hidden !p-0">
            <TreeScan model={model} focus={focus} pin={pin} onPin={setPinned} />
          </Panel>
        </div>

        <div className="flex flex-col gap-5 lg:gap-4">
          <Panel title="En bref" accent="var(--hud)" className="flex-1">
            <Brief
              model={model}
              lastEdit={last}
              active={pinned}
              onFocus={setFocus}
              onPick={pick}
            />
          </Panel>
          <Panel title="Indices" accent="var(--hud)">
            <Indices
              items={[
                {
                  key: "fraicheur",
                  label: "Fraîcheur",
                  value: fresh.value,
                  color: "var(--hud)",
                  title: "Indice de fraîcheur",
                  explain: (
                    <>
                      <p>
                        Le temps écoulé depuis la dernière modification de
                        links.json, avec une demi-vie de 30 jours : <b>100</b> =
                        modifié aujourd’hui, <b>50</b> = il y a 30 jours,{" "}
                        <b>25</b> = il y a 60 jours.
                      </p>
                      <p>
                        Calcul : 100 × 0,5^(jours ÷ 30).{" "}
                        {last ? (
                          <>
                            Dernier commit <b>{ago(last.date)}</b> (
                            {fresh.days!.toFixed(1).replace(".", ",")} j) par{" "}
                            <b>{last.author}</b>.
                          </>
                        ) : (
                          "Historique GitHub pas encore lu."
                        )}
                      </p>
                    </>
                  ),
                },
                {
                  key: "sante",
                  label: "Santé",
                  value: heal.value,
                  color: "var(--c-link)",
                  title: "Santé des liens",
                  explain: (
                    <>
                      <p>
                        Chaque lien de links.json compte pour 1 : expiré (encore
                        dans le fichier) ou date illisible = <b>0</b>, sans
                        image = <b>−0,5</b>, fin dans moins de 7 jours ={" "}
                        <b>−0,25</b>. Le score est la moyenne sur 100.
                      </p>
                      <p>
                        Aujourd’hui : <b>{views.length}</b> liens, dont{" "}
                        <b>{heal.expired}</b> expiré
                        {heal.expired > 1 ? "s" : ""}, <b>{heal.invalid}</b> à
                        date illisible, <b>{heal.noImage}</b> sans image et{" "}
                        <b>{heal.soon}</b> en fin proche.
                      </p>
                    </>
                  ),
                },
                {
                  key: "regularite",
                  label: "Régularité",
                  value: activity ? reg.value : null,
                  color: "var(--c-featured)",
                  title: "Indice de régularité",
                  explain: (
                    <>
                      <p>
                        La part des 12 dernières semaines où links.json a été
                        modifié au moins une fois : un linktree qu’on fait vivre
                        chaque semaine fait <b>100</b>.
                      </p>
                      <p>
                        {activity ? (
                          <>
                            <b>{reg.active}</b> semaine
                            {reg.active > 1 ? "s" : ""} active
                            {reg.active > 1 ? "s" : ""} sur 12, pour{" "}
                            <b>{reg.perWeek.reduce((a, b) => a + b, 0)}</b>{" "}
                            commits.
                          </>
                        ) : (
                          "Historique GitHub pas encore lu."
                        )}
                      </p>
                    </>
                  ),
                },
              ]}
            />
          </Panel>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Trend
          label="Modifs · 12 sem."
          value={
            activity ? String(reg.perWeek.reduce((a, b) => a + b, 0)) : "—"
          }
          sub={`${reg.active} semaine${reg.active > 1 ? "s" : ""} active${reg.active > 1 ? "s" : ""}`}
        >
          <Bars values={reg.perWeek} color="var(--hud)" />
        </Trend>
        <Trend
          label="Pipelines"
          value={
            pub.run?.conclusion
              ? `${Math.max(1, Math.round((pub.run.updatedAt - pub.run.createdAt) / 60_000))} min`
              : "—"
          }
          sub={pub.run ? `dernière ${ago(pub.run.updatedAt)}` : "aucune"}
        >
          <Bars
            values={runs.map((r) =>
              r.conclusion ? (r.updatedAt - r.createdAt) / 60_000 : 0.5,
            )}
            colors={runs.map((r) =>
              r.conclusion === "success"
                ? "var(--good)"
                : r.conclusion === "failure"
                  ? "var(--bad)"
                  : r.conclusion
                    ? "var(--faint)"
                    : "var(--hud)",
            )}
          />
        </Trend>
        <Trend
          label="Prochaine échéance"
          value={temp[0] ? until(temp[0].end!, now).replace("dans ", "") : "—"}
          sub={temp[0] ? temp[0].link.title : "aucun lien temporaire"}
        />
        <Trend
          label="Dernière modification"
          value={last ? ago(last.date).replace("il y a ", "") : "—"}
          sub={last ? `par ${last.author}` : "historique non lu"}
        />
      </div>
    </div>
  );
}

function Trend({
  label,
  value,
  sub,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="panel min-w-0 p-3.5">
      <div className="label truncate !text-[9.5px]">{label}</div>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="num truncate text-xl font-semibold">{value}</div>
          {sub && <div className="text-muted truncate text-[11px]">{sub}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Petit histogramme (une barre par semaine ou par pipeline). */
function Bars({
  values,
  color = "var(--hud)",
  colors,
  width = 96,
  height = 34,
}: {
  values: number[];
  color?: string;
  colors?: string[];
  width?: number;
  height?: number;
}) {
  if (!values.length) return null;
  const max = Math.max(1, ...values);
  const w = width / values.length;
  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden>
      <line
        x1={0}
        x2={width}
        y1={height - 0.5}
        y2={height - 0.5}
        stroke="var(--line)"
      />
      {values.map((v, i) => {
        const h = v > 0 ? Math.max(2, (v / max) * (height - 2)) : 0;
        const c = colors?.[i] ?? color;
        return (
          <rect
            key={i}
            x={i * w + 1}
            y={height - h}
            width={Math.max(1, w - 2)}
            height={h}
            rx={1}
            fill={c}
            opacity={0.85}
            style={{
              filter: `drop-shadow(0 0 3px color-mix(in srgb, ${c} 50%, transparent))`,
            }}
          />
        );
      })}
    </svg>
  );
}

/** Phrase courte de la pastille « Publication » (le détail complet est dans le scan). */
function briefPublication(
  pub: ScanModel["pub"],
  deploys: boolean,
  lastEdit: { date: number; author: string } | null,
): string {
  const by = lastEdit
    ? ` Modifié ${ago(lastEdit.date)} par ${lastEdit.author}.`
    : "";
  if (pub.tone === "good" && pub.run) {
    return `Pipeline verte ${ago(pub.run.updatedAt)} : ${deploys ? "site redéployé" : "image publiée, à redéployer à la main"}.${by}`;
  }
  return `${pub.text}${by}`;
}

/** « En bref » : une pastille par sujet ; un clic ouvre la zone correspondante du scan (ou une fenêtre sur téléphone). */
function Brief({
  model,
  lastEdit,
  active,
  onFocus,
  onPick,
}: {
  model: ScanModel;
  lastEdit: { date: number; author: string } | null;
  active: string | null;
  onFocus: (k: string | null) => void;
  onPick: (k: string | null) => void;
}) {
  const { data, views, now, pub } = model;
  const desktop = useMedia("(min-width: 1024px)");
  const [open, setOpen] = useState<string | null>(null);
  const box = useDismiss<HTMLDivElement>(open !== null, () => setOpen(null));

  const temp = views
    .filter((v) => v.state === "temp" || v.state === "soon")
    .sort((a, b) => a.end! - b.end!);
  const soon = temp.filter((v) => v.state === "soon");
  const expired = views.filter((v) => v.state === "expired");
  const invalid = views.filter((v) => v.state === "invalid");
  const noImage = views.filter(
    (v) => v.visible && v.state !== "invalid" && !v.hasImage,
  );
  const coverage = socialCoverage(data);
  const profile = profileFields(data);
  const next = temp[0];

  const items: {
    key: string;
    label: string;
    icon: LucideIcon;
    color: string;
    tone: HudTone;
    word?: string;
    text: ReactNode;
    wide?: boolean;
    detail?: ReactNode;
  }[] = [
    {
      key: "publish",
      label: "Publication",
      icon: Radio,
      color: STATUS[pub.tone],
      tone: pub.tone,
      word: pub.word,
      wide: true,
      text: briefPublication(pub, model.info.deploys, lastEdit),
      detail: pub.run && (
        <a
          className="label hover:text-hud mt-2 inline-block"
          href={pub.run.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          voir la pipeline →
        </a>
      ),
    },
    {
      key: "temp",
      label: "Échéances",
      icon: CalendarClock,
      color: "var(--c-temp)",
      tone: soon.length ? "warn" : temp.length ? "ok" : "good",
      word: temp.length ? undefined : "Aucune",
      text: next
        ? `Fin ${until(next.end!, now)} (jusqu’au ${lastDay(next.end!)}${temp.length > 1 ? `, puis ${plural(temp.length - 1, "autre")}` : ""}) : « ${next.link.title} ».`
        : "Aucun lien n’a de date de fin.",
      detail: next && (
        <Link
          className="label hover:text-hud mt-2 inline-block"
          to={editLink(next.index)}
        >
          modifier la date →
        </Link>
      ),
    },
    {
      key: "expired",
      label: "Nettoyage",
      icon: Eraser,
      color: "var(--bad)",
      tone: invalid.length ? "bad" : expired.length ? "warn" : "good",
      word: invalid.length || expired.length ? undefined : "Net",
      text: invalid.length
        ? `${plural(invalid.length, "date de fin illisible", "dates de fin illisibles")} : le site refusera de se construire.`
        : expired.length
          ? `${plural(expired.length, "lien expiré", "liens expirés")} à retirer de links.json (déjà masqués).`
          : "Aucun lien expiré dans links.json.",
      detail: (invalid[0] ?? expired[0]) && (
        <Link
          className="label hover:text-hud mt-2 inline-block"
          to={editLink((invalid[0] ?? expired[0]).index)}
        >
          nettoyer →
        </Link>
      ),
    },
    {
      key: "noimage",
      label: "Images",
      icon: ImageOff,
      color: "var(--warn)",
      tone: noImage.length ? "warn" : "good",
      word: noImage.length ? undefined : "Complètes",
      text: noImage.length
        ? `${plural(noImage.length, "lien affiché", "liens affichés")} sans image : ${noImage.map((v) => `« ${v.link.title} »`).join(", ")}.`
        : "Chaque lien affiché a son image.",
    },
    {
      key: "socials",
      label: "Profil & réseaux",
      icon: Share2,
      color: "var(--c-social)",
      tone: profile.missing.length || !data.socials.length ? "warn" : "good",
      text: `${plural(data.socials.length, "réseau", "réseaux")} (${coverage.present.length} plateformes sur ${coverage.present.length + coverage.missing.length}), ${profile.missing.length ? `profil à compléter : ${profile.missing.join(", ").toLowerCase()}` : "profil complet"}.`,
    },
  ];

  return (
    <div ref={box} className="grid gap-2.5 sm:grid-cols-2">
      {items.map((it) => {
        const on = desktop ? active === it.key : open === it.key;
        if (!desktop && on) {
          return (
            <HudPop
              key={it.key}
              title={it.label}
              color={it.color}
              tone={it.tone}
              word={it.word}
              icon={it.icon}
              onClose={() => setOpen(null)}
              className={cx("w-full max-w-none", it.wide && "sm:col-span-2")}
            >
              <p className="text-sm">{it.text}</p>
              {it.detail}
              <p className="text-faint mt-1 text-[11px]">
                Le détail est dans le scan, au-dessus.
              </p>
            </HudPop>
          );
        }
        return (
          <BriefTag
            key={it.key}
            icon={it.icon}
            label={it.label}
            tone={it.tone}
            word={it.word}
            text={it.text}
            color={it.color}
            on={on}
            wide={it.wide}
            onClick={() =>
              desktop ? onPick(on ? null : it.key) : setOpen(it.key)
            }
            onMouseEnter={() => desktop && onFocus(it.key)}
            onMouseLeave={() => desktop && onFocus(null)}
          />
        );
      })}
    </div>
  );
}
