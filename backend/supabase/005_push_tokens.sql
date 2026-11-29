-- Jalankan sekali di Supabase Dashboard > SQL Editor (setelah 004_supabase_auth.sql).
-- Token Expo Push per perangkat untuk notifikasi push PentungScore.
--
-- Satu baris = satu perangkat per akun. device_id dibuat acak di aplikasi dan
-- disimpan lokal, sehingga registrasi berulang bersifat idempoten (upsert).
-- expo_push_token unik agar token yang sama tidak dikirim dua kali; saat akun
-- berganti di perangkat yang sama, backend memindahkan kepemilikan token.
create table if not exists public.push_tokens (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  expo_push_token text not null,
  platform text not null default 'unknown',
  device_name text,
  app_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_id),
  constraint push_tokens_token_key unique (expo_push_token)
);

create index if not exists push_tokens_user_id_idx on public.push_tokens(user_id);

alter table public.push_tokens enable row level security;

-- Akses hanya lewat backend memakai secret key (service_role), tidak dari klien anon.
revoke all on table public.push_tokens from anon, authenticated;
grant all on table public.push_tokens to service_role;
