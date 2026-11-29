import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type HealthIssue = {
  table: string;
  severity: "error" | "warning";
  kind: "missing_table" | "missing_column" | "query_error";
  code: string;
  message: string;
  hint?: string | null;
  details?: string | null;
};

type QueryErrorLike = {
  code?: string | null;
  message: string;
  hint?: string | null;
  details?: string | null;
};

const REQUIRED_COLUMNS: Record<string, string[]> = {
  organizations: ["id", "name", "slug", "created_at"],
  devices: ["id", "org_id", "status", "created_at"],
  playlists: ["id", "org_id", "name"],
};

// Used by the client org resolver, but absent from older deployments. Report it
// without taking the whole probe down so the matrix stays actionable.
const OPTIONAL_COLUMNS: Record<string, string[]> = {
  organizations: ["owner_id"],
};

function issueFromError(
  table: string,
  error: QueryErrorLike,
  severity: "error" | "warning" = "error"
): HealthIssue {
  const code = error.code || "UNKNOWN";
  const text = `${code} ${error.message}`.toLowerCase();

  let kind: HealthIssue["kind"] = "query_error";
  if (
    code === "42P01" ||
    code === "PGRST205" ||
    (text.includes("relation") && text.includes("does not exist")) ||
    (text.includes("table") && text.includes("schema cache"))
  ) {
    kind = "missing_table";
  } else if (
    code === "42703" ||
    (text.includes("column") && text.includes("does not exist")) ||
    text.includes("schema cache")
  ) {
    kind = "missing_column";
  }

  return {
    table,
    severity,
    kind,
    code,
    message: error.message,
    hint: error.hint ?? null,
    details: error.details ?? null,
  };
}

/**
 * Deployment diagnostics. 200 means the process can reach all client-critical
 * tables with the expected columns; 503 means a table or core column is broken.
 * The player-facing reachability probe lives at /api/health and intentionally
 * does not touch the database.
 */
export async function GET() {
  const checkedAt = new Date().toISOString();

  try {
    const supabase = createAdminClient();
    const issues: HealthIssue[] = [];
    const schema: Record<string, { connectivity: "ok" | "error"; columns: "ok" | "error" | "warning" }> = {};

    for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
      const connectivity = await supabase.from(table).select("*").limit(1);
      if (connectivity.error) {
        issues.push(issueFromError(table, connectivity.error));
        schema[table] = { connectivity: "error", columns: "error" };
        continue;
      }

      const columnCheck = await supabase
        .from(table)
        .select(columns.join(","))
        .limit(1);

      if (columnCheck.error) {
        issues.push(issueFromError(table, columnCheck.error));
        schema[table] = { connectivity: "ok", columns: "error" };
        continue;
      }

      schema[table] = { connectivity: "ok", columns: "ok" };
    }

    for (const [table, columns] of Object.entries(OPTIONAL_COLUMNS)) {
      if (schema[table]?.connectivity !== "ok") continue;
      const optionalCheck = await supabase
        .from(table)
        .select(columns.join(","))
        .limit(1);
      if (optionalCheck.error) {
        issues.push(issueFromError(table, optionalCheck.error, "warning"));
        if (schema[table]) schema[table].columns = "warning";
      }
    }

    const hasErrors = issues.some((issue) => issue.severity === "error");

    return NextResponse.json(
      {
        status: hasErrors ? "error" : issues.length > 0 ? "degraded" : "ok",
        service: "ok",
        database: hasErrors ? "unavailable" : "ok",
        checkedAt,
        schema,
        issues,
        ...(hasErrors
          ? {
              error: issues
                .filter((issue) => issue.severity === "error")
                .map((issue) => `${issue.table}: ${issue.message}`)
                .join("; "),
            }
          : {}),
      },
      { status: hasErrors ? 503 : 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: "error",
        service: "ok",
        database: "unavailable",
        checkedAt,
        schema: {},
        issues: [
          {
            table: "supabase",
            severity: "error" as const,
            kind: "query_error" as const,
            code: "SERVER_ERROR",
            message: err instanceof Error ? err.message : "Health check failed",
            hint: null,
            details: null,
          },
        ],
        error: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
