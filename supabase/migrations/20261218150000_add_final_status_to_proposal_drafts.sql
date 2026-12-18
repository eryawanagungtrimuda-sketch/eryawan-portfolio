-- Allow admins to explicitly mark a proposal version as Final.
-- Keep existing versions intact; the API archives an older Final version when a
-- newer version is promoted, so the history remains traceable.
alter table public.project_inquiry_proposal_drafts
  drop constraint if exists project_inquiry_proposal_drafts_status_check;

alter table public.project_inquiry_proposal_drafts
  add constraint project_inquiry_proposal_drafts_status_check
  check (status in ('draft', 'final', 'used', 'archived'));

drop policy if exists project_inquiry_proposal_drafts_admin_update
  on public.project_inquiry_proposal_drafts;

create policy project_inquiry_proposal_drafts_admin_update
on public.project_inquiry_proposal_drafts
for update to authenticated
using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'eryawanagungtrimuda@gmail.com')
with check (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'eryawanagungtrimuda@gmail.com'
  and status in ('draft', 'final', 'used', 'archived')
);
