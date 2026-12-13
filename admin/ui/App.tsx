import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, Route, Routes } from "react-router";
import { Empty, Notice } from "vibe-design";
import { api, ApiError, type Info } from "./api.ts";
import { Layout } from "./Layout.tsx";
import { Login } from "./Login.tsx";
import { SaveBar } from "./SaveBar.tsx";
import { ControlPage } from "./pages/Control.tsx";
import { LinksPage } from "./pages/Links.tsx";
import { ProfilePage } from "./pages/Profile.tsx";
import { SocialsPage } from "./pages/Socials.tsx";
import { useOnUnauthorized } from "./hooks.ts";
import { EditorProvider } from "./store.tsx";

/** Session GitHub : `null` = pas connecté (401). */
async function session() {
  try {
    return await api.session();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function App() {
  const info = useQuery({ queryKey: ["info"], queryFn: api.info });
  const me = useQuery({ queryKey: ["session"], queryFn: session });

  if (info.error || me.error) {
    const error = (info.error ?? me.error) as Error;
    return (
      <Centered>
        <Notice
          tone="warn"
          action={
            <button
              type="button"
              className="btn"
              onClick={() => location.reload()}
            >
              Réessayer
            </button>
          }
        >
          Le serveur de l’admin ne répond pas : {error.message}
        </Notice>
      </Centered>
    );
  }
  if (!info.data || me.data === undefined) {
    return (
      <Centered>
        <p className="label">Chargement…</p>
      </Centered>
    );
  }
  if (me.data === null) return <Login info={info.data} />;
  return <Admin info={info.data} login={me.data.login} />;
}

function Admin({ info, login }: { info: Info; login: string }) {
  const unauthorized = useOnUnauthorized();
  const file = useQuery({
    queryKey: ["links"],
    queryFn: api.load,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (file.error) unauthorized(file.error);
  }, [file.error, unauthorized]);

  if (!file.data) {
    return (
      <Layout info={info} login={login}>
        {file.error ? (
          <Notice
            tone="warn"
            action={
              <button
                type="button"
                className="btn"
                onClick={() => void file.refetch()}
              >
                Réessayer
              </button>
            }
          >
            Impossible de charger links.json : {file.error.message}
          </Notice>
        ) : (
          <Empty>Lecture de links.json sur GitHub…</Empty>
        )}
      </Layout>
    );
  }
  return (
    <EditorProvider info={info} login={login} file={file.data}>
      <Layout info={info} login={login}>
        <Routes>
          <Route path="/" element={<ControlPage />} />
          <Route path="/liens" element={<LinksPage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="/reseaux" element={<SocialsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <SaveBar />
      </Layout>
    </EditorProvider>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">{children}</main>
  );
}
