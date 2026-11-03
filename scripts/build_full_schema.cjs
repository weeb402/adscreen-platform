const fs = require('fs');

let m1 = fs.readFileSync('supabase/migrations/20261102000001_initial_schema.sql', 'utf8');
let m2 = fs.readFileSync('supabase/migrations/20261102000002_manifest_resolver_and_storage.sql', 'utf8');
let content = m1 + '\n\n' + m2;

// 1. Make enums idempotent
const enumRegex = /create type (\w+) as enum \(([\s\S]*?)\);/g;
content = content.replace(enumRegex, (match, typeName, values) => {
  return `do $$ begin\n  create type ${typeName} as enum (${values});\nexception when duplicate_object then null;\nend $$;`;
});

// 1b. Make tables idempotent (create table if not exists)
content = content.replace(/create table (public\.\w+)/g, 'create table if not exists $1');

// 1c. Make indexes idempotent (create index if not exists)
content = content.replace(/create index (\w+)/g, 'create index if not exists $1');

// 2. Make triggers idempotent
const triggerRegex = /create trigger (\w+)\s+before update on ([\w\.]+)\s+for each row execute function ([\w\.\(\)]+);/g;
content = content.replace(triggerRegex, (match, triggerName, tableName, func) => {
  return `drop trigger if exists ${triggerName} on ${tableName};\ncreate trigger ${triggerName} before update on ${tableName} for each row execute function ${func};`;
});

// 3. Make policies idempotent
const policyRegex = /create policy (\w+) on ([\w\.]+)\s+for/g;
content = content.replace(policyRegex, (match, policyName, tableName) => {
  return `drop policy if exists ${policyName} on ${tableName};\ncreate policy ${policyName} on ${tableName} for`;
});

// 4. Clean storage section: ensure NO 'alter table storage.objects enable row level security'
content = content.replace(/execute\s+'alter table storage\.objects enable row level security';/g, '-- storage.objects RLS handled by host');

// 5. Wrap storage policies safely in try/catch block
content = content.replace(
  /do \$\$[\s\S]*?if exists \(select 1 from information_schema\.tables where table_schema = 'storage' and table_name = 'objects'\) then[\s\S]*?\$\$ lock_storage;/g,
  `do $$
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
      -- On hosted Supabase, storage.objects is owned by supabase_admin; policies are managed via Dashboard if needed
      null;
    end;
  end if;
end;
$$;`
);

fs.writeFileSync('supabase/full_schema.sql', content, 'utf8');
console.log('Successfully generated idempotent supabase/full_schema.sql!');
