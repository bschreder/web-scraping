# Dataflow: How data moves through the application

## All Paths

- user inputs all required information and clicks submit
- input URL format is validated before processing 
- input url is used to fetch the webpage from the Playwright enabled containerized headless Chrome browser
- page load waits for JavaScript execution and DOM completion (default 30 second timeout)
- if page load fails, retry up to max retry count (default 3) with exponential backoff
- if content type is non-HTML (PDF, image, video), skip processing and return error message
- if this is the html from the user provided link then the link depth is set to one.
- after successful page load, the complete rendered HTML is extracted from the headless browser and provided to the LLM together with the user’s question. The system prompt (default or user-provided) and the current link depth are also included.

## LLM request/response contract

When we invoke the LLM, we send the raw rendered HTML plus the user’s question and receive one of two structured outcomes.

Request payload to LLM (conceptual):

- html: string — the raw rendered HTML of the current page
- question: string — the user’s question
- systemPrompt?: string — optional custom system prompt to steer extraction
- url: string — canonical URL of the HTML provided
- linkDepth: number — current depth for multi-step navigation

Response payload from LLM (exact statuses):

- status = "ok"
	- meaning: the answer is present on the current page
	- shape: { status: "ok", answer: string, reasoning?: string, confidence?: number, citations?: Array<{ url: string, text?: string }> }

- status = "no_result"
	- meaning: the answer is not present on the current page
	- shape: { status: "no_result", links: Array<{ url: string, title?: string, priority: number }>, reasoning?: string }
	- link filtering rules (must exclude):
		- links within header, footer, or nav elements
		- advertising, sponsored, or tracking links
		- privacy, terms of service, settings, or sitemap links
		- non-HTML targets (e.g., PDFs, images, videos) and schemes like mailto:, tel:, javascript:
		- hash-only anchors and empty/duplicate links
	- link normalization and prioritization:
		- return absolute HTTP(S) URLs only; de-duplicate
		- prioritize by semantic relevance to the question and main content areas
		- include a descending integer priority (1 = highest)

## Answer present on current page

- the LLM parses the HTML looking for the answer to the question (default 120 second timeout)
- if LLM processing times out or fails, return appropriate error message to user
- if LLM returns malformed response, return error message and optionally retry
- if successful and the response status is "ok", return the answer to the user (include any optional reasoning, confidence, and citations if present)

## Answer not present on current page

- if the LLM determines the answer is not present on the current page, it returns status = "no_result" with a prioritized list of relevant links from the page
- links must adhere to the filtering rules above (exclude header/footer/nav, ads, privacy/terms/settings/sitemap, and non-HTML targets)
- if LLM processing fails or times out, return appropriate error message
- both the link depth and number of requests are incremented by 1
- if the link depth is less than the max depth then the application appends these links to its current fetch list along with the link depth.
- if the link depth is equal to or greater than max depth then the application does nothing with the returned links.
- if the number of requests exceeds max requests then the application returns an "answer not found" response
- if the number of request is less than or equal to max request then the application gets the next link from the beginning of the link list and makes another request to the headless browser

## Error Handling Paths

- On any non fatal error, return error message to the user and continue processing the next link
- If headless browser is unavailable or becomes unresponsive, return error message to user
- If Ollama container is unavailable, return service unavailable error message
- If network connection fails or times out, retry up to max retry count, then return error message
- If server returns error status (404, 403, 500, etc.), return error message with status code
- If page requires login or is blocked by CAPTCHA, return appropriate error message
- If page has no extractable text content, return "no content found" error message
- If page load or LLM processing exceeds timeout, return timeout error message
- If maximum retries exceeded for any URL, return "maximum retries exceeded" error message
