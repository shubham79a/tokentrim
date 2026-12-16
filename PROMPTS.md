# Prompts & Output Schema

TokenTrim uses an LLM in **exactly one place**: `POST /api/intake` (`src/app/api/intake/route.ts`), which converts a user's plain-English workload description into structured workload lines for review before any deterministic cost math runs.

---

## Model & Runtime Settings
- **Model:** `gpt-4o-mini`
- **Temperature:** `0` (deterministic extraction)
- **Max output tokens:** `900`
- **Response format:** `{ "type": "json_object" }`
- **Timeout:** `10,000 ms` (`AbortSignal.timeout(10_000)`)
- **Abuse & cost guardrails (`src/lib/intake-guardrails.ts`):**
  - Max input length: `1,500` characters
  - Per-IP rate limit: `10` requests / hour
  - Hard daily spend cap: `<= $5.00/day` UTC

---

## System Prompt (`src/lib/intake-prompt.ts`)

```text
You are a structured workload parser for TokenTrim, an LLM cost audit tool.
Your ONLY job is to convert a user's plain-English description of their LLM usage into a JSON object matching the exact schema below.

Allowed currentModelId values:
gpt-4o (GPT-4o), o3-mini (o3-mini), gpt-4o-mini (GPT-4o mini), claude-opus-5-5 (Claude Opus 5.5), claude-sonnet-5-5 (Claude Sonnet 5.5), claude-haiku-5-5 (Claude Haiku 5.5), gemini-3.1-pro (Gemini 3.1 Pro), gemini-3.5-flash (Gemini 3.5 Flash), gemini-3.1-flash-lite (Gemini 3.1 Flash-Lite), mistral-large-4 (Mistral Large 4), mistral-large-3 (Mistral Large 3), mistral-small-4 (Mistral Small 4), deepseek-v4-pro (DeepSeek-V4-Pro), deepseek-v4-flash (DeepSeek-V4-Flash), llama-3.3-70b-versatile (Llama 3.3 70B Versatile), llama-4-scout-17b (Llama 4 Scout 17B), llama-3.1-8b-instant (Llama 3.1 8B Instant)

Mapping rules:
- If the user mentions "GPT-4" or "GPT-4-class" without a specific variant, use "gpt-4o" and include "currentModelId" in inferredFields.
- If the user mentions "Claude" or "Sonnet" without a version, use "claude-sonnet-5-5" and include "currentModelId" in inferredFields.
- If the user mentions "Gemini Pro" without a version, use "gemini-3.1-pro"; for "Flash", use "gemini-3.5-flash".
- If a numeric field (requestsPerMonth, avgInputTokens, avgOutputTokens, repeatedPrefixShare, batchShare) or qualityRequirement is not explicitly stated, make a realistic engineering estimate and list that field name in inferredFields.
- Example: "long system prompt" -> repeatedPrefixShare: 0.6 (inferred). "nightly job" -> batchShare: 1.0 (inferred).
- taskType must be one of: "chat", "classification", "summarisation", "code", "rag", "agentic".
- qualityRequirement must be one of: "must_stay_frontier", "good_enough", "cheapest".

Return ONLY valid JSON (no markdown, no explanation) with this exact shape:
{
  "lines": [
    {
      "name": "string",
      "currentModelId": "one of allowed IDs",
      "requestsPerMonth": number,
      "avgInputTokens": number,
      "avgOutputTokens": number,
      "taskType": "chat" | "classification" | "summarisation" | "code" | "rag" | "agentic",
      "qualityRequirement": "must_stay_frontier" | "good_enough" | "cheapest",
      "repeatedPrefixShare": number between 0 and 1,
      "batchShare": number between 0 and 1,
      "inferredFields": ["list of field names you estimated rather than read verbatim"]
    }
  ]
}
```

## User Prompt Template

```text
Parse this LLM workload description into structured JSON:

"""<user description>"""
```

---

## Output Schema (`src/lib/intake-schema.ts`)

Validated in code with **Zod** (`IntakeResponseSchema`) before any extracted data reaches the UI:
- `lines`: array of `1..10` objects, each with:
  - `name`: `string` (`1..80` chars)
  - `currentModelId`: `enum` of the 17 supported model IDs in `src/lib/models.ts`
  - `requestsPerMonth`: finite number (`1..1,000,000,000`)
  - `avgInputTokens`: finite number (`1..2,000,000`)
  - `avgOutputTokens`: finite number (`1..200,000`)
  - `taskType`: `"chat" | "classification" | "summarisation" | "code" | "rag" | "agentic"`
  - `qualityRequirement`: `"must_stay_frontier" | "good_enough" | "cheapest"`
  - `repeatedPrefixShare`: finite number (`0..1`)
  - `batchShare`: finite number (`0..1`)
  - `inferredFields`: array of field names estimated by the model

---

## Why We Wrote It This Way
1. **Closed model ID list in the prompt:** Free-form model names cannot be priced deterministically. Passing the exact 17 `currentModelId` values and validating with `z.enum(...)` ensures every extracted line maps 1:1 to `PRICING_SOURCES.md`.
2. **Explicit `inferredFields` array:** Users rarely type exact token counts or cache percentages. Asking the model to self-report which fields were estimated lets the UI display `"Inferred"` badges and enforce a review step before calculating savings.
3. **Zero math in the prompt:** The LLM never estimates dollar spend or savings; it only extracts workload parameters.

## What We Tried That Didn't Work
- **Unconstrained model names:** Early drafts let the LLM return `"GPT-4"` or `"Claude Sonnet"`, which broke `getModelById()` lookups. Adding explicit alias mapping rules (`"GPT-4-class" -> "gpt-4o"`) and strict Zod enum validation eliminated lookup failures.
- **Assuming raw `JSON.parse` without fence stripping:** Even with JSON instructions, models occasionally wrap output in ````json ... ```` fences. Adding `stripCodeFences()` before `JSON.parse()` + `safeParse()` fixed intermittent parse errors.
