-- VibeStore — schéma Supabase (Postgres) — v0.3
-- Modèle distribution : les artistes et leurs titres sont ajoutés uniquement par l'équipe VibeStore (admin).
-- À coller en entier dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans danger sur un projet vide.
--
-- Compte administrateur : le premier compte créé avec l'email listé dans handle_new_user() devient admin.
-- Modifie la liste ci-dessous AVANT d'exécuter si besoin.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'listener' check (role in ('listener','artist','admin')),
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create table if not exists public.artists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles(id) on delete set null,   -- rempli quand l'artiste crée son compte
  name text not null,
  bio text not null default '',
  genre text not null default '',
  account text not null default 'invited' check (account in ('invited','active')),
  status text not null default 'approved' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

-- Email d'invitation de l'artiste : lisible par l'admin uniquement (jamais public).
create table if not exists public.artist_invites (
  artist_id uuid primary key references public.artists(id) on delete cascade,
  email text not null unique
);

create table if not exists public.releases (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('album','single')),
  price integer not null check (price >= 500),            -- FCFA, minimum 500
  color text not null default '#8B5CF6',
  cover_path text,
  status text not null default 'approved' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references public.releases(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  title text not null,
  duration integer not null default 180,
  price integer not null check (price >= 500),
  seed integer not null default 1,                         -- son de démonstration (remplacé par le vrai audio)
  audio_name text not null default '',
  audio_path text,                                         -- fichier complet (stockage privé)
  preview_path text,                                       -- extrait de 30 s
  plays integer not null default 0,
  status text not null default 'approved' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  item_type text not null check (item_type in ('track','release')),
  item_id uuid not null,
  artist_id uuid not null references public.artists(id),
  amount integer not null,
  commission_pct numeric(5,2) not null,
  method text not null,
  provider_ref text,
  status text not null default 'paid' check (status in ('pending','paid','failed')),
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  commission_pct numeric(5,2) not null default 20,
  promo_commission_pct numeric(5,2) not null default 15,
  promo_months integer not null default 6,
  launch_at timestamptz not null default now(),
  min_price integer not null default 500,
  demo_payments boolean not null default true,             -- paiement simulé : à passer à false avec un vrai opérateur
  payment_methods jsonb not null default
    '[{"id":"momo","label":"MTN Mobile Money","enabled":true},{"id":"om","label":"Orange Money","enabled":true},{"id":"card","label":"Carte bancaire","enabled":false}]'
);
insert into public.settings default values on conflict do nothing;

-- L'utilisateur courant est-il admin ?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Création automatique du profil à l'inscription.
--  - email d'un artiste invité par VibeStore -> compte artiste, relié à sa fiche
--  - email de l'équipe -> admin
--  - sinon -> auditeur
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv_artist uuid;
  r text := 'listener';
begin
  select artist_id into inv_artist from public.artist_invites where lower(email) = lower(new.email) limit 1;
  if inv_artist is not null then r := 'artist'; end if;
  if lower(new.email) = any (array['gabrielfokou26@gmail.com']) then r := 'admin'; end if;   -- équipe VibeStore

  insert into public.profiles (id, name, email, role)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(new.email,'@',1)), new.email, r);

  if inv_artist is not null then
    update public.artists set user_id = new.id, account = 'active' where id = inv_artist and user_id is null;
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sécurité (RLS)
alter table public.profiles       enable row level security;
alter table public.artists        enable row level security;
alter table public.artist_invites enable row level security;
alter table public.releases       enable row level security;
alter table public.tracks         enable row level security;
alter table public.purchases      enable row level security;
alter table public.settings       enable row level security;

drop policy if exists "profil: lecture soi/admin" on public.profiles;
drop policy if exists "profil: modif admin" on public.profiles;
create policy "profil: lecture soi/admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profil: modif admin" on public.profiles for update using (public.is_admin());

drop policy if exists "artistes: publics si validés" on public.artists;
drop policy if exists "artistes: ajout par admin" on public.artists;
drop policy if exists "artistes: modif admin" on public.artists;
create policy "artistes: publics si validés" on public.artists for select
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());
create policy "artistes: ajout par admin" on public.artists for insert with check (public.is_admin());
create policy "artistes: modif admin" on public.artists for update using (public.is_admin());

drop policy if exists "invitations: admin" on public.artist_invites;
create policy "invitations: admin" on public.artist_invites for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "sorties: publiques si validées" on public.releases;
drop policy if exists "sorties: ajout par admin" on public.releases;
drop policy if exists "sorties: modif admin" on public.releases;
create policy "sorties: publiques si validées" on public.releases for select using (
  status = 'approved' or public.is_admin()
  or exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));
create policy "sorties: ajout par admin" on public.releases for insert with check (public.is_admin());
create policy "sorties: modif admin" on public.releases for update using (public.is_admin());

drop policy if exists "titres: publics si validés" on public.tracks;
drop policy if exists "titres: ajout par admin" on public.tracks;
drop policy if exists "titres: modif admin" on public.tracks;
create policy "titres: publics si validés" on public.tracks for select using (
  status = 'approved' or public.is_admin()
  or exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));
create policy "titres: ajout par admin" on public.tracks for insert with check (public.is_admin());
create policy "titres: modif admin" on public.tracks for update using (public.is_admin());

drop policy if exists "achats: voir les siens / artiste / admin" on public.purchases;
create policy "achats: voir les siens / artiste / admin" on public.purchases for select using (
  user_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));
-- Aucun insert direct : les achats passent par simulate_checkout() (démo) puis par le serveur de paiement.

drop policy if exists "réglages: lecture publique" on public.settings;
drop policy if exists "réglages: modif admin" on public.settings;
create policy "réglages: lecture publique" on public.settings for select using (true);
create policy "réglages: modif admin" on public.settings for update using (public.is_admin());

-- Compteur d'écoutes (n'importe quel utilisateur connecté)
create or replace function public.count_play(p_track uuid) returns void
language sql security definer set search_path = public as $$
  update public.tracks set plays = plays + 1 where id = p_track and status = 'approved' and auth.uid() is not null;
$$;

-- Achat SIMULÉ (démonstration) : le serveur lit les prix, applique la commission, n'accepte rien du client.
-- À remplacer par une fonction appelée après confirmation de l'opérateur (Mobile Money / carte), puis
-- passer settings.demo_payments à false : cette fonction refusera alors tout achat.
create or replace function public.simulate_checkout(p_items jsonb, p_method text) returns setof public.purchases
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  uid uuid := auth.uid();
  pct numeric;
  apct numeric;
  it jsonb;
  t public.tracks%rowtype;
  rel public.releases%rowtype;
  row public.purchases%rowtype;
begin
  if uid is null then raise exception 'Connecte-toi pour acheter.'; end if;
  if exists (select 1 from public.profiles where id = uid and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  select * into s from public.settings where id = 1;
  if not s.purchases_enabled then raise exception 'Les achats ne sont pas encore ouverts.'; end if;
  if not s.demo_payments then raise exception 'Le paiement simulé est désactivé.'; end if;
  if not exists (select 1 from jsonb_array_elements(s.payment_methods) m where m->>'id' = p_method and (m->>'enabled')::boolean) then
    raise exception 'Choisis un moyen de paiement disponible.';
  end if;
  pct := case when now() < s.launch_at + make_interval(months => s.promo_months) then s.promo_commission_pct else s.commission_pct end;

  for it in select * from jsonb_array_elements(p_items) loop
    if it->>'type' = 'track' then
      select * into t from public.tracks where id = (it->>'id')::uuid and status = 'approved';
      if not found then continue; end if;
      if exists (select 1 from public.purchases where user_id = uid and status = 'paid' and
           ((item_type = 'track' and item_id = t.id) or (item_type = 'release' and item_id = t.release_id))) then continue; end if;
      select coalesce((select commission_pct from public.artist_private where artist_id = t.artist_id), pct) into apct;
      insert into public.purchases (user_id, item_type, item_id, artist_id, amount, commission_pct, method)
        values (uid, 'track', t.id, t.artist_id, t.price, apct, p_method) returning * into row;
      return next row;
    elsif it->>'type' = 'album' then
      select * into rel from public.releases where id = (it->>'id')::uuid and status = 'approved';
      if not found then continue; end if;
      if exists (select 1 from public.purchases where user_id = uid and status = 'paid' and item_type = 'release' and item_id = rel.id) then continue; end if;
      select coalesce((select commission_pct from public.artist_private where artist_id = rel.artist_id), pct) into apct;
      insert into public.purchases (user_id, item_type, item_id, artist_id, amount, commission_pct, method)
        values (uid, 'release', rel.id, rel.artist_id, rel.price, apct, p_method) returning * into row;
      return next row;
    end if;
  end loop;
end $$;

-- Stockage : créer dans Supabase > Storage (ou utiliser Cloudinary)
--   previews (public) : extraits de 30 s  |  audio (privé) : fichiers complets  |  covers (public) : pochettes

-- ============================================================
-- Stockage audio (v0.3b) — extraits publics, fichiers complets privés
-- ============================================================
insert into storage.buckets (id, name, public) values ('previews', 'previews', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit) values ('audio', 'audio', false, 52428800) on conflict (id) do nothing;

drop policy if exists "previews: lecture publique" on storage.objects;
drop policy if exists "previews: écriture admin" on storage.objects;
drop policy if exists "audio: écriture admin" on storage.objects;
drop policy if exists "audio: lecture acheteurs" on storage.objects;

create policy "previews: lecture publique" on storage.objects for select using (bucket_id = 'previews');
create policy "previews: écriture admin" on storage.objects for all
  using (bucket_id = 'previews' and public.is_admin()) with check (bucket_id = 'previews' and public.is_admin());

-- Fichiers complets : l'admin gère tout ; un auditeur ne peut lire (lien signé) que ce qu'il a acheté ; l'artiste ses propres titres.
-- Le premier dossier du chemin est l'identifiant du titre : <id titre>/full.mp3
create policy "audio: écriture admin" on storage.objects for all
  using (bucket_id = 'audio' and public.is_admin()) with check (bucket_id = 'audio' and public.is_admin());
create policy "audio: lecture acheteurs" on storage.objects for select using (
  bucket_id = 'audio' and exists (
    select 1 from public.tracks t
    where t.id::text = split_part(name, '/', 1)
      and (
        exists (select 1 from public.purchases p where p.user_id = auth.uid() and p.status = 'paid'
                  and ((p.item_type = 'track' and p.item_id = t.id) or (p.item_type = 'release' and p.item_id = t.release_id)))
        or exists (select 1 from public.artists a where a.id = t.artist_id and a.user_id = auth.uid())
      )));

-- ============================================================
-- Pochettes (v0.3c) — images publiques
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit) values ('covers', 'covers', true, 5242880) on conflict (id) do nothing;
drop policy if exists "covers: lecture publique" on storage.objects;
drop policy if exists "covers: écriture admin" on storage.objects;
create policy "covers: lecture publique" on storage.objects for select using (bucket_id = 'covers');
create policy "covers: écriture admin" on storage.objects for all
  using (bucket_id = 'covers' and public.is_admin()) with check (bucket_id = 'covers' and public.is_admin());

-- ============================================================
-- Suppression par l'admin (v0.3d)
-- ============================================================
drop policy if exists "artistes: suppression admin" on public.artists;
drop policy if exists "sorties: suppression admin" on public.releases;
drop policy if exists "titres: suppression admin" on public.tracks;
create policy "artistes: suppression admin" on public.artists for delete using (public.is_admin());
create policy "sorties: suppression admin" on public.releases for delete using (public.is_admin());
create policy "titres: suppression admin" on public.tracks for delete using (public.is_admin());

-- ============================================================
-- Paroles, clips, notifications (v0.4)
-- ============================================================
alter table public.tracks   add column if not exists lyrics text not null default '';       -- paroles (format LRC : [mm:ss.xx] ligne)
alter table public.releases add column if not exists video_url text;                         -- clip : lien YouTube ou fichier du stockage

-- Annonces affichées dans l'app (nouvelle sortie, message de l'équipe). Lecture publique, écriture admin.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  url text not null default '/',
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
drop policy if exists "notifications: lecture publique" on public.notifications;
drop policy if exists "notifications: ajout admin" on public.notifications;
drop policy if exists "notifications: suppression admin" on public.notifications;
create policy "notifications: lecture publique" on public.notifications for select using (true);
create policy "notifications: ajout admin" on public.notifications for insert with check (public.is_admin());
create policy "notifications: suppression admin" on public.notifications for delete using (public.is_admin());

-- Abonnements aux notifications push (un par appareil). Le navigateur peut s'abonner ; seul le serveur les lit.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push: abonnement libre" on public.push_subscriptions;
create policy "push: abonnement libre" on public.push_subscriptions for insert with check (true);

-- Clips vidéo (fichiers jusqu'à 50 Mo) : lecture publique, écriture admin.
insert into storage.buckets (id, name, public, file_size_limit) values ('videos', 'videos', true, 52428800) on conflict (id) do nothing;
drop policy if exists "videos: lecture publique" on storage.objects;
drop policy if exists "videos: écriture admin" on storage.objects;
create policy "videos: lecture publique" on storage.objects for select using (bucket_id = 'videos');
create policy "videos: écriture admin" on storage.objects for all
  using (bucket_id = 'videos' and public.is_admin()) with check (bucket_id = 'videos' and public.is_admin());

-- ============================================================
-- v0.5 : coups de cœur (♥) enregistrés dans le compte
-- ============================================================
create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
alter table public.likes enable row level security;
drop policy if exists "likes: lecture des siens" on public.likes;
drop policy if exists "likes: ajout" on public.likes;
drop policy if exists "likes: retrait" on public.likes;
create policy "likes: lecture des siens" on public.likes for select using (user_id = auth.uid());
create policy "likes: ajout" on public.likes for insert with check (user_id = auth.uid());
create policy "likes: retrait" on public.likes for delete using (user_id = auth.uid());

-- Compteur public (nombre de ♥ par titre), sans révéler qui a aimé.
create or replace function public.track_like_counts()
returns table (track_id uuid, n bigint)
language sql security definer set search_path = public stable as
$$ select track_id, count(*) from public.likes group by track_id $$;
grant execute on function public.track_like_counts() to anon, authenticated;


-- ============================================================
-- v0.6 : gestion des artistes (fiche, contrat, versements, demandes)
-- ============================================================
alter table public.artists add column if not exists photo_path text;
alter table public.artists add column if not exists city text not null default '';
alter table public.artists add column if not exists links jsonb not null default '{}'::jsonb;   -- instagram, tiktok, youtube, whatsapp
alter table public.artists add column if not exists verified boolean not null default false;

-- Contrat et paiement : visible par l'admin et par l'artiste concerné seulement.
create table if not exists public.artist_private (
  artist_id uuid primary key references public.artists(id) on delete cascade,
  payout_method text not null default 'momo',
  payout_number text not null default '',
  commission_pct numeric check (commission_pct is null or (commission_pct >= 0 and commission_pct <= 60)),  -- null = commission générale
  contract_start date
);
alter table public.artist_private enable row level security;
drop policy if exists "contrat: admin" on public.artist_private;
drop policy if exists "contrat: lecture artiste" on public.artist_private;
create policy "contrat: admin" on public.artist_private for all using (public.is_admin()) with check (public.is_admin());
create policy "contrat: lecture artiste" on public.artist_private for select
  using (exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));

-- Notes internes : admin uniquement.
create table if not exists public.artist_notes (
  artist_id uuid primary key references public.artists(id) on delete cascade,
  notes text not null default ''
);
alter table public.artist_notes enable row level security;
drop policy if exists "notes: admin" on public.artist_notes;
create policy "notes: admin" on public.artist_notes for all using (public.is_admin()) with check (public.is_admin());

-- Versements faits aux artistes.
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null default 'momo',
  reference text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.payouts enable row level security;
drop policy if exists "versements: admin" on public.payouts;
drop policy if exists "versements: lecture artiste" on public.payouts;
create policy "versements: admin" on public.payouts for all using (public.is_admin()) with check (public.is_admin());
create policy "versements: lecture artiste" on public.payouts for select
  using (exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));

