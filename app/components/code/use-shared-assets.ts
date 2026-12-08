"use client";

import { useMemo } from "react";
import { functionsFor } from "../functions/scope";
import { useSiteSelector } from "../site/site-selector";
import type { SharedAssets } from "./build-srcdoc";

/** Lo del proyecto que el código de un bloque también usa; se conserva igual mientras nada cambie. */
export function useSharedAssets(blockId: string): SharedAssets {
  const variables = useSiteSelector((s) => s.variables);
  const globalCss = useSiteSelector((s) => s.globalCss);
  const functions = useSiteSelector((s) => s.functions);
  return useMemo(
    () => ({ variables, globalCss, functions: functionsFor(functions, { blockId }) }),
    [variables, globalCss, functions, blockId],
  );
}
