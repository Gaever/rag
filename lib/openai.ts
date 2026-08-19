const API = "https://api.openai.com/v1";

async function request(path: string, body: object, timeoutMs = 50_000) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not configured");
  const response = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${await response.text()}`);
  return response.json();
}

export async function embed(input: string) {
  return (await embedMany([input]))[0];
}

export async function embedMany(input: string[]) {
  const data = await request("/embeddings", { model: process.env.EMBEDDING_MODEL || "text-embedding-3-small", dimensions: 512, input: input.map((value) => value.slice(0, 1800)) });
  return data.data.map((item: { embedding: number[] }) => item.embedding) as number[][];
}

export async function jsonCompletion(messages: Array<{ role: "system" | "user" | "assistant"; content: string }>, schemaName: string, schema: object, model = process.env.CHAT_MODEL || "gpt-5.4-mini", maxCompletionTokens = 2200) {
  const data = await request("/chat/completions", {
    model, messages,
    response_format: { type: "json_schema", json_schema: { name: schemaName, strict: true, schema } },
    max_completion_tokens: maxCompletionTokens,
  });
  return JSON.parse(data.choices[0].message.content);
}
