// Keeps a serverless invocation alive until some work is done, after the answer has gone out.
//
// `after()` from next/server is for the App Router; a Pages API route has no request scope for it (it throws "called
// outside a request scope"). What it uses underneath is a host function, and the host publishes it where Next.js documents:
// `globalThis[Symbol.for('@next/request-context')]` (node_modules/next/dist/docs/app/api-reference/functions/after.md,
// "supporting after for serverless platforms"). Vercel sets it; a server of our own (`next start`, the tests) does not need
// it, because its process lives on and finishes the promise by itself.

interface RequestContext { get(): { waitUntil?: (promise: Promise<unknown>) => void } | undefined }

export function waitUntil(work: Promise<unknown>): void {
  const context = (globalThis as { [key: symbol]: unknown })[Symbol.for('@next/request-context')] as RequestContext | undefined;
  context?.get()?.waitUntil?.(work);
}
