**Larkspur Edge Modernization & Zero Trust Architecture**  
**Prepared for:** Larkspur Leadership & Engineering  
**Live Environment:** dyablo.tech (app.dyablo.tech, tunnel.dyablo.tech, images.dyablo.tech)  
**Zero Trust Organization:** ://cloudflareaccess.com

---

**1\. Architecture Overview**  
Larkspur’s architecture consolidates public web delivery, serverless AI media processing, edge security, and private administrative access onto Cloudflare’s Connectivity Cloud—eliminating exposed origin firewall ports and legacy VPN infrastructure.  ***** SEE Project Diagram.jpg in Report Folder for clearer picture. ****
text  
\====================================================================================================  
                                    CLOUDFLARE GLOBAL EDGE (330+ CITIES)  
  \[DDoS Mitigation\] \-\> \[Managed & Custom WAF\] \-\> \[Rate Limiting\] \-\> \[Cloudflare Access / Gateway\]  
\====================================================================================================

         \|                                  \|                                   \|  
 (1) Shopper Image Request         (2) Employee / Reviewer             (3) Engineer Private Access  
   GET /img/:name                    /admin & /admin/audit               Cloudflare One Agent (WARP)

         \|                                  \|                                   \|  
         v                                  v                                   v  
\+--------------------+           \+---------------------+             \+-----------------------+

\| images.dyablo.tech \|           \|  Cloudflare Access  \|             \| Cloudflare Gateway    \|  
\| Cloudflare Worker  \|           \| \- Google IdP (Owner)\|             \| \- Network: 10.108.0.2 \|  
\|                    \|           \| \- OTP (@cloudflare) \|             \|   port 22 (Identity)  \|  
\| 1\. Cache API check \|           \+---------------------+             \| \- DNS: Block list     \|  
\|    (HIT \-\> return) \|                      \|                        \+-----------------------+  
\| 2\. R2 Binding      \|                      v                                   \|  
\|    (Private Bucket)\|           \+---------------------+                        \|  
\| 3\. D1 SQLite Lookup\|           \| Worker JWT Verify   \|                        \|  
\| 4\. Workers AI      \|           \| (jose RS256 \+ AUD)  \|                        \|  
\|    (Alt-Text Gen)  \|           \+---------------------+                        \|  
\| 5\. ctx.waitUntil() \|                      \|                                   \|  
\+--------------------+                      \+-----------------+-----------------+  
                                                              \|  
                              \+-------------------------------+-------------------------------+

                              \| (4A) Proxied HTTPS            \| (4B) Outbound-Only Tunnel     \|  
                              \| Full (Strict) \+ Origin CA     \| cloudflared (Zero Open Ports) \|  
                              v                               v                               \|  
                    \+-------------------+           \+-----------------------------------+     \|

                    \| app.dyablo.tech   \|           \| tunnel.dyablo.tech & Private VPC  \|     \|  
                    \| DigitalOcean VM   \|           \| DigitalOcean Droplet (10.108.0.2) \|     \|  
                    \| Public Firewall:  \|           \| \- Web app on localhost            \|     \|  
                    \| Cloudflare IPs    \|           \| \- SSH on 10.108.0.2:22 (VPC only) \|     \|  
                    \+-------------------+           \+-----------------------------------+-----+  
Use code with caution.  
**Where Each Security Control Sits**

1. **Network & Edge Layer:** Unmetered DDoS protection, Managed WAF (zero-day ruleset), Custom WAF (method & path-traversal blocking), and Rate Limiting (/img/ burst protection) inspect every request before compute or origin resources are touched.  
2. **Identity Layer (Web):** Cloudflare Access intercepts /admin on both tunnel.dyablo.tech and images.dyablo.tech at the edge, enforcing Google OAuth for Larkspur administrators and One-time PIN for @cloudflare.com reviewers.  
3. **Application Layer (Worker):** dyablo-image-service cryptographically verifies the Cf-Access-Jwt-Assertion RS256 signature and aud claim via jose, disables workers.dev routing, queries D1 with parameterized statements, and reads R2 via private bindings.  
4. **Origin & Private Network Layer:** The DigitalOcean firewall blocks direct public IP access (159.65.191.234); app.dyablo.tech enforces **Full (strict)** TLS with an Origin CA certificate; tunnel.dyablo.tech and private SSH (10.108.0.2:22) connect exclusively through outbound-only cloudflared (dyablo-tunnel).

---

**2\. Why These Products**

