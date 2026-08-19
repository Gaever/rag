import { getGraph, getNotebook, graphNeedsRebuild, rebuildKnowledgeGraph } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!await getNotebook(id)) return Response.json({ error: "Not found" }, { status: 404 });
  try { if (await graphNeedsRebuild(id)) await rebuildKnowledgeGraph(id); } catch (error) { console.error("Knowledge graph migration failed", error); }
  return Response.json(await getGraph(id));
}