-- Demandes de l'artiste à l'équipe (nouveau titre, modification…).
create table if not exists public.artist_requests (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  kind text not null default 'other' check (kind in ('track','edit','payout','other')),
  message text not null check (length(message) between 3 and 2000),
  status text not null default 'open' check (status in ('open','done')),
  reply text not null default '',
  created_at timestamptz not null default now()
);
alter table public.artist_requests enable row level security;
drop policy if exists "demandes: admin" on public.artist_requests;
drop policy if exists "demandes: lecture artiste" on public.artist_requests;
drop policy if exists "demandes: ajout artiste" on public.artist_requests;
create policy "demandes: admin" on public.artist_requests for all using (public.is_admin()) with check (public.is_admin());
create policy "demandes: lecture artiste" on public.artist_requests for select
  using (exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));
create policy "demandes: ajout artiste" on public.artist_requests for insert
  with check (status = 'open' and reply = '' and exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));

-- ============================================================
-- v0.7 : distribution sur les autres plateformes
-- ============================================================
alter table public.artist_private add column if not exists distribution text not null default 'none' check (distribution in ('none','requested','progress','active'));
alter table public.artist_private add column if not exists distributor text not null default '';
alter table public.artist_requests drop constraint if exists artist_requests_kind_check;
alter table public.artist_requests add constraint artist_requests_kind_check check (kind in ('track','edit','payout','distribution','other'));

-- ============================================================
-- v0.8 : inscrits (ville) et moderation (suspension de compte)
-- ============================================================
alter table public.profiles add column if not exists city text not null default '';
alter table public.profiles add column if not exists blocked boolean not null default false;
alter table public.profiles add column if not exists blocked_reason text not null default '';

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv_artist uuid;
  r text := 'listener';
begin
  select artist_id into inv_artist from public.artist_invites where lower(email) = lower(new.email) limit 1;
  if inv_artist is not null then r := 'artist'; end if;
  if lower(new.email) = any (array['gabrielfokou26@gmail.com']) then r := 'admin'; end if;

  insert into public.profiles (id, name, email, role, city)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(new.email,'@',1)), new.email, r, left(coalesce(new.raw_user_meta_data->>'city',''), 80));

  if inv_artist is not null then
    update public.artists set user_id = new.id, account = 'active' where id = inv_artist and user_id is null;
  end if;
  return new;
end $$;

-- Seule l'equipe suspend, et jamais un compte equipe ou artiste (garde-fou).
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.blocked and new.role = 'admin' then raise exception 'Un compte équipe ne peut pas être suspendu.'; end if;
  return new;
end $$;
drop trigger if exists guard_profile_update on public.profiles;
create trigger guard_profile_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ============================================================
-- v0.9 : interrupteur des achats (en attendant les API de paiement)
-- ============================================================
alter table public.settings add column if not exists purchases_enabled boolean not null default true;

-- ============================================================
-- v1.0 : paiement reel Mobile Money (GuTouch / TouchPay)
-- Ces fonctions ne sont appelables que par le serveur (cle service_role), jamais depuis le navigateur.
-- ============================================================
create index if not exists purchases_provider_ref_idx on public.purchases (provider_ref);

