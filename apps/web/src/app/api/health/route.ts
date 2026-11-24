import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Lightweight deployment health probe. 200 means the process can reach the
 * database with trusted credentials; 503 means configuration or DB is broken.
 */
export async function GET() {
  const checkedAt = new Date().toISOString();

  try {
    const supabase = createAdminClient();
    const { error } = await supabase
      .from("organizations")
      .select("id")
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          status: "error",
          service: "ok",
          database: "unavailable",
          error: error.message,
          checkedAt,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        status: "ok",
        service: "ok",
        database: "ok",
        checkedAt,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: "error",
        service: "ok",
        database: "unavailable",
        error: err instanceof Error ? err.message : "Health check failed",
        checkedAt,
      },
      { status: 503 }
    );
  }
}
