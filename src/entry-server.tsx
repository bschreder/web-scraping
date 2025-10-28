import { defaultStreamHandler } from '@tanstack/react-start/server';

// TanStack Start dev server expects the default export to be an object
// exposing a standard Fetch handler (i.e., { fetch(Request): Response }).
// Wrap the stream handler accordingly.
export default { fetch: defaultStreamHandler };
