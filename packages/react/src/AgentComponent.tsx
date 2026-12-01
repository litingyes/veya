import { useLayoutEffect, useRef, type ReactNode } from "react";
import { type ComponentRole } from "@veya/protocol";
import { useVeya } from "./context.ts";

export interface AgentComponentProps {
  id: string;
  purpose: string;
  name?: string;
  productRole?: ComponentRole;
  children: ReactNode;
}

export function AgentComponent(props: AgentComponentProps) {
  const runtime = useVeya();
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;

    if (!element) {
      return undefined;
    }

    runtime.registerNode(
      {
        id: props.id,
        type: props.name ?? props.id,
        purpose: props.purpose,
        ...(props.productRole ? { role: props.productRole } : {}),
      },
      element,
    );

    return () => runtime.unregisterNode(props.id);
  }, [runtime, props.id, props.name, props.purpose, props.productRole]);

  return (
    <div
      ref={ref}
      data-veya-id={props.id}
      data-veya-purpose={props.purpose}
      data-veya-role={props.productRole}
    >
      {props.children}
    </div>
  );
}
