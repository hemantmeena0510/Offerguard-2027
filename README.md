<div align="center">

# OfferGuard

*Before you pay, check the offer.* · *Risk signals, not a verdict.*

<a href="https://github.com/team-zerolatency01/Offerguard-2027/actions/workflows/ci.yml"><img alt="GitHub Actions CI" src="https://github.com/team-zerolatency01/Offerguard-2027/actions/workflows/ci.yml/badge.svg?branch=main"></a>
<a href="https://offerguard-2027-three.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/Live%20Demo-Open-16a34a"></a>
<a href="https://drive.google.com/drive/folders/1zeg6P_trW5ZTRnH5IHKq93KhbC2VHMXM"><img alt="Demo video" src="https://img.shields.io/badge/Demo%20Video-Watch-ea4335"></a>
<a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
<a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-149eca"></a>
<a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178c6"></a>
<a href="https://tailwindcss.com/"><img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind%20CSS-v4-06b6d4"></a>
<a href="https://supabase.com/"><img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge-3ecf8e"></a>
<a href="https://vercel.com/"><img alt="Vercel" src="https://img.shields.io/badge/Deploy-Vercel-black"></a>

<br />

<img src="./src/assets/offer-radar.jpeg" alt="Dark radar illustration with concentric scan arcs and a red sweep line." width="1000" />

**INCURSION 2027 · Track Firewall Zero · FZ-1**

</div>

## Quick Judge Links

