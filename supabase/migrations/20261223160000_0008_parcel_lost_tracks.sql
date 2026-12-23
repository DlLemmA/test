-- Parcel tracks can be lost individually. The row keeps a parallel boolean
-- array per item; legacy whole-item status = 'lost' stays readable.

alter table public.parcel_items
  add column if not exists lost_tracks text not null default '[]';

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

  insert into public.customers (id, name, auto_paid)
  select
    (r ->> 'id')::bigint,
    r ->> 'name',
    coalesce((r ->> 'autoPaid')::boolean, (r ->> 'isSelf')::boolean, false)
  from jsonb_array_elements(p_snapshot -> 'customers') as r;

  insert into public.parcels (
    id, name, status, comment, box_weight_g, shipping_cost_byn,
    shipped_at, received_at, completed_at, image_path,
    waybill_image_path, created_at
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
    nullif(r ->> 'waybillImagePath', ''),
    coalesce(nullif(r ->> 'createdAt', '')::timestamptz, now())
  from jsonb_array_elements(p_snapshot -> 'parcels') as r;

  insert into public.parcel_items (
    id, parcel_id, name, price_cny, price_byn, quantity, unit,
    customer_id, track_numbers, weights_g, lost_tracks, status,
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
    coalesce(r ->> 'lostTracks', '[]'),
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
