// Scan de l'arbre : le linktree vu d'en haut. Le profil au centre, les réseaux
// en orbite autour de lui, les liens au bout de branches qui en partent, dans
// l'ordre du site (1 en haut, puis dans le sens des aiguilles d'une montre).
// Couleur d'un lien = sa famille (permanent, temporaire), anneau rose = à la
// une, nœud creux = sans image, arc autour du nœud = temps qui lui reste,
// branche en pointillés = lien expiré encore dans le fichier. L'anneau extérieur
// prend la couleur de la dernière publication.
// Comme les autres scans : des étiquettes reliées au visuel, survol = la zone
// s'allume, clic = une fenêtre HUD avec le détail.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import {
  CalendarClock,
  Eraser,
  ImageOff,
  Link2,
  Radio,
  Share2,
  Star,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  HudPop,
  HudStat,
  STATUS,
  StatusDot,
  ago,
  cx,
  useDismiss,
  type HudTone,
} from "vibe-design";
import type { Activity, Info } from "../api.ts";
import type { RawLinktree } from "../model.ts";
import { PLATFORM_ICON, PLATFORM_LABEL } from "../platforms.ts";
import {
  DAY,
  profileFields,
  socialCoverage,
  type LinkView,
  type Publication,
} from "./analysis.ts";
import {
  LINK_COLOR,
  PARIS_FULL,
  editLink,
  lastDay,
  lastDayShort,
  until,
} from "./format.ts";

/** Étiquettes du scan (ordinateur) : hauteur des rangées (%), largeur et hauteur (px). */
const TAG_TOPS = [6.5, 24.5, 60, 78];
const TAG_W = 152;
const TAG_H = 70;

export interface ScanModel {
  data: RawLinktree;
  views: LinkView[];
  now: number;
  pub: Publication;
  activity?: Activity;
  info: Info;
}

type Tag = {
  key: string;
  side: "left" | "right";
  label: string;
  icon: LucideIcon;
  color: string;
  tone: HudTone;
  value: string;
  sub?: string;
  /** Éléments du visuel concernés : `link:<i>`, `social:<i>`, `core`, `ring`. */
  nodes: Set<string>;
  body: ReactNode;
  to?: { href: string; label: string };
};

