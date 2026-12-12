-- Atmonsur Store schema. Runs on every server start; safe to re-run.
-- All money is stored in kobo (₦1 = 100 kobo) as integers.

create table if not exists categories (
  name text primary key,
  note text not null default '',
  color text not null default '#f4f6f8',   -- card background on the home page
  art_kind text not null default 'pack',   -- illustration when there is no photo: bottle | carton | bag | pack | jar | cleaner
  sort int not null default 0
);
create table if not exists products (
  id int generated always as identity primary key,
  name text not null,
  category text not null references categories (name) on update cascade,
  pack text not null,
  price_kobo int not null check (price_kobo > 0),
  bulk_price_kobo int not null check (bulk_price_kobo > 0 and bulk_price_kobo <= price_kobo),
  bulk_min_qty int not null default 5 check (bulk_min_qty >= 1), -- wholesale price applies from this many packs
  badge text,
  image_url text,
  art_kind text not null default 'pack',
  color text not null default '#f47820',
  active boolean not null default true,
  sort int not null default 0
);

create table if not exists delivery_zones (
  id text primary key,
  name text not null,
  fee_kobo int not null check (fee_kobo >= 0),
  needs_address boolean not null default true,
  active boolean not null default true,
  sort int not null default 0
);
-- Quantity-based delivery: the fee covers up to included_packs; each pack above adds extra_per_pack_kobo (0 = flat).
alter table delivery_zones add column if not exists included_packs int not null default 0 check (included_packs >= 0);
alter table delivery_zones add column if not exists extra_per_pack_kobo int not null default 0 check (extra_per_pack_kobo >= 0);
-- Delivery fees are no longer charged online (the team quotes them on WhatsApp), so new options need no fee.
alter table delivery_zones alter column fee_kobo set default 0;

create table if not exists orders (
  id int generated always as identity primary key,
  reference text not null unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  fulfilment text not null default 'new' check (fulfilment in ('new', 'dispatched', 'delivered', 'cancelled')),
  customer_name text not null,
  email text not null,
  phone text not null,
  delivery_zone text not null,
  delivery_zone_name text not null,
  address text,
  city text,
  notes text,
  subtotal_kobo int not null,
  delivery_fee_kobo int not null,
  total_kobo int not null,
  payment_reference text,                 -- PalmPay's order number (orderNo)
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists order_items (
  id int generated always as identity primary key,
  order_id int not null references orders (id) on delete cascade,
  product_id int references products (id) on delete set null,
  name text not null,
  pack text not null,
  qty int not null check (qty > 0),
  unit_price_kobo int not null,
  line_total_kobo int not null
);

create table if not exists enquiries (
  id int generated always as identity primary key,
  name text not null,
  phone text not null,
  email text not null,
  subject text not null,
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at on orders (created_at desc);

-- Databases created while the store used Paystack: rename the payment column.
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'orders' and column_name = 'paystack_transaction_id') then
    alter table orders rename column paystack_transaction_id to payment_reference;
  end if;
end $$;
create index if not exists order_items_order on order_items (order_id);

-- Customer accounts (optional: guests can still check out).
create table if not exists customers (
  id int generated always as identity primary key,
  email text not null unique,             -- stored lowercase
  name text not null,
  phone text not null,
  password_hash text not null,            -- scrypt, see passwords.ts
  email_verified_at timestamptz,
  address text,
  city text,
  delivery_zone text,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,            -- sha256 of the cookie value; the raw token is never stored
  customer_id int not null references customers (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists email_tokens (
  token_hash text primary key,            -- sha256 of the emailed token
  customer_id int not null references customers (id) on delete cascade,
  purpose text not null check (purpose in ('verify', 'reset')),
  expires_at timestamptz not null
);

alter table orders add column if not exists customer_id int references customers (id) on delete set null;
create index if not exists orders_customer on orders (customer_id, created_at desc);
create index if not exists sessions_customer on sessions (customer_id);

-- Product pages: optional longer text shown on the product's own page.
alter table products add column if not exists description text;

-- How the customer pays, always BEFORE delivery: 'palmpay' (online at checkout) or 'transfer' (bank transfer to the store,
-- used while PalmPay isn't set up). Transfer orders stay 'pending' until the owner sees the money and marks them paid.
alter table orders add column if not exists payment_method text not null default 'palmpay';

-- Product photos uploaded in admin, stored in the database so no extra file-storage service is needed.
-- Served at /images/<id>; a replaced photo gets a new id, so each address can be cached forever.
-- One-off data steps already applied to this database (e.g. adding supplied product photos once).
create table if not exists app_settings (
  key text primary key,
  value text not null
);

create table if not exists images (
  id int generated always as identity primary key,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null,
  created_at timestamptz not null default now()
);

-- Account features: saved delivery addresses and favourite products.
create table if not exists customer_addresses (
  id int generated always as identity primary key,
  customer_id int not null references customers (id) on delete cascade,
  label text not null,                    -- e.g. 'Shop', 'Home', 'Office'
  delivery_zone text not null,
  address text,
  city text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists customer_addresses_customer on customer_addresses (customer_id);

create table if not exists customer_favourites (
  customer_id int not null references customers (id) on delete cascade,
  product_id int not null references products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, product_id)
);

-- Earlier versions kept one address on the customer row: move it into the address book (once; the row is then cleared).
insert into customer_addresses (customer_id, label, delivery_zone, address, city, is_default)
  select id, 'Main address', delivery_zone, address, city, true from customers where delivery_zone is not null;
update customers set delivery_zone = null, address = null, city = null where delivery_zone is not null;

-- Pay-on-delivery was replaced by pay-before-delivery (bank transfer).
update orders set payment_method = 'transfer' where payment_method = 'on_delivery';

-- Password-guarding attempt counts, shared by every server instance (see rateLimit.ts). Keys are sha256 hashes.
create table if not exists auth_attempts (key_hash text not null, at timestamptz not null default now());
create index if not exists auth_attempts_key_at on auth_attempts (key_hash, at);

-- Delivery tracking: when an order left the store (or was ready for pickup) and when the customer received it.
alter table orders add column if not exists dispatched_at timestamptz;
alter table orders add column if not exists delivered_at timestamptz;

-- Sign in with Google: Google's permanent id for the person. Google-only accounts have an empty password_hash.
alter table customers add column if not exists google_sub text;
create unique index if not exists customers_google_sub on customers (google_sub) where google_sub is not null;
