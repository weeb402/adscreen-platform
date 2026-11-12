import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  const isSuperAdmin =
    user?.user_metadata?.role === "super_admin" ||
    user?.user_metadata?.role === "admin";

  const isClient = user?.user_metadata?.role === "client";

  // 1. Guard /api/admin/* endpoints
  if (pathname.startsWith("/api/admin")) {
    if (!user) {
      return NextResponse.json({ error: "UNAUTHORIZED", message: "Authentication required." }, { status: 401 });
    }
    if (!isSuperAdmin) {
      return NextResponse.json({ error: "FORBIDDEN", message: "Super Admin privileges required." }, { status: 403 });
    }
  }

  // 2. Guard /admin routes
  if (pathname.startsWith("/admin")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("portal", "admin");
      url.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(url);
    }
    if (!isSuperAdmin) {
      const url = request.nextUrl.clone();
      url.pathname = "/client";
      url.searchParams.set("error", "Access denied. Super Admin Portal is restricted to platform administrators.");
      return NextResponse.redirect(url);
    }
  }

  // 3. Guard /client routes
  if (pathname.startsWith("/client")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("portal", "client");
      url.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(url);
    }
  }

  // 4. Authenticated users visiting /login
  if (pathname === "/login") {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = isSuperAdmin ? "/admin" : "/client";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
