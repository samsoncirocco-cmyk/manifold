create type compilation_status as enum (
  'DRAFT',
  'COMPILING',
  'CHECKOUT_READY',
  'AUTHORIZED',
  'FAILED'
);

create table public.compilations (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  prompt text not null,
  scale_mm integer not null default 28,
  finish text not null default 'RAW',
  status compilation_status not null default 'DRAFT',
  concept_image_url text,
  glb_url text,
  stl_url text,
  extracted_tags jsonb, -- e.g. {"pose": "action", "accessory": "sword", "base": "plinth"}
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  compilation_id uuid not null references public.compilations(id),
  stripe_session_id text unique not null,
  customer_email text not null,
  amount_cents integer not null default 6100,
  fulfillment_status text not null default 'QUEUED_FOR_PRINT',
  created_at timestamptz not null default now()
);

alter table public.compilations enable row level security;
alter table public.orders enable row level security;
