-- Store the explicit project agreement that forms the basis of invoice amounts.
-- Additive only: existing billing profiles remain unconfirmed until reviewed by an admin.
alter table public.project_inquiry_billing_profiles
  add column if not exists agreed_area_m2 numeric(12,2),
  add column if not exists agreed_package text,
  add column if not exists agreed_scope text,
  add column if not exists agreed_schedule text,
  add column if not exists client_approval_reference text,
  add column if not exists agreement_confirmed_at timestamptz,
  add column if not exists agreement_confirmed_by text;

alter table public.project_inquiry_billing_profiles
  drop constraint if exists project_inquiry_billing_profiles_agreement_fields_valid;

alter table public.project_inquiry_billing_profiles
  add constraint project_inquiry_billing_profiles_agreement_fields_valid
  check (
    agreed_area_m2 is null or agreed_area_m2 > 0
  );

create or replace function public.require_confirmed_agreement_before_invoice()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $require_agreement$
declare
  v_profile public.project_inquiry_billing_profiles%rowtype;
begin
  select profile_row.*
  into v_profile
  from public.project_inquiry_billing_profiles as profile_row
  where profile_row.inquiry_id = new.inquiry_id;

  if not found
    or v_profile.agreed_area_m2 is null
    or v_profile.agreed_area_m2 <= 0
    or nullif(btrim(coalesce(v_profile.agreed_package, '')), '') is null
    or nullif(btrim(coalesce(v_profile.agreed_scope, '')), '') is null
    or nullif(btrim(coalesce(v_profile.agreed_schedule, '')), '') is null
    or nullif(btrim(coalesce(v_profile.client_approval_reference, '')), '') is null
    or v_profile.agreement_confirmed_at is null
    or nullif(btrim(coalesce(v_profile.agreement_confirmed_by, '')), '') is null then
    raise exception using
      errcode = 'P0001',
      message = 'Invoice belum dapat dibuat. Lengkapi dan konfirmasi kesepakatan proyek terlebih dahulu.';
  end if;

  if new.total_project_fee <> v_profile.agreed_total_fee then
    raise exception using
      errcode = 'P0001',
      message = 'Nilai invoice harus sama dengan total biaya proyek yang disepakati.';
  end if;

  return new;
end;
$require_agreement$;

drop trigger if exists require_confirmed_agreement_before_invoice_insert on public.project_invoices;
create trigger require_confirmed_agreement_before_invoice_insert
before insert on public.project_invoices
for each row
execute function public.require_confirmed_agreement_before_invoice();

revoke all on function public.require_confirmed_agreement_before_invoice() from public, anon, authenticated;