| Cloudflare Product | Why It Was the Right Tool for Larkspur | What Larkspur Would Have Used Without Cloudflare |
| ----- | ----- | ----- |
| **DNS & CDN Proxy** | Absorbs global traffic spikes and hides origin IPs behind Cloudflare’s anycast network with zero code changes. | AWS Route 53 \+ CloudFront or Fastly CDN configuration. |
| **Full (Strict) TLS \+ Origin CA** | Encrypts traffic end-to-end and validates origin identity without paying for or rotating public leaf certificates. | Let’s Encrypt certbot cron jobs or paid DigiCert/Sectigo certificates on every origin server. |
| **Cloudflare Tunnel (cloudflared)** | Exposes web and private VPC services via outbound-only connections with zero open inbound firewall ports. | Bastion/jump hosts, AWS NAT Gateways, reverse SSH tunnels, or public load balancers with IP allowlists. |
| **Cloudflare Workers** | Runs routing, caching, JWT validation, and AI orchestration in \<1 ms startup time across 330+ cities with no servers to patch. | Containerized Node.js/Python microservices on ECS/Kubernetes \+ API Gateway. |
| **Cloudflare R2** | Stores product images privately with zero egress fees and direct sub-millisecond Worker bindings. | AWS S3 with IAM bucket policies, signed URLs, and recurring egress bandwidth charges. |
| **Cloudflare D1** | Provides serverless SQLite metadata persistence right alongside the Worker without connection-pooling overhead. | Managed RDS/Aurora PostgreSQL \+ connection pooler (PgBouncer/RDS Proxy). |
| **Workers AI** | Runs multimodal vision inference (llama-3.2-11b-vision-instruct) directly on Cloudflare’s edge network via a simple binding. | Self-hosted GPU instances or external third-party vision API keys, billing, and cross-network latency. |
| **Cache API** | Caches generated image \+ X-Alt-Text responses at the local edge colo so repeat shopper views cost zero AI neurons. | Redis/ElastiCache cluster or custom Varnish caching tier. |
| **Cloudflare Access** | Adds identity-aware SSO/OTP authentication in front of internal /admin endpoints without writing auth middleware. | Custom OAuth2 proxy, Okta/Auth0 integration code, or IP-restricted VPN access. |
| **WAF & Rate Limiting** | Blocks exploit payloads, invalid HTTP methods, and scripted AI-endpoint scraping at the edge before Worker invocation. | AWS WAF \+ custom API Gateway throttling rules \+ third-party bot/DDoS appliance. |
| **Cloudflare One (WARP \+ Gateway)** | Replaces legacy VPNs by routing private VPC SSH (10.108.0.2:22) and enforcing DNS/network policies on enrolled devices. | OpenVPN / WireGuard concentrators, split-tunnel route scripts, and separate Cisco Umbrella DNS filtering. |

---

**3\. Defense in Depth**

* **Origin Cloud Firewall Lockdown** → Blocks direct-to-IP (159.65.191.234) traffic bypassing Cloudflare → **Guarantees all traffic passes through edge WAF and Access policies.**  
* **Full (Strict) TLS \+ Origin CA Cert** → Prevents man-in-the-middle interception or origin spoofing between Cloudflare and origin → **Protects data integrity and customer trust.**  
* **Outbound-Only Cloudflare Tunnel** → Eliminates open inbound ports (80/443/22) on the origin → **Shrinks external attack surface to zero.**  
* **Cloudflare Free Managed WAF** → Blocks high-severity zero-day exploits (e.g., Log4j JNDI probes) at the edge → **Prevents remote code execution without emergency origin patching.**  
* **Custom WAF Rule (Method & Traversal Block)** → Rejects non-GET/HEAD requests and .. path traversal probes on images.dyablo.tech → **Stops automated vulnerability scanners and malformed R2 key probing.**  
* **Rate Limiting (10 req / 10s on /img/)** → Caps burst requests to the uncached Workers AI vision endpoint → **Prevents runaway AI neuron consumption and guarantees availability for real shoppers.**  
* **Cloudflare Access (Google IdP \+ OTP)** → Blocks unauthenticated users from /admin endpoints before Worker/origin execution → **Protects sensitive inventory and operational telemetry.**  
* **Cryptographic RS256 \+ aud JWT Verification (jose)** → Prevents header spoofing and cross-application token replay (workers\_dev: false) → **Enforces zero-trust cryptographic verification inside application code.**  
* **Parameterized D1 Prepared Statements** → Separates SQL logic from user-supplied image names → **Eliminates SQL injection vulnerabilities.**  
* **Cloudflare One \+ Gateway Policies** → Restricts private VPC SSH (10.108.0.2:22) to enrolled, identity-verified devices and blocks risky DNS domains → **Retires legacy VPN attack surfaces while enforcing corporate policy.**

