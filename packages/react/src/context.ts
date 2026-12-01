import { createContext, useContext } from "react";
import { type VeyaRuntime } from "@veya/runtime";

export const veyaContext = createContext<VeyaRuntime | null>(null);

export function useVeya() {
  const runtime = useContext(veyaContext);

  if (!runtime) {
    throw new Error("VeyaProvider is missing above this component");
  }

  return runtime;
}
