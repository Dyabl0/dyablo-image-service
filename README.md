# Larkspur Edge Modernization & Zero Trust PoC (dyablo.tech)

A zero-trust edge architecture and AI-powered serverless image service built on Cloudflare Workers, R2, D1, Workers AI, Cloudflare Tunnel, WAF, and Cloudflare One.

## Live Environment URLs
* **Proxied Origin App (Full Strict TLS):** https://app.dyablo.tech
* **Protected Origin Admin:** https://tunnel.dyablo.tech/admin
* **Cloudflare Tunnel Origin:** https://tunnel.dyablo.tech
* **Serverless AI Image Service:** https://images.dyablo.tech/img/:name
* **Protected Image Audit Endpoint:** https://images.dyablo.tech/admin/audit

## How Reviewers Can Access Protected /admin Endpoints
Both https://tunnel.dyablo.tech/admin and https://images.dyablo.tech/admin/audit are protected by **Cloudflare Access**:
1. Navigate to either admin URL above.
2. Select **One-time PIN** on the Cloudflare Access login screen.
3. Enter any **@cloudflare.com** email address and submit the 6-digit code sent to your inbox.

## Running Locally

### Prerequisites
* Node.js (v20+) & npm
* Cloudflare account with Wrangler CLI authenticated (npx wrangler login)

### Part 1: Origin Server (/part1-connect)
1. Navigate to /part1-connect and start the origin server (listens locally on localhost behind cloudflared).
2. To run the tunnel locally, supply your own tunnel credentials JSON outside the repository and run:
   ``bash cloudflared tunnel --config config.yml run``

### Part 2: Cloudflare Worker Image Service (/part2-build)
1. Install dependencies:
   ```bash
   cd part2-build
   npm install
   ```
2. Initialize the local D1 SQLite database:
   ```bash
   npx wrangler d1 execute image-metadata-db --local --file=./schema.sql
   ```
3. Run the Worker locally:
   ```bash
   npx wrangler dev
   ```
   *(Note: When running locally via wrangler dev, Cf-Access-Jwt-Assertion headers are not injected by the Cloudflare edge unless supplied manually in test requests.)*