---

**4\. Implementation and Evidence**  
**Part 1: Origin Connectivity & Lockdown**

1. Configured dyablo.tech on Cloudflare with DNS proxy enabled for app.dyablo.tech (159.65.191.234), set SSL/TLS encryption mode to **Full (strict)**, and installed a Cloudflare Origin CA certificate on the DigitalOcean Droplet.  
2. Installed cloudflared (dyablo-tunnel, Replica ID 5bac6fe8-d5eb-4c23-b30a-abbd4206793c) on the Droplet to publish tunnel.dyablo.tech over outbound connections, forwarding Cloudflare identity headers (Cf-Access-Authenticated-User-Email) to /admin.  
3. Locked down the DigitalOcean Cloud Firewall so direct requests to 159.65.191.234 time out while proxied traffic succeeds.  
   * *\[Insert Screenshot: SSL/TLS Full (strict) overview & dyablo-tunnel Healthy status\]*

**Part 2: Serverless Image & AI Service (images.dyablo.tech)**

1. Created private R2 bucket product-images (uploaded 4 product assets) and D1 database image-metadata-db (schema.sql with images table).  
2. Built dyablo-image-service Worker in TypeScript (src/index.ts):  
   * Checks caches.default (X-Cache-Status: HIT on repeat requests).  
   * On MISS, reads binary object from env.IMAGES\_BUCKET, checks D1 for existing alt\_text, and calls @cf/meta/llama-3.2-11b-vision-instruct if absent.  
   * Degrades gracefully to "Product image (description temporarily unavailable)" if Workers AI hits neuron limits or errors, and persists metadata/cache asynchronously via ctx.waitUntil().  
3. Implemented GET /admin/audit returning real-time session identity, edge colo (EWR), and D1 inventory.  
   * *\[Insert Screenshot: Response headers showing X-Cache-Status: MISS \-\> HIT and X-Alt-Text\]*

**Part 3: Zero Trust & Application Security**

1. Configured Cloudflare Access applications protecting /admin on tunnel.dyablo.tech and images.dyablo.tech with two policies: dyablonsk@gmail.com via **Google** and @cloudflare.com via **One-time PIN**.  
2. Added jose RS256 signature, iss, exp, and aud verification to /admin/audit in src/index.ts and set "workers\_dev": false in wrangler.jsonc.  
3. Deployed **Cloudflare Free Managed Ruleset**, **Custom WAF Rule** ((http.host eq "images.dyablo.tech" and not http.request.method in {"GET" "HEAD"}) or (http.request.uri.path contains "..") → Block), and **Rate Limiting Rule** (http.host eq "images.dyablo.tech" and starts\_with(http.request.uri.path, "/img/"), 10 req / 10s per IP → Block).

**Live CLI Verification Evidence (Part 3):**  
text  
1\. Managed WAF (Log4j probe)        \-\> HTTP 403  
2\. Zero Trust Access (/admin/audit) \-\> HTTP 302  
3a. Custom WAF (POST method)        \-\> HTTP 403  
4\. Rate Limit test \#1..\#10          \-\> HTTP 200  
4\. Rate Limit test \#11..\#13         \-\> HTTP 429  
Tunnel Access (/admin)              \-\> HTTP 302  
Use code with caution.  
Authenticated GET https\://dyablo.tech returned HTTP 200 with "verified": true, "email": "dyablonsk@gmail.com", "sub": "05106b58-91a6-51a2-8c5a-ed1ffa8b5f1a", and all 4 processed images in D1.

* *\[Insert Screenshot: Cloudflare Security \> Events showing Managed WAF, Custom WAF, and Rate Limiting Block events\]*

**Part 4 (Option B): Zero Trust VPN Replacement**

1. Advertised private VPC IP 10.108.0.2/32 through dyablo-tunnel, removed 10.0.0.0/8 from WARP Split Tunnel excludes, and enabled Secure Web Gateway Proxy (TCP/UDP/ICMP).  
2. Created Gateway **Network Policy** allowing 10.108.0.2:22 (SSH) for dyablonsk@gmail.com and Gateway **DNS Policy** blocking example.org.

**Live Side-by-Side Proof (Allowed vs. Blocked User):**

* **Allowed User (Cloudflare One Agent Connected, InterfaceAlias: CloudflareWARP, 172.16.0.2):**  
  * Test-NetConnection \-ComputerName 10.108.0.2 \-Port 22 → **TcpTestSucceeded : True**  
  * nslookup google.com → 142.251.45.206 (**Allowed**)  
  * nslookup example.org → :: / 0.0.0.0 (**Blocked by Gateway DNS**)  
