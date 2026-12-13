// Libellés et pictogrammes des réseaux dans l'admin. Libellés repris du site
// (src/presentation/components/platformLabels.ts, que l'image de l'admin
// n'embarque pas) ; lucide-react n'a plus d'icônes de marques : pictogrammes
// génériques.
import {
  AtSign,
  Briefcase,
  Camera,
  Code,
  Globe,
  Mail,
  MessagesSquare,
  Music2,
  Play,
  Tv,
  type LucideIcon,
} from "lucide-react";
import type { SocialPlatform } from "../../src/domain/link/entities/Linktree.ts";

export const PLATFORM_LABEL: Record<string, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  discord: "Discord",
  x: "X",
  twitch: "Twitch",
  github: "GitHub",
  linkedin: "LinkedIn",
  email: "E-mail",
  website: "Site web",
} satisfies Record<SocialPlatform, string>;

export const PLATFORM_ICON: Record<string, LucideIcon> = {
  youtube: Play,
  instagram: Camera,
  tiktok: Music2,
  discord: MessagesSquare,
  x: AtSign,
  twitch: Tv,
  github: Code,
  linkedin: Briefcase,
  email: Mail,
  website: Globe,
} satisfies Record<SocialPlatform, LucideIcon>;
