import { getGraph } from "./store";
import { CHUNKS, getPoint, match, scroll, vectorSearch, vectorSearchGraph } from "./qdrant";
import type { Evidence } from "./types";

const stopWords = new Set(["что", "это", "такое", "про", "чем", "чем", "как", "для", "или", "все", "всё", "ты", "знаешь"]);
const words = (text: string) => new Set((text.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((word) => !stopWords.has(word)));

export async function retrieve(notebookId: string, query: string, queryEmbedding: number[], selectedSourceIds: string[], limit = 14): Promise<Evidence[]> {
  const queryWords = words(query);
  const [points, lexicalPoints] = await Promise.all([vectorSearch(queryEmbedding, notebookId, selectedSourceIds), scroll(CHUNKS, match(["notebook_id", notebookId]))]);
  const allowed = new Set(selectedSourceIds);
  const candidates = new Map<string, { id: string; score: number; payload: Record<string, any> }>();
  for (const point of points) candidates.set(String(point.id), point);
  for (const point of lexicalPoints) if (allowed.has(String(point.payload.source_id))) {
    const entryWords = words(String(point.payload.text));
    const overlap = [...queryWords].filter((word) => entryWords.has(word)).length;
    if (overlap) candidates.set(String(point.id), { id: String(point.id), payload: point.payload, score: Math.max(candidates.get(String(point.id))?.score || 0, overlap / Math.max(queryWords.size, 1)) });
  }
  return [...candidates.values()].map((point) => {
    const entryWords = words(point.payload.text);
    const overlap = [...queryWords].filter((word) => entryWords.has(word)).length;
    const lexical = queryWords.size ? overlap / Math.sqrt(queryWords.size * Math.max(entryWords.size, 1)) : 0;
    return {
      id: String(point.id), sourceId: point.payload.source_id, date: point.payload.date || "", link: point.payload.link || "",
      text: point.payload.text, score: point.score + lexical * 0.25,
    };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function retrieveSummary(notebookId: string, selectedSourceIds: string[]) {
  const allowed = new Set(selectedSourceIds);
  const points = (await scroll(CHUNKS, match(["notebook_id", notebookId]))).filter((point) => allowed.has(point.payload.source_id));
  let chosen = points;
  if (points.reduce((sum, point) => sum + point.payload.text.length, 0) > 60_000) {
    const groups = [...Map.groupBy(points, (point) => point.payload.source_id).values()].map((group) => group.sort((a, b) => a.payload.position - b.payload.position));
    const allocations = groups.map(() => 0);
    for (let remaining = 32; remaining && groups.some((group, index) => allocations[index] < group.length); remaining--) {
      const available = groups.map((group, index) => allocations[index] < group.length ? index : -1).filter((index) => index >= 0);
      const index = available.reduce((best, item) => allocations[item] < allocations[best] ? item : best);
      allocations[index]++;
    }
    chosen = groups.flatMap((group, groupIndex) => Array.from({ length: allocations[groupIndex] }, (_, index) => group[Math.floor((index + 0.5) * group.length / allocations[groupIndex])]))
  }
  return {
    evidence: chosen.map((point) => ({ id: String(point.id), sourceId: point.payload.source_id, date: point.payload.date || "", link: point.payload.link || "", text: point.payload.text, score: 1 })),
    total: points.length,
  };
}

export async function expandWithGraph(notebookId: string, queryEmbedding: number[], evidence: Evidence[], selectedSourceIds: string[], limit = 10): Promise<Evidence[]> {
  const graph = await getGraph(notebookId);
  const seeds = new Set(evidence.map((item) => item.id));
  const semanticNodes = await vectorSearchGraph(queryEmbedding, notebookId);
  const activeNodes = new Set([...graph.nodes.filter((node) => node.evidenceIds?.some((id) => seeds.has(id))).map((node) => node.id), ...semanticNodes.map((point) => String(point.payload.graph_id))]);
  const activeEdges = graph.edges.filter((edge) => edge.evidenceIds?.some((id) => seeds.has(id)) || activeNodes.has(edge.source) || activeNodes.has(edge.target));
  const ids = new Set<string>();
  for (const node of graph.nodes) if (activeNodes.has(node.id) || activeEdges.some((edge) => edge.source === node.id || edge.target === node.id)) node.evidenceIds?.forEach((id) => ids.add(id));
  activeEdges.forEach((edge) => edge.evidenceIds?.forEach((id) => ids.add(id)));
  for (const id of seeds) ids.delete(id);
  const points = await Promise.all([...ids].slice(0, limit).map((id) => getPoint(CHUNKS, id)));
  const allowed = new Set(selectedSourceIds);
  return [...evidence, ...points.flatMap((point) => point && allowed.has(String(point.payload.source_id)) ? [{ id: String(point.id), sourceId: String(point.payload.source_id), date: String(point.payload.date || ""), link: String(point.payload.link || ""), text: String(point.payload.text), score: 0 }] : [])];
}