* **Blocked / Unenrolled User (Cloudflare One Agent Disconnected, InterfaceAlias: Ethernet, 192.168.1.140):**  
  * Test-NetConnection \-ComputerName 10.108.0.2 \-Port 22 → **TcpTestSucceeded : False (TimedOut)**  
  * *\[Insert Screenshot: Zero Trust \> Logs \> Gateway \> Network & DNS showing Allow and Block logs\]*

---

**5\. The Customer's View (Larkspur)**  
**How Larkspur’s Team Will Experience Adopting This**

* **Immediate wins without a rewrite:** DNS proxy, WAF, Rate Limiting, and Cloudflare Access wrap Larkspur’s existing origin immediately, while the new image service deploys cleanly as a self-contained Worker without disrupting existing checkout or catalog services.  
* **Single control plane:** Instead of juggling separate consoles for CDN, WAF, object storage, serverless compute, IAM/SSO, and VPNs, engineering and security teams manage policies, logs, and analytics in one dashboard.

**What Would Worry Larkspur (and How to Address It)**

1. **"What happens if Workers AI hits rate/neuron limits or slows down image loads?"**  
   * *Mitigation:* D1 caches generated alt-text permanently per image, Cache API serves repeat requests from the edge in milliseconds without invoking AI, and the Worker includes an automatic graceful fallback header so shoppers always see the product image even during an AI outage.  
2. **"Are we locking ourselves into proprietary storage or databases?"**  
   * *Mitigation:* R2 exposes an S3-compatible API with zero egress fees (making data exit free), D1 uses standard SQLite SQL, and Workers run standard Web APIs (fetch, Request, Response, Web Crypto).  
3. **"Will employees push back against replacing our VPN with Cloudflare One?"**  
   * *Mitigation:* Cloudflare One runs silently in the system tray, authenticates via Larkspur’s existing Google Workspace SSO, and eliminates VPN gateway bottlenecks by routing internet traffic directly to the nearest Cloudflare edge.

**Next Cloudflare Products & Use Cases to Raise With Larkspur**

1. **Cloudflare Images:** Automatically resize, crop, and convert product photos to WebP/AVIF on the fly for mobile vs. desktop shoppers, cutting page weight and improving Core Web Vitals.  
2. **AI Gateway:** Place AI Gateway in front of Workers AI calls for token/neuron analytics, semantic caching, rate controls, and automatic fallback to external vision models if needed.  
3. **Cloudflare Turnstile & Bot Management:** Protect checkout, login, and promotional inventory drops from credential stuffing and scalper bots without frustrating shoppers with visual CAPTCHAs.

---

**6\. Decision Log**

