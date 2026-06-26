create type compilation_status as enum (
  'DRAFT',
  'CONCEPTING',
  'CONCEPT_READY',
  'COMPILING',
  'CHECKOUT_READY',
  'AUTHORIZED',
  'FAILED'
);

create table public.compilations (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  prompt text not null,
  safe_prompt text,
  scale_mm integer not null default 28,
  finish text not null default 'RAW',
  status compilation_status not null default 'DRAFT',
  concept_image_url text,
  active_concept_url text,
  glb_url text,
  stl_url text,
  fal_concept_request_id text,
  fal_trellis_request_id text,
  provider text not null default 'fal',
  error_message text,
  extracted_tags jsonb, -- e.g. {"pose": "action", "accessory": "sword", "base": "plinth"}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  compilation_id uuid not null references public.compilations(id),
  stripe_session_id text unique not null,
  customer_email text not null,
  amount_cents integer not null default 6100,
  fulfillment_status text not null default 'QUEUED_FOR_REVIEW',
  operator_notes text,
  tracking_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ip_reviews (
  id uuid primary key default gen_random_uuid(),
  compilation_id uuid not null references public.compilations(id),
  original_prompt text not null,
  safe_prompt text not null,
  rewrite_applied boolean not null default false,
  blocked boolean not null default false,
  reason text,
  created_at timestamptz not null default now()
);

create table public.print_reviews (
  id uuid primary key default gen_random_uuid(),
  compilation_id uuid not null references public.compilations(id),
  verdict text not null default 'pending',
  triangle_count integer,
  bounds_mm jsonb,
  warnings jsonb not null default '[]'::jsonb,
  reviewed_at timestamptz
);

alter table public.compilations enable row level security;
alter table public.orders enable row level security;
alter table public.ip_reviews enable row level security;
alter table public.print_reviews enable row level security;
