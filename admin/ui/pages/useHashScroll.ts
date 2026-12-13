import { useEffect } from "react";
import { useLocation } from "react-router";

/** Fait défiler jusqu'à l'élément de l'ancre (`/liens#lien-3`) à l'arrivée sur la page. */
export function useHashScroll() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);
}
