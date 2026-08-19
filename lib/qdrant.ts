const URL = process.env.QDRANT_URL || "http://qdrant:6333";
export const STATE = "rag_state";
export const CHUNKS = "rag_chunks";
export const GRAPH = "rag_graph";
let ready: Promise<void> | undefined;

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...init.headers }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Qdrant ${response.status}: ${await response.text()}`);
  const data = await response.json();
  return data.result;
}

async function collection(name: string, size: number, distance: "Cosine" | "Dot") {
  const response = await fetch(`${URL}/collections/${name}`, { signal: AbortSignal.timeout(10_000) });
  if (response.ok) return;
  if (response.status !== 404) throw new Error(`Qdrant ${response.status}: ${await response.text()}`);
  await call(`/collections/${name}`, { method: "PUT", body: JSON.stringify({ vectors: { size, distance } }) });
}

export function ensureQdrant() {
  ready ??= Promise.all([collection(STATE, 1, "Dot"), collection(CHUNKS, 512, "Cosine"), collection(GRAPH, 512, "Cosine")]).then(() => undefined);
  return ready;
}

export async function upsert(collection: string, points: Array<{ id: string; vector: number[]; payload: object }>) {
  await ensureQdrant();
  if (points.length) await call(`/collections/${collection}/points?wait=true`, { method: "PUT", body: JSON.stringify({ points }) });
}

export async function getPoint(collection: string, id: string) {
  await ensureQdrant();
  const response = await fetch(`${URL}/collections/${collection}/points/${id}`, { signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Qdrant ${response.status}: ${await response.text()}`);
  return (await response.json()).result as { id: string; payload: Record<string, unknown> };
}

export async function scroll(collection: string, filter?: object) {
  await ensureQdrant();
  const points: Array<{ id: string; payload: Record<string, any> }> = [];
  let offset: string | number | null = null;
  do {
    const result = await call(`/collections/${collection}/points/scroll`, { method: "POST", body: JSON.stringify({ filter, limit: 256, offset, with_payload: true, with_vector: false }) });
    points.push(...result.points);
    offset = result.next_page_offset ?? null;
  } while (offset !== null);
  return points;
}

export async function deletePoints(collection: string, selector: { points?: string[]; filter?: object }) {
  await ensureQdrant();
  await call(`/collections/${collection}/points/delete?wait=true`, { method: "POST", body: JSON.stringify(selector) });
}

export async function vectorSearch(vector: number[], notebookId: string, sourceIds: string[], limit = 30) {
  await ensureQdrant();
  const filter = {
    must: [{ key: "notebook_id", match: { value: notebookId } }],
    should: sourceIds.map((id) => ({ key: "source_id", match: { value: id } })),
    min_should: { conditions: sourceIds.map((id) => ({ key: "source_id", match: { value: id } })), min_count: 1 },
  };
  return call(`/collections/${CHUNKS}/points/search`, { method: "POST", body: JSON.stringify({ vector, filter, limit, with_payload: true, with_vector: false }) }) as Promise<Array<{ id: string; score: number; payload: Record<string, any> }>>;
}

export async function vectorSearchGraph(vector: number[], notebookId: string, limit = 6) {
  await ensureQdrant();
  return call(`/collections/${GRAPH}/points/search`, { method: "POST", body: JSON.stringify({ vector, filter: match(["notebook_id", notebookId]), limit, with_payload: true, with_vector: false }) }) as Promise<Array<{ id: string; score: number; payload: Record<string, any> }>>;
}

export const match = (...conditions: Array<[string, string]>) => ({ must: conditions.map(([key, value]) => ({ key, match: { value } })) });
