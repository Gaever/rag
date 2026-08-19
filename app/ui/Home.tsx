"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Item = { id: string; title: string; messageCount: number; updatedAt: string };
const BASE = "/rag";

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { fetch(`${BASE}/api/notebooks`).then((response) => response.json()).then(setItems).finally(() => setLoading(false)); }, []);
  async function create() {
    const response = await fetch(`${BASE}/api/notebooks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Новый блокнот" }) });
    const item = await response.json();
    location.href = `${BASE}/notebooks/${item.id}`;
  }
  return <main className="home">
    <header className="topbar"><div className="brand"><span className="logo">G</span> Grounded RAG</div><button onClick={create}>＋ Новый блокнот</button></header>
    <section className="hero"><p className="eyebrow">БИБЛИОТЕКА ЗНАНИЙ</p><h1>Ваши блокноты</h1><p>Каждый чат отвечает только по выбранным источникам и показывает доказательства.</p></section>
    <section className="grid">
      {loading ? <p className="muted">Загрузка…</p> : items.map((item) => <Link className="card" href={`/notebooks/${item.id}`} key={item.id}>
        <div className="cardIcon">☰</div><h2>{item.title}</h2><p>{item.messageCount} сообщений</p><small>{new Date(item.updatedAt).toLocaleString("ru")}</small>
      </Link>)}
      <button className="card createCard" onClick={create}><span>＋</span><b>Создать блокнот</b></button>
    </section>
  </main>;
}