/** Liste de liens dans une fenêtre HUD, chacun mène à son édition. */
function LinkList({
  items,
  detail,
}: {
  items: LinkView[];
  detail?: (l: LinkView) => ReactNode;
}) {
  if (!items.length) return null;
  return (
    <ol className="border-line-soft mt-2.5 space-y-1 border-t pt-2 text-[12px]">
      {items.map((l) => (
        <li key={l.index} className="flex items-baseline gap-2">
          <span className="num text-faint w-5 shrink-0 text-right">
            {l.index + 1}
          </span>
          <Link
            to={editLink(l.index)}
            className="text-text/85 hover:text-hud min-w-0 truncate"
          >
            {l.link.title || "Sans titre"}
          </Link>
          {detail && (
            <span className="num text-muted ml-auto shrink-0">{detail(l)}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function TreeScan({
  model,
  focus,
  pin,
  onPin,
}: {
  model: ScanModel;
  focus?: string | null;
  pin?: { key: string; n: number } | null;
  onPin?: (key: string | null) => void;
}) {
  const { data, views, now, pub, activity, info } = model;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mobile = size.w > 0 && size.w < 560;

  // géométrie : le profil au centre, les liens sur un anneau, les réseaux entre les deux
  const W = size.w;
  const H = mobile ? Math.min(size.w * 0.98, 400) : size.h;
  const cxp = W / 2;
  const cyp = H * (mobile ? 0.5 : 0.47);
  // sur ordinateur, l'anneau grandit jusqu'aux étiquettes (posées en haut et en
  // bas des côtés, le milieu reste libre) sans jamais les toucher
  const clearance = () => {
    let best = Math.min(W / 2 - 16, H * 0.44);
    for (const top of TAG_TOPS) {
      const y0 = (top / 100) * H,
        y1 = y0 + TAG_H;
      const dy = cyp < y0 ? y0 - cyp : cyp > y1 ? cyp - y1 : 0;
      const dx = cxp - (12 + TAG_W);
      best = Math.min(best, Math.hypot(dx, dy) - 16);
    }
    return Math.max(110, best);
  };
  const outer = mobile ? Math.min(W / 2 - 14, H / 2 - 14) : clearance();
  const ringR = outer - 4; // anneau de publication
  const R = outer * 0.8; // anneau des liens
  const Rs = R * 0.48; // orbite des réseaux
  const Rc = Math.max(22, R * 0.2); // profil
  const pt = (a: number, r: number): [number, number] => [
    cxp + r * Math.cos(a),
    cyp + r * Math.sin(a),
  ];

  const n = views.length;
  const linkAngle = (i: number) =>
    -Math.PI / 2 + (i / Math.max(1, n)) * 2 * Math.PI;
  const linkR = (i: number) => (n > 12 && i % 2 ? R * 0.86 : R);
  const socials = data.socials;
  const socialAngle = (j: number) =>
    -Math.PI / 2 +
    Math.PI / Math.max(1, socials.length) +
    (j / Math.max(1, socials.length)) * 2 * Math.PI;

  const visible = views.filter((v) => v.visible);
  const temp = views
    .filter((v) => v.state === "temp" || v.state === "soon")
    .sort((a, b) => a.end! - b.end!);
  const soon = temp.filter((v) => v.state === "soon");
  const gone = views.filter(
    (v) => v.state === "expired" || v.state === "invalid",
  );
  const noImage = views.filter(
    (v) => v.visible && v.state !== "invalid" && !v.hasImage,
  );
  const featured = views.filter((v) => v.featured && v.visible);
  const coverage = socialCoverage(data);
  const profile = profileFields(data);
  const last = activity?.commits[0];
  const set = (xs: LinkView[]) => new Set(xs.map((v) => `link:${v.index}`));

  const tags: Tag[] = useMemo(() => {
    const ends = (l: LinkView) =>
      l.end ? `${lastDay(l.end)} · ${until(l.end, now)}` : "";
    return [
      {
        key: "online",
        side: "left",
        label: "En ligne",
        icon: Link2,
        color: "var(--c-link)",
        tone: visible.length ? "good" : "bad",
        value: `${visible.length} lien${visible.length > 1 ? "s" : ""}`,
        sub: `sur ${n} dans links.json`,
        nodes: set(visible),
        body: (
          <>
            <div className="grid grid-cols-3 gap-2">
              <HudStat
                label="Affichés"
                value={visible.length}
                color="var(--c-link)"
              />
              <HudStat
                label="Permanents"
                value={views.filter((v) => v.state === "live").length}
              />
              <HudStat label="Temporaires" value={temp.length} />
            </div>
            <p className="text-muted mt-2 text-[12px]">
              Dans l’ordre du site ; un lien sans date de fin reste affiché.
            </p>
            <LinkList
              items={visible}
              detail={(l) => (l.end ? `jusqu’au ${lastDay(l.end)}` : "")}
            />
          </>
        ),
        to: { href: "/liens", label: "modifier les liens" },
      },
      {
        key: "temp",
        side: "left",
        label: "Temporaires",
        icon: CalendarClock,
        color: "var(--c-temp)",
        tone: soon.length ? "warn" : temp.length ? "ok" : "none",
        value: temp.length
          ? `${temp.length} lien${temp.length > 1 ? "s" : ""}`
          : "aucun",
        sub: temp.length
          ? `prochaine fin ${until(temp[0].end!, now)}`
          : "pas de date de fin",
        nodes: set(temp),
        body: (
          <>
            <p className="text-muted text-[12px]">
              {temp.length ? (
                <>
                  Ces liens disparaissent seuls à l’heure dite (heure de Paris),
                  même sans nouveau build.{" "}
                  {soon.length > 0 && (
                    <>
                      Fin dans moins de 7 jours :{" "}
                      <b className="text-warn">{soon.length}</b>.
                    </>
                  )}
                </>
              ) : (
                "Aucun lien n’a de date de fin : tous restent affichés."
              )}
            </p>
            <LinkList items={temp} detail={ends} />
            {temp[0] && (
              <p className="text-faint mt-2 text-[11px]">
                Prochain : {PARIS_FULL.format(temp[0].end!)}.
              </p>
            )}
          </>
        ),
        to: { href: "/liens", label: "changer les dates" },
      },
      {
        key: "expired",
        side: "left",
        label: "Expirés",
        icon: Eraser,
        color: "var(--bad)",
        tone: gone.some((v) => v.state === "invalid")
          ? "bad"
          : gone.length
            ? "warn"
            : "good",
        value: gone.length
          ? `${gone.length} lien${gone.length > 1 ? "s" : ""}`
          : "aucun",
        sub: gone.length ? "masqués, à retirer" : "rien à nettoyer",
        nodes: set(gone),
        body: (
          <>
            <p className="text-muted text-[12px]">
              {gone.length
                ? "Le site ne les affiche plus (ils ne sont même plus dans le build), mais ils restent dans links.json : à supprimer, ou à prolonger."
                : "Aucun lien expiré ne traîne dans links.json."}
            </p>
            <LinkList
              items={gone}
              detail={(l) =>
                l.state === "invalid"
                  ? "date illisible"
                  : l.end
                    ? `fini ${until(l.end, now)}`
                    : ""
              }
            />
          </>
        ),
        to: gone.length
          ? { href: editLink(gone[0].index), label: "nettoyer" }
          : undefined,
      },
      {
        key: "noimage",
        side: "left",
        label: "Sans image",
        icon: ImageOff,
        color: "var(--warn)",
        tone: noImage.length ? "warn" : "good",
        value: noImage.length
          ? `${noImage.length} lien${noImage.length > 1 ? "s" : ""}`
          : "aucun",
        sub: noImage.length
          ? "initiale à la place de l’image"
          : "toutes les cartes ont une image",
        nodes: set(noImage),
        body: (
          <>
            <p className="text-muted text-[12px]">
              Sans image, la carte affiche l’initiale du titre. Vignette carrée
              pour un lien normal, 16:9 pour un lien à la une.
            </p>
            <LinkList
              items={noImage}
              detail={(l) => (l.featured ? "à la une" : "")}
            />
          </>
        ),
        to: noImage.length
          ? { href: editLink(noImage[0].index), label: "ajouter une image" }
          : undefined,
      },
      {
        key: "profile",
        side: "right",
        label: "Profil",
        icon: UserRound,
        color: "var(--hud)",
        tone: profile.missing.length ? "warn" : "good",
        value: data.profile.name || "—",
        sub: data.profile.tagline || "pas d’accroche",
        nodes: new Set(["core"]),
        body: (
          <>
            <div className="space-y-1.5 text-[12.5px]">
              <p>
                <span className="label mr-2 !text-[9px]">Accroche</span>
                {data.profile.tagline || <span className="text-faint">—</span>}
              </p>
              <p className="text-muted">
                {data.profile.description || (
                  <span className="text-faint">Pas de description.</span>
                )}
              </p>
              <p className="num text-muted truncate text-[11.5px]">
                <span className="label mr-2 !text-[9px]">Avatar</span>
                {data.profile.avatar}
              </p>
            </div>
            {profile.missing.length > 0 && (
              <p className="text-warn mt-2 text-[12px]">
                À compléter : {profile.missing.join(", ").toLowerCase()}.
              </p>
            )}
          </>
        ),
        to: { href: "/profil", label: "modifier le profil" },
      },
      {
        key: "socials",
        side: "right",
        label: "Réseaux",
        icon: Share2,
        color: "var(--c-social)",
        tone: socials.length ? "good" : "warn",
        value: `${socials.length} réseau${socials.length > 1 ? "x" : ""}`,
        sub: `${coverage.present.length} plateformes sur ${coverage.present.length + coverage.missing.length}`,
        nodes: new Set(socials.map((_, j) => `social:${j}`)),
        body: (
          <>
            <ul className="space-y-1 text-[12px]">
              {socials.map((s, j) => {
                const Icon = PLATFORM_ICON[s.platform] ?? PLATFORM_ICON.website;
                return (
                  <li key={j} className="flex items-center gap-2">
                    <Icon size={13} className="text-social shrink-0" />
                    <span className="text-text/85 shrink-0">
                      {s.label || PLATFORM_LABEL[s.platform] || s.platform}
                    </span>
                    <span className="num text-muted ml-auto min-w-0 truncate text-[11px]">
                      {s.url.replace(/^(https?:\/\/|mailto:)(www\.)?/, "")}
                    </span>
                  </li>
                );
              })}
            </ul>
            {coverage.missing.length > 0 && (
              <p className="text-faint mt-2 text-[11px]">
                Pas encore :{" "}
                {coverage.missing.map((p) => PLATFORM_LABEL[p]).join(", ")}.
              </p>
            )}
          </>
        ),
        to: { href: "/reseaux", label: "modifier les réseaux" },
      },
      {
        key: "featured",
        side: "right",
        label: "À la une",
        icon: Star,
        color: "var(--c-featured)",
        tone: featured.some((v) => !v.hasImage)
          ? "warn"
          : featured.length
            ? "good"
            : "none",
        value: featured.length
          ? `${featured.length} lien${featured.length > 1 ? "s" : ""}`
          : "aucun",
        sub: "grande carte 16:9",
        nodes: set(featured),
        body: (
          <>
            <p className="text-muted text-[12px]">
              {featured.length
                ? "Grandes cartes avec image 16:9 pleine largeur, à leur place dans la liste."
                : "Aucun lien affiché n’est à la une."}
            </p>
            <LinkList
              items={featured}
              detail={(l) => (l.hasImage ? "" : "sans image")}
            />
          </>
        ),
        to: { href: "/liens", label: "choisir" },
      },
      {
        key: "publish",
        side: "right",
        label: "Publication",
        icon: Radio,
        color: STATUS[pub.tone],
        tone: pub.tone,
        value: pub.word,
        sub: last ? `modifié ${ago(last.date)}` : undefined,
        nodes: new Set(["ring"]),
        body: (
          <>
            <div className="grid grid-cols-3 gap-2">
              <HudStat
                label="Pipeline"
                value={pub.run ? (pub.run.conclusion ?? pub.run.status) : "—"}
                color={STATUS[pub.tone]}
              />
              <HudStat
                label="Durée"
                value={
                  pub.run && pub.run.conclusion
                    ? `${Math.max(1, Math.round((pub.run.updatedAt - pub.run.createdAt) / 60_000))} min`
                    : "—"
                }
              />
              <HudStat
                label="Déploiement"
                value={info.deploys ? "auto" : "manuel"}
              />
            </div>
            <p className="text-muted mt-2 text-[12px]">{pub.text}</p>
            {activity && activity.commits.length > 0 && (
              <ol className="border-line-soft mt-2.5 space-y-1 border-t pt-2 text-[12px]">
                {activity.commits.slice(0, 4).map((c) => (
                  <li key={c.sha} className="flex items-baseline gap-2">
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="num text-faint hover:text-hud shrink-0"
                    >
                      {c.sha.slice(0, 7)}
                    </a>
                    <span className="text-text/85 min-w-0 truncate">
                      {c.author}
                    </span>
                    <span className="num text-muted ml-auto shrink-0">
                      {ago(c.date)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {pub.run && (
              <a
                href={pub.run.url}
                target="_blank"
                rel="noopener noreferrer"
                className="label hover:text-hud mt-3 inline-block"
                style={{ color: STATUS[pub.tone] }}
              >
                voir la pipeline →
              </a>
            )}
          </>
        ),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  // un nœud de lien cliqué : sa propre fenêtre
  const linkTag = (i: number): Tag | null => {
    const v = views[i];
    if (!v) return null;
    const color = LINK_COLOR[v.state];
    const tone: HudTone =
      v.state === "expired"
        ? "warn"
        : v.state === "invalid"
          ? "bad"
          : v.state === "soon" || !v.hasImage
            ? "warn"
            : "good";
    const word = {
      live: "En ligne",
      temp: "Temporaire",
      soon: "Fin proche",
      expired: "Expiré",
      invalid: "Date illisible",
    }[v.state];
    return {
      key: `link:${i}`,
      side: Math.cos(linkAngle(i)) >= 0 ? "right" : "left",
      label: `Lien ${i + 1}`,
      icon: Link2,
      color,
      tone,
      value: "",
      nodes: new Set([`link:${i}`]),
      body: (
        <>
          <p className="font-display text-[15px] leading-snug font-semibold">
            {v.link.title || "Sans titre"}
          </p>
          {v.link.description && (
            <p className="text-muted mt-1 text-[12px]">{v.link.description}</p>
          )}
          <p className="num text-muted mt-2 truncate text-[11.5px]">
            {v.link.url}
          </p>
          <div className="border-line-soft mt-2.5 grid grid-cols-3 gap-2 border-t pt-2">
            <HudStat label="Position" value={i + 1} color={color} />
            <HudStat
              label="Dernier jour"
              value={v.end ? lastDayShort(v.end) : "—"}
            />
            <HudStat
              label="Image"
              value={v.hasImage ? "oui" : "non"}
              color={v.hasImage ? undefined : "var(--warn)"}
            />
          </div>
          {v.end && (
            <p className="text-muted mt-2 text-[12px]">
              {v.state === "expired" ? "A disparu" : "Disparaît"}{" "}
              {until(v.end, now)}
              {v.state === "expired" && " : il reste dans links.json"}.
            </p>
          )}
          <p className="text-faint mt-1 text-[11px]">
            {word}
            {v.featured ? " · à la une" : ""}
          </p>
        </>
      ),
      to: { href: editLink(i), label: "modifier ce lien" },
    };
  };

  // survol, sélection au clic, et ouverture depuis l'extérieur (« En bref »)
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const frame = useDismiss<HTMLDivElement>(pinned !== null, () =>
    setPinned(null),
  );
  useEffect(() => {
    // ouverture demandée par « En bref »
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPinned(pin ? pin.key : null);
  }, [pin]);
  useEffect(() => {
    onPin?.(pinned);
  }, [pinned, onPin]);
  const activeKey = pinned ?? focus ?? null;
  const find = (k: string | null) =>
    !k
      ? null
      : k.startsWith("link:")
        ? linkTag(Number(k.slice(5)))
        : (tags.find((t) => t.key === k) ?? null);
  const active = find(activeKey);
  const lit = active ?? find(hover);
  const isLit = (node: string) => !lit || lit.nodes.has(node);

  // traits : de l'étiquette vers l'anneau extérieur, en visant le centre
  const tagEls = useRef<Record<string, HTMLButtonElement | null>>({});
  type Geo = {
    lines: Record<string, { points: string; dot: [number, number] }>;
    boxes: Record<string, { top: number; height: number }>;
  };
  const [geo, setGeo] = useState<Geo>({ lines: {}, boxes: {} });
  const { lines } = geo;
  useLayoutEffect(() => {
    const out: Geo = { lines: {}, boxes: {} };
    if (!mobile && W) {
      for (const t of tags) {
        const el = tagEls.current[t.key];
        if (!el) continue;
        const x0 =
          t.side === "left" ? el.offsetLeft + el.offsetWidth : el.offsetLeft;
        const y0 = el.offsetTop + el.offsetHeight / 2;
        const ex = x0 + (t.side === "left" ? 16 : -16);
        const a = Math.atan2(y0 - cyp, ex - cxp);
        const [dx, dy] = pt(a, ringR + 2);
        out.lines[t.key] = {
          points: `${x0},${y0} ${ex},${y0} ${dx},${dy}`,
          dot: [dx, dy],
        };
        out.boxes[t.key] = { top: el.offsetTop, height: el.offsetHeight };
      }
    }
    // mesure du DOM après rendu : les traits partent des étiquettes posées
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGeo(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags, mobile, W, H]);

  const POP_W = 310;
  const popStyle = (t: Tag): CSSProperties => {
    if (mobile) return {};
    const el = geo.boxes[t.key];
    if (!el) {
      // nœud de lien : la fenêtre se pose du côté opposé au nœud
      const i = Number(t.key.slice(5));
      const [, y] = pt(linkAngle(i), linkR(i));
      const right = Math.cos(linkAngle(i)) < 0;
      const top = Math.max(8, Math.min(H - 260, y - 60));
      return { ...(right ? { right: 12 } : { left: 12 }), width: POP_W, top };
    }
    const below = el.top > H / 2;
    return {
      ...(t.side === "left" ? { left: 12 } : { right: 12 }),
      width: POP_W,
      ...(below
        ? { bottom: Math.max(8, H - el.top - el.height) }
        : { top: Math.max(8, el.top) }),
    };
  };

  const tagButton = (t: Tag, i: number) => {
    const on = lit?.key === t.key;
    return (
      <button
        key={t.key}
        ref={(el) => {
          tagEls.current[t.key] = el;
        }}
        type="button"
        aria-expanded={activeKey === t.key}
        onMouseEnter={() => setHover(t.key)}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(t.key)}
        onBlur={() => setHover(null)}
        onClick={() => setPinned((k) => (k === t.key ? null : t.key))}
        className={cx(
          "hud-tag rounded-md px-2.5 py-1.5 transition-opacity duration-300",
          active && active.key !== t.key && "opacity-25",
          mobile
            ? "w-full min-w-0 text-left"
            : cx(
                "absolute z-10 w-[152px]",
                t.side === "left" ? "left-3 text-left" : "right-3 text-right",
              ),
        )}
        style={{
          ...(mobile ? {} : { top: `${TAG_TOPS[i % 4]}%` }),
          ["--c" as string]: t.color,
        }}
        data-on={on}
      >
        <div
          className={cx(
            "flex items-center gap-1.5",
            !mobile && t.side === "right" && "flex-row-reverse",
          )}
        >
          <t.icon size={12} style={{ color: t.color }} className="shrink-0" />
          <span
            className="label truncate !text-[9px] !tracking-[0.12em]"
            style={{ color: t.color }}
          >
            {t.label}
          </span>
          <span
            className={!mobile && t.side === "right" ? "mr-auto" : "ml-auto"}
          >
            <StatusDot tone={t.tone} size={6} />
          </span>
        </div>
        <div className="num truncate text-[16px] leading-tight font-semibold">
          {t.value}
        </div>
        {t.sub && (
          <div className="text-muted truncate text-[10.5px]">{t.sub}</div>
        )}
      </button>
    );
  };
  const leftTags = tags.filter((t) => t.side === "left");
  const rightTags = tags.filter((t) => t.side === "right");

  // dessin
  const branch = (i: number) => {
    const a = linkAngle(i),
      r = linkR(i);
    const [x0, y0] = pt(a, Rc + 3);
    const [qx, qy] = pt(a - 0.42, r * 0.58);
    const [x1, y1] = pt(a, r);
    return `M${x0},${y0} Q${qx},${qy} ${x1},${y1}`;
  };
  const arc = (x: number, y: number, r: number, frac: number) => {
    const f = Math.max(0.02, Math.min(0.999, frac));
    const a0 = -Math.PI / 2,
      a1 = a0 + f * 2 * Math.PI;
    return `M${x + r * Math.cos(a0)},${y + r * Math.sin(a0)} A${r},${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x + r * Math.cos(a1)},${y + r * Math.sin(a1)}`;
  };
  const words = (data.profile.name || "?")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  const initials = (
    words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "?")
  )
    .slice(0, 2)
    .toUpperCase();
  const ringOn = lit?.nodes.has("ring");
  const ringColor = STATUS[pub.tone];

  return (
    <div ref={frame} className="relative h-full">
      <div
        ref={box}
        className={cx(
          "relative select-none",
          mobile ? "h-auto" : "h-[640px] lg:h-full lg:min-h-[700px]",
        )}
        style={mobile ? { height: H } : undefined}
      >
        <div className="pointer-events-none absolute inset-0 [background-image:linear-gradient(var(--line-soft)_1px,transparent_1px),linear-gradient(90deg,var(--line-soft)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)] [background-size:32px_32px] opacity-60" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden">
          <div className="scanline h-24 w-full" />
        </div>
        <div className="label !text-hud/80 absolute top-3 left-4 z-10">
          Scan de l’arbre
        </div>

        {W > 0 && (
          <svg
            className="absolute inset-0 h-full w-full overflow-visible"
            role="img"
            aria-label={`${visible.length} liens en ligne, ${socials.length} réseaux`}
          >
            <defs>
              <radialGradient id="tree-glow">
                <stop offset="0%" stopColor="var(--hud)" stopOpacity={0.16} />
                <stop offset="100%" stopColor="var(--hud)" stopOpacity={0} />
              </radialGradient>
              <linearGradient id="tree-sweep-g" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="var(--hud)" stopOpacity={0} />
                <stop offset="100%" stopColor="var(--hud)" stopOpacity={0.22} />
              </linearGradient>
            </defs>

            <circle cx={cxp} cy={cyp} r={R * 1.05} fill="url(#tree-glow)" />

            {/* anneau de publication : graduations, couleur de la dernière pipeline */}
            <g
              opacity={lit && !ringOn ? 0.25 : 1}
              style={{ transition: "opacity .3s" }}
            >
              <circle
                cx={cxp}
                cy={cyp}
                r={ringR}
                fill="none"
                stroke={ringColor}
                strokeWidth={ringOn ? 1.6 : 1}
                opacity={ringOn ? 1 : 0.45}
                style={
                  ringOn
                    ? { filter: `drop-shadow(0 0 6px ${ringColor})` }
                    : undefined
                }
              />
              {Array.from({ length: 72 }, (_, k) => {
                const a = (k / 72) * 2 * Math.PI;
                const major = k % 6 === 0;
                const [x1, y1] = pt(a, ringR - (major ? 7 : 4)),
                  [x2, y2] = pt(a, ringR);
                return (
                  <line
                    key={k}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--hud)"
                    strokeWidth={major ? 1.2 : 0.7}
                    opacity={major ? 0.6 : 0.3}
                  />
                );
              })}
              <circle
                cx={cxp}
                cy={cyp}
                r={ringR + 7}
                fill="none"
                stroke="var(--hud)"
                strokeWidth={0.6}
                strokeDasharray="1 6"
                opacity={0.5}
                className="tree-orbit"
                style={{ transformOrigin: `${cxp}px ${cyp}px` }}
              />
            </g>

            {/* balayage */}
            <g
              className="tree-sweep"
              style={{ transformOrigin: `${cxp}px ${cyp}px` }}
            >
              <path
                d={`M${cxp},${cyp} L${pt(-Math.PI / 2 - 0.55, ringR - 8).join(",")} A${ringR - 8},${ringR - 8} 0 0 1 ${pt(-Math.PI / 2, ringR - 8).join(",")} Z`}
                fill="url(#tree-sweep-g)"
                opacity={0.7}
              />
            </g>

            {/* orbite des réseaux */}
            <circle
              cx={cxp}
              cy={cyp}
              r={Rs}
              fill="none"
              stroke="var(--c-social)"
              strokeWidth={0.8}
              strokeDasharray="2 5"
              opacity={0.45}
            />
            <circle
              cx={cxp}
              cy={cyp}
              r={R}
              fill="none"
              stroke="var(--line)"
              strokeWidth={0.8}
              opacity={0.6}
            />

            {/* traits vers les étiquettes */}
            {!mobile &&
              tags.map((t) => {
                const on = lit?.key === t.key,
                  l = lines[t.key];
                if (!l) return null;
                return (
                  <polyline
                    key={t.key}
                    points={l.points}
                    fill="none"
                    stroke={t.color}
                    strokeWidth={on ? 1.4 : 1}
                    strokeDasharray={on ? "4 4" : undefined}
                    className={cx("pointer-events-none", on && "dash")}
                    opacity={on ? 1 : lit ? 0.15 : 0.45}
                  />
                );
              })}

            {/* branches : du profil vers chaque lien */}
            {views.map((v) => {
              const on = isLit(`link:${v.index}`);
              const gone = v.state === "expired" || v.state === "invalid";
              return (
                <path
                  key={v.index}
                  d={branch(v.index)}
                  fill="none"
                  stroke={LINK_COLOR[v.state]}
                  strokeWidth={v.featured ? 1.8 : 1.2}
                  strokeDasharray={gone ? "2 5" : undefined}
                  opacity={on ? (gone ? 0.55 : 0.75) : 0.1}
                  style={{ transition: "opacity .3s" }}
                />
              );
            })}

            {/* réseaux : liés au profil */}
            {socials.map((s, j) => {
              const a = socialAngle(j);
              const [x, y] = pt(a, Rs);
              const [x0, y0] = pt(a, Rc + 3);
              const on = isLit(`social:${j}`);
              const Icon = PLATFORM_ICON[s.platform] ?? PLATFORM_ICON.website;
              const big = lit?.key === "socials";
              return (
                <g
                  key={j}
                  opacity={on ? 1 : 0.15}
                  style={{ transition: "opacity .3s" }}
                >
                  <line
                    x1={x0}
                    y1={y0}
                    x2={x}
                    y2={y}
                    stroke="var(--c-social)"
                    strokeWidth={0.8}
                    opacity={0.5}
                  />
                  <g transform={`translate(${x} ${y})`}>
                    <rect
                      x={-9}
                      y={-9}
                      width={18}
                      height={18}
                      rx={3}
                      transform="rotate(45)"
                      fill="var(--panel)"
                      stroke="var(--c-social)"
                      strokeWidth={big ? 1.6 : 1.1}
                      style={
                        big
                          ? { filter: "drop-shadow(0 0 5px var(--c-social))" }
                          : undefined
                      }
                    />
                    <Icon
                      size={11}
                      x={-5.5}
                      y={-5.5}
                      color="var(--c-social)"
                      strokeWidth={2.2}
                    />
                    <title>{`${s.label || PLATFORM_LABEL[s.platform] || s.platform} : ${s.url}`}</title>
                  </g>
                </g>
              );
            })}

            {/* liens : nœud numéroté, anneau rose à la une, arc du temps restant */}
            {views.map((v) => {
              const i = v.index;
              const [x, y] = pt(linkAngle(i), linkR(i));
              const c = LINK_COLOR[v.state];
              const on = isLit(`link:${i}`);
              const r = v.featured ? 11 : 9;
              const sel =
                lit?.key === `link:${i}` ||
                (lit &&
                  lit.nodes.has(`link:${i}`) &&
                  lit.nodes.size < views.length);
              const left =
                v.end && v.end > now ? (v.end - now) / (30 * DAY) : null;
              return (
                <g
                  key={i}
                  opacity={on ? 1 : 0.15}
                  style={{ transition: "opacity .3s", cursor: "pointer" }}
                  onMouseEnter={() => setHover(`link:${i}`)}
                  onMouseLeave={() => setHover(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinned((k) => (k === `link:${i}` ? null : `link:${i}`));
                  }}
                >
                  <circle cx={x} cy={y} r={r + 9} fill="transparent" />
                  {sel && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 6}
                      fill={c}
                      className="ping"
                      opacity={0.35}
                    />
                  )}
                  {v.featured && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 4}
                      fill="none"
                      stroke="var(--c-featured)"
                      strokeWidth={1.4}
                      opacity={0.9}
                    />
                  )}
                  {left !== null && (
                    <path
                      d={arc(x, y, r + (v.featured ? 7.5 : 4.5), left)}
                      fill="none"
                      stroke={
                        v.state === "soon" ? "var(--warn)" : "var(--c-temp)"
                      }
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={
                      v.hasImage
                        ? `color-mix(in srgb, ${c} 22%, var(--panel))`
                        : "var(--panel)"
                    }
                    stroke={c}
                    strokeWidth={1.4}
                    strokeDasharray={v.hasImage ? undefined : "2.5 2"}
                    style={
                      sel ? { filter: `drop-shadow(0 0 6px ${c})` } : undefined
                    }
                  />
                  <text
                    x={x}
                    y={y + 0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="num"
                    fontSize={v.featured ? 10 : 9}
                    fontWeight={600}
                    fill={
                      v.state === "expired" ? "var(--muted)" : "var(--text)"
                    }
                  >
                    {i + 1}
                  </text>
                  <title>{`${i + 1}. ${v.link.title || "Sans titre"}`}</title>
                </g>
              );
            })}

            {/* profil */}
            <g
              opacity={isLit("core") ? 1 : 0.2}
              style={{ transition: "opacity .3s" }}
            >
              <circle
                cx={cxp}
                cy={cyp}
                r={Rc}
                fill="var(--bg)"
                stroke="var(--hud)"
                strokeWidth={1.4}
                style={{
                  filter:
                    "drop-shadow(0 0 10px color-mix(in srgb, var(--hud) 50%, transparent))",
                }}
              />
              <circle
                cx={cxp}
                cy={cyp}
                r={Rc - 5}
                fill="none"
                stroke="var(--hud)"
                strokeWidth={0.6}
                strokeDasharray="1 4"
                opacity={0.6}
                className="tree-orbit"
                style={{ transformOrigin: `${cxp}px ${cyp}px` }}
              />
              <text
                x={cxp}
                y={cyp + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                className="num glow"
                fill="var(--text)"
                fontSize={Math.max(13, Rc * 0.62)}
                fontWeight={600}
              >
                {initials}
              </text>
              <text
                x={cxp}
                y={cyp + Rc + 14}
                textAnchor="middle"
                className="label"
                fill="var(--muted)"
                style={{ fontSize: 9 }}
              >
                {data.profile.name}
              </text>
            </g>

            {/* points d'entrée des traits */}
            {!mobile &&
              tags.map((t) => {
                const on = lit?.key === t.key,
                  l = lines[t.key];
                if (!l) return null;
                return (
                  <g
                    key={t.key}
                    style={{ color: t.color }}
                    opacity={on ? 1 : lit ? 0.15 : 0.6}
                    className="pointer-events-none"
                  >
                    <circle
                      cx={l.dot[0]}
                      cy={l.dot[1]}
                      r={on ? 7 : 5}
                      fill="currentColor"
                      className="ping"
                      opacity={0.45}
                    />
                    <circle
                      cx={l.dot[0]}
                      cy={l.dot[1]}
                      r={on ? 3.5 : 2.5}
                      fill="currentColor"
                    />
                  </g>
                );
              })}
          </svg>
        )}

        {!mobile && (
          <>
            {leftTags.map(tagButton)}
            {rightTags.map(tagButton)}
          </>
        )}

        {!mobile && (
          <Legend className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2" />
        )}

        {active && !mobile && (
          <HudPop
            key={active.key}
            title={active.label}
            color={active.color}
            tone={active.tone}
            icon={active.icon}
            onClose={pinned ? () => setPinned(null) : undefined}
            className="absolute"
            style={popStyle(active)}
          >
            {active.body}
            {active.to && (
              <Link
                to={active.to.href}
                className="label hover:text-hud mt-3 inline-block"
                style={{ color: active.color }}
              >
                {active.to.label} →
              </Link>
            )}
          </HudPop>
        )}
      </div>

      {mobile && (
        <div className="space-y-2 p-3 pt-0">
          <Legend className="mb-2 justify-center" />
          <div className="grid grid-cols-2 gap-2">{tags.map(tagButton)}</div>
          {active && (
            <HudPop
              key={active.key}
              title={active.label}
              color={active.color}
              tone={active.tone}
              icon={active.icon}
              onClose={() => setPinned(null)}
              className="relative w-full"
            >
              {active.body}
              {active.to && (
                <Link
                  to={active.to.href}
                  className="label hover:text-hud mt-3 inline-block"
                  style={{ color: active.color }}
                >
                  {active.to.label} →
                </Link>
              )}
            </HudPop>
          )}
        </div>
      )}
    </div>
  );
}

function Legend({ className }: { className?: string }) {
  const dot = (color: string, dashed?: boolean) => (
    <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
      <circle
        cx="6"
        cy="6"
        r="4.5"
        fill={dashed ? "none" : `color-mix(in srgb, ${color} 30%, transparent)`}
        stroke={color}
        strokeWidth="1.3"
        strokeDasharray={dashed ? "2 1.5" : undefined}
      />
    </svg>
  );
  return (
    <div
      className={cx(
        "text-muted pointer-events-none flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]",
        className,
      )}
    >
      <span className="flex items-center gap-1">
        {dot("var(--c-link)")}permanent
      </span>
      <span className="flex items-center gap-1">
        {dot("var(--c-temp)")}temporaire
      </span>
      <span className="flex items-center gap-1">
        {dot("var(--c-featured)")}à la une
      </span>
      <span className="flex items-center gap-1">
        {dot("var(--muted)", true)}sans image
      </span>
      <span className="flex items-center gap-1">{dot("var(--bad)")}expiré</span>
      <span className="flex items-center gap-1">
        <svg width="12" height="12" viewBox="0 0 12 12">
          <rect
            x="2.5"
            y="2.5"
            width="7"
            height="7"
            transform="rotate(45 6 6)"
            fill="none"
            stroke="var(--c-social)"
            strokeWidth="1.3"
          />
        </svg>
        réseau
      </span>
    </div>
  );
}
