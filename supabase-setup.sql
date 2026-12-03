alter table public.products
  alter column price drop not null;

alter table public.products
  add column if not exists original_price numeric;

alter table public.products
  add column if not exists discount_percent numeric not null default 0;

update public.products
set original_price = price
where original_price is null and price is not null;

alter table public.products
  drop constraint if exists products_discount_percent_check;

alter table public.products
  add constraint products_discount_percent_check
  check (discount_percent >= 0 and discount_percent <= 100);

alter table public.products
  drop constraint if exists products_original_price_check;

alter table public.products
  add constraint products_original_price_check
  check (original_price is null or original_price > 0);

alter table public.products
  add column if not exists category text not null default 'Nityam';

alter table public.products
  add column if not exists key_features text not null default '';

alter table public.products
  add column if not exists quality_info text not null default '';

alter table public.products
  add column if not exists health_benefits text not null default '';

alter table public.orders
  add column if not exists payment_method text not null default 'upi';

alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('upi', 'cod'));

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admin_users enable row level security;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select on public.admin_users to authenticated;

insert into public.products (id, name, description, price, size, image_url, category, active)
values
  ('00000000-0000-4000-8000-000000000001', 'Refined Sunflower Oil', '', null, '500 ml', 'assets/IMG-20250704-WA0018.jpg', 'Cooking oils', true),
  ('00000000-0000-4000-8000-000000000002', 'Gingelly Oil', '', null, '500 ml', 'assets/DGP02017 copy.jpg', 'Cooking oils', true),
  ('00000000-0000-4000-8000-000000000003', 'Coconut Oil', '', null, '500 ml', 'assets/Copy of DGP01977 copy.jpg', 'Cooking oils', true),
  ('00000000-0000-4000-8000-000000000004', 'Pancha Shika Pooja Special Oil', '', null, '500 ml', 'assets/IMG_20251022_090654.jpg', 'Pooja oils', true),
  ('00000000-0000-4000-8000-000000000005', 'Mango Pickle', '', null, '250 g', 'assets/NITYAM-MANGO-PICKLE-250GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000006', 'Mango Pickle', '', null, '500 g', 'assets/NITYAM-MONGO-PICKLE-500GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000007', 'Lemon Pickle', '', null, '250 g', 'assets/NITYAM-LEMON-PICKLE-250GMS_c4ff13f3-9e43-4440-8921-131aab546188.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000008', 'Lemon Pickle', '', null, '500 g', 'assets/NITYAM-LEMON-PICKLE-500GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000009', 'Red Chilli Pickle', '', null, '250 g', 'assets/NITYAM-RED-CHILLI-PICKLE-250GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000010', 'Red Chilli Pickle', '', null, '500 g', 'assets/NITYAM-RED-CHILLI-PICKLE-500GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000011', 'Tomato Pickle', '', null, '250 g', 'assets/NITYAM-TOMATO-PICKLE-250GMS.png', 'Pickles', true),
  ('00000000-0000-4000-8000-000000000012', 'Tomato Pickle', '', null, '500 g', 'assets/NITYAM-TOMATO-PICKLE-500GMS.png', 'Pickles', true)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  size = excluded.size,
  image_url = excluded.image_url,
  category = excluded.category,
  active = excluded.active;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images', 'product-images', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists vvo_product_images_admin_insert on storage.objects;
create policy vvo_product_images_admin_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users where user_id = auth.uid()
  )
);

drop policy if exists vvo_product_images_admin_update on storage.objects;
create policy vvo_product_images_admin_update
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users where user_id = auth.uid()
  )
)
with check (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users where user_id = auth.uid()
  )
);

drop policy if exists vvo_product_images_admin_delete on storage.objects;
create policy vvo_product_images_admin_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users where user_id = auth.uid()
  )
);

drop function if exists public.place_customer_order(text, text, text, jsonb);

create or replace function public.place_customer_order(
  customer_name text,
  customer_phone text,
  customer_address text,
  order_items jsonb,
  p_payment_method text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_name text := nullif(pg_catalog.btrim(customer_name), '');
  v_phone text := nullif(pg_catalog.btrim(customer_phone), '');
  v_address text := nullif(pg_catalog.btrim(customer_address), '');
  v_payment_method text := coalesce(nullif(pg_catalog.btrim(p_payment_method), ''), 'upi');
  v_item record;
  v_product public.products%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_unit_price numeric;
  v_total numeric := 0;
  v_item_count integer := 0;
  v_order_id uuid;
  v_order_number text;
begin
  if v_name is null or pg_catalog.length(v_name) > 120 then
    raise exception 'Enter a customer name of 1 to 120 characters.';
  end if;
  if v_phone is null
     or pg_catalog.length(pg_catalog.regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 10 and 15 then
    raise exception 'Enter a valid phone number.';
  end if;
  if v_address is null or pg_catalog.length(v_address) > 500 then
    raise exception 'Enter a delivery address of 1 to 500 characters.';
  end if;
  if v_payment_method not in ('upi', 'cod') then
    raise exception 'Choose UPI or cash on delivery.';
  end if;
  if order_items is null
     or pg_catalog.jsonb_typeof(order_items) <> 'array'
     or pg_catalog.jsonb_array_length(order_items) not between 1 and 30 then
    raise exception 'An order must contain between 1 and 30 items.';
  end if;

  v_order_number := 'VVO-' ||
    pg_catalog.to_char(pg_catalog.clock_timestamp(), 'YYMMDD') || '-' ||
    pg_catalog.upper(pg_catalog.substr(pg_catalog.gen_random_uuid()::text, 1, 6));

  insert into public.orders (
    order_number, customer_name, customer_phone, delivery_address, total,
    payment_status, payment_method
  ) values (
    v_order_number, v_name, v_phone, v_address, 0, 'pending', v_payment_method
  ) returning id into v_order_id;

  for v_item in
    select value as item from pg_catalog.jsonb_array_elements(order_items)
  loop
    if coalesce(v_item.item ->> 'product_id', '') !~
       '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception 'An order item has an invalid product.';
    end if;
    if coalesce(v_item.item ->> 'quantity', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Each quantity must be between 1 and 99.';
    end if;

    v_product_id := (v_item.item ->> 'product_id')::uuid;
    v_quantity := (v_item.item ->> 'quantity')::integer;
    if v_quantity < 1 or v_quantity > 99 then
      raise exception 'Each quantity must be between 1 and 99.';
    end if;

    select * into v_product
    from public.products
    where id = v_product_id and active = true
    for share;

    if not found then
      raise exception 'A selected product is no longer available.';
    end if;

    v_unit_price := coalesce(v_product.price, 0);
    insert into public.order_items (
      order_id, product_id, product_name, quantity, unit_price
    ) values (
      v_order_id, v_product.id, v_product.name, v_quantity, v_unit_price
    );

    v_total := v_total + (v_unit_price * v_quantity);
    v_item_count := v_item_count + 1;
  end loop;

  update public.orders set total = v_total where id = v_order_id;

  return pg_catalog.jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'total', v_total,
    'item_count', v_item_count
  );
end;
$function$;

revoke all on function public.place_customer_order(text, text, text, jsonb, text) from public;
grant execute on function public.place_customer_order(text, text, text, jsonb, text) to anon, authenticated;
