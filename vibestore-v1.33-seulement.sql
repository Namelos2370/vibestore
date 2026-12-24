-- VibeStore v1.33 : à coller dans Supabase > SQL Editor > Run. Peut être relancé sans risque.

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
