"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import KnowledgeGraphView from "./KnowledgeGraph";
import type { ChatMessage, KnowledgeGraph, Notebook, Source } from "@/lib/types";

const BASE = "/rag";

export default function NotebookView({ id }: { id: string }) {
  const [notebook, setNotebook] = useState<Notebook>();
  const [sources, setSources] = useState<Source[]>([]);
  const [graph, setGraph] = useState<KnowledgeGraph>({ nodes: [], edges: [] });
  const [question, setQuestion] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toneOfVoice, setToneOfVoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  async function load() {
    const data = await fetch(`${BASE}/api/notebooks/${id}`).then((response) => response.json());
    setNotebook(data.notebook); setSources(data.sources);
    setGraph(await fetch(`${BASE}/api/notebooks/${id}/graph`).then((response) => response.json()));
  }
  useEffect(() => { load(); }, [id]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [notebook?.messages, busy]);

  async function toggle(sourceId: string) {
    if (!notebook) return;
    const selectedSourceIds = notebook.selectedSourceIds.includes(sourceId) ? notebook.selectedSourceIds.filter((item) => item !== sourceId) : [...notebook.selectedSourceIds, sourceId];
    setNotebook({ ...notebook, selectedSourceIds });
    await fetch(`${BASE}/api/notebooks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selectedSourceIds }) });
  }

  async function saveToneOfVoice() {
    if (!notebook) return;
    const tone = toneOfVoice.trim();
    setNotebook({ ...notebook, toneOfVoice: tone });
    await fetch(`${BASE}/api/notebooks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toneOfVoice: tone }) });
    setSettingsOpen(false);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of files) {
        const form = new FormData(); form.append("file", file);
        const response = await fetch(`${BASE}/api/notebooks/${id}/sources`, { method: "POST", body: form });
        const data = response.status === 204 ? null : await response.json();
        if (!response.ok) throw new Error(data.error);
      }
      await load();
    } catch (error) { alert(error instanceof Error ? error.message : "Ошибка загрузки"); }
    finally { setUploading(false); }
  }

  async function remove(sourceId: string) {
    if (!confirm("Удалить источник и его векторы?")) return;
    const response = await fetch(`${BASE}/api/notebooks/${id}/sources/${sourceId}`, { method: "DELETE" });
    if (response.ok) await load();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || !notebook || busy) return;
    setQuestion(""); setBusy(true);
    const pending: ChatMessage = { id: "pending", role: "user", content: text, createdAt: new Date().toISOString() };
    setNotebook({ ...notebook, messages: [...notebook.messages, pending] });
    try {
      const response = await fetch(`${BASE}/api/notebooks/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setNotebook((current) => current && ({ ...current, messages: [...current.messages.filter((item) => item.id !== "pending"), data.user, data.assistant] }));
    } catch (error) {
      const failure: ChatMessage = { id: globalThis.crypto.randomUUID(), role: "assistant", content: error instanceof Error ? error.message : "Ошибка", createdAt: new Date().toISOString() };
      setNotebook((current) => current && ({ ...current, messages: [...current.messages.filter((item) => item.id !== "pending"), pending, failure] }));
    } finally { setBusy(false); }
  }

  if (!notebook) return <main className="center">Загрузка…</main>;
  return <main className="notebook">
    <aside className="sources">
      <Link href="/" className="back">← Все блокноты</Link><h2>Источники</h2><p className="muted">Выберите данные для этого чата</p>
      <label className="uploadSource">{uploading ? "Индексирую…" : "＋ Добавить TXT, JSON или JSONL"}<input type="file" accept=".txt,.json,.jsonl,text/plain,application/json,application/x-ndjson" multiple disabled={uploading} onChange={(event) => upload(event.target.files)} /></label>
      <div className="sourceList">{sources.map((source) => <div className="source" key={source.id}>
        <input type="checkbox" checked={notebook.selectedSourceIds.includes(source.id)} onChange={() => toggle(source.id)} />
        <span className="fileIcon">TXT</span><span className="sourceName" onClick={() => toggle(source.id)}><b>{source.name}</b><small>{source.count} фрагментов</small></span>
        <button className="deleteSource" aria-label={`Удалить ${source.name}`} onClick={() => remove(source.id)}>×</button>
      </div>)}</div>
      <div className="sourceNote">Ответы строятся только по отмеченным источникам.</div>
    </aside>
    <section className="chat">
      <header className="chatHeader"><div><p className="eyebrow">БЛОКНОТ</p><h1>{notebook.title}</h1></div><div className="settings"><button className="settingsButton" aria-label="Настройки блокнота" aria-expanded={settingsOpen} onClick={() => { setToneOfVoice(notebook.toneOfVoice); setSettingsOpen((open) => !open); }}>⚙</button>{settingsOpen && <div className="settingsPanel"><label htmlFor="tone">Tone of voice</label><textarea id="tone" value={toneOfVoice} onChange={(event) => setToneOfVoice(event.target.value)} maxLength={2000} placeholder="Например: дружелюбно, кратко, без канцелярита." /><button onClick={saveToneOfVoice}>Сохранить</button></div>}</div></header>
      <div className="messages">
        {!notebook.messages.length && <div className="empty"><div className="spark">✦</div><h2>Задайте вопрос источникам</h2><p>Я отвечу только при наличии подтверждений и покажу противоречия.</p></div>}
        {notebook.messages.map((message) => <article className={`message ${message.role}`} key={message.id}>
          <div className="role">{message.role === "user" ? "Вы" : "RAG"}</div><div className="bubble">{message.content}</div>
          {!!message.conflicts?.length && <div className="conflicts"><b>Противоречия в источниках</b>{message.conflicts.map((item) => <p key={item}>{item}</p>)}</div>}
          {!!message.citations?.length && <div className="citations">{message.citations.map((citation) => <a href={citation.link} target="_blank" rel="noreferrer" key={citation.id}><b>{citation.id} · {citation.date.slice(0, 10)}</b><span>{citation.text}</span></a>)}</div>}
        </article>)}
        {busy && <article className="message assistant"><div className="role">RAG</div><div className="bubble typing">Проверяю источники…</div></article>}
        <div ref={bottom} />
      </div>
      <form className="composer" onSubmit={submit}><textarea aria-label="Вопрос" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Спросите по выбранным источникам…" maxLength={4000} /><button disabled={busy || !question.trim()} aria-label="Отправить">↑</button></form>
    </section>
    <aside className="knowledgeGraph"><h2>Граф знаний</h2><p className="muted">Связи из загруженных источников</p><KnowledgeGraphView graph={graph} /></aside>
  </main>;
}
