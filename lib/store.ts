import crypto from "node:crypto";
import { buildKnowledgeGraph } from "./graph";
import { embedMany } from "./openai";
import { CHUNKS, deletePoints, getPoint, GRAPH, match, scroll, STATE, upsert } from "./qdrant";
import type { ChatMessage, KnowledgeGraph, Notebook, Source, SourceChunk } from "./types";

const vector = [0];
const payload = (point: { id: string; payload: Record<string, any> }): any => ({ id: String(point.id), ...point.payload });
const saveNotebook = (notebook: Notebook) => upsert(STATE, [{ id: notebook.id, vector, payload: { kind: "notebook", title: notebook.title, toneOfVoice: notebook.toneOfVoice, selectedSourceIds: notebook.selectedSourceIds, createdAt: notebook.createdAt, updatedAt: notebook.updatedAt } }]);

async function defaultNotebook() {
  const existing = await scroll(STATE, match(["kind", "notebook"]));
  if (existing.length) return;
  await createNotebook("Бали — вкусная еда");
}

export async function listNotebooks() {
  await defaultNotebook();
  const [notebooks, messages] = await Promise.all([scroll(STATE, match(["kind", "notebook"])), scroll(STATE, match(["kind", "message"]))]);
  const counts = new Map<string, number>();
  messages.forEach((item) => counts.set(item.payload.notebook_id, (counts.get(item.payload.notebook_id) || 0) + 1));
  return notebooks.map(payload).map(({ kind: _, ...item }) => ({ ...item, messageCount: counts.get(item.id) || 0 })).sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getNotebook(id: string): Promise<Notebook | undefined> {
  const point = await getPoint(STATE, id);
  if (!point || point.payload.kind !== "notebook") return;
  const messages = (await scroll(STATE, match(["kind", "message"], ["notebook_id", id]))).map(payload).map(({ kind: _, notebook_id: __, ...message }) => message).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) as ChatMessage[];
  return { id, title: String(point.payload.title), toneOfVoice: String(point.payload.toneOfVoice || ""), selectedSourceIds: point.payload.selectedSourceIds as string[] || [], createdAt: String(point.payload.createdAt), updatedAt: String(point.payload.updatedAt), messages };
}

export async function createNotebook(title: string): Promise<Notebook> {
  const id = crypto.randomUUID(), now = new Date().toISOString();
  const notebook: Notebook = { id, title, toneOfVoice: "", selectedSourceIds: [], messages: [], createdAt: now, updatedAt: now };
  await saveNotebook(notebook);
  return notebook;
}

export async function setSources(id: string, sourceIds: string[]) {
  const notebook = await getNotebook(id);
  if (!notebook) throw new Error("Notebook not found");
  const allowed = new Set((await listSources(id)).map((source) => source.id));
  notebook.selectedSourceIds = sourceIds.filter((sourceId) => allowed.has(sourceId));
  notebook.updatedAt = new Date().toISOString();
  await saveNotebook(notebook);
  return notebook;
}

export async function setToneOfVoice(id: string, toneOfVoice: string) {
  const notebook = await getNotebook(id);
  if (!notebook) throw new Error("Notebook not found");
  notebook.toneOfVoice = toneOfVoice.slice(0, 2000);
  notebook.updatedAt = new Date().toISOString();
  await saveNotebook(notebook);
  return notebook;
}

export async function addMessages(id: string, messages: ChatMessage[]) {
  const notebook = await getNotebook(id);
  if (!notebook) throw new Error("Notebook not found");
  await upsert(STATE, messages.map((message) => ({ id: message.id, vector, payload: { kind: "message", notebook_id: id, ...message } })));
  notebook.updatedAt = new Date().toISOString();
  await saveNotebook(notebook);
}

