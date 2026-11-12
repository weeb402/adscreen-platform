import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getClientPortalData } from "@/lib/db/saas-store";
import { ClientPortalDashboard } from "@/components/client/ClientPortalDashboard";

export const metadata = {
  title: "Client Portal | AdScreen Platform",
  description: "Pair Standees, Select Displays, Upload Ads, and Run Campaigns Instantly",
};

export const dynamic = "force-dynamic";

export default async function ClientPage(props: {
  searchParams: Promise<{ preview?: string; error?: string }>;
}) {
  const searchParams = await props.searchParams;
  const isPreview = searchParams.preview === "true";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?portal=client");
  }

  const isSuperAdmin =
    user.user_metadata?.role === "super_admin" ||
    user.user_metadata?.role === "admin";

  const data = await getClientPortalData(user.id);

  if ("error" in data) {
    return (
      <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center p-6 text-white text-center font-sans">
        <h1 className="text-xl font-bold mb-2">No Client Organization Linked</h1>
        <p className="text-xs text-neutral-400 max-w-sm mb-6">
          Your account is not associated with an active commercial client profile. Please contact your platform administrator.
        </p>
        <a href="/login" className="px-5 py-2.5 bg-red-600 rounded-full text-xs font-bold">
          Return to Sign In
        </a>
      </div>
    );
  }

  return (
    <ClientPortalDashboard
      clientOrg={data.clientOrg}
      initialScreens={data.devices}
      initialMedia={data.mediaItems}
      clientEmail=""
      isPreview={isSuperAdmin && isPreview}
    />
  );
}
