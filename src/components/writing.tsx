import type { ComponentProps } from "react";

// The page's own title is its one `h1`, so a body's headings sit a level
// lower: its `#` is an `h2`, and so on to `h6`, where they stop.
type Props = ComponentProps<"h2">;

/** The headings a body's Markdown makes, for the compiled body's `components`. */
export const headings = {
  h1: (props: Props) => <h2 {...props} />,
  h2: (props: Props) => <h3 {...props} />,
  h3: (props: Props) => <h4 {...props} />,
  h4: (props: Props) => <h5 {...props} />,
  h5: (props: Props) => <h6 {...props} />,
  h6: (props: Props) => <h6 {...props} />,
};