export async function listSources(notebookId: string): Promise<Source[]> {
  return (await scroll(STATE, match(["kind", "source"], ["notebook_id", notebookId]))).map(payload).map((item) => ({ id: item.id, notebookId, name: item.name, count: item.count, createdAt: item.createdAt })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveSource(source: Source) {
  await upsert(STATE, [{ id: source.id, vector, payload: { kind: "source", notebook_id: source.notebookId, name: source.name, count: source.count, createdAt: source.createdAt } }]);
  const notebook = await getNotebook(source.notebookId);
  if (notebook) await setSources(notebook.id, [...notebook.selectedSourceIds, source.id]);
}

async function saveGraph(notebookId: string, graph: KnowledgeGraph) {
  await upsert(STATE, [{ id: crypto.randomUUID(), vector, payload: { kind: "graph", version: 5, notebook_id: notebookId, ...graph } }]);
}

export async function rebuildKnowledgeGraph(notebookId: string) {
  const names = new Map((await listSources(notebookId)).map((source) => [source.id, source.name]));
  const chunks: SourceChunk[] = (await scroll(CHUNKS, match(["notebook_id", notebookId]))).map((point) => ({ id: String(point.id), text: point.payload.text, date: point.payload.date, link: point.payload.link, sourceId: point.payload.source_id, sourceName: names.get(point.payload.source_id) }));
  const graph = chunks.length ? await buildKnowledgeGraph(chunks) : { nodes: [], edges: [] };
  const searchable = graph.nodes.filter((node) => node.type !== "source");
  const vectors = searchable.length ? await embedMany(searchable.map((node) => node.label)) : [];
  await Promise.all([deletePoints(STATE, { filter: match(["kind", "graph"], ["notebook_id", notebookId]) }), deletePoints(GRAPH, { filter: match(["notebook_id", notebookId]) })]);
  await saveGraph(notebookId, graph);
  await upsert(GRAPH, searchable.map((node, index) => ({ id: crypto.randomUUID(), vector: vectors[index], payload: { notebook_id: notebookId, graph_id: node.id } })));
  return graph;
}

export async function graphNeedsRebuild(notebookId: string) {
  const graphs = await scroll(STATE, match(["kind", "graph"], ["notebook_id", notebookId]));
  return !graphs.length ? (await scroll(CHUNKS, match(["notebook_id", notebookId]))).length > 0 : graphs.some((graph) => graph.payload.version !== 5);
}

export async function getGraph(notebookId: string): Promise<KnowledgeGraph> {
  const graphs = await scroll(STATE, match(["kind", "graph"], ["notebook_id", notebookId]));
  const nodes = new Map<string, KnowledgeGraph["nodes"][number]>();
  const edges = new Map<string, KnowledgeGraph["edges"][number]>();
  for (const graph of graphs) {
    for (const node of graph.payload.nodes as Array<Partial<KnowledgeGraph["nodes"][number]>> || []) if (node.id && node.label) nodes.set(node.id, { id: node.id, label: node.label, type: node.type || "entity", evidenceIds: node.evidenceIds || [] });
    for (const edge of graph.payload.edges as Array<Partial<KnowledgeGraph["edges"][number]>> || []) if (edge.source && edge.target && edge.label) edges.set(`${edge.source}:${edge.target}:${edge.label}`, { source: edge.source, target: edge.target, label: edge.label, evidenceIds: edge.evidenceIds || [] });
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()].filter((edge) => nodes.has(edge.source) && nodes.has(edge.target)) };
}

export async function deleteSource(notebookId: string, sourceId: string) {
  const source = await getPoint(STATE, sourceId);
  if (!source || source.payload.notebook_id !== notebookId) throw new Error("Source not found");
  await Promise.all([
    deletePoints(STATE, { points: [sourceId] }),
    deletePoints(STATE, { filter: match(["kind", "graph"], ["notebook_id", notebookId]) }),
    deletePoints(GRAPH, { filter: match(["notebook_id", notebookId]) }),
    deletePoints("rag_chunks", { filter: match(["notebook_id", notebookId], ["source_id", sourceId]) }),
  ]);
  const notebook = await getNotebook(notebookId);
  if (notebook) await setSources(notebookId, notebook.selectedSourceIds.filter((id) => id !== sourceId));
  try { await rebuildKnowledgeGraph(notebookId); } catch (error) { console.error("Knowledge graph rebuild failed", error); }
}
