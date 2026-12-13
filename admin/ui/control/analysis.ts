// Lecture de links.json et de l'activité GitHub pour le centre de contrôle :
// état de chaque lien, état de la publication, indices. Sans API navigateur
// (testé sous Node).
import { parseExpiry } from "../../../src/domain/link/services/expiry.ts";
import type { Activity, PublishState, RunInfo } from "../api.ts";
import { SOCIAL_PLATFORMS, type RawLink, type RawLinktree } from "../model.ts";

export const DAY = 86_400_000;
/** En dessous, une date de fin est « proche ». */
export const SOON_DAYS = 7;

/**
 * `live` : affiché sans date de fin ; `temp` : affiché jusqu'à une date ;
 * `soon` : disparaît dans moins de 7 jours ; `expired` : encore dans le
 * fichier mais masqué ; `invalid` : date de fin illisible.
 */
export type LinkState = "live" | "temp" | "soon" | "expired" | "invalid";

export interface LinkView {
  /** Position dans le fichier (0 = premier affiché). */
  index: number;
  link: RawLink;
  state: LinkState;
  /** Fin d'affichage (epoch ms), `null` = permanent. */
  end: number | null;
  visible: boolean;
  featured: boolean;
  hasImage: boolean;
}

export function viewLinks(data: RawLinktree, now: number): LinkView[] {
  return data.links.map((link, index) => {
    const raw = link.expiresAt?.trim();
    const end = raw ? parseExpiry(raw) : null;
    const state: LinkState =
      raw && end === null
        ? "invalid"
        : end === null
          ? "live"
          : end <= now
            ? "expired"
            : end - now < SOON_DAYS * DAY
              ? "soon"
              : "temp";
    return {
      index,
      link,
      state,
      end,
      visible: state !== "expired",
      featured: link.featured === true,
      hasImage: !!link.image?.trim(),
    };
  });
}

export type Tone = "good" | "ok" | "warn" | "bad" | "none";

export interface Publication {
  tone: Tone;
  /** Mot d'état court (« En ligne », « En cours »…). */
  word: string;
  /** Phrase d'explication. */
  text: string;
  run: RunInfo | null;
}

const RUNNING = ["queued", "in_progress", "waiting", "requested", "pending"];

/** Dernière pipeline qui compte : une pipeline annulée a été remplacée par la suivante. */
export function lastRun(runs: RunInfo[]): RunInfo | null {
  return runs.find((r) => r.conclusion !== "cancelled") ?? null;
}

/** État de la publication : suivi en cours dans l'admin, sinon dernière pipeline GitHub. */
export function publication(
  activity: Activity | undefined,
  publish: PublishState | null,
  deploys: boolean,
): Publication {
  const run = activity ? lastRun(activity.runs) : null;
  if (publish?.step === "pipeline" || publish?.step === "deploy") {
    return {
      tone: "ok",
      word: publish.step === "pipeline" ? "Pipeline" : "Déploiement",
      text: publish.message,
      run,
    };
  }
  if (publish?.step === "error") {
    return { tone: "bad", word: "Échec", text: publish.message, run };
  }
  if (!activity) {
    return { tone: "none", word: "…", text: "Lecture de GitHub…", run };
  }
  if (!run) {
    return {
      tone: "none",
      word: "Inconnu",
      text: "Aucune pipeline trouvée sur la branche.",
      run,
    };
  }
  if (RUNNING.includes(run.status)) {
    return {
      tone: "ok",
      word: "En cours",
      text: "Une pipeline tourne : l'image du site est en cours de construction.",
      run,
    };
  }
  if (run.conclusion === "success") {
    return {
      tone: "good",
      word: "Publiée",
      text: deploys
        ? publish?.step === "done"
          ? publish.message
          : "Dernière pipeline verte : image publiée, site redéployé par l'admin."
        : "Dernière pipeline verte : image publiée (redéploiement manuel sur le serveur).",
      run,
    };
  }
  return {
    tone: "bad",
    word: "Échec",
    text: `La dernière pipeline a échoué (${run.conclusion ?? run.status}) : le site n'a pas été mis à jour.`,
    run,
  };
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** Fraîcheur : demi-vie de 30 jours depuis la dernière modification de links.json. */
export function freshness(lastEdit: number | null, now: number) {
  if (lastEdit === null) return { value: null, days: null };
  const days = Math.max(0, (now - lastEdit) / DAY);
  return { value: Math.round(clamp(100 * 0.5 ** (days / 30))), days };
}

/**
 * Santé des liens : chaque lien part de 1 ; expiré encore dans le fichier ou
 * date illisible = 0, sans image = −0,5, fin dans moins de 7 jours = −0,25.
 */
export function health(links: LinkView[]) {
  const count = (f: (l: LinkView) => boolean) => links.filter(f).length;
  const expired = count((l) => l.state === "expired");
  const invalid = count((l) => l.state === "invalid");
  const noImage = count(
    (l) => l.visible && l.state !== "invalid" && !l.hasImage,
  );
  const soon = count((l) => l.state === "soon");
  if (!links.length) return { value: null, expired, invalid, noImage, soon };
  const score = links.reduce((sum, l) => {
    if (l.state === "expired" || l.state === "invalid") return sum;
    return sum + 1 - (l.hasImage ? 0 : 0.5) - (l.state === "soon" ? 0.25 : 0);
  }, 0);
  return {
    value: Math.round((100 * score) / links.length),
    expired,
    invalid,
    noImage,
    soon,
  };
}

/** Lundi 00:00 (heure locale) de la semaine d'un instant. */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Commits de links.json par semaine, des `weeks` dernières semaines (la plus ancienne d'abord). */
export function weekly(dates: number[], now: number, weeks = 12): number[] {
  const current = weekStart(now);
  const out = Array.from({ length: weeks }, () => 0);
  for (const t of dates) {
    const back = Math.round((current - weekStart(t)) / (7 * DAY));
    if (back >= 0 && back < weeks) out[weeks - 1 - back]++;
  }
  return out;
}

/** Régularité : part des 12 dernières semaines avec au moins une modification de links.json. */
export function regularity(dates: number[], now: number) {
  const perWeek = weekly(dates, now);
  const active = perWeek.filter((n) => n > 0).length;
  return {
    value: Math.round((100 * active) / perWeek.length),
    active,
    perWeek,
  };
}

/** Plateformes présentes parmi celles que le site sait afficher. */
export function socialCoverage(data: RawLinktree) {
  const present = new Set(data.socials.map((s) => s.platform));
  return {
    present: SOCIAL_PLATFORMS.filter((p) => present.has(p)),
    missing: SOCIAL_PLATFORMS.filter((p) => !present.has(p)),
  };
}

/** Champs du profil renseignés (nom, accroche, description, avatar). */
export function profileFields(data: RawLinktree) {
  const p = data.profile;
  const fields = [
    ["Nom", p.name],
    ["Accroche", p.tagline],
    ["Description", p.description],
    ["Avatar", p.avatar],
  ] as const;
  return {
    filled: fields.filter(([, v]) => !!v?.trim()).map(([k]) => k),
    missing: fields.filter(([, v]) => !v?.trim()).map(([k]) => k),
  };
}
