import { getNotebook } from "@/lib/store";
import { ingestSource } from "@/lib/sources";
import { parseSource } from "@/lib/text";

export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!await getNotebook(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "File is required" }, { status: 400 });
  if (!/\.(txt|jsonl?)$/i.test(file.name)) return Response.json({ error: "Поддерживаются только TXT, JSON и JSONL." }, { status: 400 });
  if (file.size > 50_000_000) return Response.json({ error: "Максимальный размер файла — 50 MB." }, { status: 400 });
  try {
    return Response.json(await ingestSource(id, file.name.slice(0, 180), parseSource(file.name, await file.text())), { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed" }, { status: 400 });
  }
}
