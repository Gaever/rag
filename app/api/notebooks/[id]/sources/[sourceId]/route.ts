import { deleteSource } from "@/lib/store";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string; sourceId: string }> }) {
  const { id, sourceId } = await params;
  try {
    await deleteSource(id, sourceId);
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
}
