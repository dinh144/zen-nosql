# zen Studio presentation deployment

CloudFormation provisions one x86 Ubuntu 24.04 Lightsail instance in Singapore (ap-southeast-1) with 2 vCPUs, 8 GB RAM and the bundled 160 GB SSD. It attaches a static public IPv4 address and creates a $5 monthly AWS Budgets email alert for Lightsail charges. TCP 22 admits only the operator's IPv4. Caddy serves public TCP 80 and 443 and obtains an HTTPS certificate for the sslip.io hostname. MongoDB and mongot use a private Docker network.

The Compose limits total 4,416 MiB before Ubuntu and Docker. MongoDB gets 1,536 MiB including a 512 MiB WiredTiger cache, mongot gets 1,664 MiB including a 1 GiB JVM heap, Next.js gets 1,024 MiB and Caddy gets 192 MiB. Local idle readings after seeding were about 346, 526, 89 and 57 MiB respectively. The 8 GB plan leaves room for building Next.js and indexes. The 4 GB plan cannot accommodate the configured limits plus the host.

## Cost

The AWS Singapore price list published 7 December 2026 and checked 14 December 2026 lists the Linux 8 GB public IPv4 bundle at $0.05913/hour.

| Runtime | Bundle estimate |
| --- | ---: |
| 2 days (48 hours) | $2.84 |
| 1 week (168 hours) | $9.93 |

Estimates assume one attached static IPv4, no extra disks or snapshots and traffic within the bundle. Taxes and Claude/Vertex usage are separate. The alert can arrive after charges cross $5. Stopped Lightsail instances still accrue charges. [Singapore price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonLightsail/current/ap-southeast-1/index.json) · [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)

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

2. **T−75 min** — Run `deploy/deploy.sh --infra-only` once to reserve the static address for Stripe and Android. Record the printed origin. Subsequent deployments on the same stack reuse it.
3. **T−60 min** — Open the Stripe test Sandbox → Workbench → Webhooks → Create an event destination. Choose **Your account**, select `checkout.session.completed` and `checkout.session.expired`, then choose **Webhook endpoint**. Enter the printed `https://<static-ip>.sslip.io/stripe/webhook` URL and create it. Reveal the signing secret in the destination details and paste it directly into `~/work/bin/set-env "$ZEN_ENV" STRIPE_WEBHOOK_SECRET`. Use a test API key from the same sandbox. [Stripe webhooks](https://docs.stripe.com/webhooks)
4. **T−45 min** — Run `deploy/deploy.sh` from the repo root. It deploys the template, writes the Standard SecureString `/zen-demo/config`, reads it with decryption and streams it through host-key-verified SSH. Bootstrap builds production Next.js from the selected Git commit, initializes MongoDB and mongot, applies schema, seeds the catalog and orders, writes the Vertex embeddings and waits for both search indexes. The command prints the origin after HTTPS returns HTTP 200. Record the working commit for rollback.
5. **T−25 min** — Configure an SSH alias with the Lightsail private key and AWS-reported host public key, with strict host key checking enabled. Run `ZEN_SSH_TARGET=your-verified-alias deploy/smoke.sh "$ZEN_ORIGIN"` using the printed origin. Smoke creates a disposable buyer and an unpaid hold that expires after 45 minutes. To verify webhook delivery, finish a separate checkout with Stripe test card `4242 4242 4242 4242`, a future expiry and any standard-format CVC. Confirm Stripe shows a `2xx` delivery and the order appears paid in zen.
6. **T−15 min** — Build and install the APK with JDK 17 and Android SDK 36. Open it on the presentation device and verify the deployed page loads over HTTPS.

   ~~~bash
   gradle -p android :app:assembleDemo "-PzenOrigin=$ZEN_ORIGIN"
   adb install -r android/app/build/outputs/apk/demo/app-demo.apk
   ~~~

## Rollback and teardown

Each full deployment generates distinct buyer, seller and admin passwords in the existing `/zen-demo/config` SSM SecureString. Retrieve only the required role's password in a private session. Give seller and admin access to the teacher privately. Keep the parameter contents out of logs, screenshots and hand-in files. The seed container alone mounts the role passwords. Reseeding replaces changed hashes and revokes those sessions. A full redeploy, including a rollback, generates new credentials, so distribute them after the final deployment.

Inspect `sudo cloud-init status --long` and `sudo docker ps -a` if bootstrap fails. Check DNS and `sudo docker logs zen-demo-caddy-1` for HTTPS failures. For a bad application release run `ZEN_REF=<previous-good-deploy-commit> deploy/deploy.sh`, then repeat smoke. Named Docker volumes preserve the database, indexes, photos and certificates. Use a commit with a compatible schema. Rebuild the APK if the origin changes.

After grading, disable or delete the Stripe test destination. From the same AWS profile run `deploy/teardown.sh`, review the account, region and inventory, and answer **y**. The stack deletes the instance, bundled root disk, static IPv4 and budget. The script requests deletion of listed demo snapshots, disks and SSM parameters. Reserve the `zen-demo-` prefix for standalone demo disks and snapshots. Verify deletion in CloudFormation, Lightsail instances, static IPs, disks and both snapshot lists, AWS Budgets and Parameter Store. Remove the demo-only masked dotenv file locally.

## Local rehearsal

Use existing test-mode credentials and absolute file paths. Compose runs the same services and binds Caddy to loopback with a local CA. Keep the same flag exports for deployment and smoke testing. Each flag defaults to 0. The presentation enables all three.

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
