import { getNotebook, setSources, setToneOfVoice } from "@/lib/store";
import { listSources } from "@/lib/store";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const notebook = await getNotebook(id);
  return notebook ? Response.json({ notebook, sources: await listSources(id) }) : Response.json({ error: "Not found" }, { status: 404 });
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { selectedSourceIds, toneOfVoice } = await request.json();
  if (typeof toneOfVoice === "string") return Response.json(await setToneOfVoice((await params).id, toneOfVoice));
  const selected = Array.isArray(selectedSourceIds) ? selectedSourceIds.map(String) : [];
  return Response.json(await setSources((await params).id, selected));
}
