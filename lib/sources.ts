import crypto from "node:crypto";
import { embedMany } from "./openai";
import { CHUNKS, deletePoints, match, upsert } from "./qdrant";
import { rebuildKnowledgeGraph, saveSource } from "./store";
import type { SourceChunk } from "./types";

export async function ingestSource(notebookId: string, name: string, chunks: SourceChunk[]) {
  if (!chunks.length) throw new Error("Source contains no text");
  const id = crypto.randomUUID();
  try {
    for (let start = 0; start < chunks.length; start += 64) {
      const batch = chunks.slice(start, start + 64);
      const vectors = await embedMany(batch.map((chunk) => chunk.text));
      await upsert(CHUNKS, batch.map((chunk, index) => ({ id: crypto.randomUUID(), vector: vectors[index], payload: { notebook_id: notebookId, source_id: id, text: chunk.text, date: chunk.date || "", link: chunk.link || "", position: start + index } })));
    }
  } catch (error) {
    await deletePoints(CHUNKS, { filter: match(["notebook_id", notebookId], ["source_id", id]) });
    throw error;
  }
  const source = { id, notebookId, name, count: chunks.length, createdAt: new Date().toISOString() };
  await saveSource(source);
  try { await rebuildKnowledgeGraph(notebookId); } catch (error) { console.error("Knowledge graph rebuild failed", error); }
  return source;
}
