// The components a dot may use in its body (ARCHITECTURE.md §2.6), by the
// name it writes them with. None yet: each is added when a dot needs one, and
// committed before the first dot that uses it. C3 rejects any other name, and
// the dot page passes this record to the compiled body.
import type { ComponentType } from "react";

export const components: Readonly<Record<string, ComponentType>> = {};
