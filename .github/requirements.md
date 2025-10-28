# Application Requirements

## User Interface

- The user interacts with the application through a web page that contains:
  1. ability to append LLM system prompts (optional)
  2. provide a url to use to answer the question (required)
  3. form to ask question(s) (required)
  4. area where answer is provided
  5. application configuration
     a. ability to set the depth of links to follow (default 3)
     b. ability to set the max number of fetch request (default 20)
     c. ability to set max retries for failed requests (default 3)
     d. ability to set page load timeout in seconds (default 30)
     e. ability to set LLM processing timeout in seconds (default 120)
     f. current progress of application showing: - current page being processed (URL) - number of pages processed vs total requests allowed
     g. queue of pending links - success/failure status of individual requests
     h. ability to set verbose mode to see the current application status and activity occurring on their behalf. 
  6. submit, cancel, and input reset buttons are provided 
  7. proper error messages for missing required information 
  8. proper error message if the application stopped without finding the requested answer 
  9. specific error messages for various failure conditions:
     a. headless browser fails to start or crashes
     b. network timeouts or connection errors
     c. HTTP errors (404, 403, 500, etc.) with status code
     d. page load timeouts
     e. LLM service unavailable or unresponsive
     f. LLM processing timeouts
     g. LLM returns malformed or unexpected responses
     h. pages requiring authentication or blocked by CAPTCHA
     i. non-HTML content types encountered (PDFs, images, videos)
     j. pages with no extractable text content 11. maximum retries exceeded for a specific URL 10. for non fatal errors, provide user with error message and continue processing with the next link

## User Interaction

- When user clicks submit, the fetching and scraping is initiated.
- When user clicks cancel, the application stops and cancels any outstanding web fetches and LLM processing.
- When user clicks reset, the form inputs are all cleared.

## Content Processing and Chunking

- Only HTML content is processed and extracted; all other content types (images, videos, PDFs, etc.) are ignored.
- JavaScript-rendered content is supported by waiting for page load completion before extracting HTML.
- Basic URL format validation is performed along with using `DOMPurify` before processing begins.
- Failed requests are retried up to the configured maximum retry count with exponential backoff.
- Mozilla's Readability.js is used to extract clean, readable article content from HTML
- Content extraction happens server-side using JSDOM for DOM manipulation

**Chunking Configuration:**
- Environment variable `CHUNK_SIZE_PERCENTAGE` sets chunk size as a percentage of LLM content window size (default: 0.8, range: 0.1-1.0)
- Environment variable `MAX_CHUNK_SIZE` sets maximum chunk size in tokens (default: 8192)
- The effective chunking value is calculated as: min(OLLAMA_CONTEXT_LENGTH × CHUNK_SIZE_PERCENTAGE, MAX_CHUNK_SIZE)
- HTML documents are chunked if they exceed the chunking value using **document-structured chunking**

**Document-Structured Chunking:**
- Respects HTML semantic boundaries (h1-h6, p, li, blockquote elements)
- Prevents splitting mid-paragraph or mid-sentence
- Extracts text from semantic elements in document order
- Falls back to sentence-based splitting for oversized paragraphs
- Falls back to word-based splitting if no semantic structure is found
- Token estimation uses 1 token ≈ 0.75 words ratio for English text

## Testing
- All tests should be placed inside the `./tests` folder with the same folder structure as the source code (`./src`).
- Unit tests should be included for UI components and isolated server functions
- Integration test should be included for API interactions with either the headless browser or Ollama LLM.
- End-to-End test should be included for testing application functionality.
- All unit, integration, and end-to-end test file names should be of the form:  `<src file name>.<type of test>.test.ts`
  - `src file name` is the primary name of the file.
  - `type of test` is the style of test created (unit, integration, e2e)
  - example:  
    - unit test for `api.ts` would be `api.unit.test.ts`
    - integration test for `api.ts` would be `api.integration.test.ts`
    - end-to-end test for `index.tsx` would be `index.e2e.test.ts(x)`
