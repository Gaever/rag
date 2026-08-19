# Grounded RAG

Production: `http://202.10.48.59/rag`

Basic Auth:

- Login: `ragadmin`
- Password: `RagBali!2026#Safe`

HTTP не шифрует Basic Auth. Для чувствительных данных используйте VPN либо домен с TLS.

## Архитектура

Весь runtime находится в Docker Compose:

- `app` — Next.js UI и API;
- `qdrant` — notebooks, chat history, source metadata и 512-dimensional embeddings;
- `gateway` — Basic Auth и внутренний reverse proxy.

На host опубликован только `127.0.0.1:64310`; общий nginx VPS проксирует `/rag` на него. Qdrant не имеет host-порта. Данные сохраняются в Docker volume `rag_qdrant_data`, локальные JSON index/state не используются.

Каждый блокнот имеет собственные источники. В его левой панели можно:

- добавлять TXT, JSON и JSONL до 50 MB;
- включать и выключать источники для retrieval;
- удалять источник вместе со всеми его vectors.

## API key

OpenAI key читается из `~/rag/.env`:

```dotenv
OPENAI_API_KEY=...
```

`.env` исключён из Git и Docker build context, затем подключается к контейнеру `app` через `env_file` в `compose.yaml`. Шаблон находится в `.env.example`.

## Запуск

```bash
cd ~/rag
docker compose up -d --build
docker compose ps
docker compose logs -f app
```

## Проверки

```bash
npm test
node scripts/eval.mjs
docker compose restart qdrant
```

RAG использует Qdrant dense retrieval + лексический rerank, claim-level citations и отдельный verifier. Факты берутся только из отмеченных источников. Вопросы о самом разговоре (`О чем был разговор в чате?`) обрабатываются отдельно по chat history и не требуют подтверждения из базы знаний.

Summary-запросы (`О чем вкратце написано во всех источниках?`) получают равномерную выборку по каждому отмеченному источнику. Если полный объём не помещается в контекст модели, ответ явно помечается как репрезентативный, а не исчерпывающий.
