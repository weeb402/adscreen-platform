const fs = require("fs");

for (const file of ["supabase/full_schema.sql", "supabase/migrations/20261102000002_manifest_resolver_and_storage.sql"]) {
  if (!fs.existsSync(file)) continue;
  let text = fs.readFileSync(file, "utf8");

  const storageBlock = `do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    begin
      execute 'drop policy if exists media_select_policy on storage.objects';
      execute 'drop policy if exists media_insert_policy on storage.objects';
      execute 'drop policy if exists media_delete_policy on storage.objects';

      execute 'create policy media_select_policy on storage.objects for select to authenticated
        using (
          bucket_id = ''media''
          and public.is_org_member((storage.foldername(name))[1]::uuid, ''viewer'')
        )';

      execute 'create policy media_insert_policy on storage.objects for insert to authenticated
        with check (
          bucket_id = ''media''
          and public.is_org_member((storage.foldername(name))[1]::uuid, ''editor'')
        )';

      execute 'create policy media_delete_policy on storage.objects for delete to authenticated
        using (
          bucket_id = ''media''
          and public.is_org_member((storage.foldername(name))[1]::uuid, ''editor'')
        )';
    exception when others then
      -- If storage policy creation is restricted on host, policies can be managed via Supabase Storage UI
      null;
    end;
  end if;
end;
$$;`;

  // Replace from "-- Storage RLS policies" to the end
  const idx = text.indexOf("-- Storage RLS policies");
  if (idx !== -1) {
    text = text.substring(0, idx) + "-- Storage RLS policies (conditional)\n" + storageBlock + "\n";
    fs.writeFileSync(file, text, "utf8");
    console.log(`Updated storage block in ${file}`);
  }
}
