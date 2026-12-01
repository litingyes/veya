import { z } from "zod";
import { jsonObjectSchema } from "./json.ts";
import { boundsSchema, sourceRefSchema } from "./source.ts";

export const componentRoleSchema = z.enum([
  "primary-action",
  "navigation",
  "content",
  "status",
  "form",
]);

export type ComponentRole = z.infer<typeof componentRoleSchema>;

export const dataStatusSchema = z.enum(["idle", "loading", "ready", "error"]);

export type DataStatus = z.infer<typeof dataStatusSchema>;

export interface ComponentNode {
  id: string;
  type: string;
  name?: string;
  purpose?: string;
  role?: ComponentRole;
  status: "mounted" | "unmounted";
  visible: boolean;
  disabled?: boolean;
  loading?: boolean;
  dataStatus?: DataStatus;
  bounds?: z.infer<typeof boundsSchema>;
  source: z.infer<typeof sourceRefSchema> | null;
  props?: z.infer<typeof jsonObjectSchema>;
  children?: ComponentNode[];
}

export const componentNodeSchema: z.ZodType<ComponentNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    type: z.string().min(1),
    name: z.string().min(1).optional(),
    purpose: z.string().min(1).optional(),
    role: componentRoleSchema.optional(),
    status: z.enum(["mounted", "unmounted"]),
    visible: z.boolean(),
    disabled: z.boolean().optional(),
    loading: z.boolean().optional(),
    dataStatus: dataStatusSchema.optional(),
    bounds: boundsSchema.optional(),
    source: sourceRefSchema.nullable(),
    props: jsonObjectSchema.optional(),
    children: z.array(componentNodeSchema).optional(),
  }),
);
