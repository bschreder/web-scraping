# Copilot Instructions for `web-scraping`

## Project Overview

`web-scraping` is a modern Node.js/TypeScript application for intelligent web data extraction. It uses a Playwright enabled headless browser (Chrome) to fetch web pages and leverages a local LLM (Ollama) to extract structured information, adapting to diverse HTML structures and prioritizing follow-up links if data is not found. The project features a React-based SPA/SSR frontend for user interaction and a robust backend for scraping orchestration, validation, and logging.

## Language and Runtime

- TypeScript (strict mode) targeting Node.js 24+ with ESM modules
- Modern async/await and Promise-based APIs
- React (with Tanstack Start) for SPA and SSR frontend
- No top-level side effects; export pure functions and a small `main()`

## Technologies and Libraries

- [Ollama](https://docs.ollama.com/) — Local LLM container
- [Tanstack Start](https://tanstack.com/start/latest/docs/framework/react/overview) — SPA/SSR React framework
- [React](https://react.dev/) — Frontend library
- [Tailwind CSS](https://tailwindcss.com/docs/installation/framework-guides/tanstack-start) — Utility-first styling
- [Zod](https://zod.dev/api) — Runtime data validation
- [Node.js 24+](https://nodejs.org/)
- [Pino](https://getpino.io/) — Structured logging
- [Readability.js](https://github.com/mozilla/readability) — HTML content extraction and parsing
- [DOMPurify](https://github.com/cure53/DOMPurify) — HTML sanitization
- [Vitest](https://vitest.dev/guide/) — Unit testing
- [ESLint](https://eslint.org/docs/latest/) — Linting
- [Prettier](https://prettier.io/docs/en/index.html) — Code formatting
- [Playwright](https://playwright.dev/) — Headless browser automation
- [Chrome MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
- [Chrome CDP](https://chromedevtools.github.io/devtools-protocol/)

## Project Capabilities

- Pass a URL and extract html, including javascript created html, using a playwright enabled headless browser running inside a container
- Provide the extracted html to a  Ollama OpenSource LLM to scrape for an answer or return a set of prioritized links running inside a container
- Adapt to changing HTML structures and handle errors gracefully
- Prioritize and follow links for multi-step scraping if answer is not found
- Validate and structure extracted data with Zod
- Provide a user-friendly web UI for input, progress, and results (SPA/SSR)
- Stream data and throttle requests for performance and compliance
- Structured logging to file and console

## Project Structure

- `src/` — Core implementation (modular, focused code; entry: `src/index.ts`)
- `tests/` — Unit tests (Vitest; mirrors `src/`)
- `dist/` — Build output (not committed)
- `container/` — Dockerfiles/scripts for LLM and browser containers
- `coverage/` — Test coverage reports
- `log/` — Runtime logs (with date suffix)

## Coding Standards & Best Practices

- Strict TypeScript: enable `strict`, `noUncheckedIndexedAccess`, `esModuleInterop` as needed
- Prefer pure functions; inject dependencies for testability
- Use ESM `import`/`export` (type-only imports where possible)
- Use `node:` protocol for built-ins (e.g., `import { readFile } from 'node:fs/promises'`)
- Use React functional components, hooks, and best practices
- Use Tailwind CSS for styling; avoid custom CSS unless necessary
- Prefer defined types over `any`; avoid `unknown` unless necessary. If a value is truly dynamic, narrow it with type guards instead of using `any`.
- Create defined types/interfaces for complex objects
- Use `async`/`await` for async code; avoid callbacks and `.then()`; support request cancellation
- Handle errors explicitly
- Validate all external data with Zod
- Respect robots.txt, http 429 status code, throttle and randomize delays, and stream data when possible
- Use Pino for structured logging; log to both file and console
- Run `npm run format`, `npm run lint:fix`, `npm run build`, and `npm run test:coverage` before committing
- Organize imports: builtin, external, internal, then relative; alphabetize; do not have blank lines within or between groups.
- Document new scripts, flags, and environment variables in the README
- Never hardcode secrets; use environment variables and mask sensitive logs
- Use path aliases (e.g., `~/*`: ["./src/*"]) for all imports not in current directory or subdirectories for cleaner imports

### Comments
- Write self-documenting code; use clear, descriptive names that minimize the need for comments
- Use comments to explain "why" not "what"; avoid obvious comments
- Update comments when code changes; remove outdated comments
- Use JSDoc for all functions, classes, and complex logic. Include bloc	k and inline tags and type parameters, for example:
	- Block tags: `@param`, `@returns`, `@template`, `@throws`, `@example`, `@remarks`, `@see`
	- Inline tags: `{@link Symbol}` `{@inheritDoc}` `{@label}`
	- Type parameters: `@template T`, `@template K, V`

### Testing
- Write unit tests for all new features and bug fixes; aim for high coverage but prioritize critical paths
- Use Vitest for fast, isolated unit tests for both server and frontend code; mock all external dependencies (I/O, HTTP, etc.)
- Test component following Vitest best practices ('https://vitest.dev/guide/browser/component-testing')

### Performance Optimizations
- Implement code splitting and lazy loading in the frontend based on routes using Tanstack Start features
- Optimize network requests: debounce, throttle, batch where appropriate
- Use efficient data structures and algorithms; avoid unnecessary computations

---

For project requirements, dataflow, and error handling, see `requirements.md` and `dataflow.md`.
For planning, process, and step-by-step development instructions, see `project-plan.md`.
