import assert from "node:assert/strict";
import test from "node:test";
import { isConversationQuestion, isSourceSummaryQuestion, parseSource } from "../lib/text.ts";

test("conversation questions use chat history mode", () => {
  assert.equal(isConversationQuestion("О чем был разговор в чате?"), true);
  assert.equal(isConversationQuestion("Что было рассказано в текущем чате?"), true);
  assert.equal(isConversationQuestion("Сколько стоит бургер?"), false);
});

test("Telegram JSON becomes text chunks", () => {
  const chunks = parseSource("month.json", JSON.stringify({ messages: [{ text: "first", date: "2026-01-01", link: "https://t.me/x/1" }, { text: "" }] }));
  assert.deepEqual(chunks, [{ text: "first", date: "2026-01-01", link: "https://t.me/x/1" }]);
});

test("plain text is chunked without domain assumptions", () => {
  assert.deepEqual(parseSource("notes.txt", "alpha\n\nbeta").map((item) => item.text), ["alpha\n\nbeta"]);
});

test("JSONL and oversized records are safely chunked", () => {
  const jsonl = `${JSON.stringify({ text: "alpha", date: "2026-01-01" })}\n${JSON.stringify({ content: "beta" })}`;
  assert.deepEqual(parseSource("notes.jsonl", jsonl).map((item) => item.text), ["alpha", "beta"]);
  const chunks = parseSource("large.jsonl", JSON.stringify({ text: "я".repeat(20_000) }));
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.text.length <= 1800));
});

test("source summaries are distinct from chat summaries", () => {
  assert.equal(isSourceSummaryQuestion("О чем вкратце написано во всех источниках?"), true);
  assert.equal(isSourceSummaryQuestion("Give me a summary of selected documents"), true);
  assert.equal(isConversationQuestion("О чем был разговор в чате?"), true);
  assert.equal(isSourceSummaryQuestion("О чем был разговор в чате?"), false);
});
