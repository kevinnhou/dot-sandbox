import type { ReactNode } from "react";
import type { StageLink, StageVersion } from "@/lib/site/stage";

/** A dot around this one, as the stage draws it. */
export interface Around extends Omit<StageLink, "text"> {
  /** Its latest cover, as an address. */
  cover: string;
}

export interface StageProps {
  above: ReactNode;
  /** Born, as the dot's own frontmatter says. */
  born: string;
  /** The dot's writing, as the build renders it. */
  children: ReactNode;
  /** One cover for each version, as an address. */
  covers: string[];
  /** For each version, what else its moment did, drawn by the server. */
  extras: ReactNode[];
  id: string;
  links: Around[];
  title: string;
  /** Under the title: where a note comes from. */
  under: ReactNode;
  versions: StageVersion[];
}
