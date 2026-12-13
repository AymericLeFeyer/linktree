import { describe, expect, it } from "vitest";
import type { RunInfo } from "../api.ts";
import type { RawLinktree } from "../model.ts";
import {
  DAY,
  freshness,
  health,
  lastRun,
  publication,
  regularity,
  socialCoverage,
  viewLinks,
} from "./analysis.ts";

// 13 décembre 2026, midi à Paris.
const NOW = Date.parse("2026-12-13T11:00:00Z");

const DATA: RawLinktree = {
  profile: { name: "AyLabs", avatar: "/aylabs.jpg" },
  socials: [
    { platform: "youtube", url: "https://youtube.com/@a" },
    { platform: "github", url: "https://github.com/a" },
  ],
  links: [
    { title: "Permanent", url: "https://a.fr", image: "/links/a.webp" },
    { title: "Fin du mois", url: "https://b.fr", expiresAt: "2026-12-31" },
    {
      title: "Bientôt",
      url: "https://c.fr",
      image: "https://c.fr/i.png",
      expiresAt: "2026-12-15",
    },
    { title: "Fini", url: "https://d.fr", expiresAt: "2026-11-30" },
    { title: "Illisible", url: "https://e.fr", expiresAt: "2026-02-30" },
  ],
};

const run = (over: Partial<RunInfo>): RunInfo => ({
  id: 1,
  status: "completed",
  conclusion: "success",
  url: "u",
  commit: "c",
  createdAt: 0,
  updatedAt: 0,
  event: "push",
  ...over,
});

describe("analyse du linktree", () => {
  it("classe les liens selon leur date de fin (heure de Paris)", () => {
    expect(viewLinks(DATA, NOW).map((l) => l.state)).toEqual([
      "live",
      "temp",
      "soon",
      "expired",
      "invalid",
    ]);
  });

  it("calcule la santé des liens", () => {
    // 1 + 0,5 (sans image) + 0,75 (fin proche) + 0 + 0 = 2,25 sur 5
    expect(health(viewLinks(DATA, NOW))).toEqual({
      value: 45,
      expired: 1,
      invalid: 1,
      noImage: 1,
      soon: 1,
    });
  });

  it("calcule la fraîcheur avec une demi-vie de 30 jours", () => {
    expect(freshness(NOW, NOW).value).toBe(100);
    expect(freshness(NOW - 30 * DAY, NOW).value).toBe(50);
    expect(freshness(NOW - 60 * DAY, NOW).value).toBe(25);
    expect(freshness(null, NOW).value).toBeNull();
  });

  it("compte les semaines actives sur 12", () => {
    const dates = [NOW, NOW - DAY / 2, NOW - 14 * DAY, NOW - 200 * DAY];
    const r = regularity(dates, NOW);
    expect(r.active).toBe(2);
    expect(r.value).toBe(17);
    expect(r.perWeek.at(-1)).toBe(2);
  });

  it("liste les réseaux présents et absents", () => {
    const c = socialCoverage(DATA);
    expect(c.present).toEqual(["youtube", "github"]);
    expect(c.missing).toHaveLength(8);
  });

  it("ignore les pipelines annulées et résume la publication", () => {
    const runs = [run({ conclusion: "cancelled" }), run({ id: 2 })];
    expect(lastRun(runs)?.id).toBe(2);
    expect(publication({ commits: [], runs }, null, true).tone).toBe("good");
    expect(
      publication(
        { commits: [], runs: [run({ conclusion: "failure" })] },
        null,
        true,
      ).tone,
    ).toBe("bad");
    expect(
      publication(
        {
          commits: [],
          runs: [run({ status: "in_progress", conclusion: null })],
        },
        null,
        false,
      ).word,
    ).toBe("En cours");
    expect(
      publication(
        undefined,
        { commit: "c", step: "error", message: "KO" },
        true,
      ),
    ).toMatchObject({ tone: "bad", text: "KO" });
  });
});
