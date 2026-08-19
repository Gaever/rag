import { createNotebook, listNotebooks } from "@/lib/store";
export async function GET() { return Response.json(await listNotebooks()); }
export async function POST(request: Request) {
  const { title } = await request.json();
  const clean = String(title || "Новый блокнот").trim().slice(0, 100);
  return Response.json(await createNotebook(clean || "Новый блокнот"), { status: 201 });
}
