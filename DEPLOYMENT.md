# Future AWS deployment

This is a runbook for a future, separately approved deployment. The repository was built and exercised locally. AWS pricing and console guidance were reviewed on 12 December 2026. The Linux host, TLS connection and AWS provisioning steps have yet to be exercised.

## 1. Use one Lightsail instance

```text
Organizer and guests
  → HTTPS on your DNS hostname
  → Caddy on one Amazon Lightsail Linux instance
  → Node 24 on loopback, serving both React and /api
  → SQLite on the instance's durable system disk
```

| Component | Role |
|---|---|
| Amazon Lightsail Linux/Unix instance | The only required AWS hosting service. Its SSD holds the database and release files. |
| Lightsail static IPv4 | Use an attached address for stable public DNS. Choose a dual-stack bundle if you need public IPv4. Verify the address price and attachment terms for the chosen plan. |
| AWS Billing and Cost Management with Budgets | Set up before provisioning to monitor expected spend and receive email alerts. |
| Existing domain and DNS provider | Public hostname for browser-trusted HTTPS. Use an existing zone when possible. Registering a domain and moving DNS to AWS are optional and may cost extra. |
| Caddy, Node.js and SQLite | Software on the same instance. No load balancer, separate database, storage bucket, AWS access key or AI provider is required for the application. |
| Lightsail snapshots | Optional paid backup mechanism. Keep an encrypted, tested off-instance database backup either way. |

The app can run in this design without changing its storage layer. Keep one Node process active per database. This design suits a small demo or a single wedding workspace. The organizer signs in with one shared HTTP Basic credential, and the app has no high-availability failover or individual organizer accounts. [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)

## 2. Confirm permissions, region and costs

