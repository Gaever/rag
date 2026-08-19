import crypto from "node:crypto";
import { answerQuestion } from "@/lib/answer";
import { addMessages, getNotebook } from "@/lib/store";
export const maxDuration = 60;
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const notebook = await getNotebook(id);
  if (!notebook) return Response.json({ error: "Not found" }, { status: 404 });
  const { question } = await request.json();
  const content = String(question || "").trim().slice(0, 4000);
  if (!content) return Response.json({ error: "Question is required" }, { status: 400 });
  const user = { id: crypto.randomUUID(), role: "user" as const, content, createdAt: new Date().toISOString() };
  try {
    const assistant = await answerQuestion(id, content, notebook.messages, notebook.selectedSourceIds, notebook.toneOfVoice);
    await addMessages(id, [user, assistant]);
    return Response.json({ user, assistant });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Не удалось сформировать ответ за отведённое время." }, { status: 503 });
  }
}
