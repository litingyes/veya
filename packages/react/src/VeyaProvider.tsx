import { type ReactNode } from "react";
import { type VeyaRuntime } from "@veya/runtime";
import { veyaContext } from "./context.ts";

export function VeyaProvider(props: {
  runtime: VeyaRuntime;
  children: ReactNode;
}) {
  return (
    <veyaContext.Provider value={props.runtime}>
      {props.children}
    </veyaContext.Provider>
  );
}
