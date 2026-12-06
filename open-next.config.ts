import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig({
  // Default Cloudflare Workers runtime configuration for Next.js App Router.
  // Optional: enable R2 incremental cache via `@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache`.
});
