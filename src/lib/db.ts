import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import type { CostAuditResult, WorkloadLine } from "./types";
import type { SpendBand } from "./report-schema";

export interface SavedReportRecord {
  id: string;
  createdAt: string;
  email: string;
  companyName: string | null;
  role: string | null;
  spendBand: SpendBand | null;
  priceDropOptIn: boolean;
  lines: WorkloadLine[];
  audit: CostAuditResult;
}

/** Public view strictly strips PII (email, companyName, role) */
export interface PublicReportRecord {
  id: string;
  createdAt: string;
  lines: WorkloadLine[];
  audit: CostAuditResult;
}

const DEV_STORE_PATH = path.join(os.tmpdir(), "tokentrim-dev-reports.json");

let sqlClient: postgres.Sql | null = null;
let tableInitialized = false;

function getSqlClient(): postgres.Sql | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;

  if (!sqlClient) {
    sqlClient = postgres(url, {
      ssl: url.includes("localhost") ? false : "require",
      max: 3,
      idle_timeout: 20,
    });
  }
  return sqlClient;
}

async function ensureTable(sql: postgres.Sql): Promise<void> {
  if (tableInitialized) return;
  await sql`
    CREATE TABLE IF NOT EXISTS tokentrim_reports (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      email TEXT NOT NULL,
      company_name TEXT,
      role TEXT,
      spend_band TEXT,
      price_drop_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
      lines_json JSONB NOT NULL,
      audit_json JSONB NOT NULL
    )
  `;
  tableInitialized = true;
}

function generateReportId(): string {
  return crypto.randomBytes(6).toString("base64url");
}

async function readDevStore(): Promise<Record<string, SavedReportRecord>> {
  try {
    const raw = await fs.readFile(DEV_STORE_PATH, "utf8");
    return JSON.parse(raw) as Record<string, SavedReportRecord>;
  } catch {
    return {};
  }
}

async function writeDevStore(
  data: Record<string, SavedReportRecord>,
): Promise<void> {
  await fs.writeFile(DEV_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

export async function saveReport(input: {
  email: string;
  companyName?: string;
  role?: string;
  spendBand?: SpendBand;
  priceDropOptIn: boolean;
  lines: WorkloadLine[];
  audit: CostAuditResult;
}): Promise<SavedReportRecord> {
  const record: SavedReportRecord = {
    id: generateReportId(),
    createdAt: new Date().toISOString(),
    email: input.email,
    companyName: input.companyName?.trim() || null,
    role: input.role?.trim() || null,
    spendBand: input.spendBand ?? null,
    priceDropOptIn: input.priceDropOptIn,
    lines: input.lines,
    audit: input.audit,
  };

  const sql = getSqlClient();
  if (sql) {
    await ensureTable(sql);
    await sql`
      INSERT INTO tokentrim_reports (
        id, created_at, email, company_name, role, spend_band,
        price_drop_opt_in, lines_json, audit_json
      ) VALUES (
        ${record.id},
        ${record.createdAt},
        ${record.email},
        ${record.companyName},
        ${record.role},
        ${record.spendBand},
        ${record.priceDropOptIn},
        ${sql.json(record.lines as unknown as postgres.JSONValue)},
        ${sql.json(record.audit as unknown as postgres.JSONValue)}
      )
    `;
    return record;
  }

  // Local dev fallback when DATABASE_URL is not configured
  const store = await readDevStore();
  store[record.id] = record;
  await writeDevStore(store);
  return record;
}

export async function getPublicReportById(
  id: string,
): Promise<PublicReportRecord | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  const sql = getSqlClient();
  if (sql) {
    await ensureTable(sql);
    const rows = await sql<
      Array<{
        id: string;
        created_at: Date | string;
        lines_json: WorkloadLine[];
        audit_json: CostAuditResult;
      }>
    >`
      SELECT id, created_at, lines_json, audit_json
      FROM tokentrim_reports
      WHERE id = ${cleanId}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
      lines: row.lines_json,
      audit: row.audit_json,
    };
  }

  const store = await readDevStore();
  const found = store[cleanId];
  if (!found) return null;
  return {
    id: found.id,
    createdAt: found.createdAt,
    lines: found.lines,
    audit: found.audit,
  };
}
