// Formats et couleurs partagés par le centre de contrôle.
import { DAY, type LinkState } from "./analysis.ts";

export const editLink = (index: number) => `/liens#lien-${index + 1}`;

/** Couleur de famille d'un lien (les états d'alerte restent ceux du design system). */
export const LINK_COLOR: Record<LinkState, string> = {
  live: "var(--c-link)",
  temp: "var(--c-temp)",
  soon: "var(--c-temp)",
  expired: "var(--bad)",
  invalid: "var(--bad)",
};

const PARIS_DAY = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});
export const PARIS_FULL = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});
export const parisDay = (t: number) => PARIS_DAY.format(t);

/** « dans 18 j », « dans 5 h », « il y a 13 j ». */
export function until(t: number, now: number): string {
  const d = t - now;
  const abs = Math.abs(d);
  const v =
    abs >= DAY
      ? `${Math.round(abs / DAY)} j`
      : `${Math.max(1, Math.round(abs / 3600_000))} h`;
  return d >= 0 ? `dans ${v}` : `il y a ${v}`;
}

/** Dernier jour d'affichage : « 2026-12-31 » expire le 1er janvier à 00:00, on affiche « jeu. 31 déc. ». */
export const lastDay = (end: number) => PARIS_DAY.format(end - 60_000);

const PARIS_SHORT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});
/** Dernier jour d'affichage, court : « 31 déc. ». */
export const lastDayShort = (end: number) => PARIS_SHORT.format(end - 60_000);
