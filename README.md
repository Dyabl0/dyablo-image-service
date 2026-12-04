# Larkspur Edge & Zero Trust Reference Architecture (dyablo.tech)

One-sentence pitch: **A zero-trust, serverless edge image and web delivery platform on Cloudflare that eliminates exposed origin ports and legacy VPNs while enriching product images with cached Workers AI alt-text.**

## Repository Structure
- /part1-connect — Origin server configuration and sanitized cloudflared tunnel config (	tunnel.dyablo.tech & app.dyablo.tech).
- /part2-build — Cloudflare Worker (dyablo-image-service), wrangler.jsonc, package.json, and D1 schema.sql.
- /report — Part 5 Customer Engineer Architecture Report (
eport.md).

## Live URLs
- **Proxied Origin (Full Strict TLS):** https://app.dyablo.tech
- **Cloudflare Tunnel Origin & Protected Admin:** https://app.dyablo.tech / https://app.dyablo.tech/admin
- **Serverless Image & AI Service:** https://images.dyablo.tech
- **Protected Worker Audit Endpoint:** https://tunnel.dyablo.tech

## How Reviewers Can Access Protected /admin Paths
1. Navigate to https://app.dyablo.tech or https://app.dyablo.tech/admin.
2. On the Cloudflare Access login screen, enter your **@cloudflare.com** email address in the **Email** box and click **Send login code** (One-time PIN policy).
3. Enter the 6-digit PIN sent to your inbox to authenticate and inspect the live session and D1 audit payload.

## Running Locally
### Prerequisites
- Node.js 20+ and npm
- Cloudflare account with Wrangler authenticated (
px wrangler login)

### Commands
`ash
cd part2-build
npm install
npx wrangler d1 execute image-metadata-db --local --file=./schema.sql
npx wrangler dev
`
*(Note: No secret API keys are stored in the repository; POLICY_AUD and TEAM_DOMAIN are public identifiers configured in wrangler.jsonc, and R2/D1/AI access uses Wrangler bindings).*
