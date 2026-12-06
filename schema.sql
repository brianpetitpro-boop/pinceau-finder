-- Pinceau Finder — schéma Supabase
-- À exécuter une seule fois dans Supabase > SQL Editor > New query.
create table if not exists public.pinceaux (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  colonne text not null,
  ligne text not null,
  famille text not null default '',
  marque text not null default '',
  typologie text not null default 'Huile / Acrylique',
  code_barres text not null default '',
  reference_magasin text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pinceaux_user_id_idx on public.pinceaux(user_id);
create index if not exists pinceaux_barcode_idx on public.pinceaux(code_barres);
create index if not exists pinceaux_reference_idx on public.pinceaux(reference_magasin);

alter table public.pinceaux enable row level security;

drop policy if exists "Chaque utilisateur lit ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur lit ses pinceaux"
on public.pinceaux for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur ajoute ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur ajoute ses pinceaux"
on public.pinceaux for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur modifie ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur modifie ses pinceaux"
on public.pinceaux for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur supprime ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur supprime ses pinceaux"
on public.pinceaux for delete to authenticated
using (auth.uid() = user_id);

-- Recommandé : désactiver l'inscription publique dans Supabase Auth.
-- Créer toi-même ton utilisateur depuis Authentication > Users > Add user.