-- Cree les achats « en attente » d'une commande (ils ne donnent aucun droit tant qu'ils ne sont pas payes).
create or replace function public.create_pending_order(p_user uuid, p_items jsonb, p_method text, p_ref text) returns setof public.purchases
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  pct numeric;
  apct numeric;
  it jsonb;
  t public.tracks%rowtype;
  rel public.releases%rowtype;
  row public.purchases%rowtype;
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then raise exception 'Compte introuvable.'; end if;
  if exists (select 1 from public.profiles where id = p_user and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  select * into s from public.settings where id = 1;
  if not s.purchases_enabled then raise exception 'Les achats ne sont pas encore ouverts.'; end if;
  if s.demo_payments then raise exception 'Le paiement réel n''est pas activé.'; end if;
  if not exists (select 1 from jsonb_array_elements(s.payment_methods) m where m->>'id' = p_method and (m->>'enabled')::boolean) then
    raise exception 'Choisis un moyen de paiement disponible.';
  end if;
  pct := case when now() < s.launch_at + make_interval(months => s.promo_months) then s.promo_commission_pct else s.commission_pct end;
  -- une nouvelle tentative remplace les anciennes commandes restees en attente de cet utilisateur
  update public.purchases set status = 'failed' where user_id = p_user and status = 'pending';

  for it in select * from jsonb_array_elements(p_items) loop
    if it->>'type' = 'track' then
      select * into t from public.tracks where id = (it->>'id')::uuid and status = 'approved';
      if not found then continue; end if;
      if exists (select 1 from public.purchases where user_id = p_user and status = 'paid' and
           ((item_type = 'track' and item_id = t.id) or (item_type = 'release' and item_id = t.release_id))) then continue; end if;
      select coalesce((select commission_pct from public.artist_private where artist_id = t.artist_id), pct) into apct;
      insert into public.purchases (user_id, item_type, item_id, artist_id, amount, commission_pct, method, provider_ref, status)
        values (p_user, 'track', t.id, t.artist_id, t.price, apct, p_method, p_ref, 'pending') returning * into row;
      return next row;
    elsif it->>'type' = 'album' then
      select * into rel from public.releases where id = (it->>'id')::uuid and status = 'approved';
      if not found then continue; end if;
      if exists (select 1 from public.purchases where user_id = p_user and status = 'paid' and item_type = 'release' and item_id = rel.id) then continue; end if;
      select coalesce((select commission_pct from public.artist_private where artist_id = rel.artist_id), pct) into apct;
      insert into public.purchases (user_id, item_type, item_id, artist_id, amount, commission_pct, method, provider_ref, status)
        values (p_user, 'release', rel.id, rel.artist_id, rel.price, apct, p_method, p_ref, 'pending') returning * into row;
      return next row;
    end if;
  end loop;
end $$;

-- Conclut une commande : paye ou echouee (ne touche que les achats encore en attente).
create or replace function public.finalize_order(p_ref text, p_ok boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.purchases set status = case when p_ok then 'paid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.create_pending_order(uuid, jsonb, text, text) from public, anon, authenticated;
revoke execute on function public.finalize_order(text, boolean) from public, anon, authenticated;

-- ============================================================
-- v1.1 : sons et clips separes
-- ============================================================
alter table public.tracks add column if not exists media text not null default 'sound' check (media in ('sound','clip'));
-- les titres deja envoyes sous forme de video deviennent des clips
update public.tracks set media = 'clip' where media = 'sound' and audio_path ~* '\.(mp4|m4v|mov|webm)$';

-- ============================================================
-- v1.2 : promos (publicites de marque, ex. Blue Energy) - rien a vendre
-- ============================================================
create table if not exists public.promos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  brand text not null default 'Blue Energy',
  video_url text not null,
  cta_label text,
  cta_url text,
  active boolean not null default true,
  views integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.promos enable row level security;
drop policy if exists "promos: lecture publique" on public.promos;
drop policy if exists "promos: admin" on public.promos;
create policy "promos: lecture publique" on public.promos for select using (active or public.is_admin());
create policy "promos: admin" on public.promos for all using (public.is_admin()) with check (public.is_admin());
create or replace function public.promo_view(p_id uuid) returns void language sql security definer set search_path = public as $$
  update public.promos set views = views + 1 where id = p_id and active;
$$;
grant execute on function public.promo_view(uuid) to anon, authenticated;

-- ============================================================
-- v1.3 : changement d'email d'un artiste ayant deja un compte (sans cle serveur)
-- ============================================================
create or replace function public.admin_set_artist_email(p_artist uuid, p_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_user uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’équipe VibeStore.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email invalide.'; end if;
  select user_id into v_user from public.artists where id = p_artist;
  if v_user is null then raise exception 'Cet artiste n’a pas encore de compte : change son email d’invitation.'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id <> v_user) then raise exception 'Cet email est déjà utilisé par un autre compte.'; end if;
  update auth.users set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = v_user;
  update auth.identities set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(v_email)) where user_id = v_user and provider = 'email';
  update public.profiles set email = v_email where id = v_user;
  insert into public.artist_invites(artist_id, email) values (p_artist, v_email) on conflict (artist_id) do update set email = excluded.email;
end $$;
revoke execute on function public.admin_set_artist_email(uuid, text) from public, anon;
grant execute on function public.admin_set_artist_email(uuid, text) to authenticated;

-- ============================================================
-- v1.4 : droits explicites du role serveur (paiement reel)
-- ============================================================
grant execute on function public.create_pending_order(uuid, jsonb, text, text) to service_role;
grant execute on function public.finalize_order(text, boolean) to service_role;

-- ============================================================
-- v1.5 : suppression sans trace
--  - les annonces qui renvoient vers une sortie / un titre / un artiste supprimé disparaissent avec lui
--  - les tentatives de paiement non abouties (en attente / échouées) ne bloquent plus la suppression
-- ============================================================
create or replace function public.purge_on_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.notifications where url like '%' || old.id::text || '%';
  return old;
end $$;

create or replace function public.purge_unpaid_on_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'artists' then
    delete from public.purchases where artist_id = old.id and status <> 'paid';
  else
    delete from public.purchases where item_id = old.id and status <> 'paid';
  end if;
  return old;
end $$;

drop trigger if exists purge_notifs_releases on public.releases;
drop trigger if exists purge_notifs_tracks on public.tracks;
drop trigger if exists purge_notifs_artists on public.artists;
create trigger purge_notifs_releases after delete on public.releases for each row execute function public.purge_on_delete();
create trigger purge_notifs_tracks   after delete on public.tracks   for each row execute function public.purge_on_delete();
create trigger purge_notifs_artists  after delete on public.artists  for each row execute function public.purge_on_delete();

drop trigger if exists purge_unpaid_releases on public.releases;
drop trigger if exists purge_unpaid_tracks on public.tracks;
drop trigger if exists purge_unpaid_artists on public.artists;
create trigger purge_unpaid_releases before delete on public.releases for each row execute function public.purge_unpaid_on_delete();
create trigger purge_unpaid_tracks   before delete on public.tracks   for each row execute function public.purge_unpaid_on_delete();
create trigger purge_unpaid_artists  before delete on public.artists  for each row execute function public.purge_unpaid_on_delete();

-- ============================================================
-- v1.6 : une sortie et ses titres appartiennent toujours au même artiste
--  - répare les sorties dont l'artiste ne correspond pas à celui de leurs titres (le titre fait foi)
--  - empêche que cela se reproduise
-- ============================================================
update public.releases r set artist_id = t.artist_id
from (select distinct on (release_id) release_id, artist_id from public.tracks order by release_id, created_at) t
where t.release_id = r.id and t.artist_id <> r.artist_id;

create or replace function public.tracks_follow_release()
returns trigger language plpgsql set search_path = public as $$
begin
  select artist_id into new.artist_id from public.releases where id = new.release_id;
  return new;
end $$;
drop trigger if exists tracks_follow_release on public.tracks;
create trigger tracks_follow_release before insert or update of release_id, artist_id on public.tracks
  for each row execute function public.tracks_follow_release();

create or replace function public.release_artist_moves()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.artist_id <> old.artist_id then update public.tracks set artist_id = new.artist_id where release_id = new.id; end if;
  return new;
end $$;
drop trigger if exists release_artist_moves on public.releases;
create trigger release_artist_moves after update of artist_id on public.releases
  for each row execute function public.release_artist_moves();

-- ============================================================
-- v1.7 : recettes des clips (sponsoring, publicité) réparties selon les vues
--  - l'admin enregistre une recette ; la fonction la répartit entre les clips
--    au prorata des vues gagnées depuis la recette précédente
--  - la part de l'artiste = recette du clip x (1 - commission de l'artiste)
--  - l'artiste ne voit que ses propres lignes
-- ============================================================
create table if not exists public.clip_campaigns (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 1 and 120),
  amount integer not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.clip_earnings (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.clip_campaigns(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  track_id uuid references public.tracks(id) on delete set null,
  title text not null default '',
  views integer not null default 0,
  views_total integer not null default 0,
  commission_pct numeric(5,2) not null,
  amount_gross integer not null default 0,
  amount_artist integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.clip_campaigns enable row level security;
alter table public.clip_earnings enable row level security;
drop policy if exists "recettes clips: admin" on public.clip_campaigns;
drop policy if exists "gains clips: admin" on public.clip_earnings;
drop policy if exists "gains clips: lecture artiste" on public.clip_earnings;
create policy "recettes clips: admin" on public.clip_campaigns for all using (public.is_admin()) with check (public.is_admin());
create policy "gains clips: admin" on public.clip_earnings for all using (public.is_admin()) with check (public.is_admin());
create policy "gains clips: lecture artiste" on public.clip_earnings for select
  using (exists (select 1 from public.artists a where a.id = artist_id and a.user_id = auth.uid()));

create or replace function public.record_clip_campaign(p_label text, p_amount integer, p_note text default '')
returns integer language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  pct numeric;
  cid uuid;
  total bigint := 0;
  n integer := 0;
  r record;
  apct numeric;
  share integer;
begin
  if not public.is_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Indique un montant positif.'; end if;
  if coalesce(trim(p_label), '') = '' then raise exception 'Donne un nom à cette recette (ex. Sponsor Blue Energy, décembre).'; end if;
  select * into s from public.settings where id = 1;
  pct := case when now() < s.launch_at + make_interval(months => s.promo_months) then s.promo_commission_pct else s.commission_pct end;

  create temp table _clipviews on commit drop as
    select t.id as track_id, t.artist_id, t.title, t.plays,
           t.plays - coalesce((select max(e.views_total) from public.clip_earnings e where e.track_id = t.id), 0) as delta
    from public.tracks t where t.media = 'clip' and t.status = 'approved';
  select coalesce(sum(delta), 0) into total from _clipviews where delta > 0;
  if total <= 0 then raise exception 'Aucune nouvelle vue de clip à répartir depuis la dernière recette.'; end if;

  insert into public.clip_campaigns (label, amount, note) values (trim(p_label), p_amount, coalesce(trim(p_note), '')) returning id into cid;
  for r in select * from _clipviews where delta > 0 loop
    select coalesce((select commission_pct from public.artist_private where artist_id = r.artist_id), pct) into apct;
    share := round(p_amount::numeric * r.delta / total);
    insert into public.clip_earnings (campaign_id, artist_id, track_id, title, views, views_total, commission_pct, amount_gross, amount_artist)
    values (cid, r.artist_id, r.track_id, r.title, r.delta, r.plays, apct, share, round(share * (1 - apct / 100.0)));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.record_clip_campaign(text, integer, text) from public, anon;
grant execute on function public.record_clip_campaign(text, integer, text) to authenticated;

-- ============================================================
-- v1.8 : clips « à l'affiche » (mise en avant d'un clip pour une durée, essai gratuit de 4 jours)
--  - visible par tous (c'est une mise en avant publique), gérée par l'administrateur
--  - plays_at_start permet de montrer les vues gagnées pendant la mise en avant
-- ============================================================
create table if not exists public.clip_boosts (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  price integer not null default 0 check (price >= 0),
  plays_at_start integer not null default 0,
  note text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.clip_boosts enable row level security;
drop policy if exists "a l'affiche: lecture" on public.clip_boosts;
drop policy if exists "a l'affiche: admin" on public.clip_boosts;
create policy "a l'affiche: lecture" on public.clip_boosts for select using (true);
create policy "a l'affiche: admin" on public.clip_boosts for all using (public.is_admin()) with check (public.is_admin());
grant select on public.clip_boosts to anon, authenticated;

-- ============================================================
-- v1.9 : concours et votes en ligne payants
--  - n'importe quel compte peut préparer un concours (brouillon), l'équipe VibeStore le valide
--  - les votes sont payants (prix fixé par l'organisateur) ; seuls les votes PAYÉS comptent
--  - VibeStore garde une commission sur chaque vote ; reversements manuels aux organisateurs
--  - le détail des votants n'est jamais public : seul le classement l'est
-- ============================================================
alter table public.settings add column if not exists contests_enabled boolean not null default true;
alter table public.settings add column if not exists vote_commission_pct numeric(5,2) not null default 15;

create table if not exists public.contests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 120),
  description text not null default '',
  rules text not null default '',
  cover_path text,
  vote_price integer not null default 100 check (vote_price between 50 and 100000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','pending','live','closed','rejected')),
  show_ranking boolean not null default true,
  reject_reason text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table if not exists public.contest_private (
  contest_id uuid primary key references public.contests(id) on delete cascade,
  payout_method text not null default 'momo',
  payout_number text not null default '',
  commission_pct numeric(5,2) check (commission_pct is null or commission_pct between 0 and 60)
);
create table if not exists public.contest_candidates (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.contests(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  bio text not null default '',
  photo_path text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.contest_votes (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.contests(id) on delete cascade,
  candidate_id uuid not null references public.contest_candidates(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  qty integer not null check (qty between 1 and 1000),
  amount integer not null check (amount >= 0),
  commission_pct numeric(5,2) not null,
  method text not null default 'demo',
  provider_ref text,
  status text not null default 'paid' check (status in ('pending','paid','failed')),
  created_at timestamptz not null default now()
);
create table if not exists public.contest_payouts (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.contests(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null default 'momo',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists contest_votes_contest_idx on public.contest_votes (contest_id, status);
create index if not exists contest_votes_ref_idx on public.contest_votes (provider_ref);
create index if not exists contest_candidates_contest_idx on public.contest_candidates (contest_id);

alter table public.contests enable row level security;
alter table public.contest_private enable row level security;
alter table public.contest_candidates enable row level security;
alter table public.contest_votes enable row level security;
alter table public.contest_payouts enable row level security;

create or replace function public.contest_owner(p_contest uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contests where id = p_contest and owner_id = auth.uid());
$$;
create or replace function public.contest_visible(p_contest uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contests c where c.id = p_contest and (c.status in ('live','closed') or c.owner_id = auth.uid() or public.is_admin()));
$$;

drop policy if exists "concours: lecture" on public.contests;
drop policy if exists "concours: creation" on public.contests;
drop policy if exists "concours: modif proprietaire" on public.contests;
drop policy if exists "concours: suppression" on public.contests;
drop policy if exists "concours: admin" on public.contests;
create policy "concours: lecture" on public.contests for select using (status in ('live','closed') or owner_id = auth.uid() or public.is_admin());
create policy "concours: creation" on public.contests for insert with check (owner_id = auth.uid() and status = 'draft');
create policy "concours: modif proprietaire" on public.contests for update using (owner_id = auth.uid() and status in ('draft','pending','rejected')) with check (owner_id = auth.uid());
create policy "concours: suppression" on public.contests for delete using ((owner_id = auth.uid() and status in ('draft','rejected')) or public.is_admin());
create policy "concours: admin" on public.contests for update using (public.is_admin()) with check (public.is_admin());

-- Le proprietaire ne peut que passer brouillon/refuse -> en attente (ou retirer sa demande) ; jamais valider lui-meme.
create or replace function public.contests_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (
       (old.status in ('draft','rejected') and new.status = 'pending')
    or (old.status = 'pending' and new.status = 'draft')) then
    raise exception 'Seule l''équipe VibeStore peut valider ou clôturer un concours.';
  end if;
  if new.status = 'pending' and old.status <> 'pending' and new.ends_at <= now() then raise exception 'La date de fin doit être dans le futur.'; end if;
  return new;
end $$;
drop trigger if exists contests_guard_trg on public.contests;
create trigger contests_guard_trg before update on public.contests for each row execute function public.contests_guard();

drop policy if exists "concours prive: proprietaire" on public.contest_private;
drop policy if exists "concours prive: admin" on public.contest_private;
create policy "concours prive: proprietaire" on public.contest_private for all using (public.contest_owner(contest_id)) with check (public.contest_owner(contest_id) and commission_pct is null);
create policy "concours prive: admin" on public.contest_private for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "candidats: lecture" on public.contest_candidates;
drop policy if exists "candidats: ecriture proprietaire" on public.contest_candidates;
drop policy if exists "candidats: admin" on public.contest_candidates;
create policy "candidats: lecture" on public.contest_candidates for select using (public.contest_visible(contest_id));
create policy "candidats: ecriture proprietaire" on public.contest_candidates for all
  using (public.contest_owner(contest_id) and exists (select 1 from public.contests c where c.id = contest_id and c.status in ('draft','rejected')))
  with check (public.contest_owner(contest_id) and exists (select 1 from public.contests c where c.id = contest_id and c.status in ('draft','rejected')));
create policy "candidats: admin" on public.contest_candidates for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "votes: lecture" on public.contest_votes;
drop policy if exists "votes: admin" on public.contest_votes;
create policy "votes: lecture" on public.contest_votes for select using (user_id = auth.uid() or public.contest_owner(contest_id) or public.is_admin());
create policy "votes: admin" on public.contest_votes for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reversements concours: lecture" on public.contest_payouts;
drop policy if exists "reversements concours: admin" on public.contest_payouts;
create policy "reversements concours: lecture" on public.contest_payouts for select using (public.contest_owner(contest_id) or public.is_admin());
create policy "reversements concours: admin" on public.contest_payouts for all using (public.is_admin()) with check (public.is_admin());

grant select on public.contests, public.contest_candidates to anon, authenticated;
grant select, insert, update, delete on public.contests, public.contest_private, public.contest_candidates to authenticated;
grant select on public.contest_votes, public.contest_payouts to authenticated;

-- Photos des concours et candidats : un compte connecte peut deposer dans le dossier « contest- » de sa propre creation.
drop policy if exists "covers: ecriture organisateur" on storage.objects;
create policy "covers: ecriture organisateur" on storage.objects for all
  using (bucket_id = 'covers' and name like 'contest-%' and auth.uid() is not null)
  with check (bucket_id = 'covers' and name like 'contest-%' and auth.uid() is not null);

-- Classement public : total des votes PAYES par candidat, seulement si le classement est visible.
create or replace function public.contest_tally() returns table (contest_id uuid, candidate_id uuid, votes bigint)
language sql stable security definer set search_path = public as $$
  select v.contest_id, v.candidate_id, sum(v.qty)::bigint
  from public.contest_votes v join public.contests c on c.id = v.contest_id
  where v.status = 'paid'
    and (c.status in ('live','closed') or c.owner_id = auth.uid() or public.is_admin())
    and (c.show_ranking or c.status = 'closed' or now() >= c.ends_at or c.owner_id = auth.uid() or public.is_admin())
  group by v.contest_id, v.candidate_id;
$$;
grant execute on function public.contest_tally() to anon, authenticated;

-- Controles communs avant un vote ; renvoie le concours et la commission.
create or replace function public._vote_check(p_user uuid, p_candidate uuid, p_qty integer, out c public.contests, out cand public.contest_candidates, out pct numeric)
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype;
begin
  select * into s from public.settings where id = 1;
  if not s.contests_enabled then raise exception 'Les concours ne sont pas ouverts pour le moment.'; end if;
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then raise exception 'Connecte-toi pour voter.'; end if;
  if exists (select 1 from public.profiles where id = p_user and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 1000 then raise exception 'Choisis entre 1 et 1000 votes.'; end if;
  select * into cand from public.contest_candidates where id = p_candidate;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = cand.contest_id;
  if c.status <> 'live' then raise exception 'Ce concours n''est pas ouvert aux votes.'; end if;
  if now() < c.starts_at then raise exception 'Les votes ne sont pas encore ouverts.'; end if;
  if now() >= c.ends_at then raise exception 'Les votes sont terminés.'; end if;
  select coalesce((select commission_pct from public.contest_private where contest_id = c.id), s.vote_commission_pct) into pct;
end $$;
revoke execute on function public._vote_check(uuid, uuid, integer) from public, anon, authenticated;

-- Vote SIMULE (démonstration, tant que le paiement réel n'est pas activé).
create or replace function public.simulate_vote(p_candidate uuid, p_qty integer, p_method text) returns public.contest_votes
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  chk record;
  row public.contest_votes%rowtype;
begin
  select * into s from public.settings where id = 1;
  if not s.demo_payments then raise exception 'Le paiement réel est activé : utilise le paiement Mobile Money.'; end if;
  select * into chk from public._vote_check(auth.uid(), p_candidate, p_qty);
  insert into public.contest_votes (contest_id, candidate_id, user_id, qty, amount, commission_pct, method, status)
    values ((chk.c).id, p_candidate, auth.uid(), p_qty, p_qty * (chk.c).vote_price, chk.pct, coalesce(p_method, 'demo'), 'paid') returning * into row;
  return row;
end $$;
grant execute on function public.simulate_vote(uuid, integer, text) to authenticated;

-- Vote en attente de paiement reel (appelé par le serveur uniquement).
create or replace function public.create_pending_vote(p_user uuid, p_candidate uuid, p_qty integer, p_method text, p_ref text) returns public.contest_votes
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  chk record;
  row public.contest_votes%rowtype;
begin
  select * into s from public.settings where id = 1;
  if s.demo_payments then raise exception 'Le paiement réel n''est pas activé.'; end if;
  if not exists (select 1 from jsonb_array_elements(s.payment_methods) m where m->>'id' = p_method and (m->>'enabled')::boolean) then
    raise exception 'Choisis un moyen de paiement disponible.';
  end if;
  select * into chk from public._vote_check(p_user, p_candidate, p_qty);
  update public.contest_votes set status = 'failed' where user_id = p_user and status = 'pending';
  insert into public.contest_votes (contest_id, candidate_id, user_id, qty, amount, commission_pct, method, provider_ref, status)
    values ((chk.c).id, p_candidate, p_user, p_qty, p_qty * (chk.c).vote_price, chk.pct, p_method, p_ref, 'pending') returning * into row;
  return row;
end $$;
revoke execute on function public.create_pending_vote(uuid, uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.create_pending_vote(uuid, uuid, integer, text, text) to service_role;

-- finalize_order conclut aussi les votes (même référence de paiement).
create or replace function public.finalize_order(p_ref text, p_ok boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; m integer;
begin
  update public.purchases set status = case when p_ok then 'paid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics n = row_count;
  update public.contest_votes set status = case when p_ok then 'paid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics m = row_count;
  return n + m;
end $$;
revoke execute on function public.finalize_order(text, boolean) from public, anon, authenticated;
grant execute on function public.finalize_order(text, boolean) to service_role;

-- Statistiques de vote d'un concours pour l'organisateur et l'admin (sans identité des votants).
create or replace function public.contest_money(p_contest uuid) returns table (votes bigint, gross bigint, net bigint, paid bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(v.qty), 0)::bigint,
         coalesce(sum(v.amount), 0)::bigint,
         coalesce(round(sum(v.amount * (1 - v.commission_pct / 100.0))), 0)::bigint,
         (select coalesce(sum(p.amount), 0) from public.contest_payouts p where p.contest_id = p_contest)::bigint
  from public.contest_votes v
  where v.contest_id = p_contest and v.status = 'paid' and (public.contest_owner(p_contest) or public.is_admin());
$$;
grant execute on function public.contest_money(uuid) to authenticated;

-- ============================================================
-- v1.10 : chacun peut modifier son nom et sa ville (jamais son rôle ni son statut)
-- ============================================================
create or replace function public.update_my_profile(p_name text, p_city text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Entre ton nom (2 caractères minimum).'; end if;
  update public.profiles set name = left(trim(p_name), 80), city = left(trim(coalesce(p_city, '')), 80) where id = auth.uid();
end $$;
revoke execute on function public.update_my_profile(text, text) from public, anon;
grant execute on function public.update_my_profile(text, text) to authenticated;

-- ============================================================
-- v1.11 : voter SANS compte (le numéro Mobile Money sert de contrôle anti-abus)
-- ============================================================
alter table public.contest_votes add column if not exists voter_phone text;

create or replace function public._vote_check(p_user uuid, p_candidate uuid, p_qty integer, out c public.contests, out cand public.contest_candidates, out pct numeric)
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype;
begin
  select * into s from public.settings where id = 1;
  if not s.contests_enabled then raise exception 'Les concours ne sont pas ouverts pour le moment.'; end if;
  if p_user is not null and exists (select 1 from public.profiles where id = p_user and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 1000 then raise exception 'Choisis entre 1 et 1000 votes.'; end if;
  select * into cand from public.contest_candidates where id = p_candidate;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = cand.contest_id;
  if c.status <> 'live' then raise exception 'Ce concours n''est pas ouvert aux votes.'; end if;
  if now() < c.starts_at then raise exception 'Les votes ne sont pas encore ouverts.'; end if;
  if now() >= c.ends_at then raise exception 'Les votes sont terminés.'; end if;
  select coalesce((select commission_pct from public.contest_private where contest_id = c.id), s.vote_commission_pct) into pct;
end $$;
revoke execute on function public._vote_check(uuid, uuid, integer) from public, anon, authenticated;

-- Vote simulé (démonstration) : ouvert aux visiteurs sans compte.
create or replace function public.simulate_vote(p_candidate uuid, p_qty integer, p_method text) returns public.contest_votes
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  chk record;
  row public.contest_votes%rowtype;
begin
  select * into s from public.settings where id = 1;
  if not s.demo_payments then raise exception 'Le paiement réel est activé : utilise le paiement Mobile Money.'; end if;
  select * into chk from public._vote_check(auth.uid(), p_candidate, p_qty);
  insert into public.contest_votes (contest_id, candidate_id, user_id, qty, amount, commission_pct, method, status)
    values ((chk.c).id, p_candidate, auth.uid(), p_qty, p_qty * (chk.c).vote_price, chk.pct, coalesce(p_method, 'demo'), 'paid') returning * into row;
  return row;
end $$;
grant execute on function public.simulate_vote(uuid, integer, text) to anon, authenticated;

drop function if exists public.create_pending_vote(uuid, uuid, integer, text, text);
create or replace function public.create_pending_vote(p_user uuid, p_candidate uuid, p_qty integer, p_method text, p_ref text, p_phone text default null) returns public.contest_votes
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  chk record;
  row public.contest_votes%rowtype;
begin
  select * into s from public.settings where id = 1;
  if s.demo_payments then raise exception 'Le paiement réel n''est pas activé.'; end if;
  if not exists (select 1 from jsonb_array_elements(s.payment_methods) m where m->>'id' = p_method and (m->>'enabled')::boolean) then
    raise exception 'Choisis un moyen de paiement disponible.';
  end if;
  select * into chk from public._vote_check(p_user, p_candidate, p_qty);
  -- anti-abus : pas plus de 5 demandes en attente en 10 minutes pour un même numéro
  if p_phone is not null and (select count(*) from public.contest_votes where voter_phone = p_phone and status = 'pending' and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Trop de tentatives. Réessaie dans quelques minutes.';
  end if;
  if p_user is not null then update public.contest_votes set status = 'failed' where user_id = p_user and status = 'pending'; end if;
  if p_phone is not null then update public.contest_votes set status = 'failed' where voter_phone = p_phone and status = 'pending' and created_at < now() - interval '3 minutes'; end if;
  insert into public.contest_votes (contest_id, candidate_id, user_id, qty, amount, commission_pct, method, provider_ref, status, voter_phone)
    values ((chk.c).id, p_candidate, p_user, p_qty, p_qty * (chk.c).vote_price, chk.pct, p_method, p_ref, 'pending', p_phone) returning * into row;
  return row;
end $$;
revoke execute on function public.create_pending_vote(uuid, uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.create_pending_vote(uuid, uuid, integer, text, text, text) to service_role;

-- ============================================================
-- v1.12 : inscriptions des candidats (sans compte), acceptation par l'organisateur,
--         ajout de candidats possible tant qu'aucun vote n'a été enregistré
-- ============================================================
alter table public.contests add column if not exists reg_open boolean not null default false;
alter table public.contests add column if not exists reg_ends_at timestamptz;

create table if not exists public.contest_applications (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.contests(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  bio text not null default '',
  phone text not null,
  email text not null default '',
  photo_path text,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists contest_applications_idx on public.contest_applications (contest_id, status);
alter table public.contest_applications enable row level security;
drop policy if exists "inscriptions: lecture" on public.contest_applications;
drop policy if exists "inscriptions: admin" on public.contest_applications;
create policy "inscriptions: lecture" on public.contest_applications for select using (public.contest_owner(contest_id) or public.is_admin());
create policy "inscriptions: admin" on public.contest_applications for all using (public.is_admin()) with check (public.is_admin());
grant select on public.contest_applications to authenticated;

-- Les candidats restent modifiables par l'organisateur tant que le concours est brouillon/refusé,
-- ou en cours mais sans aucun vote (payé ou en attente) : on ne change pas les règles en cours de vote.
create or replace function public.candidates_editable(p_contest uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.contests c
    where c.id = p_contest and c.owner_id = auth.uid()
      and (c.status in ('draft','rejected')
           or (c.status = 'live' and not exists (select 1 from public.contest_votes v where v.contest_id = c.id and v.status in ('paid','pending'))))
  );
$$;
drop policy if exists "candidats: ecriture proprietaire" on public.contest_candidates;
create policy "candidats: ecriture proprietaire" on public.contest_candidates for all
  using (public.candidates_editable(contest_id)) with check (public.candidates_editable(contest_id));

-- Ouvrir / fermer les inscriptions (l'organisateur ou l'équipe).
create or replace function public.set_registration(p_contest uuid, p_open boolean, p_ends timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.contest_owner(p_contest) or public.is_admin()) then raise exception 'Concours introuvable.'; end if;
  update public.contests set reg_open = p_open, reg_ends_at = p_ends where id = p_contest;
end $$;
revoke execute on function public.set_registration(uuid, boolean, timestamptz) from public, anon;
grant execute on function public.set_registration(uuid, boolean, timestamptz) to authenticated;

-- Dépôt de candidature : ouvert à tous (sans compte) tant que les inscriptions sont ouvertes.
create or replace function public.submit_application(p_contest uuid, p_name text, p_bio text, p_phone text, p_email text, p_photo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.contests%rowtype; v_id uuid; ph text;
begin
  select * into c from public.contests where id = p_contest;
  if not found or c.status <> 'live' then raise exception 'Ce concours n''accepte pas d''inscriptions.'; end if;
  if not c.reg_open or (c.reg_ends_at is not null and now() >= c.reg_ends_at) then raise exception 'Les inscriptions sont fermées.'; end if;
  if now() >= c.ends_at then raise exception 'Ce concours est terminé.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Entre ton nom.'; end if;
  ph := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  ph := regexp_replace(ph, '^237', '');
  if ph !~ '^6[0-9]{8}$' then raise exception 'Entre un numéro camerounais valide (9 chiffres).'; end if;
  if (select count(*) from public.contest_applications where contest_id = p_contest and phone = ph and status = 'pending') >= 2 then
    raise exception 'Tu as déjà une demande en attente pour ce concours.';
  end if;
  if (select count(*) from public.contest_applications where contest_id = p_contest and status = 'pending') >= 300 then
    raise exception 'Trop de demandes en attente pour ce concours.';
  end if;
  insert into public.contest_applications (contest_id, name, bio, phone, email, photo_path)
    values (p_contest, left(trim(p_name), 80), left(coalesce(p_bio, ''), 600), ph, left(coalesce(p_email, ''), 120), nullif(p_photo, '')) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.submit_application(uuid, text, text, text, text, text) to anon, authenticated;

-- Photos de candidature déposées sans compte : dossier « contest-app- », ajout seulement.
drop policy if exists "covers: candidature sans compte" on storage.objects;
create policy "covers: candidature sans compte" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'covers' and name like 'contest-app-%');

-- Accepter / refuser une candidature (organisateur ou équipe).
create or replace function public.review_application(p_app uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.contest_applications%rowtype; c public.contests%rowtype;
begin
  select * into a from public.contest_applications where id = p_app;
  if not found then raise exception 'Candidature introuvable.'; end if;
  select * into c from public.contests where id = a.contest_id;
  if not (c.owner_id = auth.uid() or public.is_admin()) then raise exception 'Candidature introuvable.'; end if;
  if a.status <> 'pending' then raise exception 'Cette candidature a déjà été traitée.'; end if;
  if p_accept then
    if exists (select 1 from public.contest_votes v where v.contest_id = c.id and v.status in ('paid','pending')) and not public.is_admin() then
      raise exception 'Des votes ont déjà été enregistrés : on ne peut plus ajouter de candidat.';
    end if;
    insert into public.contest_candidates (contest_id, name, bio, photo_path, position)
      values (c.id, a.name, a.bio, a.photo_path, (select count(*) from public.contest_candidates where contest_id = c.id));
    update public.contest_applications set status = 'accepted' where id = p_app;
  else
    update public.contest_applications set status = 'rejected' where id = p_app;
  end if;
end $$;
revoke execute on function public.review_application(uuid, boolean) from public, anon;
grant execute on function public.review_application(uuid, boolean) to authenticated;

-- ============================================================
-- v1.13 : billetterie (événements, types de billets, billets à QR code, contrôle à l'entrée)
--  - un compte prépare un événement (brouillon), l'équipe VibeStore le valide
--  - l'acheteur doit avoir un compte : ses billets sont dans « Mes billets »
--  - chaque billet a un code unique (le QR code) ; il ne peut entrer qu'une fois
--  - commission VibeStore par billet ; reversements manuels aux organisateurs
-- ============================================================
alter table public.settings add column if not exists tickets_enabled boolean not null default true;
alter table public.settings add column if not exists ticket_commission_pct numeric(5,2) not null default 10;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 120),
  description text not null default '',
  venue text not null default '',
  city text not null default '',
  cover_path text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','pending','live','closed','rejected')),
  reject_reason text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table if not exists public.event_private (
  event_id uuid primary key references public.events(id) on delete cascade,
  payout_method text not null default 'momo',
  payout_number text not null default '',
  commission_pct numeric(5,2) check (commission_pct is null or commission_pct between 0 and 60)
);
create table if not exists public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 60),
  price integer not null check (price between 500 and 1000000),
  quantity integer not null check (quantity between 1 and 100000),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  type_id uuid not null references public.ticket_types(id) on delete cascade,
  buyer_id uuid references public.profiles(id) on delete set null,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  price integer not null check (price >= 0),
  commission_pct numeric(5,2) not null,
  method text not null default 'demo',
  provider_ref text,
  status text not null default 'valid' check (status in ('pending','valid','used','failed')),
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.event_payouts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null default 'momo',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists tickets_event_idx on public.tickets (event_id, status);
create index if not exists tickets_type_idx on public.tickets (type_id, status);
create index if not exists tickets_buyer_idx on public.tickets (buyer_id);
create index if not exists tickets_ref_idx on public.tickets (provider_ref);
create index if not exists ticket_types_event_idx on public.ticket_types (event_id);

alter table public.events enable row level security;
alter table public.event_private enable row level security;
alter table public.ticket_types enable row level security;
alter table public.tickets enable row level security;
alter table public.event_payouts enable row level security;

create or replace function public.event_owner(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events where id = p_event and owner_id = auth.uid());
$$;
create or replace function public.event_visible(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id = p_event and (e.status in ('live','closed') or e.owner_id = auth.uid() or public.is_admin()));
$$;
create or replace function public.event_editable(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id = p_event and e.owner_id = auth.uid() and e.status in ('draft','rejected'));
$$;

drop policy if exists "evenements: lecture" on public.events;
drop policy if exists "evenements: creation" on public.events;
drop policy if exists "evenements: modif proprietaire" on public.events;
drop policy if exists "evenements: suppression" on public.events;
drop policy if exists "evenements: admin" on public.events;
create policy "evenements: lecture" on public.events for select using (status in ('live','closed') or owner_id = auth.uid() or public.is_admin());
create policy "evenements: creation" on public.events for insert with check (owner_id = auth.uid() and status = 'draft');
create policy "evenements: modif proprietaire" on public.events for update using (owner_id = auth.uid() and status in ('draft','pending','rejected')) with check (owner_id = auth.uid());
create policy "evenements: suppression" on public.events for delete using ((owner_id = auth.uid() and status in ('draft','rejected')) or public.is_admin());
create policy "evenements: admin" on public.events for update using (public.is_admin()) with check (public.is_admin());

create or replace function public.events_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (
       (old.status in ('draft','rejected') and new.status = 'pending')
    or (old.status = 'pending' and new.status = 'draft')) then
    raise exception 'Seule l''équipe VibeStore peut valider ou clôturer un événement.';
  end if;
  if new.status = 'pending' and old.status <> 'pending' and new.ends_at <= now() then raise exception 'La fin de l''événement doit être dans le futur.'; end if;
  return new;
end $$;
drop trigger if exists events_guard_trg on public.events;
create trigger events_guard_trg before update on public.events for each row execute function public.events_guard();

drop policy if exists "evenement prive: proprietaire" on public.event_private;
drop policy if exists "evenement prive: admin" on public.event_private;
create policy "evenement prive: proprietaire" on public.event_private for all using (public.event_owner(event_id)) with check (public.event_owner(event_id) and commission_pct is null);
create policy "evenement prive: admin" on public.event_private for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "types billets: lecture" on public.ticket_types;
drop policy if exists "types billets: ecriture proprietaire" on public.ticket_types;
drop policy if exists "types billets: admin" on public.ticket_types;
create policy "types billets: lecture" on public.ticket_types for select using (public.event_visible(event_id));
create policy "types billets: ecriture proprietaire" on public.ticket_types for all using (public.event_editable(event_id)) with check (public.event_editable(event_id));
create policy "types billets: admin" on public.ticket_types for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "billets: lecture" on public.tickets;
drop policy if exists "billets: admin" on public.tickets;
create policy "billets: lecture" on public.tickets for select using (buyer_id = auth.uid() or public.event_owner(event_id) or public.is_admin());
create policy "billets: admin" on public.tickets for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reversements evenements: lecture" on public.event_payouts;
drop policy if exists "reversements evenements: admin" on public.event_payouts;
create policy "reversements evenements: lecture" on public.event_payouts for select using (public.event_owner(event_id) or public.is_admin());
create policy "reversements evenements: admin" on public.event_payouts for all using (public.is_admin()) with check (public.is_admin());

grant select on public.events, public.ticket_types to anon, authenticated;
grant select, insert, update, delete on public.events, public.event_private, public.ticket_types to authenticated;
grant select on public.tickets, public.event_payouts to authenticated;

drop policy if exists "covers: ecriture evenements" on storage.objects;
create policy "covers: ecriture evenements" on storage.objects for all
  using (bucket_id = 'covers' and name like 'event-%' and auth.uid() is not null)
  with check (bucket_id = 'covers' and name like 'event-%' and auth.uid() is not null);

-- Billets vendus (ou en cours de paiement depuis moins de 15 min) par type : public, sans identité.
create or replace function public.ticket_sold() returns table (type_id uuid, sold bigint)
language sql stable security definer set search_path = public as $$
  select t.type_id, count(*)::bigint
  from public.tickets t join public.events e on e.id = t.event_id
  where e.status in ('live','closed')
    and (t.status in ('valid','used') or (t.status = 'pending' and t.created_at > now() - interval '15 minutes'))
  group by t.type_id;
$$;
grant execute on function public.ticket_sold() to anon, authenticated;

-- Contrôles communs avant l'achat de billets.
create or replace function public._ticket_check(p_user uuid, p_type uuid, p_qty integer, out tt public.ticket_types, out ev public.events, out pct numeric)
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype; v_sold integer;
begin
  select * into s from public.settings where id = 1;
  if not s.tickets_enabled then raise exception 'La billetterie n''est pas ouverte pour le moment.'; end if;
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then raise exception 'Connecte-toi pour acheter un billet.'; end if;
  if exists (select 1 from public.profiles where id = p_user and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 10 then raise exception 'Choisis entre 1 et 10 billets.'; end if;
  select * into tt from public.ticket_types where id = p_type;
  if not found then raise exception 'Billet introuvable.'; end if;
  select * into ev from public.events where id = tt.event_id;
  if ev.status <> 'live' then raise exception 'La vente de billets n''est pas ouverte pour cet événement.'; end if;
  if now() >= ev.ends_at then raise exception 'Cet événement est terminé.'; end if;
  select count(*) into v_sold from public.tickets where type_id = p_type and (status in ('valid','used') or (status = 'pending' and created_at > now() - interval '15 minutes'));
  if v_sold + p_qty > tt.quantity then
    raise exception '%', case when tt.quantity - v_sold <= 0 then 'Ce billet est épuisé.' else 'Il ne reste que ' || (tt.quantity - v_sold) || ' billet(s) de ce type.' end;
  end if;
  select coalesce((select commission_pct from public.event_private where event_id = ev.id), s.ticket_commission_pct) into pct;
end $$;
revoke execute on function public._ticket_check(uuid, uuid, integer) from public, anon, authenticated;

-- Achat SIMULE (démonstration, tant que le paiement réel n'est pas activé).
create or replace function public.simulate_ticket_order(p_type uuid, p_qty integer, p_method text) returns integer
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype; chk record; i integer;
begin
  select * into s from public.settings where id = 1;
  if not s.demo_payments then raise exception 'Le paiement réel est activé : utilise le paiement Mobile Money.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_type::text));
  select * into chk from public._ticket_check(auth.uid(), p_type, p_qty);
  for i in 1..p_qty loop
    insert into public.tickets (event_id, type_id, buyer_id, price, commission_pct, method, status)
      values ((chk.ev).id, p_type, auth.uid(), (chk.tt).price, chk.pct, coalesce(p_method, 'demo'), 'valid');
  end loop;
  return p_qty * (chk.tt).price;
end $$;
grant execute on function public.simulate_ticket_order(uuid, integer, text) to authenticated;

-- Billets en attente de paiement réel (appelé par le serveur uniquement) ; renvoie le montant total.
create or replace function public.create_pending_ticket_order(p_user uuid, p_type uuid, p_qty integer, p_method text, p_ref text) returns integer
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype; chk record; i integer;
begin
  select * into s from public.settings where id = 1;
  if s.demo_payments then raise exception 'Le paiement réel n''est pas activé.'; end if;
  if not exists (select 1 from jsonb_array_elements(s.payment_methods) m where m->>'id' = p_method and (m->>'enabled')::boolean) then
    raise exception 'Choisis un moyen de paiement disponible.';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_type::text));
  update public.tickets set status = 'failed' where buyer_id = p_user and status = 'pending' and created_at < now() - interval '3 minutes';
  select * into chk from public._ticket_check(p_user, p_type, p_qty);
  if (select count(*) from public.tickets where buyer_id = p_user and status = 'pending' and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Trop de tentatives. Réessaie dans quelques minutes.';
  end if;
  for i in 1..p_qty loop
    insert into public.tickets (event_id, type_id, buyer_id, price, commission_pct, method, provider_ref, status)
      values ((chk.ev).id, p_type, p_user, (chk.tt).price, chk.pct, p_method, p_ref, 'pending');
  end loop;
  return p_qty * (chk.tt).price;
end $$;
revoke execute on function public.create_pending_ticket_order(uuid, uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.create_pending_ticket_order(uuid, uuid, integer, text, text) to service_role;

-- La confirmation du paiement conclut aussi les billets.
create or replace function public.finalize_order(p_ref text, p_ok boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; m integer; k integer;
begin
  update public.purchases set status = case when p_ok then 'paid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics n = row_count;
  update public.contest_votes set status = case when p_ok then 'paid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics m = row_count;
  update public.tickets set status = case when p_ok then 'valid' else 'failed' end where provider_ref = p_ref and status = 'pending';
  get diagnostics k = row_count;
  return n + m + k;
end $$;
revoke execute on function public.finalize_order(text, boolean) from public, anon, authenticated;
grant execute on function public.finalize_order(text, boolean) to service_role;

-- Contrôle à l'entrée : le propriétaire de l'événement (ou l'équipe) scanne un code ; un billet ne passe qu'une fois.
create or replace function public.checkin_ticket(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tickets%rowtype; tn text; v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not (public.event_owner(p_event) or public.is_admin()) then raise exception 'Réservé à l''organisateur de l''événement.'; end if;
  select * into t from public.tickets where code = v_code for update;
  if not found or t.status in ('pending','failed') then return jsonb_build_object('result', 'invalid'); end if;
  if t.event_id <> p_event then return jsonb_build_object('result', 'other_event'); end if;
  select name into tn from public.ticket_types where id = t.type_id;
  if t.status = 'used' then return jsonb_build_object('result', 'used', 'type', tn, 'used_at', t.used_at); end if;
  update public.tickets set status = 'used', used_at = now() where id = t.id;
  return jsonb_build_object('result', 'ok', 'type', tn);
end $$;
revoke execute on function public.checkin_ticket(uuid, text) from public, anon;
grant execute on function public.checkin_ticket(uuid, text) to authenticated;

-- ============================================================
-- v1.14 : portefeuille de l'organisateur et demandes de retrait
--  - le solde = parts nettes (après commission) des billets et des votes payés, une fois le délai de déblocage passé
--  - l'organisateur demande un retrait (minimum configurable, 500 FCFA par défaut) ; l'équipe envoie l'argent puis confirme
-- ============================================================
alter table public.settings add column if not exists payout_hold_hours integer not null default 48 check (payout_hold_hours between 0 and 720);
alter table public.settings add column if not exists min_withdrawal integer not null default 500 check (min_withdrawal between 100 and 1000000);

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null default 'momo',
  number text not null default '',
  status text not null default 'pending' check (status in ('pending','paid','rejected','cancelled')),
  note text not null default '',
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists withdrawals_owner_idx on public.withdrawals (owner_id, status);
alter table public.withdrawals enable row level security;
drop policy if exists "retraits: lecture" on public.withdrawals;
drop policy if exists "retraits: admin" on public.withdrawals;
create policy "retraits: lecture" on public.withdrawals for select using (owner_id = auth.uid() or public.is_admin());
create policy "retraits: admin" on public.withdrawals for all using (public.is_admin()) with check (public.is_admin());
grant select on public.withdrawals to authenticated;

-- Calcul du portefeuille d'un utilisateur (interne).
create or replace function public._wallet(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.settings%rowtype; earned bigint := 0; unlocked bigint := 0; manual bigint; paid bigint; pend bigint; nxt timestamptz;
begin
  select * into s from public.settings where id = 1;
  select coalesce(sum(x.net), 0), coalesce(sum(x.net) filter (where x.unlock_at <= now()), 0), min(x.unlock_at) filter (where x.unlock_at > now() and x.net > 0)
    into earned, unlocked, nxt
  from (
    select round(sum(t.price * (1 - t.commission_pct / 100.0)))::bigint as net, e.ends_at + make_interval(hours => s.payout_hold_hours) as unlock_at
      from public.events e join public.tickets t on t.event_id = e.id and t.status in ('valid','used')
      where e.owner_id = p_user and e.status in ('live','closed') group by e.id
    union all
    select round(sum(v.amount * (1 - v.commission_pct / 100.0)))::bigint, c.ends_at + make_interval(hours => s.payout_hold_hours)
      from public.contests c join public.contest_votes v on v.contest_id = c.id and v.status = 'paid'
      where c.owner_id = p_user and c.status in ('live','closed') group by c.id
  ) x;
  select coalesce((select sum(p.amount) from public.event_payouts p join public.events e on e.id = p.event_id where e.owner_id = p_user), 0)
       + coalesce((select sum(p.amount) from public.contest_payouts p join public.contests c on c.id = p.contest_id where c.owner_id = p_user), 0) into manual;
  select coalesce(sum(amount) filter (where status = 'paid'), 0), coalesce(sum(amount) filter (where status = 'pending'), 0) into paid, pend
    from public.withdrawals where owner_id = p_user;
  return jsonb_build_object('earned', earned, 'unlocked', unlocked, 'paid', paid + manual, 'pending', pend,
    'available', greatest(0, unlocked - paid - manual - pend), 'next_unlock', nxt, 'hold_hours', s.payout_hold_hours, 'min_withdrawal', s.min_withdrawal);
end $$;
revoke execute on function public._wallet(uuid) from public, anon, authenticated;

create or replace function public.wallet_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi.'; end if;
  return public._wallet(auth.uid());
end $$;
revoke execute on function public.wallet_summary() from public, anon;
grant execute on function public.wallet_summary() to authenticated;

create or replace function public.request_withdrawal(p_amount integer, p_method text, p_number text) returns uuid
language plpgsql security definer set search_path = public as $$
declare w jsonb; num text := regexp_replace(coalesce(p_number, ''), '[\s+]', '', 'g'); v_id uuid;
begin
  if auth.uid() is null then raise exception 'Connecte-toi.'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if exists (select 1 from public.profiles where id = auth.uid() and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  w := public._wallet(auth.uid());
  if p_amount is null or p_amount < (w->>'min_withdrawal')::int then raise exception 'Le retrait minimum est de % FCFA.', w->>'min_withdrawal'; end if;
  if p_amount > (w->>'available')::bigint then raise exception 'Ton solde disponible est de % FCFA.', w->>'available'; end if;
  if p_method in ('momo','om') then
    num := regexp_replace(num, '^237', '');
    if num !~ '^6\d{8}$' then raise exception 'Numéro Mobile Money invalide (9 chiffres, par exemple 670000000).'; end if;
  elsif length(num) < 4 then raise exception 'Indique le numéro ou le compte de réception.'; end if;
  if (select count(*) from public.withdrawals where owner_id = auth.uid() and status = 'pending') >= 3 then raise exception 'Tu as déjà 3 retraits en attente de traitement.'; end if;
  insert into public.withdrawals (owner_id, amount, method, number) values (auth.uid(), p_amount, coalesce(p_method, 'momo'), left(num, 60)) returning withdrawals.id into v_id;
  return v_id;
end $$;
revoke execute on function public.request_withdrawal(integer, text, text) from public, anon;
grant execute on function public.request_withdrawal(integer, text, text) to authenticated;

create or replace function public.cancel_withdrawal(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.withdrawals set status = 'cancelled', processed_at = now() where id = p_id and owner_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Ce retrait ne peut plus être annulé.'; end if;
end $$;
revoke execute on function public.cancel_withdrawal(uuid) from public, anon;
grant execute on function public.cancel_withdrawal(uuid) to authenticated;

create or replace function public.process_withdrawal(p_id uuid, p_paid boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  if not p_paid and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Explique en une phrase pourquoi le retrait est refusé.'; end if;
  update public.withdrawals set status = case when p_paid then 'paid' else 'rejected' end, note = left(trim(coalesce(p_note, '')), 200), processed_at = now()
    where id = p_id and status = 'pending';
  if not found then raise exception 'Ce retrait est déjà traité.'; end if;
end $$;
revoke execute on function public.process_withdrawal(uuid, boolean, text) from public, anon;
grant execute on function public.process_withdrawal(uuid, boolean, text) to authenticated;

-- ============================================================
-- v1.15 : retraits libres, sans délai de déblocage (la part nette de chaque vente est retirable tout de suite)
-- ============================================================
update public.settings set payout_hold_hours = 0 where id = 1;
alter table public.settings alter column payout_hold_hours set default 0;
create or replace function public._wallet(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.settings%rowtype; earned bigint := 0; unlocked bigint := 0; manual bigint; paid bigint; pend bigint; nxt timestamptz;
begin
  select * into s from public.settings where id = 1;
  select coalesce(sum(x.net), 0), coalesce(sum(x.net) filter (where x.unlock_at <= now()), 0), min(x.unlock_at) filter (where x.unlock_at > now() and x.net > 0)
    into earned, unlocked, nxt
  from (
    select round(sum(t.price * (1 - t.commission_pct / 100.0)))::bigint as net, e.ends_at + make_interval(hours => s.payout_hold_hours) as unlock_at
      from public.events e join public.tickets t on t.event_id = e.id and t.status in ('valid','used')
      where e.owner_id = p_user and e.status in ('live','closed') group by e.id
    union all
    select round(sum(v.amount * (1 - v.commission_pct / 100.0)))::bigint, c.ends_at + make_interval(hours => s.payout_hold_hours)
      from public.contests c join public.contest_votes v on v.contest_id = c.id and v.status = 'paid'
      where c.owner_id = p_user and c.status in ('live','closed') group by c.id
  ) x;
  select coalesce((select sum(p.amount) from public.event_payouts p join public.events e on e.id = p.event_id where e.owner_id = p_user), 0)
       + coalesce((select sum(p.amount) from public.contest_payouts p join public.contests c on c.id = p.contest_id where c.owner_id = p_user), 0) into manual;
  select coalesce(sum(amount) filter (where status = 'paid'), 0), coalesce(sum(amount) filter (where status = 'pending'), 0) into paid, pend
    from public.withdrawals where owner_id = p_user;
  return jsonb_build_object('earned', earned, 'unlocked', earned, 'paid', paid + manual, 'pending', pend,
    'available', greatest(0, earned - paid - manual - pend), 'next_unlock', nxt, 'hold_hours', s.payout_hold_hours, 'min_withdrawal', s.min_withdrawal);
end $$;
revoke execute on function public._wallet(uuid) from public, anon, authenticated;

-- ============================================================
-- v1.16 : featuring (artistes invités sur un titre, musique ou clip)
-- ============================================================
alter table public.tracks add column if not exists feat_ids uuid[] not null default '{}';

-- ============================================================
-- v1.17 : aperçu vidéo public (30 s) des clips
-- ============================================================
alter table public.tracks add column if not exists preview_video_path text;

-- ============================================================
-- v1.18 : clips en fil façon « TikTok » : vidéo publique, légende, prix optionnel, commentaires
-- ============================================================
alter table public.tracks add column if not exists video_url text;               -- vidéo publique du clip (bucket videos)
alter table public.tracks add column if not exists caption text not null default '';  -- description affichée sous le clip

-- Prix : 0 = gratuit (clips seulement) ; sinon minimum 500 FCFA.
alter table public.tracks drop constraint if exists tracks_price_check;
alter table public.tracks add constraint tracks_price_check check (price >= 500 or (price = 0 and media = 'clip'));
alter table public.releases drop constraint if exists releases_price_check;
alter table public.releases add constraint releases_price_check check (price >= 500 or price = 0);

create table if not exists public.clip_comments (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  author text not null,
  body text not null check (char_length(body) between 1 and 300),
  status text not null default 'visible' check (status in ('visible','hidden')),
  reports integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists clip_comments_track_idx on public.clip_comments (track_id, created_at desc);
create table if not exists public.clip_comment_reports (
  comment_id uuid not null references public.clip_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.clip_comments enable row level security;
alter table public.clip_comment_reports enable row level security;
drop policy if exists "commentaires: lecture" on public.clip_comments;
drop policy if exists "commentaires: retrait" on public.clip_comments;
drop policy if exists "commentaires: modération" on public.clip_comments;
drop policy if exists "signalements: admin" on public.clip_comment_reports;
create policy "commentaires: lecture" on public.clip_comments for select using (status = 'visible' or user_id = auth.uid() or public.is_admin());
create policy "commentaires: retrait" on public.clip_comments for delete using (user_id = auth.uid() or public.is_admin());
create policy "commentaires: modération" on public.clip_comments for update using (public.is_admin()) with check (public.is_admin());
create policy "signalements: admin" on public.clip_comment_reports for select using (public.is_admin());
-- Pas de politique d'insertion : on commente uniquement par add_clip_comment() (contrôles et limites).

create or replace function public.add_clip_comment(p_track uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_body text := btrim(coalesce(p_body, '')); v_name text; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour commenter.'; end if;
  if char_length(v_body) < 1 then raise exception 'Écris ton commentaire.'; end if;
  if char_length(v_body) > 300 then raise exception 'Commentaire trop long (300 caractères maximum).'; end if;
  if not exists (select 1 from tracks where id = p_track and status = 'approved') then raise exception 'Clip introuvable.'; end if;
  if (select count(*) from clip_comments where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Doucement : attends une minute avant de commenter à nouveau.';
  end if;
  if (select count(*) from clip_comments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Limite de commentaires atteinte pour cette heure.';
  end if;
  select coalesce(nullif(btrim(name), ''), split_part(email, '@', 1), 'Membre') into v_name from profiles where id = auth.uid();
  insert into clip_comments (track_id, user_id, author, body) values (p_track, auth.uid(), coalesce(v_name, 'Membre'), v_body) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.add_clip_comment(uuid, text) to authenticated;

-- Signalement : 3 signalements différents masquent le commentaire en attendant la décision de l'équipe.
create or replace function public.report_clip_comment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_new integer;
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour signaler.'; end if;
  insert into clip_comment_reports (comment_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  get diagnostics v_new = row_count;
  if v_new > 0 then
    update clip_comments set reports = reports + 1, status = case when reports + 1 >= 3 then 'hidden' else status end where id = p_id;
  end if;
end $$;
grant execute on function public.report_clip_comment(uuid) to authenticated;

create or replace function public.clip_comment_counts()
returns table (track_id uuid, n bigint)
language sql security definer set search_path = public stable as
$$ select track_id, count(*) from public.clip_comments where status = 'visible' group by track_id $$;
grant execute on function public.clip_comment_counts() to anon, authenticated;


-- v1.19 : plus de validation par l'équipe — l'organisateur publie lui-même son concours / son événement.
create or replace function public.contests_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (
       (old.status in ('draft','rejected','pending') and new.status = 'live')
    or (old.status in ('draft','rejected') and new.status = 'pending')
    or (old.status = 'pending' and new.status = 'draft')) then
    raise exception 'Seule l''équipe VibeStore peut clôturer ou suspendre un concours.';
  end if;
  if new.status = 'live' and old.status <> 'live' then
    if new.ends_at <= now() then raise exception 'La date de fin doit être dans le futur.'; end if;
    if not exists (select 1 from public.contest_private p where p.contest_id = new.id and length(trim(coalesce(p.payout_number, ''))) > 0) then
      raise exception 'Indique le numéro sur lequel tu veux recevoir tes revenus.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.events_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (
       (old.status in ('draft','rejected','pending') and new.status = 'live')
    or (old.status in ('draft','rejected') and new.status = 'pending')
    or (old.status = 'pending' and new.status = 'draft')) then
    raise exception 'Seule l''équipe VibeStore peut clôturer ou suspendre un événement.';
  end if;
  if new.status = 'live' and old.status <> 'live' then
    if new.ends_at <= now() then raise exception 'La fin de l''événement doit être dans le futur.'; end if;
    if not exists (select 1 from public.ticket_types t where t.event_id = new.id) then raise exception 'Ajoute au moins un type de billet.'; end if;
    if not exists (select 1 from public.event_private p where p.event_id = new.id and length(trim(coalesce(p.payout_number, ''))) > 0) then
      raise exception 'Indique le numéro sur lequel tu veux recevoir tes revenus.';
    end if;
  end if;
  return new;
end $$;

-- Les concours en attente (ancien circuit) deviennent publics.
update public.contests set status = 'live' where status = 'pending' and ends_at > now();
update public.events set status = 'live' where status = 'pending' and ends_at > now();


-- v1.20 : le concours se gère par PHASES depuis le tableau de bord de l'organisateur
--   inscription -> vote -> résultats -> terminé (plus de dates à la création, plus de numéro de versement).
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='contests' and column_name='phase') then
    alter table public.contests add column phase text not null default 'registration' check (phase in ('registration','voting','results','ended'));
    update public.contests set phase = case
      when status = 'closed' then 'ended'
      when ends_at is not null and now() >= ends_at then 'results'
      when now() >= starts_at then 'voting'
      else 'registration' end
    where status in ('live','closed');
  end if;
end $$;
alter table public.contests alter column ends_at drop not null;
alter table public.contests drop constraint if exists contests_check;
alter table public.contests add constraint contests_check check (ends_at is null or ends_at > starts_at);

drop policy if exists "concours: creation" on public.contests;
create policy "concours: creation" on public.contests for insert with check (owner_id = auth.uid() and status in ('draft','live') and phase = 'registration');
drop policy if exists "concours: modif proprietaire" on public.contests;
create policy "concours: modif proprietaire" on public.contests for update
  using (owner_id = auth.uid() and (status in ('draft','pending','rejected') or (status = 'live' and phase = 'registration')))
  with check (owner_id = auth.uid());

create or replace function public.contests_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' or coalesce(current_setting('vibestore.phase_rpc', true), '') = '1' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.phase <> old.phase then raise exception 'Change la phase depuis ton tableau de bord.'; end if;
  if new.status <> old.status and not (old.status in ('draft','rejected','pending') and new.status = 'live') then
    raise exception 'Seule l''équipe VibeStore peut clôturer ou suspendre un concours.';
  end if;
  return new;
end $$;

create or replace function public.events_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (old.status in ('draft','rejected','pending') and new.status = 'live') then
    raise exception 'Seule l''équipe VibeStore peut clôturer ou suspendre un événement.';
  end if;
  if new.status = 'live' and old.status <> 'live' then
    if new.ends_at <= now() then raise exception 'La fin de l''événement doit être dans le futur.'; end if;
    if not exists (select 1 from public.ticket_types t where t.event_id = new.id) then raise exception 'Ajoute au moins un type de billet.'; end if;
  end if;
  return new;
end $$;

create or replace function public.candidates_editable(p_contest uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.contests c
    where c.id = p_contest and c.owner_id = auth.uid()
      and (c.status in ('draft','rejected') or (c.status = 'live' and c.phase = 'registration'))
  );
$$;

create or replace function public.contest_tally() returns table (contest_id uuid, candidate_id uuid, votes bigint)
language sql stable security definer set search_path = public as $$
  select v.contest_id, v.candidate_id, sum(v.qty)::bigint
  from public.contest_votes v join public.contests c on c.id = v.contest_id
  where v.status = 'paid'
    and (c.status in ('live','closed') or c.owner_id = auth.uid() or public.is_admin())
    and (c.show_ranking or c.status = 'closed' or c.phase in ('results','ended') or c.owner_id = auth.uid() or public.is_admin())
  group by v.contest_id, v.candidate_id;
$$;
grant execute on function public.contest_tally() to anon, authenticated;

create or replace function public._vote_check(p_user uuid, p_candidate uuid, p_qty integer, out c public.contests, out cand public.contest_candidates, out pct numeric)
language plpgsql security definer set search_path = public as $$
declare s public.settings%rowtype;
begin
  select * into s from public.settings where id = 1;
  if not s.contests_enabled then raise exception 'Les concours ne sont pas ouverts pour le moment.'; end if;
  if p_user is not null and exists (select 1 from public.profiles where id = p_user and blocked) then raise exception 'Ce compte est suspendu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 1000 then raise exception 'Choisis entre 1 et 1000 votes.'; end if;
  select * into cand from public.contest_candidates where id = p_candidate;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = cand.contest_id;
  if c.status <> 'live' then raise exception 'Ce concours n''est pas ouvert aux votes.'; end if;
  if c.phase <> 'voting' then raise exception 'Les votes ne sont pas ouverts pour ce concours.'; end if;
  select coalesce((select commission_pct from public.contest_private where contest_id = c.id), s.vote_commission_pct) into pct;
end $$;
revoke execute on function public._vote_check(uuid, uuid, integer) from public, anon, authenticated;

create or replace function public.submit_application(p_contest uuid, p_name text, p_bio text, p_phone text, p_email text, p_photo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.contests%rowtype; v_id uuid; ph text;
begin
  select * into c from public.contests where id = p_contest;
  if not found or c.status <> 'live' or c.phase <> 'registration' then raise exception 'Les inscriptions sont fermées.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Entre ton nom.'; end if;
  ph := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  ph := regexp_replace(ph, '^237', '');
  if ph !~ '^6[0-9]{8}$' then raise exception 'Entre un numéro camerounais valide (9 chiffres).'; end if;
  if (select count(*) from public.contest_applications where contest_id = p_contest and phone = ph and status = 'pending') >= 2 then
    raise exception 'Tu as déjà une demande en attente pour ce concours.';
  end if;
  if (select count(*) from public.contest_applications where contest_id = p_contest and status = 'pending') >= 300 then
    raise exception 'Trop de demandes en attente pour ce concours.';
  end if;
  insert into public.contest_applications (contest_id, name, bio, phone, email, photo_path)
    values (p_contest, left(trim(p_name), 80), left(coalesce(p_bio, ''), 600), ph, left(coalesce(p_email, ''), 120), nullif(p_photo, '')) returning id into v_id;
  return v_id;
end $$;

create or replace function public.review_application(p_app uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.contest_applications%rowtype; c public.contests%rowtype;
begin
  select * into a from public.contest_applications where id = p_app;
  if not found then raise exception 'Candidature introuvable.'; end if;
  select * into c from public.contests where id = a.contest_id;
  if not (c.owner_id = auth.uid() or public.is_admin()) then raise exception 'Candidature introuvable.'; end if;
  if a.status <> 'pending' then raise exception 'Cette candidature a déjà été traitée.'; end if;
  if p_accept then
    if c.phase <> 'registration' and not public.is_admin() then
      raise exception 'Les inscriptions sont terminées : on ne peut plus ajouter de candidat.';
    end if;
    insert into public.contest_candidates (contest_id, name, bio, photo_path, position)
      values (c.id, a.name, a.bio, a.photo_path, (select count(*) from public.contest_candidates where contest_id = c.id));
    update public.contest_applications set status = 'accepted' where id = p_app;
  else
    update public.contest_applications set status = 'rejected' where id = p_app;
  end if;
end $$;

-- Changement de phase par l'organisateur (ou l'équipe) : toujours vers l'avant.
create or replace function public.set_contest_phase(p_contest uuid, p_phase text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.contests%rowtype; order_old int; order_new int;
begin
  select * into c from public.contests where id = p_contest;
  if not found or not (c.owner_id = auth.uid() or public.is_admin()) then raise exception 'Concours introuvable.'; end if;
  if c.status not in ('live','closed') then raise exception 'Ce concours n''est pas publié.'; end if;
  order_old := array_position(array['registration','voting','results','ended'], c.phase);
  order_new := array_position(array['registration','voting','results','ended'], p_phase);
  if order_new is null then raise exception 'Phase inconnue.'; end if;
  if order_new <= order_old and not public.is_admin() then raise exception 'On ne peut pas revenir à une phase précédente.'; end if;
  if p_phase = 'voting' and (select count(*) from public.contest_candidates where contest_id = p_contest) < 2 then
    raise exception 'Ajoute au moins 2 candidats avant d''ouvrir les votes.';
  end if;
  perform set_config('vibestore.phase_rpc', '1', true);
  update public.contests set phase = p_phase, status = case when p_phase = 'ended' then 'closed' else 'live' end,
    starts_at = case when p_phase = 'voting' then now() else starts_at end,
    ends_at = case when p_phase in ('results','ended') and ends_at is null then now() else ends_at end
  where id = p_contest;
end $$;
revoke execute on function public.set_contest_phase(uuid, text) from public, anon;
grant execute on function public.set_contest_phase(uuid, text) to authenticated;


-- v1.21 : un inscrit ne voit pas les annonces publiées avant son inscription.
drop policy if exists "notifications: lecture publique" on public.notifications;
create policy "notifications: lecture publique" on public.notifications for select using (
  auth.uid() is null
  or public.is_admin()
  or created_at >= coalesce((select p.created_at from public.profiles p where p.id = auth.uid()), '-infinity'::timestamptz)
);


-- v1.22 : commission de 10 % sur les votes et sur les billets (modifiable dans l'admin, ou par concours / événement).
alter table public.settings alter column vote_commission_pct set default 10;
alter table public.settings alter column ticket_commission_pct set default 10;
update public.settings set vote_commission_pct = 10, ticket_commission_pct = 10 where id = 1;

-- v1.23 : gestion des candidats par l'organisateur (disqualification, correction de fiche pendant les votes, numéros).
alter table public.contest_candidates add column if not exists disqualified boolean not null default false;

create or replace function public.organizer_edit_candidate(p_id uuid, p_name text, p_bio text, p_photo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.contest_candidates; c public.contests;
begin
  select * into k from public.contest_candidates where id = p_id;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = k.contest_id;
  if not (public.contest_owner(k.contest_id) or public.is_admin()) then raise exception 'Ce concours n''est pas à toi.'; end if;
  if c.phase = 'ended' then raise exception 'Le concours est terminé.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Donne le nom du candidat.'; end if;
  update public.contest_candidates
     set name = trim(p_name), bio = trim(coalesce(p_bio, '')), photo_path = coalesce(p_photo, photo_path)
   where id = p_id;
end $$;
grant execute on function public.organizer_edit_candidate(uuid, text, text, text) to authenticated;

create or replace function public.set_candidate_disqualified(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = public as $$
declare k public.contest_candidates; c public.contests;
begin
  select * into k from public.contest_candidates where id = p_id;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = k.contest_id;
  if not (public.contest_owner(k.contest_id) or public.is_admin()) then raise exception 'Ce concours n''est pas à toi.'; end if;
  if c.status <> 'live' or c.phase = 'ended' then raise exception 'Le concours est terminé : on ne peut plus disqualifier.'; end if;
  update public.contest_candidates set disqualified = coalesce(p_value, false) where id = p_id;
end $$;
grant execute on function public.set_candidate_disqualified(uuid, boolean) to authenticated;

-- Plus aucun vote (même en cours de paiement) pour un candidat disqualifié.
create or replace function public._no_vote_disqualified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.contest_candidates where id = new.candidate_id and disqualified) then
    raise exception 'Ce candidat a été disqualifié : on ne peut plus voter pour lui.';
  end if;
  return new;
end $$;
drop trigger if exists no_vote_disqualified on public.contest_votes;
create trigger no_vote_disqualified before insert on public.contest_votes for each row execute function public._no_vote_disqualified();

-- v1.24 : billets GRATUITS (prix 0) — 2 par personne et par type de billet, QR code comme les autres.
alter table public.ticket_types drop constraint if exists ticket_types_price_check;
alter table public.ticket_types add constraint ticket_types_price_check check (price = 0 or price between 500 and 1000000);

create or replace function public.claim_free_tickets(p_type uuid, p_qty integer) returns integer
language plpgsql security definer set search_path = public as $$
declare chk record; i integer; v_taken integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_type::text));
  select * into chk from public._ticket_check(auth.uid(), p_type, p_qty);
  if (chk.tt).price <> 0 then raise exception 'Ce billet n''est pas gratuit.'; end if;
  select count(*) into v_taken from public.tickets where type_id = p_type and buyer_id = auth.uid() and status in ('valid','used');
  if v_taken + p_qty > 2 then raise exception 'Les billets gratuits sont limités à 2 par personne.'; end if;
  for i in 1..p_qty loop
    insert into public.tickets (event_id, type_id, buyer_id, price, commission_pct, method, status)
      values ((chk.ev).id, p_type, auth.uid(), 0, 0, 'gratuit', 'valid');
  end loop;
  return p_qty;
end $$;
grant execute on function public.claim_free_tickets(uuid, integer) to authenticated;

-- v1.24 : l'organisateur termine lui-même son événement (la vente s'arrête, les billets vendus restent valables à l'entrée).
create or replace function public.finish_event(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from public.events where id = p_event;
  if not found then raise exception 'Événement introuvable.'; end if;
  if not (ev.owner_id = auth.uid() or public.is_admin()) then raise exception 'Cet événement n''est pas à toi.'; end if;
  if ev.status <> 'live' then raise exception 'Seul un événement publié peut être terminé.'; end if;
  update public.events set status = 'closed' where id = p_event;
end $$;
grant execute on function public.finish_event(uuid) to authenticated;

-- v1.24 : plusieurs photos par candidat (4 en plus de la photo principale).
alter table public.contest_candidates add column if not exists photos text[] not null default '{}';
create or replace function public.organizer_set_candidate_photos(p_id uuid, p_photos text[]) returns void
language plpgsql security definer set search_path = public as $$
declare k public.contest_candidates; c public.contests;
begin
  select * into k from public.contest_candidates where id = p_id;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = k.contest_id;
  if not (public.contest_owner(k.contest_id) or public.is_admin()) then raise exception 'Ce concours n''est pas à toi.'; end if;
  if c.phase = 'ended' then raise exception 'Le concours est terminé.'; end if;
  if coalesce(array_length(p_photos, 1), 0) > 4 then raise exception '4 photos supplémentaires au maximum.'; end if;
  update public.contest_candidates set photos = coalesce(p_photos, '{}') where id = p_id;
end $$;
grant execute on function public.organizer_set_candidate_photos(uuid, text[]) to authenticated;
-- ============================================================
-- v1.25 : notifications push AUTOMATIQUES (concours publié, votes ouverts, résultats, événement publié)
-- ============================================================
create extension if not exists pg_net with schema extensions;

alter table public.notifications add column if not exists auto boolean not null default false;

-- Réglages privés du serveur (le secret du push automatique). Personne ne peut les lire depuis l'application.
create table if not exists public.private_config (key text primary key, value text not null);
alter table public.private_config enable row level security;

-- Quand une annonce automatique est créée, la base prévient l'API du site, qui l'envoie aux appareils abonnés.
create or replace function public._push_hook() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare sec text; base text;
begin
  if not new.auto then return new; end if;
  select value into sec from public.private_config where key = 'push_hook_secret';
  select coalesce(value, 'https://www.vibestore-distr.store') into base from public.private_config where key = 'site_url';
  if sec is null then return new; end if;
  begin
    perform net.http_post(
      url := coalesce(base, 'https://www.vibestore-distr.store') || '/api/notify-hook',
      body := jsonb_build_object('title', new.title, 'body', new.body, 'url', new.url),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', sec)
    );
  exception when others then null;  -- un envoi raté ne doit jamais bloquer la publication
  end;
  return new;
end $$;
drop trigger if exists notifications_push_hook on public.notifications;
create trigger notifications_push_hook after insert on public.notifications for each row execute function public._push_hook();

-- Concours : publié, votes ouverts, résultats.
create or replace function public._auto_notify_contest() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    insert into public.notifications (title, body, url, auto) values ('Nouveau concours : ' || new.title, 'Inscris-toi ou viens voter', '/concours/' || new.id, true);
  elsif tg_op = 'UPDATE' and new.phase is distinct from old.phase then
    if new.phase = 'voting' then
      insert into public.notifications (title, body, url, auto) values ('Les votes sont ouverts : ' || new.title, 'Choisis ton candidat préféré', '/concours/' || new.id, true);
    elsif new.phase = 'results' then
      insert into public.notifications (title, body, url, auto) values ('Résultats : ' || new.title, 'Découvre le classement final', '/concours/' || new.id, true);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists contests_auto_notify on public.contests;
create trigger contests_auto_notify after insert or update of status, phase on public.contests for each row execute function public._auto_notify_contest();

-- Événements : publié.
create or replace function public._auto_notify_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    insert into public.notifications (title, body, url, auto) values ('Nouvel événement : ' || new.title, coalesce(nullif(new.city, ''), 'Billets en vente'), '/billets/' || new.id, true);
  end if;
  return new;
end $$;
drop trigger if exists events_auto_notify on public.events;
create trigger events_auto_notify after insert or update of status on public.events for each row execute function public._auto_notify_event();

-- ============================================================
-- À FAIRE UNE SEULE FOIS (remplace TON_SECRET par le secret que tu as choisi, puis lance seulement ces 2 lignes) :
-- insert into public.private_config (key, value) values ('push_hook_secret', 'TON_SECRET') on conflict (key) do update set value = excluded.value;
-- insert into public.private_config (key, value) values ('site_url', 'https://www.vibestore-distr.store') on conflict (key) do update set value = excluded.value;
-- ============================================================

-- ============================================================
-- v1.26 : dossard des candidats (numéro choisi par l'organisateur, unique dans le concours)
-- ============================================================
alter table public.contest_candidates add column if not exists bib integer check (bib is null or bib between 1 and 9999);
with r as (
  select c.id, row_number() over (partition by c.contest_id order by c.position, c.created_at)
         + coalesce((select max(x.bib) from public.contest_candidates x where x.contest_id = c.contest_id), 0) as n
  from public.contest_candidates c where c.bib is null
)
update public.contest_candidates c set bib = least(r.n, 9999) from r where c.id = r.id;
create unique index if not exists contest_candidates_bib_uq on public.contest_candidates (contest_id, bib) where bib is not null;

-- Sans numéro choisi, le suivant est attribué automatiquement.
create or replace function public._candidate_bib_default() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.bib is null then
    select coalesce(max(bib), 0) + 1 into new.bib from public.contest_candidates where contest_id = new.contest_id;
  end if;
  return new;
end $$;
drop trigger if exists candidate_bib_default on public.contest_candidates;
create trigger candidate_bib_default before insert on public.contest_candidates for each row execute function public._candidate_bib_default();

-- Correction d'une fiche (y compris pendant les votes) : le dossard ne change qu'avant l'ouverture des votes.
drop function if exists public.organizer_edit_candidate(uuid, text, text, text);
create or replace function public.organizer_edit_candidate(p_id uuid, p_name text, p_bio text, p_photo text default null, p_bib integer default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.contest_candidates; c public.contests;
begin
  select * into k from public.contest_candidates where id = p_id;
  if not found then raise exception 'Candidat introuvable.'; end if;
  select * into c from public.contests where id = k.contest_id;
  if not (public.contest_owner(k.contest_id) or public.is_admin()) then raise exception 'Ce concours n''est pas à toi.'; end if;
  if c.phase = 'ended' then raise exception 'Le concours est terminé.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Donne le nom du candidat.'; end if;
  if p_bib is not null and (p_bib < 1 or p_bib > 9999) then raise exception 'Le dossard doit être un nombre entre 1 et 9999.'; end if;
  begin
    update public.contest_candidates
       set name = trim(p_name), bio = trim(coalesce(p_bio, '')), photo_path = coalesce(p_photo, photo_path),
           bib = case when p_bib is not null and (c.phase = 'registration' or c.status in ('draft','rejected')) then p_bib else bib end
     where id = p_id;
  exception when unique_violation then raise exception 'Ce numéro de dossard est déjà attribué.';
  end;
end $$;
grant execute on function public.organizer_edit_candidate(uuid, text, text, text, integer) to authenticated;
-- ============================================================
-- v1.27 : bannissement d'un compte, relance d'une annonce
-- ============================================================
alter table public.profiles add column if not exists banned boolean not null default false;

-- Bannir (définitif, avec motif) ou lever le bannissement. Un bannissement suspend aussi le compte
-- et retire de la vente les concours et événements de ce compte (les sommes dues restent visibles pour l'équipe).
create or replace function public.admin_ban_member(p_user uuid, p_banned boolean, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare r text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not public.is_admin() then raise exception 'Action réservée à l''équipe VibeStore.'; end if;
  if p_user = auth.uid() then raise exception 'Tu ne peux pas bannir ton propre compte.'; end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then raise exception 'Un compte équipe ne peut pas être banni.'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Compte introuvable.'; end if;
  if p_banned then
    if r = '' then raise exception 'Indique le motif du bannissement.'; end if;
    update public.profiles set banned = true, blocked = true, blocked_reason = r where id = p_user;
    update public.contests set status = 'rejected', reject_reason = 'Compte banni : ' || r where owner_id = p_user and status in ('live', 'pending');
    update public.events   set status = 'rejected', reject_reason = 'Compte banni : ' || r where owner_id = p_user and status in ('live', 'pending');
  else
    update public.profiles set banned = false, blocked = false, blocked_reason = '' where id = p_user;
  end if;
end $$;
grant execute on function public.admin_ban_member(uuid, boolean, text) to authenticated;

-- Relancer une annonce : l'équipe peut remettre sa date à jour (elle remonte en tête de la cloche).
grant update on public.notifications to authenticated;
drop policy if exists "notifications: maj admin" on public.notifications;
create policy "notifications: maj admin" on public.notifications for update using (public.is_admin()) with check (public.is_admin());

-- ============================================================
-- v1.28 : corrections avant l'encaissement réel
--  1) les paiements simulés (votes, billets) ne comptent plus dans le portefeuille
--  2) un paiement confirmé en retard est toujours honoré
--  3) les notifications des organisateurs attendent l'accord de l'équipe
-- Un paiement réel porte toujours une référence opérateur (provider_ref) ; un paiement simulé n'en a jamais.
-- ============================================================

-- 1) Portefeuille : argent réellement encaissé seulement.
create or replace function public._wallet(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.settings%rowtype; earned bigint := 0; manual bigint; paid bigint; pend bigint;
begin
  select * into s from public.settings where id = 1;
  select coalesce(sum(x.net), 0) into earned
  from (
    select round(sum(t.price * (1 - t.commission_pct / 100.0)))::bigint as net
      from public.events e join public.tickets t on t.event_id = e.id and t.status in ('valid','used') and t.provider_ref is not null
      where e.owner_id = p_user and e.status in ('live','closed') group by e.id
    union all
    select round(sum(v.amount * (1 - v.commission_pct / 100.0)))::bigint
      from public.contests c join public.contest_votes v on v.contest_id = c.id and v.status = 'paid' and v.provider_ref is not null
      where c.owner_id = p_user and c.status in ('live','closed') group by c.id
  ) x;
  select coalesce((select sum(p.amount) from public.event_payouts p join public.events e on e.id = p.event_id where e.owner_id = p_user), 0)
       + coalesce((select sum(p.amount) from public.contest_payouts p join public.contests c on c.id = p.contest_id where c.owner_id = p_user), 0) into manual;
  select coalesce(sum(amount) filter (where status = 'paid'), 0), coalesce(sum(amount) filter (where status = 'pending'), 0) into paid, pend
    from public.withdrawals where owner_id = p_user;
  return jsonb_build_object('earned', earned, 'unlocked', earned, 'paid', paid + manual, 'pending', pend,
    'available', greatest(0, earned - paid - manual - pend), 'next_unlock', null, 'hold_hours', s.payout_hold_hours, 'min_withdrawal', s.min_withdrawal);
end $$;
revoke execute on function public._wallet(uuid) from public, anon, authenticated;

create or replace function public.contest_money(p_contest uuid) returns table (votes bigint, gross bigint, net bigint, paid bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(v.qty), 0)::bigint,
         coalesce(sum(v.amount) filter (where v.provider_ref is not null), 0)::bigint,
         coalesce(round(sum(v.amount * (1 - v.commission_pct / 100.0)) filter (where v.provider_ref is not null)), 0)::bigint,
         (select coalesce(sum(p.amount), 0) from public.contest_payouts p where p.contest_id = p_contest)::bigint
  from public.contest_votes v
  where v.contest_id = p_contest and v.status = 'paid' and (public.contest_owner(p_contest) or public.is_admin());
$$;

-- Un retrait demandé avant cette correction ne peut plus être confirmé s'il dépasse l'argent réellement encaissé.
create or replace function public.process_withdrawal(p_id uuid, p_paid boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_owner uuid; w jsonb;
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  if not p_paid and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Explique en une phrase pourquoi le retrait est refusé.'; end if;
  select owner_id into v_owner from public.withdrawals where id = p_id and status = 'pending' for update;
  if not found then raise exception 'Ce retrait est déjà traité.'; end if;
  if p_paid then
    w := public._wallet(v_owner);
    if (w->>'earned')::bigint < (w->>'paid')::bigint + (w->>'pending')::bigint then
      raise exception 'Le solde réellement encaissé ne couvre pas ce retrait. Refuse-le ou vérifie les ventes.';
    end if;
  end if;
  update public.withdrawals set status = case when p_paid then 'paid' else 'rejected' end, note = left(trim(coalesce(p_note, '')), 200), processed_at = now()
    where id = p_id;
end $$;
revoke execute on function public.process_withdrawal(uuid, boolean, text) from public, anon;
grant execute on function public.process_withdrawal(uuid, boolean, text) to authenticated;

-- Une fois le paiement réel activé, les votes d'essai sortent du classement.
create or replace function public.contest_tally() returns table (contest_id uuid, candidate_id uuid, votes bigint)
language sql stable security definer set search_path = public as $$
  select v.contest_id, v.candidate_id, sum(v.qty)::bigint
  from public.contest_votes v join public.contests c on c.id = v.contest_id
  where v.status = 'paid'
    and (v.provider_ref is not null or exists (select 1 from public.settings where id = 1 and demo_payments))
    and (c.status in ('live','closed') or c.owner_id = auth.uid() or public.is_admin())
    and (c.show_ranking or c.status = 'closed' or c.phase in ('results','ended') or c.owner_id = auth.uid() or public.is_admin())
  group by v.contest_id, v.candidate_id;
$$;
grant execute on function public.contest_tally() to anon, authenticated;

-- 2) Paiement confirmé en retard : une commande déjà classée « échouée » redevient payée si l'opérateur confirme.
--    L'inverse est impossible : une commande payée n'est jamais annulée ici.
create or replace function public.finalize_order(p_ref text, p_ok boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; m integer; k integer;
begin
  update public.purchases set status = case when p_ok then 'paid' else 'failed' end
    where provider_ref = p_ref and (status = 'pending' or (p_ok and status = 'failed'));
  get diagnostics n = row_count;
  update public.contest_votes set status = case when p_ok then 'paid' else 'failed' end
    where provider_ref = p_ref and (status = 'pending' or (p_ok and status = 'failed'));
  get diagnostics m = row_count;
  update public.tickets set status = case when p_ok then 'valid' else 'failed' end
    where provider_ref = p_ref and (status = 'pending' or (p_ok and status = 'failed'));
  get diagnostics k = row_count;
  return n + m + k;
end $$;
revoke execute on function public.finalize_order(text, boolean) from public, anon, authenticated;
grant execute on function public.finalize_order(text, boolean) to service_role;

-- 3) Notifications des organisateurs : en attente (invisibles et non envoyées) jusqu'à l'accord de l'équipe.
alter table public.notifications add column if not exists pending boolean not null default false;
drop policy if exists "notifications: lecture publique" on public.notifications;
create policy "notifications: lecture publique" on public.notifications for select using (
  public.is_admin()
  or (not pending and (
    auth.uid() is null
    or created_at >= coalesce((select p.created_at from public.profiles p where p.id = auth.uid()), '-infinity'::timestamptz)
  ))
);

create or replace function public._auto_notify_pending() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.auto and not public.is_admin() then new.pending := true; end if;
  return new;
end $$;
drop trigger if exists notifications_auto_pending on public.notifications;
create trigger notifications_auto_pending before insert on public.notifications for each row execute function public._auto_notify_pending();

create or replace function public._push_hook() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare sec text; base text;
begin
  if not new.auto or new.pending then return new; end if;
  if tg_op = 'UPDATE' and not old.pending then return new; end if;
  select value into sec from public.private_config where key = 'push_hook_secret';
  select value into base from public.private_config where key = 'site_url';
  if sec is null then return new; end if;
  begin
    perform net.http_post(
      url := coalesce(base, 'https://www.vibestore-distr.store') || '/api/notify-hook',
      body := jsonb_build_object('title', new.title, 'body', new.body, 'url', new.url),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', sec)
    );
  exception when others then null;  -- un envoi raté ne doit jamais bloquer la publication
  end;
  return new;
end $$;
drop trigger if exists notifications_push_hook on public.notifications;
create trigger notifications_push_hook after insert or update of pending on public.notifications for each row execute function public._push_hook();

-- 4) « Terminer l'événement » était refusé par le garde-fou des événements.
create or replace function public.events_guard() returns trigger language plpgsql as $$
begin
  if public.is_admin() or coalesce(auth.role(), '') = 'service_role' or coalesce(current_setting('vibestore.finish_rpc', true), '') = '1' then return new; end if;
  if new.owner_id <> old.owner_id then raise exception 'Le propriétaire ne peut pas être changé.'; end if;
  if new.status <> old.status and not (old.status in ('draft','rejected','pending') and new.status = 'live') then
    raise exception 'Seule l''équipe VibeStore peut clôturer ou suspendre un événement.';
  end if;
  if new.status = 'live' and old.status <> 'live' then
    if new.ends_at <= now() then raise exception 'La fin de l''événement doit être dans le futur.'; end if;
    if not exists (select 1 from public.ticket_types t where t.event_id = new.id) then raise exception 'Ajoute au moins un type de billet.'; end if;
  end if;
  return new;
end $$;
create or replace function public.finish_event(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from public.events where id = p_event;
  if not found then raise exception 'Événement introuvable.'; end if;
  if not (ev.owner_id = auth.uid() or public.is_admin()) then raise exception 'Cet événement n''est pas à toi.'; end if;
  if ev.status <> 'live' then raise exception 'Seul un événement publié peut être terminé.'; end if;
  perform set_config('vibestore.finish_rpc', '1', true);
  update public.events set status = 'closed' where id = p_event;
  perform set_config('vibestore.finish_rpc', '', true);
end $$;

-- ============================================================
-- v1.29 : totaux exacts au-delà de 1 000 votes (calculés par la base, plus par le téléphone)
-- ============================================================
-- Totaux par candidat, pour les concours dont on est propriétaire (tous pour l'équipe). Un vote d'essai vaut 0 FCFA.
create or replace function public.vote_stats() returns table (contest_id uuid, candidate_id uuid, votes bigint, gross bigint, net numeric)
language sql stable security definer set search_path = public as $$
  select v.contest_id, v.candidate_id, sum(v.qty)::bigint,
         coalesce(sum(v.amount) filter (where v.provider_ref is not null), 0)::bigint,
         coalesce(sum(v.amount * (1 - v.commission_pct / 100.0)) filter (where v.provider_ref is not null), 0)
  from public.contest_votes v join public.contests c on c.id = v.contest_id
  where v.status = 'paid' and (c.owner_id = auth.uid() or public.is_admin())
    and (v.provider_ref is not null or exists (select 1 from public.settings where id = 1 and demo_payments))
  group by v.contest_id, v.candidate_id;
$$;
revoke execute on function public.vote_stats() from public, anon;
grant execute on function public.vote_stats() to authenticated;

-- Recettes des votes par jour (15 derniers jours, heure du Cameroun), pour ses propres concours.
create or replace function public.vote_days() returns table (day text, gross bigint)
language sql stable security definer set search_path = public as $$
  select to_char(v.created_at at time zone 'Africa/Douala', 'YYYY-MM-DD'), sum(v.amount)::bigint
  from public.contest_votes v join public.contests c on c.id = v.contest_id
  where v.status = 'paid' and v.provider_ref is not null and c.owner_id = auth.uid() and v.created_at > now() - interval '15 days'
  group by 1;
$$;
revoke execute on function public.vote_days() from public, anon;
grant execute on function public.vote_days() to authenticated;

-- Détail des votes d'un candidat, page par page, avec le total avant et après chaque achat.
create or replace function public.candidate_vote_log(p_candidate uuid, p_offset integer default 0, p_limit integer default 50)
returns table (id uuid, at timestamptz, qty integer, amount integer, simulated boolean, phone text, after bigint, payments bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_contest uuid;
begin
  select k.contest_id into v_contest from public.contest_candidates k where k.id = p_candidate;
  if v_contest is null or not (public.contest_owner(v_contest) or public.is_admin()) then raise exception 'Réservé à l''organisateur du concours.'; end if;
  return query
    select x.id, x.created_at, x.qty, case when x.provider_ref is null then 0 else x.amount end, x.provider_ref is null, coalesce(x.voter_phone, ''), x.running, x.n
    from (
      select v.id, v.created_at, v.qty, v.amount, v.provider_ref, v.voter_phone,
             sum(v.qty) over (order by v.created_at, v.id)::bigint as running, count(*) over ()::bigint as n
      from public.contest_votes v
      where v.candidate_id = p_candidate and v.status = 'paid'
        and (v.provider_ref is not null or exists (select 1 from public.settings s where s.id = 1 and s.demo_payments))
    ) x
    order by x.created_at desc, x.id desc
    offset greatest(0, coalesce(p_offset, 0)) limit least(100, greatest(1, coalesce(p_limit, 50)));
end $$;
revoke execute on function public.candidate_vote_log(uuid, integer, integer) from public, anon;
grant execute on function public.candidate_vote_log(uuid, integer, integer) to authenticated;

-- ============================================================
-- v1.30 : journal des erreurs du site, suppression de compte par la personne elle-même
-- ============================================================
create table if not exists public.app_errors (
  fingerprint text primary key,
  source text not null check (source in ('navigateur','serveur')),
  message text not null,
  detail text not null default '',
  page text not null default '',
  device text not null default '',
  hits integer not null default 1,
  resolved boolean not null default false,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
alter table public.app_errors enable row level security;
drop policy if exists "erreurs: admin" on public.app_errors;
create policy "erreurs: admin" on public.app_errors for all using (public.is_admin()) with check (public.is_admin());
grant select, update, delete on public.app_errors to authenticated;

-- Enregistre une erreur (regroupée si elle se répète). Renvoie true si elle mérite une alerte : nouvelle, ou réapparue après 1 h.
create or replace function public.log_app_error(p_message text, p_detail text default '', p_page text default '', p_device text default '') returns boolean
language plpgsql security definer set search_path = public as $$
declare v_src text := case when coalesce(auth.role(), '') = 'service_role' then 'serveur' else 'navigateur' end;
  v_msg text := left(trim(coalesce(p_message, '')), 300); v_page text := left(split_part(split_part(coalesce(p_page, ''), '?', 1), '#', 1), 120);
  v_fp text; v_last timestamptz;
begin
  if v_msg = '' then return false; end if;
  v_fp := md5(v_src || '|' || v_msg);
  select last_at into v_last from public.app_errors where fingerprint = v_fp for update;
  if found then
    update public.app_errors set hits = least(hits + 1, 1000000), last_at = now(), resolved = false, page = v_page where fingerprint = v_fp;
    return v_last < now() - interval '1 hour';
  end if;
  -- garde-fou : un visiteur malveillant ne peut pas remplir la base
  if v_src = 'navigateur' and (select count(*) from public.app_errors where source = 'navigateur') >= 300 then
    delete from public.app_errors where fingerprint = (select fingerprint from public.app_errors where source = 'navigateur' order by resolved desc, last_at limit 1);
  end if;
  insert into public.app_errors (fingerprint, source, message, detail, page, device)
    values (v_fp, v_src, v_msg, left(coalesce(p_detail, ''), 1500), v_page, left(coalesce(p_device, ''), 200)) on conflict (fingerprint) do nothing;
  return true;
end $$;
grant execute on function public.log_app_error(text, text, text, text) to anon, authenticated, service_role;

-- Peut-on supprimer ce compte ? Renvoie '' si oui, sinon la raison.
create or replace function public._account_block(p_user uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text; w jsonb;
begin
  select role into r from public.profiles where id = p_user;
  if not found then return 'Compte introuvable.'; end if;
  -- un compte suspendu ou banni ne s'efface pas tout seul : il pourrait se réinscrire avec le même e-mail
  if exists (select 1 from public.profiles where id = p_user and blocked) then return 'Ce compte est suspendu. Écris à l''équipe VibeStore.'; end if;
  if r = 'admin' then return 'Un compte de l''équipe ne peut pas être supprimé ici.'; end if;
  if r = 'artist' then return 'Ton compte artiste est lié à un contrat et à des titres en vente : écris à l''équipe pour le fermer.'; end if;
  if exists (select 1 from public.contests where owner_id = p_user and status in ('live','pending')) then return 'Tu as un concours en cours. Termine-le avant de supprimer ton compte.'; end if;
  if exists (select 1 from public.events where owner_id = p_user and status in ('live','pending')) then return 'Tu as un événement en ligne. Termine-le avant de supprimer ton compte.'; end if;
  w := public._wallet(p_user);
  if (w->>'pending')::bigint > 0 then return 'Tu as un retrait en cours. Attends qu''il soit traité.'; end if;
  if (w->>'available')::bigint > 0 then return 'Il te reste ' || (w->>'available') || ' FCFA dans ton portefeuille. Retire-les, ou écris à l''équipe si le montant est sous le minimum.'; end if;
  return '';
end $$;
revoke execute on function public._account_block(uuid) from public, anon, authenticated;

-- Efface les données personnelles. Les achats, votes et reversements restent (justificatifs comptables), rattachés à un compte anonyme.
create or replace function public.anonymize_account(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare why text;
begin
  perform 1 from public.profiles where id = p_user for update;
  why := public._account_block(p_user);
  if why <> '' then raise exception '%', why; end if;
  delete from public.likes where user_id = p_user;
  delete from public.push_subscriptions where user_id = p_user;
  delete from public.clip_comment_reports where user_id = p_user;
  delete from public.clip_comments where user_id = p_user;
  delete from public.contests where owner_id = p_user and status in ('draft','rejected') and not exists (select 1 from public.contest_votes v where v.contest_id = contests.id);
  delete from public.events where owner_id = p_user and status in ('draft','rejected') and not exists (select 1 from public.tickets t where t.event_id = events.id);
  update public.contest_private set payout_number = '' where contest_id in (select id from public.contests where owner_id = p_user);
  update public.event_private set payout_number = '' where event_id in (select id from public.events where owner_id = p_user);
  update public.profiles set name = 'Compte supprimé', email = null, city = '', blocked = true, blocked_reason = 'Supprimé à la demande de la personne' where id = p_user;
end $$;
revoke execute on function public.anonymize_account(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account(uuid) to service_role;

-- ============================================================
-- v1.31 : supprimer un inscrit depuis l'admin, supprimer un candidat d'un concours
-- ============================================================
-- Un candidat qui a reçu de l'argent réel ne se supprime pas (ses votes sont des justificatifs) : on le disqualifie.
create or replace function public._candidate_keep_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.contests where id = old.contest_id)
     and exists (select 1 from public.contest_votes where candidate_id = old.id and provider_ref is not null and status in ('paid','pending')) then
    raise exception 'Ce candidat a reçu des votes payés : disqualifie-le au lieu de le supprimer.';
  end if;
  return old;
end $$;
drop trigger if exists candidate_keep_paid on public.contest_candidates;
create trigger candidate_keep_paid before delete on public.contest_candidates for each row execute function public._candidate_keep_paid();

create or replace function public.delete_candidate(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_contest uuid; c public.contests;
begin
  select contest_id into v_contest from public.contest_candidates where id = p_id;
  if v_contest is null then raise exception 'Candidat introuvable.'; end if;
  if not (public.contest_owner(v_contest) or public.is_admin()) then raise exception 'Ce concours n''est pas à toi.'; end if;
  select * into c from public.contests where id = v_contest;
  if not public.is_admin() and (c.phase in ('results','ended') or c.status = 'closed') then raise exception 'Le concours est terminé : seule l''équipe VibeStore peut supprimer un candidat.'; end if;
  delete from public.contest_candidates where id = p_id;
end $$;
revoke execute on function public.delete_candidate(uuid) from public, anon;
grant execute on function public.delete_candidate(uuid) to authenticated;

-- Suppression d'un compte par la personne ou par l'équipe.
create or replace function public._account_block(p_user uuid, p_by_admin boolean) returns text
language plpgsql stable security definer set search_path = public as $$
declare pr public.profiles%rowtype; w jsonb; v_money bigint;
begin
  select * into pr from public.profiles where id = p_user;
  if not found then return 'Compte introuvable.'; end if;
  if pr.role = 'admin' then return 'Un compte de l''équipe ne peut pas être supprimé ici.'; end if;
  if p_by_admin then
    if exists (select 1 from public.artists where user_id = p_user) then return 'Ce compte est lié à une fiche artiste. Supprime d''abord la fiche dans Artistes, puis le compte ici.'; end if;
  else
    -- un compte suspendu ou banni ne s'efface pas tout seul : il pourrait se réinscrire avec le même e-mail
    if pr.blocked then return 'Ce compte est suspendu. Écris à l''équipe VibeStore.'; end if;
    if pr.role = 'artist' then return 'Ton compte artiste est lié à un contrat et à des titres en vente : écris à l''équipe pour le fermer.'; end if;
  end if;
  if exists (select 1 from public.contests where owner_id = p_user and status in ('live','pending')) then
    return case when p_by_admin then 'Cette personne a un concours en cours. Termine ou supprime ce concours avant.' else 'Tu as un concours en cours. Termine-le avant de supprimer ton compte.' end; end if;
  if exists (select 1 from public.events where owner_id = p_user and status in ('live','pending')) then
    return case when p_by_admin then 'Cette personne a un événement en ligne. Termine ou supprime cet événement avant.' else 'Tu as un événement en ligne. Termine-le avant de supprimer ton compte.' end; end if;
  w := public._wallet(p_user); v_money := (w->>'available')::bigint;
  if (w->>'pending')::bigint > 0 then return case when p_by_admin then 'Un retrait est en attente. Traite-le avant.' else 'Tu as un retrait en cours. Attends qu''il soit traité.' end; end if;
  if v_money > 0 then return case when p_by_admin then 'Il reste ' || v_money || ' FCFA à verser à cette personne. Règle-les avant.'
    else 'Il te reste ' || v_money || ' FCFA dans ton portefeuille. Retire-les, ou écris à l''équipe si le montant est sous le minimum.' end; end if;
  return '';
end $$;
revoke execute on function public._account_block(uuid, boolean) from public, anon, authenticated;

create or replace function public._anonymize(p_user uuid, p_by_admin boolean) returns void
language plpgsql security definer set search_path = public as $$
declare why text;
begin
  perform 1 from public.profiles where id = p_user for update;
  why := public._account_block(p_user, p_by_admin);
  if why <> '' then raise exception '%', why; end if;
  delete from public.likes where user_id = p_user;
  delete from public.push_subscriptions where user_id = p_user;
  delete from public.clip_comment_reports where user_id = p_user;
  delete from public.clip_comments where user_id = p_user;
  delete from public.contests where owner_id = p_user and status in ('draft','rejected') and not exists (select 1 from public.contest_votes v where v.contest_id = contests.id);
  delete from public.events where owner_id = p_user and status in ('draft','rejected') and not exists (select 1 from public.tickets t where t.event_id = events.id);
  update public.contest_private set payout_number = '' where contest_id in (select id from public.contests where owner_id = p_user);
  update public.event_private set payout_number = '' where event_id in (select id from public.events where owner_id = p_user);
  update public.profiles set name = 'Compte supprimé', email = null, city = '', blocked = true,
    blocked_reason = case when p_by_admin then 'Supprimé par l''équipe' else 'Supprimé à la demande de la personne' end where id = p_user;
end $$;
revoke execute on function public._anonymize(uuid, boolean) from public, anon, authenticated;

create or replace function public.anonymize_account(p_user uuid) returns void
language sql security definer set search_path = public as $$ select public._anonymize(p_user, false) $$;
revoke execute on function public.anonymize_account(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account(uuid) to service_role;
create or replace function public.admin_anonymize_account(p_user uuid) returns void
language sql security definer set search_path = public as $$ select public._anonymize(p_user, true) $$;
revoke execute on function public.admin_anonymize_account(uuid) from public, anon, authenticated;
grant execute on function public.admin_anonymize_account(uuid) to service_role;
drop function if exists public._account_block(uuid);

-- ============================================================
-- v1.32 : sauvegarde des données téléchargée depuis l'admin
-- ============================================================
-- Tables sauvegardées : toutes, sauf les secrets du serveur, les abonnements push et le journal des erreurs.
create or replace function public.admin_backup_tables() returns table (name text, n bigint)
language plpgsql stable security definer set search_path = public as $$
declare t text;
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  for t in select tablename::text from pg_tables where schemaname = 'public'
    and tablename not in ('private_config','push_subscriptions','app_errors') order by 1 loop
    name := t; execute format('select count(*) from public.%I', t) into n; return next;
  end loop;
end $$;
revoke execute on function public.admin_backup_tables() from public, anon;
grant execute on function public.admin_backup_tables() to authenticated;

create or replace function public.admin_backup_rows(p_table text, p_offset integer default 0, p_limit integer default 1000) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_order text; r jsonb;
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  if p_table in ('private_config','push_subscriptions','app_errors') or not exists (select 1 from pg_tables where schemaname = 'public' and tablename = p_table) then raise exception 'Table inconnue.'; end if;
  -- tri par clé primaire : aucune ligne oubliée ni répétée d'une page à l'autre
  select string_agg(format('t.%I', a.attname), ', ' order by array_position(i.indkey::int[], a.attnum::int)) into v_order
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = format('public.%I', p_table)::regclass and i.indisprimary;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select * from public.%I t order by %s offset $1 limit $2) x', p_table, coalesce(v_order, 't.ctid'))
    into r using greatest(0, p_offset), least(2000, greatest(1, p_limit));
  return r;
end $$;
revoke execute on function public.admin_backup_rows(text, integer, integer) from public, anon;
grant execute on function public.admin_backup_rows(text, integer, integer) to authenticated;

-- ============================================================
-- v1.33 : e-mails aux organisateurs (mises à jour et promotions)
-- ============================================================
-- Les promotions ne partent qu'aux personnes qui ont dit oui. Le jeton sert au lien de désinscription, sans connexion.
alter table public.profiles add column if not exists promo_ok boolean not null default false;
alter table public.profiles add column if not exists promo_at timestamptz;
alter table public.profiles add column if not exists promo_token uuid not null default gen_random_uuid();
create unique index if not exists profiles_promo_token_idx on public.profiles (promo_token);

create or replace function public.set_my_promo(p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi.'; end if;
  update public.profiles set promo_ok = coalesce(p_ok, false), promo_at = now() where id = auth.uid();
end $$;
revoke execute on function public.set_my_promo(boolean) from public, anon;
grant execute on function public.set_my_promo(boolean) to authenticated;

create or replace function public.stop_promo(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set promo_ok = false, promo_at = now() where promo_token = p_token and promo_ok;
  return exists (select 1 from public.profiles where promo_token = p_token);
end $$;
revoke execute on function public.stop_promo(uuid) from public;
grant execute on function public.stop_promo(uuid) to anon, authenticated, service_role;

create table if not exists public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('update','promo')),
  audience text not null default 'all' check (audience in ('all','contest','event')),
  subject text not null, body text not null,
  cta_label text not null default '', cta_url text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.email_sends (
  campaign_id uuid not null references public.email_campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed','skipped')),
  at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index if not exists email_sends_user_idx on public.email_sends (user_id);
alter table public.email_campaigns enable row level security;
alter table public.email_sends enable row level security;
revoke all on public.email_campaigns, public.email_sends from anon, authenticated;
grant all on public.email_campaigns, public.email_sends to service_role;

-- Prépare l'envoi : la liste des destinataires est figée ici, donc personne ne reçoit deux fois le même e-mail.
create or replace function public.admin_create_campaign(p_kind text, p_audience text, p_subject text, p_body text, p_cta_label text default '', p_cta_url text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; n integer;
  v_subject text := trim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g')); v_body text := trim(coalesce(p_body, ''));
  v_label text := trim(coalesce(p_cta_label, '')); v_url text := trim(coalesce(p_cta_url, ''));
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  if p_kind is null or p_kind not in ('update','promo') or p_audience is null or p_audience not in ('all','contest','event') then raise exception 'Type d''envoi inconnu.'; end if;
  if length(v_subject) not between 3 and 120 then raise exception 'L''objet doit faire entre 3 et 120 caractères.'; end if;
  if length(v_body) not between 10 and 4000 then raise exception 'Le message doit faire entre 10 et 4 000 caractères.'; end if;
  if v_url <> '' and v_url !~ '^(/[^/\s][^\s]*|/|https://[^\s]+)$' then raise exception 'Le lien doit commencer par https:// ou par /.'; end if;
  if (v_url = '') <> (v_label = '') then raise exception 'Remplis le texte du bouton et son lien, ou aucun des deux.'; end if;
  if length(v_label) > 40 or length(v_url) > 500 then raise exception 'Bouton ou lien trop long.'; end if;
  insert into public.email_campaigns (kind, audience, subject, body, cta_label, cta_url, created_by)
    values (p_kind, p_audience, v_subject, v_body, v_label, v_url, auth.uid()) returning id into v_id;
  insert into public.email_sends (campaign_id, user_id)
    select v_id, p.id from public.profiles p
    where not p.blocked and coalesce(p.email, '') like '%@%' and p.email !~* '@artistes\.' and (p_kind = 'update' or p.promo_ok)
      and ((p_audience in ('all','contest') and exists (select 1 from public.contests c where c.owner_id = p.id))
        or (p_audience in ('all','event') and exists (select 1 from public.events e where e.owner_id = p.id)));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Aucun destinataire pour cet envoi.'; end if;
  return jsonb_build_object('id', v_id, 'total', n);
end $$;
revoke execute on function public.admin_create_campaign(text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_campaign(text, text, text, text, text, text) to authenticated;

create or replace function public.admin_campaigns() returns table (id uuid, kind text, audience text, subject text, created_at timestamptz, total bigint, sent bigint, failed bigint, left_n bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  return query select c.id, c.kind, c.audience, c.subject, c.created_at, count(s.user_id), count(*) filter (where s.status = 'sent'),
      count(*) filter (where s.status = 'failed' or (s.status = 'sending' and s.at < now() - interval '10 minutes')), count(*) filter (where s.status = 'pending')
    from public.email_campaigns c left join public.email_sends s on s.campaign_id = c.id group by c.id order by c.created_at desc limit 20;
end $$;
revoke execute on function public.admin_campaigns() from public, anon;
grant execute on function public.admin_campaigns() to authenticated;

-- Remet en attente les seuls échecs (jamais ceux déjà envoyés).
create or replace function public.admin_retry_campaign(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe VibeStore.'; end if;
  update public.email_sends set status = 'pending', at = now() where campaign_id = p_id and status = 'failed';
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.admin_retry_campaign(uuid) from public, anon;
grant execute on function public.admin_retry_campaign(uuid) to authenticated;

-- Serveur : réserve quelques destinataires. L'accord est revérifié au moment de l'envoi.
create or replace function public.claim_campaign(p_id uuid, p_n integer) returns table (user_id uuid, name text, email text, token uuid)
language plpgsql security definer set search_path = public as $$
begin
  update public.email_sends s set status = 'skipped', at = now() from public.profiles p, public.email_campaigns c
    where s.campaign_id = p_id and c.id = p_id and p.id = s.user_id and s.status = 'pending'
      and (p.blocked or coalesce(p.email, '') = '' or (c.kind = 'promo' and not p.promo_ok));
  return query with t as (select s.user_id as u from public.email_sends s where s.campaign_id = p_id and s.status = 'pending' order by s.user_id limit least(20, greatest(1, p_n)) for update skip locked),
    up as (update public.email_sends s set status = 'sending', at = now() from t where s.campaign_id = p_id and s.user_id = t.u returning s.user_id as u)
    select p.id, p.name, p.email, p.promo_token from up join public.profiles p on p.id = up.u;
end $$;
revoke execute on function public.claim_campaign(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_campaign(uuid, integer) to service_role;
