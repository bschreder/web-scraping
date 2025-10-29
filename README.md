# web-scraping

Modern Node.js/TypeScript app for intelligent web data extraction with a remote Playwright browser and an Ollama LLM. Frontend is a TanStack Start SPA/SSR app; backend exposes scrape/analyze and job orchestration endpoints with SSE streaming.

## Requirements
- Node.js 24+
- A running Playwright remote browser (WS) and Ollama server

## Environment
Create a `.env` (or set env vars) with at least:

- PLAYWRIGHT_WS: WebSocket URL for remote Playwright (e.g. ws://localhost:3002/)
- OLLAMA_BASE_URL: Ollama HTTP endpoint (e.g. http://localhost:11434)
- OLLAMA_MODEL: Default LLM model (e.g. llama3.1)
- OLLAMA_CONTEXT_LENGTH: Context window size in tokens (default: 131072, ~128k)
- CHUNK_SIZE_PERCENTAGE: Chunk size as percentage of context window, 0.1-1.0 (default: 0.8)
- MAX_CHUNK_SIZE: Maximum chunk size in tokens (default: 8192)
- LOG_LEVEL: info | debug | warn | error (optional)
- LOG_PRETTY: true to enable pretty console logs (optional)

### Content Extraction and Chunking

The application uses Mozilla's Readability.js to extract clean article content from HTML pages. Content is then chunked using document-structured chunking to respect semantic boundaries (paragraphs, headings, etc.).

**Chunk Size Calculation:**
- Effective chunk size = min(OLLAMA_CONTEXT_LENGTH × CHUNK_SIZE_PERCENTAGE, MAX_CHUNK_SIZE)
- Default: min(131072 × 0.8, 8192) = 8192 tokens
- Chunking preserves document structure by respecting HTML semantic elements
- Prevents splitting mid-paragraph or mid-sentence where possible

## Documentation

- [Copilot Instructions](.github/copilot-instructions.md) - Project overview and coding standards
- [Requirements](.github/requirements.md) - Detailed functional and technical requirements
- [Dataflow](.github/dataflow.md) - System architecture and data flow diagrams
- [Project Plan](.github/project-plan.md) - Development roadmap and milestones
- [Chunking Implementation](.github/chunking-implementation.md) - Content extraction and chunking guide


## Install

```pwsh
npm install
```

## Develop

```pwsh
npm run dev
```
- Opens Vite dev server (client + SSR).
- App is accessible on http://localhost:3000.

## Test
```pwsh
npm run test:coverage
```
or
```pwsh
npm run test:clean
```

## Lint

```pwsh
npm run lint:fix
```

## Build

```pwsh
npm run build
```
or
```pwsh
npm run build:clean
```
- Client artifacts in `dist/client`
- Server output in `dist/server/server.js`

## API

- POST `/api/scrape` → Fetches rendered HTML via Playwright
- POST `/api/analyze` → Analyzes HTML with LLM for answer or prioritized links
- POST `/api/jobs/start` → Starts a multi-step traversal job
- GET `/api/jobs/progress/:id` → Retrieves job progress snapshot
- POST `/api/jobs/cancel/:id` → Cancels a job
- GET `/api/jobs/stream/:id` → SSE stream of job progress

## Error model
All API errors return a normalized shape:

```json
{ "error": string, "code": string, "detail"?: string }
```

Status codes:
- 400 INVALID_BODY – invalid input
- 404 NOT_FOUND – missing job
- 429 RATE_LIMITED – upstream rate limit (Retry-After respected when provided)
- 502 SCRAPE_FAILED | NAVIGATION_FAILED | LLM_INVALID_JSON | LLM_SCHEMA_ERROR
- 5xx LLM_ERROR | INTERNAL_ERROR

## Logging
- Structured logs via Pino (`src/utils/logger.ts`)
- Configure with env vars:
  - LOG_LEVEL (default: info)
  - LOG_PRETTY=true to enable pino-pretty for human-readable console output

## Notes
- Robots.txt is respected for User-agent: * rules.
- The request queue applies basic rate limiting and jitter.
- Job orchestration uses LLM-suggested prioritized links when an answer is not found on the current page.