1. Use an AWS account you are authorized to manage. Protect the root user with MFA and use a named, MFA-protected identity for routine work. AWS documents broad Lightsail permissions for console access. Have an authorized operator use a temporary Lightsail provisioning role for the console steps, and remove that assignment afterward. For ongoing API access, scope permissions to supported resource ARNs, tags and the operations required. Ask an account administrator to delegate billing read and budget creation separately. The Linux app account needs local filesystem access only. [Lightsail IAM policy guidance](https://docs.aws.amazon.com/lightsail/latest/userguide/security_iam_id-based-policy-examples.html) · [AWS IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
2. Pick a region close to the event and consistent with your guest-data requirements. Verify Linux image and plan availability, bundled transfer, overage rates and applicable tax. Record region, instance name and owner in a private operations note.
3. In the account’s Billing and Cost Management console, check **Free Tier**, credits and the selected account plan. Service availability on the Free plan indicates that the service can be used under the plan’s terms. The invoice depends on bundle, eligibility, offer duration, usage and credits. Check Lightsail plan eligibility for this specific account before creating anything. If the plan does not allow the chosen resource, pause before any upgrade. [AWS Free Tier](https://aws.amazon.com/free/) · [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)
4. Open **Billing and Cost Management → Budgets → Create budget**. Choose a cost budget with a low monthly amount you can afford. Add email alerts for actual and forecasted spend at useful thresholds, for example at 50%, 80% and 100% of your own cap where supported. Consider a separate zero-spend alert if expecting a promotional trial. Confirm recipients and review Free Tier usage alerts. Budget notifications can lag and do not shut resources down. Check current AWS Budgets charges if enabling actions or other paid features. [Create an AWS budget](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-create.html) · [Track Free Tier usage](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/tracking-free-tier-usage.html)

Expected result: you know the estimated monthly bill without credits, the date eligibility ends, and who receives the alerts and closes the instance.

## 3. Create and network the instance

1. In [Lightsail](https://lightsail.aws.amazon.com/), choose **Instances → Create instance**. Select the approved region and availability zone. Choose **Linux/Unix → OS Only**, with a supported Ubuntu LTS image. Choose one small dual-stack bundle with enough memory for a Node worker and package build. Start your estimate with a 1 GB or 2 GB bundle. Select a plan only after verifying its current memory, disk, transfer and account eligibility. Label the instance so you can find it in billing and cleanup. Wait for **Running**. [Create a Linux instance](https://docs.aws.amazon.com/lightsail/latest/userguide/getting-started-with-amazon-lightsail.html)
2. Use **Networking → Create static IP**, select the same region and attach it to this instance. In your existing DNS provider, point the intended hostname’s A record to that address. Publish an AAAA record only if IPv6 is configured and verified. Expected result: the hostname resolves to the instance and the static IPv4 shows as attached. [Lightsail static IP instructions](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-create-static-ip.html)
3. On the instance’s **Networking** tab, allow TCP 80 and 443 for the public frontend and ACME certificate challenges. Restrict SSH on TCP 22 to the authorized operator’s IP range, or use the Lightsail browser SSH option with its documented firewall settings. Review IPv4 and enabled IPv6 rules. Keep port 4173 closed to the internet. [Lightsail firewall guidance](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-editing-firewall-rules.html)

## 4. Install and build a release

Set up a non-root service user and install Node 24 LTS, npm and Caddy with trusted installers for the chosen OS. Transfer a trusted copy of the verified source and its lockfile from the local repository. Keep versioned release directories and a separate data directory writable by the service user. Exclude the local database, secret files, logs, cached packages and generated browser artifacts from the transfer.

From the release root, run the same dependency installation and build commands verified locally:

```sh
npm ci
npm run build
```

Expected result: the client build writes `dist/index.html` and its assets. The server runs the TypeScript source directly on Node 24. An npm registry connection is needed for a fresh package install, and the running app itself operates without an external API.

## 5. Configure environment and storage

Use a protected systemd environment file outside the release directory. The secret file should be readable only by the appropriate system administrator. Keep it out of Git and out of shell history. Set these environment variable names for the Node service.

| Name | Purpose |
|---|---|
| `HOST` | Keep Node bound to loopback. |
| `PORT` | Match the Caddy upstream. The repository default is 4173. |
| `PUBLIC_ORIGIN` | Exact HTTPS origin shown in the browser, with scheme and hostname. Omit any trailing slash or path. |
| `ORGANIZER_USERNAME` | Optional organizer user name. |
| `ORGANIZER_PASSWORD` | Required for hosted mode. Use a unique generated password of at least 16 characters. |
| `DB_PATH` | Absolute path on durable disk, outside the versioned source release. SQLite must be able to write both the file and its containing directory. |
| `SEED_DEMO` | Controls first-start sample data. Enable for a synthetic smoke test. Set to false before the first startup of a new database intended for a real event. |

Use a separate demo database for smoke testing. Startup creates SQLite schema version 1 automatically, with the wedding state, version history and audit tables. There is no separate migration command in this release. Before changing releases, stop Node cleanly and take a consistent copy of the database plus any remaining SQLite sidecar files, or use SQLite’s online backup mechanism. Keep a private encrypted copy off-instance, test restoring it separately, and choose a retention period. A Lightsail instance snapshot includes whatever secrets and personal data are on its disk, so restrict snapshot permissions as well.

## 6. Start the service and enable HTTPS

Configure a systemd service to run as the non-root app user. Set its working directory to the release root, load the protected environment file, use the installed npm executable, and enable restart on failure. Its application start command is the one verified locally:

```sh
npm start
```

Before adding public traffic, check the service logs and request its loopback health endpoint at `/api/health`. A successful response contains a `status` of `ok`. Configure the Caddy site address with your real hostname and proxy to the matching loopback port. The primary directive for the default app port is:

```caddyfile
reverse_proxy 127.0.0.1:4173
```

With a valid public DNS name and reachable challenge ports, Caddy obtains and renews a browser-trusted certificate and redirects HTTP to HTTPS. Keep the default forwarding-header behavior and leave Node on loopback. The app uses the forwarded client address for lookup throttling when behind a local HTTPS proxy. If certificate setup fails, check DNS, both firewall families and Caddy’s journal before reducing protection. [Caddy reverse proxy](https://caddyserver.com/docs/quick-starts/reverse-proxy) · [Automatic HTTPS](https://caddyserver.com/docs/automatic-https)

Expected result: the HTTPS host presents a trusted certificate, the root prompts for organizer credentials, and `/find` loads in a private browser window without organizer authentication.

## 7. Smoke test with synthetic data

1. Check `/api/health` over HTTPS. In a clean browser profile check that an unauthenticated request to `/api/state` receives 401.
2. Log in as organizer. Load the synthetic roster with 400 guests and 40 tables. Generate a plan and confirm 392 seated under the sample RSVP policy. Validate the plan from the Constraints screen.
3. Attempt an illegal edit and confirm the active plan stays unchanged. Preview a cancellation, check disruption, accept it and compare versions.
4. From an unauthenticated window use one guest’s private link. Verify the response includes their name, table, seat and directions. Check that another guest cannot be found by typing a name and that the printable card omits the lookup code.
5. Download an organizer CSV. Restart the application service and verify the active plan persists. Complete a test database backup and restore before entering real data. Replace the synthetic database with a new empty database path for the live event, with sample seeding disabled.

## 8. Observe and troubleshoot

| Symptom | Action |
|---|---|
| 502 from Caddy | Confirm Node is running, the configured port matches the upstream, and the service has the correct working directory. |
| Frontend unavailable | Check that the build created the release’s `dist` directory and the service user can read it. |
| 403 on a form action | Compare `PUBLIC_ORIGIN` character-for-character with the browser’s HTTPS origin. Check proxy forwarding and the hostname. |
| Unexpected or empty roster | Check the absolute database path and the value of `SEED_DEMO` at that database’s first start. |
| Optimizer timeout, partial result or infeasibility | Review HTTP logs, instance memory/CPU and the planner’s diagnostics. Preserve the last active plan while checking constraints and capacity. |
| Lookup 429 | Check that Caddy forwards actual client addresses and that guest traffic arrives through the configured host. |

Use the systemd journal for Node and Caddy and the built-in Lightsail metrics for instance health. Set log retention and monitor free disk, CPU, memory and data transfer. Avoid recording authorization headers, lookup tokens, guest data or relationship notes. External log shipping is optional and can incur extra charges.

## 9. Roll back or remove the deployment

- **Application rollback.** Keep the previous verified source/build pair. Stop the service, back up current data and switch the working directory back to the previous release. Reuse the same database only if the schema is compatible. If restoring an older database, keep a copy of the current file and account for any edits made since backup. Run the smoke checks again. A Lightsail snapshot can restore a new instance if needed. Allow for overlapping instance and snapshot charges during that recovery. [Restore from a Lightsail snapshot](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-create-instance-from-snapshot.html)
- **Shutdown.** Take the agreed encrypted backup and verify it. Remove the DNS record. Delete the Lightsail instance when it is safe to do so. Inspect **Networking**, **Storage** and **Snapshots** for leftover static IPs, disks and snapshots. Release or delete resources you no longer need, and check all regions used. Simply stopping a Lightsail instance may leave billable resources. Review Billing again after charges have had time to post. [Delete a Lightsail instance](https://docs.aws.amazon.com/lightsail/latest/userguide/delete-an-amazon-lightsail-instance.html) · [Lightsail FAQs](https://aws.amazon.com/lightsail/faq/)

## Stop before incurring cost

- [ ] The specific region, bundle, account plan, credits and allowance expiry have been checked in the console.
- [ ] The expected bill without credits includes the instance, storage, snapshots, public IPv4, DNS/domain, logs, data transfer and applicable tax.
- [ ] Actual and forecast alerts are configured, and an owner has approved the estimated recurring cost and scheduled cleanup.
- [ ] There is one Node service using a private durable SQLite file, one valid HTTPS host, no public Node port, constrained SSH, protected credentials and a verified backup route.
- [ ] Synthetic data will be used for public smoke testing. Any later real wedding data has explicit permission, agreed retention and restricted access.
