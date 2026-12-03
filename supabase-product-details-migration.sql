alter table public.products
  add column if not exists key_features text not null default '';

alter table public.products
  add column if not exists quality_info text not null default '';

alter table public.products
  add column if not exists health_benefits text not null default '';
