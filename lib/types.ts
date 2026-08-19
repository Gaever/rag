export type Source = { id: string; notebookId: string; name: string; count: number; createdAt: string };
export type Evidence = { id: string; sourceId: string; date: string; link: string; text: string; score: number };
export type Citation = { id: string; sourceId: string; date: string; link: string; text: string };
export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: string; citations?: Citation[]; conflicts?: string[] };
export type Notebook = { id: string; title: string; toneOfVoice: string; selectedSourceIds: string[]; messages: ChatMessage[]; createdAt: string; updatedAt: string };
export type SourceChunk = { id?: string; text: string; date?: string; link?: string; sourceId?: string; sourceName?: string };
export type KnowledgeGraph = {
  nodes: Array<{ id: string; label: string; type: "source" | "theme" | "claim" | "entity"; evidenceIds: string[] }>;
  edges: Array<{ source: string; target: string; label: string; evidenceIds: string[] }>;
};
