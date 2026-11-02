import { createClient } from "@/lib/supabase/server";
import { MediaClientView } from "./MediaClientView";

export default async function MediaPage() {
  const supabase = await createClient();

  const [assetsRes, categoriesRes] = await Promise.all([
    supabase
      .from("media_assets")
      .select("*, media_categories(name)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("media_categories").select("id, name").order("name"),
  ]);

  const assets = assetsRes.data || [];
  const categories = categoriesRes.data || [];

  return <MediaClientView initialAssets={assets} categories={categories} />;
}
