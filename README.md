# FinWeave — Enterprise Personal Wealth & Multi-Asset Financial Platform

[![Production Web](https://img.shields.io/badge/Production%20Web-finweave.pages.dev-0051C3?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://finweave.pages.dev)
[![API Contract](https://img.shields.io/badge/API%20Contract-FW--API--T1--D1J2--005-blue?style=for-the-badge)](docs/contracts/v2-t1-r5/README.md)
[![Database](https://img.shields.io/badge/PostgreSQL-16%20Serverless%20(Neon)-336791?style=for-the-badge&logo=postgresql&logoColor=white)](docs/data/target-t1/README.md)
[![Runtime](https://img.shields.io/badge/Node.js-%3E%3D24.19-339933?style=for-the-badge&logo=node.js&logoColor=white)](package.json)
[![Zero-Trust Security](https://img.shields.io/badge/Zero--Trust%20MFA-RFC%206238-brightgreen?style=for-the-badge)](docs/requirements/srs.md)
[![Observability](https://img.shields.io/badge/Observability-Grafana%20Cloud%20Loki-F46800?style=for-the-badge&logo=grafana&logoColor=white)](https://honestmeadow1524.grafana.net)

FinWeave is an enterprise-grade financial management and multi-asset wealth tracking system. Built with double-entry general ledger invariants, zero-trust administrative boundaries, real-time market data ingestion (VN30, SJC Gold, Crypto), 3-pass OCR receipt scanning, and AI financial advisory powered by Google Gemini.

---

## 1. System Architecture & Topology

FinWeave operates on a **Modular Monolith** architecture with isolated dual process profiles to enforce strict separation of duties between user transactions and administrative operations.

```mermaid
flowchart TB
    subgraph Clients["Edge & Clients Layer"]
        UserBrowser["User Web Client\n(https://finweave.pages.dev)"]
        AdminBrowser["Admin Ops Portal\n(http://127.0.0.1:4183)"]
    end

    subgraph Edge["Edge Infrastructure (Cloudflare)"]
        CFPages["Cloudflare Pages\nEdge Static Assets & SSR Functions"]
        CFTunnel["Cloudflare Zero-Trust Tunnel\nSecure Ingress (No Public IP)"]
    end

    subgraph Backend["Application Server (Fastify + TypeScript)"]
        UserBackend["User Core Backend\n(Port 4310 | FW_PROFILE=user)\n- Banking, Cards, Ledgers\n- OCR Receipt Pipeline\n- AI Financial Advisory Proxy"]
        OpsBackend["Admin Ops Backend\n(Port 4311 | FW_PROFILE=ops)\n- RBAC & KYC Verification\n- Compliance & Audit Logs\n- TOTP MFA RFC 6238"]
    end

    subgraph DataSubstrate["Persistent Data Substrate"]
        NeonDB[("Neon Cloud PostgreSQL 16\n90 Tables | 10 Schemas\nACID Double-Entry Ledgers\nSHA-256 Invariant Seals")]
        CFD1[("Cloudflare D1 Serverless SQL\nOff-site Disaster Recovery Replica")]
    end

    subgraph ExternalServices["External Providers & Observability"]
        GeminiAPI["Google Gemini 1.5 Pro\nAI Quant & Advisory"]
        MarketFeeds["Market Data Feeds\nVNDirect fInfo (VN30) + CoinGecko (Gold/Crypto)"]
        GrafanaCloud["Grafana Cloud\nLoki Logs & Prometheus Metrics"]
        ResendMail["Resend Email Gateway\nSecurity Alerts & Verification"]
    end

    UserBrowser -->|HTTPS| CFPages
    CFPages -->|Proxy /v2/*| CFTunnel
    CFTunnel -->|HTTP| UserBackend

    AdminBrowser -->|HTTP + TOTP MFA| OpsBackend

    UserBackend -->|User Connection Pool| NeonDB
    OpsBackend -->|Ops Connection Pool| NeonDB

    UserBackend -.->|LLM Orchestration| GeminiAPI
    UserBackend -.->|Market Tickers| MarketFeeds
    UserBackend & OpsBackend -.->|Log & Metric Push| GrafanaCloud
    OpsBackend -.->|Transactional Mail| ResendMail
    NeonDB -.->|AES-256-GCM Backup Drill| CFD1
```

### Core Architecture Highlights

- **Edge Deployment**: Web application hosted on [Cloudflare Pages](https://finweave.pages.dev) with sub-second global caching.
- **Dual Process Profiles**:
  - `FW_PROFILE=user` on port **4310**: Handles personal banking, card balances, cash flow budgets, investment holdings, and OCR parsing.
  - `FW_PROFILE=ops` on port **4311**: Dedicated supervisor daemon with strict RBAC credentials, isolated from end-user execution contexts.
- **ACID Double-Entry Accounting**: Enforces accounting equation balance ($\sum \text{Debit} = \sum \text{Credit}$) verified via `004_ledger_seals.sql` cryptographic hashes.
- **Observability**: Direct streaming of structured JSON telemetry to Grafana Cloud Loki & Prometheus Mimir.
- **Disaster Recovery (DR)**: Automated pipeline compressing PostgreSQL tables to GZIP, encrypted via AES-256-GCM, and replicated to Cloudflare D1.

---

## 2. Prerequisites & Environment

### Software Dependencies
- **Node.js**: `>= 24.19.0` (Native `fetch`, ESM loader, high-performance crypto)
- **Package Manager**: `npm >= 10.x` or `pnpm >= 9.x`
- **Cloudflared CLI**: `2024.x+` (Required for Zero-Trust ingress tunneling)
- **OpenSSL**: For AES-256-GCM key derivation and cryptographic hash validation
- **PostgreSQL**: PostgreSQL 16 compatible database (Hosted on Neon Serverless)

### Recommended Minimum Hardware
| Resource | Minimum | Recommended Production |
| :--- | :--- | :--- |
| **CPU** | 2 vCPU / Cores | 4 vCPU / Cores |
| **Memory (RAM)** | 4 GB | 8 GB |
| **Disk Storage** | 10 GB SSD | 50 GB NVMe SSD |
| **Network** | 50 Mbps broadband | 1 Gbps redundant uplink |

---

## 3. Configuration & Environment Variables

Copy the template configuration file to prepare your environment:

```bash
cp .env.example .env
```

### Key Environment Variables

| Variable | Type | Description | Production Example |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | String | Application environment mode | `production` |
| `FW_PROFILE` | String | Process profile: `user` (Port 4310) or `ops` (Port 4311) | `user` |
| `FW_MODE` | String | Execution mode: `production` enforces real DB & TLS | `production` |
| `FW_PORT` | Number | Local TCP listening port | `4310` |
| `DATABASE_URL` | URI | Primary PostgreSQL connection string with SSL | `postgresql://user:pass@ep-host.neon.tech/finweave?sslmode=require` |
| `OPS_BUSINESS_DATABASE_URL` | URI | Dedicated connection string for Ops role with RBAC | `postgresql://ops:pass@ep-host.neon.tech/finweave?sslmode=require` |
| `SESSION_SECRET` | String | 32-byte secret for cryptographic session signing | `[32-byte-hex-string]` |
| `CSRF_SECRET` | String | 32-byte secret for anti-CSRF token verification | `[32-byte-hex-string]` |
| `REPLAY_KEY` | Hex | 64-character hex key for AES-256 anti-replay nonce protection | `[64-hex-characters]` |
| `GRAFANA_CLOUD_LOKI_URL` | URL | Remote write endpoint for Grafana Loki log ingestion | `https://insight-logs-prod-ap-southeast-1.grafana.net/loki/api/v1/push` |
| `GRAFANA_CLOUD_PROM_URL` | URL | Remote write endpoint for Prometheus metric ingestion | `https://prometheus-prod-ap-southeast-1.grafana.net/api/v1/push` |
| `GRAFANA_CLOUD_USER` | Number | Tenant / Instance ID for Grafana Cloud authentication | `1924462` |
| `GRAFANA_CLOUD_API_KEY` | Token | Access Policy token with `logs:write` and `metrics:write` | `glc_...` |
| `GEMINI_API_KEY` | Token | Google Gemini LLM API key for financial advisory & OCR | `AIzaSy...` |
| `RESEND_API_KEY` | Token | Resend API key for security alerts and transactional mail | `re_...` |
| `BACKUP_PASSPHRASE` | String | High-entropy passphrase for AES-256-GCM database backups | `[High-Entropy-Passphrase]` |

> [!CAUTION]
> Never commit `.env`, `.local/`, or credential JSON files to Git. FinWeave enforces strict `.gitignore` patterns.

---

## 4. Operational Runbook

### Step 1: Install Dependencies
```bash
npm install
cd finweave-backend && npm install && cd ..
cd finweave-web && npm install && cd ..
```

### Step 2: Start User Core Backend (Port 4310)
```bash
# Set environment flags
export FW_PROFILE=user
export FW_MODE=production
export FW_PORT=4310
export FW_SECRET_FILE=.local/docker-user-secret.json

cd finweave-backend
node src/runtime/main.ts
```

### Step 3: Establish Cloudflare Zero-Trust Ingress Tunnel
```bash
cloudflared tunnel --url http://127.0.0.1:4310
```
*Copies the assigned tunnel URL (e.g., `https://*.trycloudflare.com`) to Cloudflare Pages Functions proxy configuration.*

### Step 4: Start Administrative Ops Backend (Port 4311)
```bash
export FW_PROFILE=ops
export FW_MODE=production
export FW_PORT=4311
export FW_SECRET_FILE=.local/docker-ops-secret.json

cd finweave-backend
node src/runtime/main.ts
```

### Step 5: Start Admin Ops Portal Frontend (Port 4183)
```bash
cd finweave-web
npm run dev:admin
```
The Admin Portal will be available at `http://127.0.0.1:4183` with **Production Server** indicators active.

---

## 5. Security & Authentication Runbook

### Administrative Login with TOTP MFA (RFC 6238)
1. Navigate to `http://127.0.0.1:4183`.
2. Input credentials:
   - **Email**: `admin@finweave.test`
   - **Password**: *(Configured in `.local/admin-credentials.json`)*
3. When prompted for the **6-digit TOTP MFA code**, generate the live code in your terminal:
   ```bash
   node tools/get-mfa.mjs
   ```
4. Enter the generated 6-digit code. The session establishes an HTTP-only secure cookie with CSRF double-submit protection.

### Database Health & Integrity Verification
To verify real-time Neon PostgreSQL 16 connectivity and ledger entry counts:
```bash
node tools/demo-query-db.mjs
```

### Disaster Recovery & Database Snapshot Drill
To execute a zero-knowledge, encrypted database backup and verify cloud replication:
```bash
node tools/setup-step6-backup.mjs
```
- Performs a live snapshot of ledger tables.
- Encrypts payload with `AES-256-GCM` using `BACKUP_PASSPHRASE`.
- Conducts an automated decryption & schema integrity drill.
- Synchronizes encrypted chunks to Cloudflare D1.

---

## 6. Observability & Monitoring

### Grafana Cloud Telemetry Setup
FinWeave streams logs and metrics directly to Grafana Cloud.

1. **Access Policy Configuration**:
   - Navigate to **Administration > Users and Access > Cloud Access Policies**.
   - Create a policy with the following scopes:
     - `logs`: Select **Read** and **Write**.
     - `metrics`: Select **Read** and **Write**.
2. **Token Generation**:
   - Generate a token (`glc_...`) under the created policy and assign it to `GRAFANA_CLOUD_API_KEY`.
3. **Log Exploration**:
   - Open Grafana Cloud Explore and query logs using LogQL:
     ```logql
     {service_name="finweave-core"} |= "error"
     ```

---

## 7. Troubleshooting & Incident Response

| Symptom | Root Cause | Remediation |
| :--- | :--- | :--- |
| `EADDRINUSE: port 4310 / 4311` | A dangling node process is binding to the port. | Run `Get-Process node \| Stop-Process` (Windows) or `killall node` (Unix). |
| `403 Forbidden` on Admin Login | CSRF token missing or Origin header mismatch. | Ensure accessing via `http://127.0.0.1:4183` which proxies requests to `4311` with rewritten headers. |
| `MFA Invalid Token` | Server and client clock skew exceeds 30 seconds. | Resynchronize system clock using NTP: `w32tm /resync` or execute `node tools/get-mfa.mjs` immediately. |
| `Postgres Connection Refused` | Neon database branch suspended or SSL missing. | Verify `sslmode=require` in `DATABASE_URL` and confirm Neon console status is active. |

---

## 8. Repository Structure

```
finweave/
├── finweave-backend/          # Modular Monolith Fastify API service
│   ├── src/
│   │   ├── modules/           # Banking, Cash, Ingestion, Market, AI modules
│   │   └── runtime/           # Dual profile bootstrap (user vs ops)
│   └── tests/                 # Automated unit, integration, and security tests
├── finweave-web/              # React 19 + TypeScript + Tailwind UI
│   ├── src/                   # End-user financial portal & PWA components
│   ├── admin/                 # Dedicated Ops Portal with TOTP MFA & Audit
│   └── functions/             # Cloudflare Pages edge proxy functions
├── docs/                      # Enterprise 6-Tier Engineering Documentation
│   ├── product/               # PRD, Scope, 44 Business Rules, AI Agent Spec
│   ├── requirements/          # SRS, Context Model, 41 Acceptance Criteria
│   ├── architecture/          # ADR-001..020, Deployment Topology, C4 diagrams
│   ├── contracts/             # Versioned OpenAPI specifications (API001..005)
│   ├── data/                  # D1 + J2 Data Dictionary, 90 SQL Schemas, Ledger Seals
│   └── operations/            # Disaster Recovery, Runbooks, Deployment Guides
└── tools/                     # Operational automation scripts (MFA, Backup, DB queries)
```

---

## 9. License & Governance

Proprietary enterprise financial software. All rights reserved © 2026 FinWeave Technologies. Distributed strictly under authorized operational agreements.
