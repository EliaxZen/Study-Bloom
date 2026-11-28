import type { SubjectColor } from "../types";

/** Alias legado — fonte única em `colors.ts` */
export {
  PASTEL_BG as SUBJECT_BG,
  PASTEL_BAR,
  PASTEL_HEX,
} from "./colors";

export const SUBJECT_TEXT: Record<SubjectColor, string> = {
  pink: "text-pastel-pink-ink",
  mint: "text-pastel-mint-ink",
  lavender: "text-accent-ink",
  yellow: "text-pastel-yellow-ink",
  blue: "text-pastel-blue-ink",
};
