import type { AgentKey } from "@workspace/db";
import type { AgentModule } from "../types";
import { contentAgent } from "./content";
import { seoAgent } from "./seo";

export const AGENT_MODULES: Partial<Record<AgentKey, AgentModule>> = {
  content_agent: contentAgent,
  seo_agent: seoAgent,
};
