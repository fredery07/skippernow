-- Read-only aggregated rental finance; no bank details or personal records exposed.
create or replace function private.sn_admin_rental_report_v1()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare report jsonb;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Admin required' using errcode='42501';
  end if;
  with months as (
    select g::date as month_start from generate_series(
      date_trunc('month',now() at time zone 'Europe/Paris') - interval '11 months',
      date_trunc('month',now() at time zone 'Europe/Paris'),interval '1 month') g
  ), rental as (
    select r.*,
      (r.payment_status in ('paid','payout_ready','transferred','refund_requested','refunded')) as paid,
      (coalesce(lower(r.currency),'eur')='eur') as eur
    from public.boat_rental_requests r
  ), requests as (
    select date_trunc('month',created_at at time zone 'Europe/Paris')::date month_start,
      count(*) as requests from rental group by 1
  ), receipts as (
    select date_trunc('month',paid_at at time zone 'Europe/Paris')::date month_start,
      count(*) filter(where eur and paid) as paid,
      coalesce(sum(amount_cents) filter(where eur and paid),0) as gross,
      coalesce(sum(platform_fee_cents) filter(where eur and payment_status in ('paid','payout_ready','transferred')),0) as fees,
      coalesce(sum(amount_cents) filter(where eur and payment_status='refunded'),0) as refunds
    from rental where paid_at is not null group by 1
  ), transfers as (
    select date_trunc('month',finished_at at time zone 'Europe/Paris')::date month_start,
      sum(amount_cents) filter(where kind='owner') as owners,
      sum(amount_cents) filter(where kind='skipper') as skippers
    from (
      select finished_at,amount_cents,currency,state,'owner' as kind from public.boat_rental_payouts
      union all
      select finished_at,amount_cents,currency,state,'skipper' from public.boat_rental_skipper_payouts
    ) p where state='transferred' and lower(currency)='eur' and finished_at is not null group by 1
  ), snapshot as (
    select
      count(*) filter(where payment_status in ('paid','payout_ready') and eur) as pending_count,
      coalesce(sum(greatest(0,coalesce(owner_net_cents,amount_cents-platform_fee_cents))) filter(where payment_status in ('paid','payout_ready') and eur and not exists(select 1 from public.boat_rental_payouts p where p.request_id=rental.id and p.state='transferred')),0) as pending_owners,
      coalesce(sum(coalesce(skipper_net_cents,0)) filter(where payment_status in ('paid','payout_ready') and eur and not exists(select 1 from public.boat_rental_skipper_payouts p where p.request_id=rental.id and p.state='transferred')),0) as pending_skippers,
      count(*) filter(where paid and eur and paid_at is null) as undated,
      count(*) filter(where not eur) as other_currency,
      count(*) filter(where eur and payment_status='refund_requested') as refund_pending_count,
      coalesce(sum(amount_cents) filter(where eur and payment_status='refund_requested'),0) as refund_pending
    from rental
  )
  select jsonb_build_object('monthly',(
    select jsonb_agg(jsonb_build_object('month',to_char(m.month_start,'YYYY-MM'),'requests',coalesce(q.requests,0),'paid',coalesce(r.paid,0),'gross',coalesce(r.gross,0),'fees',coalesce(r.fees,0),'refunds',coalesce(r.refunds,0),'owners',coalesce(t.owners,0),'skippers',coalesce(t.skippers,0)) order by m.month_start)
    from months m left join requests q using(month_start) left join receipts r using(month_start) left join transfers t using(month_start)),
    'snapshot',(select to_jsonb(s) from snapshot s))
  into report;
  return report;
end;
$$;
revoke all on function private.sn_admin_rental_report_v1() from public,anon,authenticated;
grant execute on function private.sn_admin_rental_report_v1() to authenticated;
create or replace function public.sn_admin_rental_report_v1()
returns jsonb language sql stable security invoker set search_path=''
as $$ select private.sn_admin_rental_report_v1(); $$;
revoke all on function public.sn_admin_rental_report_v1() from public,anon,authenticated;
grant execute on function public.sn_admin_rental_report_v1() to authenticated;
