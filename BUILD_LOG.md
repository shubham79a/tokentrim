# Build Log

## Day 1 — 2026-12-15
**Hours worked:** 3
**Shipped today:** Scaffolded the Next.js 15 + TypeScript + Tailwind v4 + Vitest project, configured `.github/workflows/ci.yml` (lint, typecheck, test on push to `main`), verified live pricing across 6 providers (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq Llama) in `PRICING_SOURCES.md` and task-specific quality tiers in `MODEL_TIERS.md`, and built the deterministic Cost Engine (`src/lib/cost-engine.ts`) with 7 unit tests proving zero double-counting across waterfall levers.
**Learned:** Sequential waterfall ordering (downgrade -> prompt caching -> batch -> routing -> Meterline 20% committed capacity) prevents phantom savings when a model is replaced.
**Stuck on:** None — CI pipeline and all 7 cost engine tests pass locally.
**Tomorrow:** Build the multi-line Workload Input UI (with reload persistence) and the Plain-English AI Intake endpoint (`/api/intake`) with Zod schema validation, rate limiting, and a hard <= \$5/day spend cap.

## Day 2 — 2026-12-16
**Hours worked:** 3.5
**Shipped today:** Built the multi-line `WorkloadBuilder` UI with `localStorage` reload persistence (`src/components/WorkloadBuilder.tsx`), fixed an SSR hydration mismatch on initial line IDs, implemented `POST /api/intake` with Zod validation, per-IP rate limiting, and a hard <= \$5/day UTC spend cap (`src/lib/intake-schema.ts`, `src/lib/intake-guardrails.ts`), added 4 intake/guardrail unit tests (`11/11` passing), wired `"Inferred"` badges + review-before-calculate gate into the UI, and documented the full prompt and schema in `PROMPTS.md`.
**Learned:** Separating AI extraction from cost calculation via an explicit review gate and `inferredFields` badges makes users trust the numbers—and keeping `eslint.config.mjs` ignoring `.next/**` prevents false lint failures after local builds.
**Stuck on:** Hit a Next.js hydration error from `Date.now()` in initial `useState` and ESLint scanning `.next/`; resolved both cleanly.
**Tomorrow:** Build the full Results page (lever contribution chart, top-3 model comparison table, > \$1,000/mo Meterline CTA and < \$50/mo honest fallback), wire real DB persistence + transactional email for lead capture, and begin customer interviews.

## Day 3 — 2026-12-17
**Hours worked:** 3.5
**Shipped today:** Built the full `AuditResults` view (`src/components/AuditResults.tsx`) with headline metrics, sequential lever contribution chart, per-line Top 3 Model Options table, > \$1,000/mo Meterline CTA, and < \$50/mo honest price-drop signup; implemented `POST /api/reports` with Zod validation, per-IP rate limiting, Postgres (`DATABASE_URL`) persistence + local dev fallback (`src/lib/db.ts`), Resend transactional email (`src/lib/email.ts`), and `LeadCaptureForm` (`src/components/LeadCaptureForm.tsx`) plus 3 new tests (`14/14` passing).
**Learned:** Re-running `calculateWorkloadAudit` on the server before saving a report prevents tampered client totals from ever reaching the database or public share link.
**Stuck on:** None — all lint, typecheck, and 14 unit tests pass locally.
**Tomorrow:** Build the public shareable report route (`/r/[id]`) with PII stripped and dynamic Open Graph / Twitter card images, complete the 3 real customer conversations in `CUSTOMER_CONVERSATIONS.md`, and write `LANDING_COPY.md`.