| Decision | Alternatives Considered | Why I Chose This | What I Would Do Differently in Production |
| ----- | ----- | ----- | ----- |
| **1\. Cryptographic JWT verification (jose RS256 \+ aud) \+ workers\_dev: false** | Trusting Cf-Access-Authenticated-User-Email header alone, or decoding JWT payload without signature/audience checks. | Plain headers can be spoofed if a route bypasses Access; checking aud stops tokens from *other* Access apps on the account from replaying against images.dyablo.tech. | Rotate JWKS cache gracefully on key rollover (kid miss) and enforce role/group claims (groups) for fine-grained RBAC. |
| **2\. Cache API \+ D1 \+ ctx.waitUntil() \+ graceful AI fallback** | Running Workers AI synchronously on every request, or failing with HTTP 500 if AI errors. | Vision inference is expensive and slow; caching in D1 \+ Cache API ensures AI runs once per image, ctx.waitUntil() keeps responses fast, and fallback text protects shopper UX. | Upgrade to Workers Paid \+ **AI Gateway** and push failed D1/AI writes to **Cloudflare Queues** for background retry. |
| **3\. Outbound cloudflared Tunnel for /admin & private SSH (10.108.0.2/32)** | Opening port 22 / 443 publicly with IP allowlists or deploying an OpenVPN server. | Zero open inbound ports eliminates port scanning and VPN concentrator maintenance while tying SSH directly to Cloudflare One identity. | Run **two cloudflared replicas** across separate hosts/containers for high-availability failover and add automated Device Posture checks (disk encryption \+ EDR). |
| **4\. Edge Rate Limiting (10 req / 10s) on /img/** | Relying solely on Worker-level rate limiting or leaving /img/ unthrottled. | Edge rate limiting drops abusive bursts *before* Worker invocation or Workers AI neuron consumption occurs. | Tune per-path thresholds (higher burst allowance for cached CDN hits vs. strict limits on uncached cache misses) and manage rules via **Terraform**. |

---

**7\. What Broke (and How It Was Diagnosed & Fixed)**

1. **Access JWT Audience (aud) Mismatch (HTTP 403 unexpected "aud" claim value):**  
   * *What broke:* After wiring jose JWT verification into /admin/audit, authenticated requests to https\://dyablo.tech failed with 403: unexpected "aud" claim value.  
   * *Diagnosis:* Inspected the live CF\_Authorization cookie JWT payload in PowerShell and discovered images.dyablo.tech had its own unique 64-character aud claim (b6c3d9d2...), whereas I had initially pasted the aud tag from the tunnel.dyablo.tech Access application (fbd8fe6a...).  
   * *Fix:* Updated POLICY\_AUD in wrangler.jsonc to b6c3d9d28c232a7fbcc7d8e5fbeedf744e6656af4c3c2553bb2f1772193176b5, redeployed via npx wrangler deploy, and confirmed /admin/audit returned HTTP 200 with "verified": true (and immediately revoked the exposed test token).  
2. **Gateway DNS Policy Not Blocking example.org:**  
   * *What broke:* After creating the Gateway DNS policy to block example.org, nslookup example.org routed through 127.0.2.2 still returned real IP addresses (104.20.26.136).  
   * *Diagnosis:* Verified WARP Service Mode was active (127.0.2.2 answered), then checked Gateway DNS rule evaluation order—another rule positioned above the new Block rule matched first and allowed the query.  
   * *Fix:* Moved the Block Test Domain DNS policy to **position \#1** at the top of the Gateway DNS rule list, waited for edge propagation, and verified nslookup example.org returned 0.0.0.0 and ::.  
3. **WAF Expression Syntax & Path Normalization:**  
   * *What broke:* Saving the Rate Limiting expression http.request.uri.path starts\_with "/img/" threw a filter parsing error, and testing \--path-as-is /img/../secret.jpg returned 404 instead of 403.  
   * *Diagnosis:* Cloudflare’s Ruleset Engine requires function syntax (starts\_with(field, value)) rather than an infix operator, and Cloudflare’s edge normalizes /img/../secret.jpg to /secret.jpg prior to WAF evaluation.  
   * *Fix:* Updated the Rate Limiting expression to http.host eq "images.dyablo.tech" and starts\_with(http.request.uri.path, "/img/"), which deployed cleanly and triggered HTTP 429 on burst request \#11.

---

**8\. Learning and AI Use**

* **Knowledge Gaps & How I Filled Them:**  
  * *Cryptographic Access JWT Validation in Workers:* I knew Cloudflare Access injects identity headers, so I used Cloudflare’s Zero Trust documentation and the jose library (createRemoteJWKSet \+ jwtVerify) to verify RS256 signatures and aud claims rather than trusting plain headers.  
  * *Cloudflare Ruleset Engine & Gateway Precedence:* Learned through hands-on testing how Cloudflare’s expression parser formats functions (starts\_with(...)), how edge path normalization interacts with WAF rules, and how top-down rule ordering governs Gateway DNS policies.  
* **AI Tools Used & Where They Helped:**  
  * Used conversational AI to scaffold the TypeScript Worker boilerplate (R2 \+ D1 \+ Workers AI \+ Cache API with ctx.waitUntil()), generate PowerShell verification loops, and structure customer-facing documentation.  
* **Where AI Was Wrong / Overridden:**  
  * *Shared AUD Assumption:* AI initially assumed both tunnel.dyablo.tech and images.dyablo.tech shared a single Access application AUD tag (fbd8fe6a...). When jwtVerify rejected the token, I decoded the live CF\_Authorization cookie to extract the true images AUD (b6c3d9d2...) and updated wrangler.jsonc.  
  * *WAF Filter Syntax:* AI initially suggested infix http.request.uri.path starts\_with "/img/", which failed Cloudflare’s expression parser; I overrode it with the required function syntax starts\_with(http.request.uri.path, "/img/").

---

**9\. Feedback on This Assessment**  
This assessment mirrors real-world Customer Engineer work exceptionally well—combining infrastructure lockdown, serverless edge development, Zero Trust identity verification, and executive communication rather than isolated trivia. One helpful clarification for future candidates on the Free plan is noting that the **Cloudflare Free Managed Ruleset** is active automatically (while full OWASP/Cloudflare Managed Rulesets require Pro+), and reminding candidates that separate Access applications generate distinct aud tags.  