| What | Link |
|---|---|
| **Live production app** | [offerguard-2027-three.vercel.app](https://offerguard-2027-three.vercel.app) |
| **Demo video (3–5 min)** | [Watch the OfferGuard demo](https://drive.google.com/drive/folders/1qx-YsnMsQpeV_aHze1ycaVjl0eUxdrib?usp=sharing) |
| **Hackathon & track** | INCURSION 2027, Dr. D. Y. Patil Institute of Technology, Pune · **Firewall Zero** · **FZ-1: Quishing-to-Incident: Unified Threat Detection Across Phishing, QR Codes, and Log Anomalies** |

## The Problem & Why OfferGuard

Students evaluating internships can encounter convincing recruiter impersonation through WhatsApp, email, links, and QR codes. A fake TCS or Amazon offer may pair a free-mail sender and a lookalike portal with pressure to pay a “refundable ID card” or verification fee—or a `upi://pay` QR that initiates a payment. Checking each artifact in a different tool makes the combined pattern harder to see.

OfferGuard brings four defensive steps into one browser workflow:

1. **Deterministic, explainable scoring** across payment traps, urgency coercion, domain identity, and QR quishing.
2. **Client-side QR and UPI decoding** with `jsqr` and Canvas; the QR image and decoded payload stay in the browser.
3. **Separate URL safety inspection** through the SSRF-hardened Supabase Edge Function.
4. **Anonymous campus signal aggregation** for repeat fingerprints, followed by practical `1930` and `cybercrime.gov.in` triage.

The result is a risk assessment with evidence—not a declaration that an offer is safe or fraudulent.

## System Architecture

```mermaid
flowchart LR
  subgraph browser["Browser (privacy boundary: raw offer text and QR stay local)"]
    offer["Offer text, recruiter email, and entered URL"]
    qr["QR image or pasted QR payload"]
    decoder["Client-side jsqr QR decoder and upi://pay parser"]
    rules["4-layer deterministic rule engine"]
    results["Risk score, explainable signals, and deterministic OG fingerprint"]
    triage["3-path 1930 triage panel"]
    urlOnly["Extracted URL only"]
    offer --> rules
    qr --> decoder --> rules
    rules --> results --> triage
    offer --> urlOnly
  end

  urlOnly -->|optional URL inspection| inspect["Supabase Deno Edge Function (inspect-offer): DNS A/AAAA checks, IPv4/IPv6 private and reserved address blocking, per-redirect validation, maximum 3 redirects, 4-second timeout"]
  inspect -->|inspection status| results

  subgraph database["Supabase Postgres (campus_threat_logs)"]
    rpc["SECURITY DEFINER RPC (increment_threat_hit)"]
    logs["RLS-protected anonymous threat metadata"]
    status["MEDIUM/HIGH repeat fingerprints (3 or more): Spike detected; LOW: Monitoring"]
    rpc --> logs --> status
  end

  results -->|fingerprint and anonymous threat metadata only| rpc
```

### Privacy boundary

Offer text, recruiter email, and QR payload are analyzed in the browser; they are not written to the campus log. The optional URL inspection request is separate and receives the extracted URL. The log stores the deterministic `OG-XXXX-XXXX-XXXX` fingerprint and scan metadata such as vector, score, risk level, campus tag, top signal, hit count, and status. A fingerprint is a repeat-scan key, not a user account or proof of identity.

The local source returns a 12-hex-character fingerprint in this format. This README describes the observed output and does not claim a particular cryptographic hash algorithm.

## Four-Layer Rule Engine & Calibration

Signal weights are added within each layer and capped before the final score is computed. Certain high-severity matches apply a score floor of 75; final scores are clamped to 0–100.

| Layer | Cap | What it looks for |
|---|---:|---|
| `PAYMENT_TRAP` | 55 | Registration, verification, security, laptop, and other upfront fees; explicit payment requests; personal UPI handles. Monetary evidence is context-aware: a monthly stipend such as `Rs. 25,000/month` is excluded as compensation, while a payment-context amount such as an upfront `Rs. 1,499` fee is prioritized. |
| `URGENCY_COERCION` | 35 | Artificial deadlines, direct selection or no-interview claims, daily task payout bait, and unofficial WhatsApp/Telegram onboarding patterns. |
| `DOMAIN_IDENTITY` | 45 | Free webmail used for brand impersonation, URL shorteners, high-risk TLDs, unencrypted HTTP, lookalike domains, and private or local destinations. |
| `QUISHING_QR` | 50 | QR payloads that trigger `upi://pay`, point to a raw IP address, or redirect to an external web portal. |

| Final score | Risk band |
|---:|---|
| `< 40` | **LOW** |
| `40–59` | **MEDIUM** |
| `>= 60` | **HIGH** |
| `>= 75` | **Severe-signal floor** for qualifying matches |

## Interactive Demo Presets

Load a preset in the live app to see the same evidence and explainable signals used by the local rule engine.

| Preset | Verified score | Demonstrates |
|---|---:|---|
| **Legit Campus Offer** | **0/100 · LOW** | A routine campus interview invitation on the Razorpay domain. A low score is not a safety guarantee. |
| **Telegram Task Bait** | **51/100 · MEDIUM** | Daily task-earning bait, urgency, and a shortened URL; layer caps keep the score in the calibrated MEDIUM band. |
| **Fake TCS QR UPI Quishing** | **100/100 · HIGH** | Free-mail brand impersonation, an upfront fee, coercion, and a QR that initiates a UPI payment; stipend context is not treated as a fee. |
| **Fake Amazon Lookalike Portal** | **100/100 · HIGH** | A lookalike HTTP portal, an upfront deposit, and a consumer UPI handle. |

These are deterministic demonstration inputs shipped with the application, not reports of verified real-world incidents.

## Security & Privacy Architecture

- **Local-first analysis:** offer text, sender details, and QR payloads are analyzed in the browser. The UI displays a deterministic fingerprint for grouping repeat scans; it is not a user identity.
- **Separate URL inspection:** `inspect-offer` accepts the extracted URL, performs a `HEAD` request without fetching a page body, and does not persist the submitted URL.
- **SSRF defenses:** the Edge Function permits only HTTP(S), rejects credentials and local/private/reserved destinations (including private DNS answers), rechecks redirects, limits redirects to three, and applies a four-second timeout.
- **Database access controls:** Row-Level Security is enabled on `campus_threat_logs`. Anonymous table writes are revoked; scan aggregation uses the `SECURITY DEFINER` `increment_threat_hit` RPC.
- **Repeat-scan status:** three or more hits can mark repeated MEDIUM/HIGH fingerprints as `SPIKE_DETECTED` (`Spike detected`). LOW-risk entries remain `MONITORING`.
- **Automated checks:** strict TypeScript build, Oxlint, and 21 Vitest tests are run by the GitHub Actions workflow on pushes and pull requests to `main`.

## Incident Triage: `1930` & `cybercrime.gov.in`

After a scan, the Triage Panel offers three scenarios: **Money sent**, **Details exposed**, and **Nothing shared**. It provides practical next steps, including calling India’s cyber-fraud helpline at `1930` when money was sent and reporting through [cybercrime.gov.in](https://cybercrime.gov.in).

The **Copy complaint for cybercrime.gov.in** action prepares a complaint draft from the scan findings for the user to review and copy. OfferGuard does not contact the helpline or file a report on the user’s behalf.

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| QR decoding and icons | `jsqr`, `lucide-react` |
| Backend | Supabase Postgres, Row-Level Security, Deno Edge Functions |
| Quality checks | Oxlint, Vitest, TypeScript |
| Production hosting | Vercel |

### Repository Structure

```text
.
├── .env.example
├── .github/
│   ├── pull_request_template.md
│   └── workflows/
│       └── ci.yml
├── .gitignore
├── .oxlintrc.json
├── index.html
├── LICENSE
├── package.json
├── package-lock.json
├── public/
│   └── favicon.svg
├── README.md
├── src/
│   ├── App.tsx
│   ├── assets/
│   │   └── offer-radar.jpeg
│   ├── components/
│   │   ├── AnomalyFeed.tsx
│   │   ├── OfferSceneArtwork.tsx
│   │   ├── RiskGauge.tsx
│   │   ├── ScannerLens.tsx
│   │   └── TriagePanel.tsx
│   ├── index.css
│   ├── lib/
│   │   ├── presets.ts
│   │   ├── qrDecoder.test.ts
│   │   ├── qrDecoder.ts
│   │   ├── ruleEngine.test.ts
│   │   ├── ruleEngine.ts
│   │   ├── supabaseClient.ts
│   │   ├── threatApi.test.ts
│   │   └── threatApi.ts
│   ├── main.tsx
│   └── types/
│       └── scan.ts
├── supabase/
│   ├── functions/
│   │   └── inspect-offer/
│   │       └── index.ts
│   └── migrations/
│       ├── 001_schema_and_rls.sql
│       └── 002_fix_low_risk_spike.sql
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
└── vite.config.ts
```

## Local Setup & Deployment

### Run the app

Prerequisites: Node.js and npm.

```sh
git clone https://github.com/team-zerolatency01/Offerguard-2027.git
cd Offerguard-2027
npm ci
```

Supabase is optional for local scanning. Without Supabase configuration, the app uses local fallback behavior and seeded anomaly examples; remote URL inspection and campus logging are unavailable.

To connect a Supabase project, copy `.env.example` to `.env.local` and set the two browser environment values:

```dotenv
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Use your project URL and public anon key. **Never put a service-role key in browser environment variables or commit `.env.local`.**

Copy the example file:

```sh
# macOS, Linux, or PowerShell
cp .env.example .env.local
```

Run the app and checks:

```sh
npm run dev
npm run lint
npm test
npm run build
```

### Optional Supabase deployment

After authenticating and linking the existing Supabase project, deploy the function and apply the tracked migrations:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy inspect-offer
npx supabase db push --remote
```

## Team Zero Latency

Team Zero Latency · IIIT Sonepat

| Contributor | GitHub |
|---|---|
| Hemant Meena | [@hemantmeena0510](https://github.com/hemantmeena0510) |
| Rohit Kumar | [@rohitjee7022-blip](https://github.com/rohitjee7022-blip) |
| Rishabh Gupta | [@rishabh-appends](https://github.com/rishabh-appends) |

## License

OfferGuard is available under the [MIT License](./LICENSE).
