# OfferGuard

[![CI](https://github.com/team-zerolatency01/Offerguard-2027/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/team-zerolatency01/Offerguard-2027/actions/workflows/ci.yml)

**INCURSION 2027 · Track Firewall Zero · Problem Statement FZ-1**

**Team Zero Latency** — Rohit Kumar, Hemant Meena, Rishabh Gupta · IIIT Sonepat

OfferGuard helps students identify fraudulent internship and job offers before they share credentials, scan a QR code, or send money. It combines client-side offer analysis, QR payload inspection, URL safety checks, and privacy-preserving campus threat aggregation.

## Problem Statement FZ-1: Quishing-to-Incident

Phishing messages, malicious QR codes, and suspicious links often appear together in a single fake placement offer. Individual indicators can be missed when each channel is checked separately. FZ-1 calls for unified threat detection across phishing, QR codes, and log anomalies, with a path from detection to incident awareness.

## Four-Layer Detection Engine

OfferGuard evaluates an offer across four signal layers:

1. **Payment traps** — suspicious deposits, UPI payment requests, and financial coercion.
2. **Urgency coercion** — artificial deadlines, threats of losing a placement, and pressure to act immediately.
3. **Domain identity** — suspicious URLs, lookalike domains, and sender/domain mismatches.
4. **QR quishing** — QR payloads that encode risky URLs or payment intents.

Signals contribute to a risk score and LOW, MEDIUM, or HIGH assessment. The browser-side engine generates a deterministic fingerprint so repeat reports can be aggregated without sending the offer text to Supabase.

## SSRF and Zero-Raw-Text Privacy Model

- **No raw offer messages in the database.** The campus log stores a fingerprint, threat vector, risk score and level, a short signal title, an anonymous campus tag, aggregate hit count, status, and timestamp.
- **No sender address, message body, QR payload, or full offer URL is written to the campus log.** The signal title is selected from the detection engine’s matched signals rather than copied from the submitted message.
- **URL inspection is a separate, stateless Edge Function.** It sends a `HEAD` request and does not persist the submitted URL or fetch a page body.
- **Completed scans use the existing Supabase RPC** to save only the fingerprint and threat metadata. The scanner shows a write failure explicitly and refreshes the campus anomaly feed after a successful write.
- **Extracted URLs are inspected independently** through `inspect-offer`; the URL is not included in the campus threat log. The scanner displays the result and redirect count, or explains when inspection is unavailable.
- **SSRF protections** allow only HTTP(S), reject credentials and local/private/reserved destinations (including private DNS answers), re-check every redirect, cap redirects at three, and enforce a four-second total inspection timeout.
- **RLS** allows anonymous reads of campus aggregates. Anonymous writes to the table are revoked; scan aggregation is performed through the `increment_threat_hit` RPC, which marks a fingerprint `SPIKE_DETECTED` at three or more hits.
- **No Supabase configuration is required for local UI use.** Without environment variables, the client uses seeded anomaly examples and local-only scan metadata; URL inspection is unavailable.

Fingerprints are pseudonymous deterministic identifiers, not user accounts. Do not add personally identifying details to campus tags or signal titles.

## Tech Stack

- React, TypeScript, Vite, Tailwind CSS v4
- Supabase Postgres with Row Level Security
- Supabase Edge Functions (Deno)
- Client-side rule engine and QR decoding

## Local Setup

Prerequisites: Node.js (npm included), and optionally a Supabase project plus the Supabase CLI for backend deployment.

```powershell
npm install
```

In PowerShell, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project URL and public anon key from Supabase:

```powershell
$env:VITE_SUPABASE_URL = "https://your-project-id.supabase.co"
$env:VITE_SUPABASE_ANON_KEY = "your-supabase-anon-key"
```

Keep service-role keys out of browser environment variables and source control. The app can still run without these values using its local fallback data.

Start the app:

```powershell
npm run dev
```

Apply the database migration and deploy the URL inspection function:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
npx supabase functions deploy inspect-offer
```

The Edge Function uses the project's Supabase function URL and does not require a service-role key in the browser.

## Demo

- **Live Demo URL:** [OfferGuard](https://offerguard-2027-three.vercel.app)
- **Demo Video:** _[Add demo video link]_
