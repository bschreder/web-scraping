# Project Plan: Building the Web Scraping Application

## 1. Project Setup

- Initialize a new Node.js ESM project with TypeScript (strict mode, modern config).
- Set up folder structure: `src/`, `tests/`, `container/`, `coverage/`, `log/`, etc.
- Add ESLint, Prettier, and configure linting/formatting rules.
- Add Vitest for unit testing and coverage.
- Add Tailwind CSS and Tanstack Start for SPA/SSR frontend.

## 2. Containerization External Resources

- Create Dockerfiles for Ollama and Chrome headless browser in `container/`. 
- Default Ollama to use `llama3.1` but allow for configurations to support all Ollama open source models via environment variables.
- Use Playwright enabled chrome headless browser container
- Implement scripts to build, run, and manage containers. Put these scripts in `container` folder.
- Expose API endpoints for scraping and browser automation.
- Support health checks and restart endpoints

## 3. Scraper Logic

- Implement scraping logic using the chrome headless browser running in a Playwright enabled container (web fetch, HTML parsing, data extraction, pagination, error handling).
- Wait for complete html to be present, including wait for JavaScript execution and DOM completion, before extracting HTML.
- Use `Readability.js` to filter content types to only process HTML; skip and report errors for PDFs, images, videos, etc.
- Implement retry logic with exponential backoff (default max 3 retries per URL).
- Set reasonable timeout defaults: 30 seconds for page loads, 120 seconds for LLM processing.
- Support rate limiting
  - Respect 429 https status code for delaying the next request.
  - Make no more that 5 web page requests every 90 seconds.
  - Randomize delays between web page request
- Use Zod for runtime validation of scraped data and LLM responses.
- Inject dependencies for fetchers, clocks, etc. for testability.
- Prefer streaming where possible instead of loading full pages into memory.
- Respect robots.txt.
- Implement comprehensive error handling with user-friendly error messages for all failure scenarios.

## 4. Application Core

- Implement CLI entry in `src/index.ts` (gated by direct execution).
- Add environment variable configuration and validation.
- Implement structured logging with Pino.
- Modularize code: keep functions pure, separate concerns.

## 5. Frontend

- Build SPA with Tanstack Start and React.
- Add SSR support.
- Style with Tailwind CSS.
- Connect frontend to backend API for scraping jobs and results.
- Use `DOMPurify` to sanitize any HTML displayed in the frontend.
- Use `CSP` to restrict what the resulting HTML can do.

## 6. Testing & Quality

- Write unit tests for all modules (mock I/O, HTTP, etc.).
- Add smoke tests for main behaviors.
- Run coverage and ensure high test coverage.
- Run format, lint and build checks before commits.

## 7. Documentation & DX

- Document setup, usage, and configuration in README.
- Add scripts for build, test, lint, dev, and container management.
- Document environment variables and CLI flags.

## 8. Security & Performance

- Ensure no hardcoded secrets; use env vars.
- Mask sensitive logs.
- Optimize for streaming.

## 9. Deployment & Maintenance

- Provide Docker Compose or scripts for local dev and production.
- Document update and maintenance procedures.
- Plan for monitoring, logging, and error reporting.

---

## Step-by-Step Summary

1. Scaffold project and install dependencies.
2. Set up linting, formatting, building, and testing tools.
3. Build and test LLM and browser containers.
4. Implement scraping logic and API.
5. Build frontend and connect to backend.
6. Write tests and ensure coverage.
7. Document everything and polish DX.
8. Prepare for deployment and maintenance.
9. Install package dependencies
10. Run formatter and linter, fix as necessary
11. Build application, fix as necessary
12. Run unit tests, fix as necessary
