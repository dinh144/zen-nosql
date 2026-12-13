# Low-cost deployment for zen Studio

Research checked 13 December 2026. No deployment or account was created.

For a course demo, use an existing always-on machine or VM for Next.js, MongoDB Community Replica Set and mongot. Put only the application behind its existing HTTPS ingress. Keep MongoDB and mongot private. Persist the replica-set data, search indexes and normalized photos on backed-up storage. The always-on process runs the minute hold sweeper. This is the closest match to the tested architecture and adds no hosting bill when suitable capacity already exists. Vision and embeddings still incur provider usage. [MongoDB Search for self-managed deployments](https://www.mongodb.com/docs/search/self-managed/current/)

| Approach | Cost and compatibility |
| --- | --- |
| Existing always-on Linux host | No incremental hosting charge if already running. Uses the confirmed local MongoDB transaction and Search topology. Budget for storage, backups and provider calls. |
| Oracle Always Free compute | Potentially zero base charge where eligible capacity exists. ARM compatibility for the required MongoDB and mongot builds must be checked before committing. VM availability and free-tier reclamation are constraints. [Oracle Free Tier](https://www.oracle.com/cloud/free/) |
| Small paid VM | A predictable cost and the simplest operation after an existing machine. Select a plan with enough memory for Next.js, MongoDB and mongot running together. Check current regional prices and backups before ordering. [Hetzner Cloud](https://www.hetzner.com/cloud/) |
| Vercel Hobby and Atlas Free | Attractive for a personal staging UI. Check eligibility, current Atlas search limits, support for the deployed server version and the complete `$rankFusion` pipeline. Vercel's process-local photo directory and in-process clock cannot serve as durable storage or a reliable scheduler. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |
| Cloud Run and managed MongoDB | Can save money for infrequent traffic, but needs external photo storage, an expiry scheduler and a compatible MongoDB search tier. Validate costs at expected traffic. [Cloud Run pricing](https://cloud.google.com/run/pricing) · [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) |

For an always-on deployment, supply the documented environment settings through the host's secret store, configure the real HTTPS origin through `APP_URL`, run `pnpm schema`, verify both search indexes report READY, and back up MongoDB and photos together. Keep test Stripe credentials private. If the service must scale to zero, first move photos to private object storage and invoke `expireHolds` from an authenticated scheduler. Then verify all five live Playwright flows against the real deployment. A Trusted Web Activity can be revisited after an HTTPS origin and Digital Asset Links are available.
