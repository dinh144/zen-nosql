# zen Studio presentation deployment

CloudFormation provisions one x86 Ubuntu 24.04 Lightsail instance in Singapore (ap-southeast-1) with 2 vCPUs, 8 GB RAM and the bundled 160 GB SSD. It attaches a static public IPv4 address and creates a $5 monthly AWS Budgets email alert for Lightsail charges. TCP 22 admits only the operator's IPv4. Caddy serves public TCP 80 and 443 and obtains an HTTPS certificate for the sslip.io hostname. MongoDB and mongot use a private Docker network.

The Compose limits total 4,416 MiB before Ubuntu and Docker. MongoDB gets 1,536 MiB including a 512 MiB WiredTiger cache, mongot gets 1,664 MiB including a 1 GiB JVM heap, Next.js gets 1,024 MiB and Caddy gets 192 MiB. Local idle readings after seeding were about 346, 526, 89 and 57 MiB respectively. The 8 GB plan leaves room for building Next.js and indexes. The 4 GB plan cannot accommodate the configured limits plus the host.

## Cost

The AWS Singapore price list published 7 December 2026 and checked 14 December 2026 lists the Linux 8 GB public IPv4 bundle at $0.05913/hour.

| Runtime | Bundle estimate |
| --- | ---: |
| 2 days (48 hours) | $2.84 |
| 1 week (168 hours) | $9.93 |

Estimates assume one attached static IPv4, no extra disks or snapshots and traffic within the bundle. Taxes and Claude, Vertex and optional Voyage usage are separate. The alert can arrive after charges cross $5. Stopped Lightsail instances still accrue charges. [Singapore price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonLightsail/current/ap-southeast-1/index.json) · [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)

## Deployment configuration

The search and configuration behavior below describes `5e96dc9`, not a verified live deployment.

| Flag | Enables when set to `1` |
| --- | --- |
| `ZEN_INLINE_EDITS` | Studio inline set-edit controls and actions |
| `ZEN_TEXT_EDITS` | Studio text-requested set edits |
| `ZEN_CATALOGUE_QA` | The buyer assistant panel and streaming chat endpoint |

[`deploy/runtime-config.py`](../deploy/runtime-config.py) accepts `0` or `1` for these three flags. Shell exports override entries in the masked dotenv file (`ZEN_ENV` for remote deployment); omitted values default to `0`. The presentation enables all three. Give `deploy/smoke.sh` the same exports so its UI expectations match the deployed settings. `ZEN_E2E_FIXTURE_HAIKU=1` is a [Playwright fixture setting](../playwright.config.ts), not a deployment flag. Fixture results do not verify live providers or deployed search behavior.

### Optional Voyage autoEmbed

Leave `VOYAGE_API_KEY` absent or empty for the default deployment. To opt in, add it as a single unquoted token in the private dotenv file, not as a shell export. The remote upload includes it in the encrypted SSM parameter and rejects a serialized value larger than 4,096 bytes. Local bootstrap reads the dotenv file directly without uploading it.

Bootstrap writes the same token to private `voyage-query` and `voyage-index` files under `$ZEN_STATE/mongo/search`. Both files must be nonempty for Compose to mount [`mongot-autoembed.yaml`](../deploy/mongot-autoembed.yaml) instead of [`mongot.yaml`](../deploy/mongot.yaml). The app JSON contains the derived `ZEN_AUTOEMBED` flag (`1` with a key, `0` without), not the token. `ZEN_AUTOEMBED` is not an upload toggle: setting it to `0` in the shell or dotenv does not override a present key.

