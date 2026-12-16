export const RATE_LIMIT_MAX_REQUESTS = 10;
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const HARD_MAX_DAILY_SPEND_USD = 5.0;
/** Conservative worst-case cost per intake call (~2k in + 800 out on mini/flash) */
export const ESTIMATED_CALL_COST_USD = 0.002;

interface RateLimitEntry {
  timestamps: number[];
}

export class IntakeGuardrails {
  private readonly ipRequests = new Map<string, RateLimitEntry>();
  private spendDayKey = "";
  private dailySpendUsd = 0;

  constructor(
    private readonly dailyCapUsd: number = HARD_MAX_DAILY_SPEND_USD,
    private readonly maxRequestsPerWindow: number = RATE_LIMIT_MAX_REQUESTS,
    private readonly windowMs: number = RATE_LIMIT_WINDOW_MS,
  ) {
    // Enforce hard ceiling of $5/day regardless of env misconfiguration
    this.dailyCapUsd = Math.min(HARD_MAX_DAILY_SPEND_USD, Math.max(0, dailyCapUsd));
  }

  private getUtcDayKey(nowMs: number): string {
    return new Date(nowMs).toISOString().slice(0, 10);
  }

  private rollDayIfNeeded(nowMs: number): void {
    const today = this.getUtcDayKey(nowMs);
    if (this.spendDayKey !== today) {
      this.spendDayKey = today;
      this.dailySpendUsd = 0;
    }
  }

  checkRateLimit(ip: string, nowMs: number = Date.now()): {
    allowed: boolean;
    remaining: number;
  } {
    const key = ip || "unknown";
    const entry = this.ipRequests.get(key) ?? { timestamps: [] };
    const cutoff = nowMs - this.windowMs;
    const recent = entry.timestamps.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequestsPerWindow) {
      this.ipRequests.set(key, { timestamps: recent });
      return { allowed: false, remaining: 0 };
    }

    recent.push(nowMs);
    this.ipRequests.set(key, { timestamps: recent });
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequestsPerWindow - recent.length),
    };
  }

  canSpend(
    estimatedCostUsd: number = ESTIMATED_CALL_COST_USD,
    nowMs: number = Date.now(),
  ): boolean {
    this.rollDayIfNeeded(nowMs);
    return this.dailySpendUsd + estimatedCostUsd <= this.dailyCapUsd + 1e-9;
  }

  recordSpend(costUsd: number, nowMs: number = Date.now()): void {
    this.rollDayIfNeeded(nowMs);
    this.dailySpendUsd += Math.max(0, costUsd);
  }

  getDailySpendUsd(nowMs: number = Date.now()): number {
    this.rollDayIfNeeded(nowMs);
    return this.dailySpendUsd;
  }
}

function resolveConfiguredCap(): number {
  const raw = Number(process.env.DAILY_LLM_SPEND_CAP_USD);
  if (!Number.isFinite(raw) || raw <= 0) {
    return HARD_MAX_DAILY_SPEND_USD;
  }
  return Math.min(HARD_MAX_DAILY_SPEND_USD, raw);
}

export const sharedIntakeGuardrails = new IntakeGuardrails(
  resolveConfiguredCap(),
);
