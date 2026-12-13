// Accès à l'état partagé de l'admin (voir store.tsx) et requêtes communes.
import { createContext, useCallback, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Info, type PublishState } from "./api.ts";
import type { RawLinktree } from "./model.ts";

export interface Loaded {
  data: RawLinktree;
  sha: string;
}

export interface Editor {
  info: Info;
  login: string;
  saved: Loaded;
  draft: RawLinktree;
  setDraft: (data: RawLinktree) => void;
  /** Le brouillon diffère de links.json sur GitHub. */
  dirty: boolean;
  /** Erreurs de validation du brouillon (même parseur que le build du site). */
  errors: string[];
  /** Erreurs renvoyées par le serveur au dernier enregistrement. */
  saveErrors: string[];
  saving: boolean;
  save: () => Promise<void>;
  reset: () => void;
  publish: PublishState | null;
  /** Pipeline ou déploiement en cours : pas de nouvel enregistrement. */
  inProgress: boolean;
}

export const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor hors de EditorProvider");
  return value;
}

/** Une requête refusée (401) renvoie à l'écran de connexion. */
export function useOnUnauthorized() {
  const qc = useQueryClient();
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        qc.setQueryData(["session"], null);
        return true;
      }
      return false;
    },
    [qc],
  );
}

export function useActivity() {
  return useQuery({
    queryKey: ["activity"],
    queryFn: api.activity,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
}

/** Suivi de la publication par le serveur (commit → pipeline → déploiement), relu toutes les 5 s pendant qu'il avance. */
export function usePublish(): PublishState | null {
  const { data = null } = useQuery({
    queryKey: ["publish"],
    queryFn: api.publish,
    refetchInterval: (q) => {
      const step = q.state.data?.step;
      return step === "pipeline" || step === "deploy" ? 5000 : false;
    },
  });
  return data;
}