The opt-in config makes the sole `search` instance the auto-embedding view writer. After updating the bind-mounted `mongot-autoembed.yaml` without changing its filename, run Compose from the updated `deploy/` directory with the existing stack environment, `--env-file "$ZEN_STATE/flags.env"` and `--project-name zen-demo`. Run `up -d --no-deps --force-recreate search` to recreate only `search`, then check mongot HTTP health and [semantic readiness](#search-migration-and-readiness) separately.

Serialize deployments to the same stack from config publication through service recreation. The two key files are replaced individually, not as a pair. For a rotation using only this runbook's deploy path, keep the old key valid, remove or empty the dotenv entry and finish a no-key deployment. This removes both files, switches mongot back to the default config and disables semantic retrieval without dropping its index. Then set the replacement key, finish a second deployment and verify semantic participation before revoking the old key. A same-config key replacement rewrites the files, but bootstrap does not force-recreate mongot; do not assume a running process has picked up the new key.

## Monday 21 December 2026

Times are relative to the presentation in ICT (UTC+7).

1. **T−90 min** — Select the demo AWS profile and an existing Singapore Lightsail SSH key pair. Have Git, AWS CLI v2, jq, curl, Python 3, Node, the repo dependencies and Playwright Chromium ready. Use ADC with Vertex access to the project in [MongoDB](mongodb.md).

   ~~~bash
   export AWS_PROFILE=your-demo-profile
   export ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1
   export ZEN_BUDGET_EMAIL=owner@example.com
   export ZEN_SSH_KEY_NAME=your-lightsail-key-name
   export ZEN_SSH_KEY="$HOME/.ssh/your-lightsail-key"
   export ZEN_SSH_CIDR=YOUR_PUBLIC_IPV4/32
   export ZEN_ENV="$HOME/.config/zen-demo.env"
   export ZEN_ADC="$HOME/.config/gcloud/application_default_credentials.json"
   ~/work/bin/set-env "$ZEN_ENV" ANTHROPIC_API_KEY STRIPE_SECRET_KEY
   ~~~

2. **T−75 min** — Run `deploy/deploy.sh --infra-only` once to reserve the static address for Stripe. Record the printed origin. Subsequent deployments on the same stack reuse it.
3. **T−60 min** — Open the Stripe test Sandbox → Workbench → Webhooks → Create an event destination. Choose **Your account**, select `checkout.session.completed` and `checkout.session.expired`, then choose **Webhook endpoint**. Enter the printed `https://<static-ip>.sslip.io/stripe/webhook` URL and create it. Reveal the signing secret in the destination details and paste it directly into `~/work/bin/set-env "$ZEN_ENV" STRIPE_WEBHOOK_SECRET`. Use a test API key from the same sandbox. [Stripe webhooks](https://docs.stripe.com/webhooks)
4. **T−45 min** — Run `deploy/deploy.sh` from the repo root. It deploys the template, writes the Standard SecureString `/zen-demo/config`, reads it with decryption and streams it through host-key-verified SSH. Bootstrap builds production Next.js from the selected Git commit, initializes MongoDB and waits for mongot's HTTP health check. It applies schema, seeds the catalog and orders, backfills missing Vertex embeddings and runs the search probe before recreating the app and Caddy. The command prints the ready URL after HTTPS returns HTTP 200. Record the working commit for rollback.
5. **T−25 min** — Configure an SSH alias with the Lightsail private key and AWS-reported host public key, with strict host key checking enabled. Run `ZEN_SSH_TARGET=your-verified-alias deploy/smoke.sh "$ZEN_ORIGIN"` using the printed origin. Smoke creates a disposable buyer and an unpaid hold that expires after 45 minutes. To verify webhook delivery, finish a separate checkout with Stripe test card `4242 4242 4242 4242`, a future expiry and any standard-format CVC. Confirm Stripe shows a `2xx` delivery and the order appears paid in zen.

## Search migration and readiness

The backfill uses Vertex `gemini-embedding-2` to populate `embedding2` with a 768-dimensional vector for each distinct first-image and description pair. It checks existing index definitions before backfilling and can resume missing rows. Required indexes are `words`, scalar-quantized `multimodal`, and unquantized `multimodal_float`. Both vector indexes use `embedding2` and support category filtering. The index step waits for all three to be `READY` and queryable. The default `node deploy/app.mjs search` probe, also run by smoke, checks category-filtered fusion with both `words` and `visual` contributions and a filtered exact query on `multimodal_float`. Here `visual` is a fusion branch backed by `multimodal`, not the legacy `visual` index.

With Voyage enabled, indexing also creates or validates `semantic`, a category-filterable text autoEmbed index on `description` using `voyage-4-lite` (256 dimensions, scalar quantization). If creation or validation of this optional index fails, indexing logs a warning and continues. Failures of the three required indexes still block rollout. Check the warning and the deployed definition before retrying: a successful deployment does not mean `semantic` is ready.

Studio retrieval checks that metadata with a one-second timeout and caches ready and not-ready results for 60 seconds. If semantic is unavailable, errors or produces no usable vector-ranked results, retrieval can fall back to fusion with a crop vector if available, then ordinary visual fusion, then keywords. A combined result can count as hybrid on a crop or visual rank alone. Neither `hybrid=true` nor a passing default smoke proves semantic participation; verify a finite `semantic` rank in raw fusion score details from an opted-in, category-filtered Studio retrieval. Direct ranking callers do not automatically add the branch.

For opt-in acceptance, check `semantic` separately for `READY` and queryable, let any cached miss expire, and use the app role against mixed-category data. Verify the requested category before stock filtering as well as a `semantic` rank. Also verify ordinary smoke after disabling Voyage on the same volumes with the semantic index still present.

### Keep the rollback path open

Ordinary indexing and smoke retain the old `visual` index and legacy `embedding` values. Verify replacement coverage and deployed search and Studio behavior before retiring anything. Keep both the legacy index and its vectors while an older release still needs them; a commit rollback does not restore missing indexes or vectors. In particular, defer applying [`scripts/migrate-seed-names.ts`](../scripts/migrate-seed-names.ts) until after the multimodal rollout and when legacy rollback is no longer needed: it updates `embedding2` and removes stale legacy `embedding` from changed records.

Once legacy rollback is no longer required, `node deploy/app.mjs search --drop-legacy` in the new app container explicitly retires the old `visual` index. It reruns the search checks and refuses to drop the index if any product still lacks `embedding2`. Do not add this option to ordinary bootstrap or smoke.

## Rollback and teardown

Each full deployment generates distinct buyer, seller and admin passwords in the existing `/zen-demo/config` SSM SecureString. Retrieve only the required role's password in a private session. Give seller and admin access to the teacher privately. Keep the parameter contents out of logs, screenshots and hand-in files. The seed container alone mounts the role passwords. Reseeding replaces changed hashes and revokes those sessions. A full redeploy, including a rollback, generates new credentials, so distribute them after the final deployment.

Inspect `sudo cloud-init status --long` and `sudo docker ps -a` if bootstrap fails. Check DNS and `sudo docker logs zen-demo-caddy-1` for HTTPS failures. For a bad application release run `ZEN_REF=<previous-good-deploy-commit> deploy/deploy.sh`, then repeat smoke. Named Docker volumes preserve the database, indexes, photos and certificates. Use a commit with a compatible schema.

After grading, disable or delete the Stripe test destination. From the same AWS profile run `deploy/teardown.sh`, review the account, region and inventory, and answer **y**. The stack deletes the instance, bundled root disk, static IPv4 and budget. The script requests deletion of listed demo snapshots, disks and SSM parameters. Reserve the `zen-demo-` prefix for standalone demo disks and snapshots. Verify deletion in CloudFormation, Lightsail instances, static IPs, disks and both snapshot lists, AWS Budgets and Parameter Store. Remove the demo-only masked dotenv file locally.

## Local rehearsal

Use existing test-mode credentials and absolute file paths. Compose runs the same services and binds Caddy to loopback with a local CA. Keep the same three feature flag exports for bootstrap and smoke. This is a deployment rehearsal, not Playwright fixture mode; provider calls are not mocked by Compose. Leave Voyage out of the rehearsal dotenv unless explicitly testing the opt-in, and do not run rehearsals concurrently under the shared `zen-demo` Compose project name.

~~~bash
cfn-lint -r ap-southeast-1 -t deploy/lightsail.yaml
export ZEN_STATE="$(mktemp -d)"
export ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1
deploy/bootstrap.sh --local "$PWD/.env" "$HOME/.config/gcloud/application_default_credentials.json"
deploy/smoke.sh
ZEN_SITE=localhost APP_URL=https://localhost:8443 \
    docker compose -p zen-demo -f deploy/compose.yaml down --volumes
rm -rf -- "$ZEN_STATE"
~~~

The cleanup deletes the isolated rehearsal volumes. Curl trusts the local CA. Chromium's certificate exception applies only to the localhost rehearsal.
