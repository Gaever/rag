import fs from "node:fs";

const base = process.env.RAG_URL || "http://127.0.0.1:64310/rag";
const authorization = `Basic ${Buffer.from(`${process.env.RAG_USER || "ragadmin"}:${process.env.RAG_PASSWORD || "RagBali!2026#Safe"}`).toString("base64")}`;

async function request(path, init = {}) {
  const started = performance.now();
  const response = await fetch(`${base}${path}`, { ...init, headers: { Authorization: authorization, ...init.headers } });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || response.statusText);
  return { data, seconds: (performance.now() - started) / 1000 };
}

const notebooks = (await request("/api/notebooks")).data;
const id = notebooks.find((item) => item.title.includes("Бали"))?.id || notebooks[0].id;
const detail = (await request(`/api/notebooks/${id}`)).data;
const selected = detail.notebook.selectedSourceIds;
const results = [];

let run = await request(`/api/notebooks/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "Сколько стоит бургер в Naked Bun?" }) });
results.push({ name: "cited fact", pass: /125k/i.test(run.data.assistant.content) && run.data.assistant.citations?.length > 0, seconds: run.seconds });

run = await request(`/api/notebooks/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "Какой пароль Wi-Fi в Naked Bun?" }) });
results.push({ name: "missing fact refusal", pass: /недостаточно данных/i.test(run.data.assistant.content), seconds: run.seconds });

run = await request(`/api/notebooks/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "О чем был разговор в чате?" }) });
results.push({ name: "conversation context", pass: /Naked Bun|бургер/i.test(run.data.assistant.content), seconds: run.seconds });

await request(`/api/notebooks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selectedSourceIds: [] }) });
run = await request(`/api/notebooks/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "Сколько стоит бургер в Naked Bun?" }) });
results.push({ name: "source selection", pass: /не выбрано/i.test(run.data.assistant.content), seconds: run.seconds });
await request(`/api/notebooks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selectedSourceIds: selected }) });

const form = new FormData();
form.append("file", new Blob([fs.readFileSync("tests/fixtures/notes.txt")], { type: "text/plain" }), "notes.txt");
const source = (await request(`/api/notebooks/${id}/sources`, { method: "POST", body: form })).data;
await request(`/api/notebooks/${id}/sources/${source.id}`, { method: "DELETE" });
const afterDelete = (await request(`/api/notebooks/${id}`)).data;
results.push({ name: "source CRUD", pass: !afterDelete.sources.some((item) => item.id === source.id), seconds: 0 });

const score = results.filter((item) => item.pass).length;
console.log(JSON.stringify({ score, maxScore: results.length, passRate: score / results.length * 100, maxSeconds: Math.max(...results.map((item) => item.seconds)), results }, null, 2));
process.exitCode = score === results.length ? 0 : 1;
