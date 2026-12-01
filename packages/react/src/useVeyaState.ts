import { useEffect } from "react";
import { useVeya } from "./context.ts";

export function useVeyaState(id: string, value: unknown) {
  const runtime = useVeya();

  useEffect(() => {
    runtime.setState(id, value);
  });
}
