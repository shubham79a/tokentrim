import { NextRequest, NextResponse } from "next/server";
import { calculateWorkloadAudit } from "@/lib/cost-engine";
import { saveReport } from "@/lib/db";
import { sendReportEmail } from "@/lib/email";
import { IntakeGuardrails } from "@/lib/intake-guardrails";
import { SaveReportRequestSchema } from "@/lib/report-schema";

// Per-IP rate limit on lead capture: max 5 saves per hour
const leadRateLimiter = new IntakeGuardrails(0, 5, 60 * 60 * 1000);

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

function getBaseUrl(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return req.nextUrl.origin;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = leadRateLimiter.checkRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many report saves from this IP. Please try again later.",
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 },
    );
  }

  const parsed = SaveReportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid report input.",
      },
      { status: 400 },
    );
  }

  try {
    // Re-compute deterministically on server — never trust client totals
    const audit = calculateWorkloadAudit(parsed.data.lines);
    const saved = await saveReport({
      email: parsed.data.email,
      companyName: parsed.data.companyName,
      role: parsed.data.role,
      spendBand: parsed.data.spendBand,
      priceDropOptIn: parsed.data.priceDropOptIn,
      lines: parsed.data.lines,
      audit,
    });

    const sharePath = `/r/${saved.id}`;
    const reportUrl = `${getBaseUrl(req)}${sharePath}`;

    const emailResult = await sendReportEmail({
      to: parsed.data.email,
      reportUrl,
      monthlySavings: audit.totalMonthlySavings,
      annualSavings: audit.totalAnnualSavings,
      priceDropOptIn: parsed.data.priceDropOptIn,
    });

    return NextResponse.json(
      {
        ok: true,
        id: saved.id,
        sharePath,
        reportUrl,
        emailSent: emailResult.sent,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Failed to save report. Please try again.",
      },
      { status: 500 },
    );
  }
}
