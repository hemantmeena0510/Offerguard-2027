create table if not exists public.campus_threat_logs (
  id uuid primary key default gen_random_uuid(),
  fingerprint text unique not null,
  vector text not null check (vector in ('WHATSAPP_TEXT', 'QR_QUISHING', 'PHISHING_URL', 'EMAIL_OFFER')),
  risk_score integer not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('LOW', 'MEDIUM', 'HIGH')),
  campus_tag text default 'IIIT Sonepat · Campus Pool',
  top_signal text not null,
  hit_count integer default 1 check (hit_count >= 1),
  status text default 'MONITORING' check (status in ('MONITORING', 'SPIKE_DETECTED', 'REPORTED_1930')),
  last_seen_at timestamptz default now()
);

alter table public.campus_threat_logs enable row level security;

create policy "Anonymous users can read campus threat aggregates"
  on public.campus_threat_logs
  for select
  to anon
  using (true);

revoke all on table public.campus_threat_logs from public, anon, authenticated;
grant select on table public.campus_threat_logs to anon;

create or replace function public.increment_threat_hit(
  p_fingerprint text,
  p_vector text,
  p_risk_score integer,
  p_risk_level text,
  p_campus_tag text default 'IIIT Sonepat · Campus Pool',
  p_top_signal text default 'No matched signal'
)
returns public.campus_threat_logs
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_threat public.campus_threat_logs;
begin
  if p_fingerprint is null or p_fingerprint !~ '^OG-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$' then
    raise exception 'A valid hashed fingerprint is required';
  end if;
  if p_vector not in ('WHATSAPP_TEXT', 'QR_QUISHING', 'PHISHING_URL', 'EMAIL_OFFER') then
    raise exception 'Unsupported threat vector';
  end if;
  if p_risk_score is null or p_risk_score < 0 or p_risk_score > 100 then
    raise exception 'Risk score must be between 0 and 100';
  end if;
  if p_risk_level not in ('LOW', 'MEDIUM', 'HIGH') then
    raise exception 'Unsupported risk level';
  end if;

  insert into public.campus_threat_logs as current_threat (
    fingerprint,
    vector,
    risk_score,
    risk_level,
    campus_tag,
    top_signal
  )
  values (
    p_fingerprint,
    p_vector,
    p_risk_score,
    p_risk_level,
    coalesce(nullif(left(btrim(p_campus_tag), 100), ''), 'IIIT Sonepat · Campus Pool'),
    coalesce(nullif(left(btrim(p_top_signal), 160), ''), 'No matched signal')
  )
  on conflict (fingerprint) do update
  set vector = excluded.vector,
      risk_score = excluded.risk_score,
      risk_level = excluded.risk_level,
      campus_tag = excluded.campus_tag,
      top_signal = excluded.top_signal,
      hit_count = current_threat.hit_count + 1,
      status = case
        when current_threat.status = 'REPORTED_1930' then 'REPORTED_1930'
        when current_threat.hit_count + 1 >= 3 then 'SPIKE_DETECTED'
        else current_threat.status
      end,
      last_seen_at = now()
  returning * into saved_threat;

  return saved_threat;
end;
$$;

revoke all on function public.increment_threat_hit(text, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.increment_threat_hit(text, text, integer, text, text, text) to anon;
