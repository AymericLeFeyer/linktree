import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import { api, type DeviceFlow, type Info } from "./api.ts";

/** Messages des retours de /api/auth/callback (`/?erreur=…`). */
const CALLBACK_ERRORS: Record<string, string> = {
  refus: "Connexion annulée sur GitHub.",
  state:
    "La connexion a expiré ou n’a pas été lancée depuis cette page : recommence.",
  droits: "Ce compte GitHub n’a pas le droit d’écriture sur le dépôt.",
  connexion: "GitHub n’a pas validé la connexion : recommence.",
};

/** Erreur laissée dans l'adresse par le retour de GitHub, lue une fois puis retirée de l'URL. */
function takeCallbackError(): string | null {
  const url = new URL(location.href);
  const code = url.searchParams.get("erreur");
  if (!code) return null;
  url.searchParams.delete("erreur");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  return CALLBACK_ERRORS[code] ?? "La connexion a échoué.";
}

/**
 * Connexion GitHub. Avec le Web Application Flow : un bouton, GitHub, retour
 * automatique. Sinon (repli) : Device Flow, un code à recopier sur
 * github.com/login/device.
 */
export function Login({ info }: { info: Info }) {
  const [error] = useState(takeCallbackError);
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <section className="panel grid w-full max-w-sm gap-5 p-7">
        <div className="flex items-center gap-3">
          <img src="/linktree.svg" alt="" className="size-10" />
          <div>
            <h1 className="glow font-display text-2xl leading-none font-semibold tracking-tight uppercase">
              Linktree
            </h1>
            <p className="label mt-1 !text-[9.5px]">admin des liens</p>
          </div>
        </div>
        <p className="text-muted text-sm">
          Seuls les comptes GitHub avec le droit d’écriture sur{" "}
          <code className="num text-text/85">{info.repo}</code> peuvent modifier
          les liens.
        </p>
        {info.auth === "web" ? (
          <>
            {error && (
              <p role="alert" className="text-bad -mt-1 text-sm">
                {error}
              </p>
            )}
            <a className="btn btn-primary !py-2" href="/api/auth/login">
              <LogIn size={16} />
              Se connecter avec GitHub
            </a>
          </>
        ) : (
          <DeviceLogin />
        )}
      </section>
    </main>
  );
}

type Phase =
  | { step: "idle" }
  | { step: "waiting"; flow: DeviceFlow }
  | { step: "failed"; message: string };

/** Repli sans secret OAuth : on recopie un code sur github.com/login/device. */
function DeviceLogin() {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>({ step: "idle" });

  async function start() {
    try {
      setPhase({ step: "waiting", flow: await api.startLogin() });
    } catch (error) {
      setPhase({
        step: "failed",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const flow = phase.step === "waiting" ? phase.flow : null;
  useEffect(() => {
    if (!flow) return;
    let stopped = false;
    const timer = setInterval(
      () => {
        api
          .pollLogin(flow.flowId)
          .then((result) => {
            if (stopped || result.status === "pending") return;
            stopped = true;
            if (result.status === "ok") {
              void qc.invalidateQueries({ queryKey: ["session"] });
              return;
            }
            setPhase({
              step: "failed",
              message:
                result.status === "forbidden"
                  ? `Le compte ${result.login} n’a pas le droit d’écriture sur le dépôt.`
                  : result.status === "denied"
                    ? "Connexion refusée sur GitHub."
                    : "Le code a expiré, recommence.",
            });
          })
          .catch(() => undefined);
      },
      Math.max(flow.interval, 5) * 1000 + 500,
    );
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [flow, qc]);

  if (phase.step === "waiting") {
    return (
      <div className="space-y-3 text-sm">
        <p>
          1. Ouvre{" "}
          <a
            className="text-hud underline"
            href={phase.flow.verificationUri}
            target="_blank"
            rel="noopener noreferrer"
          >
            {phase.flow.verificationUri}
          </a>
        </p>
        <p>2. Saisis ce code :</p>
        <p className="num glow text-hud text-3xl font-semibold tracking-widest">
          {phase.flow.userCode}
        </p>
        <p className="label pulse">En attente de la validation…</p>
      </div>
    );
  }
  return (
    <>
      {phase.step === "failed" && (
        <p role="alert" className="text-bad -mt-1 text-sm">
          {phase.message}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary !py-2"
        onClick={() => void start()}
      >
        <LogIn size={16} />
        Se connecter avec GitHub
      </button>
    </>
  );
}
