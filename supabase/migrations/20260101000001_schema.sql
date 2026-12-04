-- SEYON THREADLINE DESIGNS — Phase C schema
-- Run in order: 01 schema, 02 rls, 03 storage.

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  phone       text check (phone is null or phone ~ '^[0-9+() -]{6,20}$'),
  role        text not null default 'customer' check (role in ('customer','admin')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role) where role = 'admin';
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every new auth user gets a 'customer' profile. Role is NEVER taken from
-- user-supplied metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''), 120), 'customer');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Block privilege escalation: a signed-in user (auth.uid() not null) can never
-- change a role. Promote admins from the SQL editor / service role only.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'profiles.role cannot be changed by a signed-in user';
  end if;
  if new.id is distinct from old.id then
    raise exception 'profiles.id is immutable';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- -------------------------------------------------------------- categories
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (char_length(name) between 1 and 80),
  tagline     text not null default '' check (char_length(tagline) <= 160),
  description text not null default '' check (char_length(description) <= 1000),
  motif       text not null default 'custom'
              check (motif in ('blouse','embroidery','traditional','custom','studio','customer')),
  sort_order  integer not null default 0,
  is_featured boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger categories_updated before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- products
create table public.products (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  reference_code    text not null unique check (char_length(reference_code) between 1 and 40),
  name              text not null check (char_length(name) between 1 and 160),
  category_id       uuid not null references public.categories(id) on delete restrict,
  short_description text not null default '' check (char_length(short_description) <= 300),
  description       text not null default '' check (char_length(description) <= 5000),
  -- NULL = price on consultation. Never defaulted to an invented value.
  price_inr         numeric(10,2) check (price_inr is null or price_inr >= 0),
  price_note        text not null default 'Price confirmed upon consultation',
  stock_status      text not null default 'made_to_order'
                    check (stock_status in ('in_stock','low_stock','made_to_order','by_consultation','out_of_stock')),
  stock_quantity    integer check (stock_quantity is null or stock_quantity >= 0),
  sizes             text[] not null default '{}',
  colors            jsonb not null default '[]' check (jsonb_typeof(colors) = 'array'),
  customization_info text not null default '' check (char_length(customization_info) <= 2000),
  is_featured       boolean not null default false,
  is_latest         boolean not null default false,
  is_published      boolean not null default false,
  created_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index products_category_idx  on public.products(category_id);
create index products_published_idx on public.products(is_published, created_at desc);
create trigger products_updated before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  alt_text     text not null default '' check (char_length(alt_text) <= 200),
  caption      text not null default '' check (char_length(caption) <= 200),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images(product_id, sort_order);
create trigger product_images_updated before update on public.product_images
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------ customer addresses
create table public.customer_addresses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  label          text not null default 'Home' check (char_length(label) <= 40),
  recipient_name text not null check (char_length(recipient_name) between 1 and 120),
  phone          text not null check (phone ~ '^[0-9+() -]{6,20}$'),
  line1          text not null check (char_length(line1) between 1 and 200),
  line2          text check (line2 is null or char_length(line2) <= 200),
  city           text not null check (char_length(city) between 1 and 80),
  state          text not null check (char_length(state) between 1 and 80),
  postal_code    text not null check (postal_code ~ '^[A-Za-z0-9 -]{3,12}$'),
  country        text not null default 'India' check (char_length(country) <= 60),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index customer_addresses_user_idx on public.customer_addresses(user_id);
create unique index customer_addresses_one_default on public.customer_addresses(user_id) where is_default;
create trigger customer_addresses_updated before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ orders
create sequence public.order_number_seq start 1001;

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  order_number     text not null unique
                   default ('SEY-' || nextval('public.order_number_seq')),
  user_id          uuid references public.profiles(id) on delete set null,
  status           text not null default 'pending'
                   check (status in ('pending','confirmed','in_production','ready','shipped','delivered','cancelled')),
  subtotal_inr     numeric(12,2) check (subtotal_inr is null or subtotal_inr >= 0),
  shipping_address jsonb,
  contact_phone    text,
  customer_note    text check (customer_note is null or char_length(customer_note) <= 1000),
  admin_note       text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index orders_user_idx   on public.orders(user_id);
create index orders_status_idx on public.orders(status, created_at desc);
create trigger orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders(id) on delete cascade,
  product_id     uuid references public.products(id) on delete set null,
  product_name   text not null,
  reference_code text,
  size           text,
  color          text,
  quantity       integer not null check (quantity between 1 and 99),
  unit_price_inr numeric(10,2) check (unit_price_inr is null or unit_price_inr >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index order_items_order_idx on public.order_items(order_id);
create trigger order_items_updated before update on public.order_items
  for each row execute function public.set_updated_at();

-- Structure only. Razorpay integration is a later phase; nothing writes here yet.
create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders(id) on delete restrict,
  provider            text not null default 'razorpay',
  provider_payment_id text unique,
  amount_inr          numeric(12,2) not null check (amount_inr >= 0),
  currency            text not null default 'INR' check (currency = upper(currency) and char_length(currency) = 3),
  status              text not null default 'created'
                      check (status in ('created','authorized','captured','failed','refunded')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index payments_order_idx on public.payments(order_id);
create trigger payments_updated before update on public.payments
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------- enquiries
create table public.custom_stitching_enquiries (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references auth.users(id) on delete set null,
  full_name           text not null check (char_length(full_name) between 1 and 120),
  whatsapp_number     text not null check (whatsapp_number ~ '^[0-9]{10,15}$'),
  clothing_category   text not null check (char_length(clothing_category) between 1 and 80),
  design_description  text not null check (char_length(design_description) between 15 and 3000),
  preferred_size      text check (preferred_size is null or char_length(preferred_size) <= 40),
  measurements        text check (measurements is null or char_length(measurements) <= 2000),
  preferred_color     text check (preferred_color is null or char_length(preferred_color) <= 80),
  required_date       date,
  status              text not null default 'new'
                      check (status in ('new','contacted','quoted','in_progress','completed','closed')),
  admin_note          text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index custom_enq_status_idx on public.custom_stitching_enquiries(status, created_at desc);
create trigger custom_enq_updated before update on public.custom_stitching_enquiries
  for each row execute function public.set_updated_at();

create table public.contact_enquiries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete set null,
  name       text not null check (char_length(name) between 1 and 120),
  contact    text not null check (char_length(contact) between 3 and 160),
  subject    text check (subject is null or char_length(subject) <= 160),
  message    text not null check (char_length(message) between 10 and 3000),
  status     text not null default 'new' check (status in ('new','replied','closed')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contact_enq_status_idx on public.contact_enquiries(status, created_at desc);
create trigger contact_enq_updated before update on public.contact_enquiries
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------- reviews
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  rating      smallint not null check (rating between 1 and 5),
  title       text check (title is null or char_length(title) <= 120),
  body        text check (body is null or char_length(body) <= 2000),
  is_approved boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product_idx on public.reviews(product_id) where is_approved;
create trigger reviews_updated before update on public.reviews
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------- site settings
create table public.site_settings (
  id         uuid primary key default gen_random_uuid(),
  key        text not null unique check (key ~ '^[a-z0-9_.]+$'),
  value      jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger site_settings_updated before update on public.site_settings
  for each row execute function public.set_updated_at();
