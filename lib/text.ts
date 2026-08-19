type SourceChunk = { text: string; date?: string; link?: string };

const conversationQuestion = /(?:о ч[её]м.*(?:говорили|разговор|чат)|что.*(?:обсуждали|я спрашивал|ты отвечал|было рассказано).*(?:в |про )?(?:текущ(?:ем|ий)|этом)?.{0,20}(?:разговор|чат|обсуждение)|(?:перескажи|резюмируй|напомни).*(?:разговор|чат|обсуждение)|conversation so far|what did (?:we|i) (?:discuss|ask)|summari[sz]e.*(?:chat|conversation))/iu;
export const isConversationQuestion = (question: string) => conversationQuestion.test(question);
const sourceSummaryQuestion = /(?:о ч[её]м|про что|что.*(?:написано|содержится)|кратк|вкратце|обзор|резюм|суммар|основн(?:ые|ая).*тем|summar(?:y|i[sz]e)|overview|what (?:are|is).*(?:sources?|documents?).*about).*(?:источник|документ|файл|материал|sources?|documents?|files?)|(?:источник|документ|файл|материал|sources?|documents?|files?).*(?:о ч[её]м|про что|кратк|вкратце|обзор|резюм|суммар|основн(?:ые|ая).*тем|summar(?:y|i[sz]e)|overview|about)/iu;
export const isSourceSummaryQuestion = (question: string) => sourceSummaryQuestion.test(question);

function split(text: string) {
  const paragraphs = text.split(/\n\s*\n/).flatMap((item) => item.trim().match(/[\s\S]{1,1800}/g) ?? []).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length > 1800) { chunks.push(current); current = ""; }
    current += `${current ? "\n\n" : ""}${paragraph}`;
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : text.trim() ? [text.trim().slice(0, 1800)] : [];
}

function itemText(item: any): string {
  if (typeof item === "string") return item;
  const value = item?.text ?? item?.content ?? item?.message;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((part) => typeof part === "string" ? part : part?.text ?? "").join("");
  return item && typeof item === "object" ? JSON.stringify(item) : "";
}

export function parseSource(name: string, content: string): SourceChunk[] {
  const lower = name.toLowerCase();
  if (lower.endsWith(".json") || lower.endsWith(".jsonl")) {
    const parsed = lower.endsWith(".jsonl")
      ? content.split(/\r?\n/).filter((line) => line.trim()).map((line, index) => { try { return JSON.parse(line); } catch { throw new Error(`Некорректный JSONL в строке ${index + 1}`); } })
      : [JSON.parse(content)];
    return parsed.flatMap((data) => (Array.isArray(data) ? data : Array.isArray(data?.messages) ? data.messages : [data])).flatMap((item: any) =>
      split(itemText(item)).map((text) => ({ text, date: item?.date || "", link: item?.link || "" })),
    );
  }
  return split(content).map((text) => ({ text }));
}
