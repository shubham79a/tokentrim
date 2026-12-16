import { NextRequest, NextResponse } from "next/server";
import {
  ESTIMATED_CALL_COST_USD,
  sharedIntakeGuardrails,
} from "@/lib/intake-guardrails";
import {
  INTAKE_SYSTEM_PROMPT,
  buildIntakeUserPrompt,
} from "@/lib/intake-prompt";
import {
  MAX_INTAKE_CHARS,
  parseAndValidateIntakeJson,
} from "@/lib/intake-schema";

const LLM_TIMEOUT_MS = 10_000;

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

async function callOpenAiIntake(description: string, apiKey: string): Promise<{
  rawText: string;
  estimatedCostUsd: number;
}> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      max_tokens: 900,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: INTAKE_SYSTEM_PROMPT },
        { role: "user", content: buildIntakeUserPrompt(description) },
      ],
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const rawText = data.choices?.[0]?.message?.content ?? "";
  const inTokens = data.usage?.prompt_tokens ?? 1000;
  const outTokens = data.usage?.completion_tokens ?? 400;
  const estimatedCostUsd =
    (inTokens / 1_000_000) * 0.15 + (outTokens / 1_000_000) * 0.6;

  return { rawText, estimatedCostUsd };
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, fallback: true, error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const description =
    typeof (body as { description?: unknown })?.description === "string"
      ? (body as { description: string }).description.trim()
      : "";

  if (!description) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error: "Please describe your LLM workload before parsing.",
      },
      { status: 400 },
    );
  }

  if (description.length > MAX_INTAKE_CHARS) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error: `Description exceeds the ${MAX_INTAKE_CHARS}-character limit. Please shorten it or use the manual form.`,
      },
      { status: 400 },
    );
  }

  const ip = getClientIp(req);
  const rateLimit = sharedIntakeGuardrails.checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error:
          "Hourly AI intake limit reached for your IP. Please edit the manual form below.",
      },
      { status: 429 },
    );
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error:
          "AI intake is currently turned off (no server API key configured). Use the manual form below.",
      },
      { status: 503 },
    );
  }

  if (!sharedIntakeGuardrails.canSpend(ESTIMATED_CALL_COST_USD)) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error:
          "Daily AI intake budget cap reached. Please use the manual form below.",
      },
      { status: 503 },
    );
  }

  try {
    const { rawText, estimatedCostUsd } = await callOpenAiIntake(
      description,
      apiKey,
    );
    sharedIntakeGuardrails.recordSpend(estimatedCostUsd);

    const parsed = parseAndValidateIntakeJson(rawText);
    if (!parsed.ok) {
      return NextResponse.json(
        {
          ok: false,
          fallback: true,
          error:
            "Could not reliably extract all fields from that description. Please fill or adjust the manual form below.",
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      ok: true,
      lines: parsed.lines,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        error:
          "AI intake timed out or failed. Falling back to the manual form below.",
      },
      { status: 502 },
    );
  }
}
