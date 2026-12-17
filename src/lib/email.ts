function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}

export async function sendReportEmail(params: {
  to: string;
  reportUrl: string;
  monthlySavings: number;
  annualSavings: number;
  priceDropOptIn: boolean;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: "missing_resend_api_key" };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || "TokenTrim <onboarding@resend.dev>";

  const subject = params.priceDropOptIn
    ? "Your TokenTrim Stack Audit & Price-Drop Alert"
    : `Your TokenTrim Audit: Save ${formatUsd(params.annualSavings)}/year`;

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <h2 style="margin:0 0 12px;">Your TokenTrim LLM Cost Audit</h2>
      <p style="margin:0 0 16px;color:#334155;">
        We saved your workload breakdown. Estimated potential savings:
        <strong>${formatUsd(params.monthlySavings)}/month</strong>
        (${formatUsd(params.annualSavings)}/year).
      </p>
      <p style="margin:0 0 24px;">
        <a href="${params.reportUrl}" style="display:inline-block;background:#10b981;color:#022c22;font-weight:600;padding:12px 20px;border-radius:8px;text-decoration:none;">
          View Your Saved Report
        </a>
      </p>
      ${
        params.priceDropOptIn
          ? `<p style="font-size:13px;color:#475569;">You're also subscribed to price-drop alerts for the models in your stack.</p>`
          : ""
      }
      <p style="font-size:12px;color:#64748b;margin-top:24px;">
        Powered by Meterline &bull; Shareable link (email &amp; company name stripped): ${params.reportUrl}
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      return { sent: false, reason: `resend_http_${res.status}` };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: "resend_network_error" };
  }
}
