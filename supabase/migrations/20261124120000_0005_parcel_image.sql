-- Parcel order image: one image per parcel stored in a private Storage bucket.
-- The parcel row stores the object path; access goes through signed URLs.

alter table public.parcels
  add column if not exists image_path text;

-- Recreate create_parcel_with_items with the same signature/body shape as 0003.
-- (No image field is needed at batch creation time.)
-- Kept as-is intentionally: only replace_workspace changes below.

create or replace function public.replace_workspace(p_snapshot jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.payments;
  delete from public.parcel_items;
  delete from public.parcels;
  delete from public.customers;

  insert into public.customers (id, name, is_self)
  select (r ->> 'id')::bigint, r ->> 'name', coalesce((r ->> 'isSelf')::boolean, false)
  from jsonb_array_elements(p_snapshot -> 'customers') as r;

  insert into public.parcels (
    id, name, status, comment, box_weight_g, shipping_cost_byn,
    shipped_at, received_at, completed_at, image_path, created_at
  )
  select
    (r ->> 'id')::bigint,
    nullif(r ->> 'name', ''),
    coalesce(r ->> 'status', 'draft'),
    nullif(r ->> 'comment', ''),
    nullif(r ->> 'boxWeightG', '')::integer,
    nullif(r ->> 'shippingCostBYN', '')::numeric,
    nullif(r ->> 'shippedAt', '')::timestamptz,
    nullif(r ->> 'receivedAt', '')::timestamptz,
    nullif(r ->> 'completedAt', '')::timestamptz,
    nullif(r ->> 'imagePath', ''),
    coalesce(nullif(r ->> 'createdAt', '')::timestamptz, now())
  from jsonb_array_elements(p_snapshot -> 'parcels') as r;

  insert into public.parcel_items (
    id, parcel_id, name, price_cny, price_byn, quantity, unit,
    customer_id, track_numbers, weights_g, status,
    tracks_completed_at, created_at
  )
  select
    (r ->> 'id')::bigint,
    (r ->> 'parcelId')::bigint,
    r ->> 'name',
    (r ->> 'priceCNY')::numeric,
    (r ->> 'priceBYN')::numeric,
    coalesce((r ->> 'quantity')::integer, 1),
    coalesce(r ->> 'unit', 'pcs'),
    (r ->> 'customerId')::bigint,
    coalesce(r ->> 'trackNumbers', '[]'),
    coalesce(r ->> 'weightsG', '[]'),
    coalesce(r ->> 'status', 'ordered'),
    nullif(r ->> 'tracksCompletedAt', '')::timestamptz,
    coalesce(nullif(r ->> 'createdAt', '')::timestamptz, now())
  from jsonb_array_elements(p_snapshot -> 'parcelItems') as r;

  insert into public.payments (
    id, parcel_id, customer_id, item_id, type, paid, paid_at, created_at
  )
  select
    (r ->> 'id')::bigint,
    (r ->> 'parcelId')::bigint,
    (r ->> 'customerId')::bigint,
    nullif(r ->> 'itemId', '')::bigint,
    r ->> 'type',
    coalesce((r ->> 'paid')::boolean, false),
    nullif(r ->> 'paidAt', '')::timestamptz,
    coalesce(nullif(r ->> 'createdAt', '')::timestamptz, now())
  from jsonb_array_elements(p_snapshot -> 'payments') as r;

  -- Keep identity sequences ahead of explicitly imported ids.
  perform setval(
    pg_get_serial_sequence('public.customers', 'id'),
    greatest(coalesce((select max(id) from public.customers), 1), 1),
    exists (select 1 from public.customers)
  );
  perform setval(
    pg_get_serial_sequence('public.parcels', 'id'),
    greatest(coalesce((select max(id) from public.parcels), 1), 1),
    exists (select 1 from public.parcels)
  );
  perform setval(
    pg_get_serial_sequence('public.parcel_items', 'id'),
    greatest(coalesce((select max(id) from public.parcel_items), 1), 1),
    exists (select 1 from public.parcel_items)
  );
  perform setval(
    pg_get_serial_sequence('public.payments', 'id'),
    greatest(coalesce((select max(id) from public.payments), 1), 1),
    exists (select 1 from public.payments)
  );
end;
$$;

revoke all on function public.replace_workspace(jsonb) from public;
revoke all on function public.replace_workspace(jsonb) from anon;
grant execute on function public.replace_workspace(jsonb) to authenticated;

-- Storage bucket for parcel images (private; access via signed URLs + RLS).
insert into storage.buckets (id, name, public)
values ('parcel-images', 'parcel-images', false)
on conflict (id) do nothing;

-- Only workspace members may read/write objects in this bucket.
drop policy if exists "parcel_images_select" on storage.objects;
create policy "parcel_images_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'parcel-images' and public.is_workspace_member());

drop policy if exists "parcel_images_insert" on storage.objects;
create policy "parcel_images_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'parcel-images' and public.is_workspace_member());

drop policy if exists "parcel_images_update" on storage.objects;
create policy "parcel_images_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'parcel-images' and public.is_workspace_member())
  with check (bucket_id = 'parcel-images' and public.is_workspace_member());

drop policy if exists "parcel_images_delete" on storage.objects;
create policy "parcel_images_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'parcel-images' and public.is_workspace_member());
