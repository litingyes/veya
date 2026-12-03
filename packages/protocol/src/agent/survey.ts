import { type ContextCapabilities } from "../capabilities.ts";
import { type OutlineNode } from "../outline.ts";
import { type Snapshot } from "../snapshot.ts";

export interface SurveyItem {
  ref: string;
  role: string;
  name?: string;
  selector: string;
  tag: string;
  href?: string;
  disabled?: boolean;
}

export interface SurveyHeading extends SurveyItem {
  level: number;
}

export interface SurveyDocument {
  sessionId: string;
  url: string;
  route: string;
  title?: string;
  viewport: Snapshot["viewport"];
  channel: Snapshot["channel"];
  capabilities: ContextCapabilities;
  landmarks: SurveyItem[];
  controls: SurveyItem[];
  links: SurveyItem[];
  headings: SurveyHeading[];
  forms: SurveyItem[];
  counts: {
    elements: number;
    landmarks: number;
    controls: number;
    links: number;
    headings: number;
    forms: number;
  };
  notes: string[];
}

export type SurveyOutline = OutlineNode;
