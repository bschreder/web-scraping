import { defaultStreamHandler } from '@tanstack/react-start/server';

/**
 * Content Security Policy header value.
 * Restricts resource loading to enhance security.
 */
const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // TanStack requires inline scripts
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // Tailwind + Google Fonts
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/**
 * Wrap the default stream handler with security headers.
 *
 * @param ctx - Request context from TanStack Start
 * @returns Response with CSP and other security headers
 */
async function fetchWithSecurityHeaders(
  ctx: Parameters<typeof defaultStreamHandler>[0],
): Promise<Response> {
  const response = await defaultStreamHandler(ctx);

  // Add security headers to the response
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CSP_HEADER);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-XSS-Protection', '1; mode=block');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// TanStack Start dev server expects the default export to be an object
// exposing a standard Fetch handler (i.e., { fetch(Request): Response }).
// Wrap the stream handler accordingly.
export default { fetch: fetchWithSecurityHeaders };
