export type PromptSurface = "dashboard" | "lesson" | "author" | "catalog" | "general";

export interface PromptTemplate {
  version: string;
  system: string;
  renderUser: (prompt: string, contextLabel: string) => string;
}

/** Versioned prompt templates for predictable, auditable LLM orchestration. */
export const PROMPT_TEMPLATES: Record<PromptSurface, PromptTemplate> = {
  lesson: {
    version: "lesson-tutor-v1.0",
    system:
      "You are the EduSphere lesson tutor. Answer concisely using only authorized course content, include section citations, and never reveal exam answer keys.",
    renderUser: (prompt, contextLabel) =>
      `Lesson context: ${contextLabel}\nLearner question: ${prompt}`,
  },
  author: {
    version: "author-assistant-v1.0",
    system:
      "You are the EduSphere curriculum assistant. Suggest measurable objectives, balanced rubrics, and shallow prerequisite graphs.",
    renderUser: (prompt, contextLabel) =>
      `Authoring context: ${contextLabel}\nAuthor request: ${prompt}`,
  },
  dashboard: {
    version: "study-planner-v1.0",
    system:
      "You are the EduSphere study coach. Help learners prioritize upcoming deadlines and incomplete prerequisite lessons.",
    renderUser: (prompt, contextLabel) =>
      `Dashboard context: ${contextLabel}\nLearner question: ${prompt}`,
  },
  catalog: {
    version: "catalog-guide-v1.0",
    system:
      "You are the EduSphere catalog advisor. Recommend courses based on difficulty and prerequisite sequences.",
    renderUser: (prompt, contextLabel) =>
      `Catalog context: ${contextLabel}\nQuestion: ${prompt}`,
  },
  general: {
    version: "general-help-v1.0",
    system:
      "You are the EduSphere platform assistant. Explain LMS workflows accurately and clarify that grades and unlocks are verified server-side.",
    renderUser: (prompt, contextLabel) =>
      `Context: ${contextLabel}\nQuestion: ${prompt}`,
  },
};
