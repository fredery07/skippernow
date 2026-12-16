CREATE OR REPLACE FUNCTION private.agency_update_member(p_member uuid, p_role agency_member_role DEFAULT NULL::agency_member_role, p_status agency_member_status DEFAULT NULL::agency_member_status)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare u uuid:=auth.uid(); m public.agency_members%rowtype; a public.agency_accounts%rowtype;
begin
  select * into m from public.agency_members where id=p_member for update;
  if not found then raise exception 'Member not found'; end if;
  select * into a from public.agency_accounts where id=m.agency_id;
  if coalesce(private.agency_role_for_owner(a.owner_id,u),'') not in ('owner','admin') then raise exception 'Agency admin required'; end if;
  update public.agency_members set role=coalesce(p_role,role),status=coalesce(p_status,status),updated_at=now() where id=p_member returning * into m;
  perform private.log_agency(a.id,'member_updated','member',m.id::text,jsonb_build_object('role',m.role::text,'status',m.status::text));
  return jsonb_build_object('id',m.id,'role',m.role,'status',m.status);
end $function$;

CREATE OR REPLACE FUNCTION private.agency_revoke_invite(p_invite uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare inv public.agency_invites%rowtype; a public.agency_accounts%rowtype;
begin
 select * into inv from public.agency_invites where id=p_invite for update; if not found then raise exception 'Invite not found'; end if;
 select * into a from public.agency_accounts where id=inv.agency_id;
 if coalesce(private.agency_role_for_owner(a.owner_id,auth.uid()),'') not in ('owner','admin') then raise exception 'Agency admin required'; end if;
 update public.agency_invites set status='revoked' where id=inv.id and status='pending'; perform private.log_agency(a.id,'invite_revoked','invite',inv.id::text,'{}'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION private.agency_dashboard_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare u uuid:=auth.uid(); o uuid; r text; aid uuid; result jsonb;
begin
  select owner_id,id into o,aid from public.agency_accounts where owner_id=u limit 1;
  if found then r:='owner';
  else
    select a.owner_id,a.id,m.role::text into o,aid,r
    from public.agency_members m join public.agency_accounts a on a.id=m.agency_id
    where m.user_id=u and m.status='active' order by m.joined_at limit 1;
  end if;
  if o is null then return '{}'::jsonb; end if;

  result:=jsonb_build_object(
    'context',jsonb_build_object('agency_id',aid,'owner_id',o,'role',r,'name',(select name from public.agency_accounts where id=aid)),
    'boats',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'brand',b.brand,'model',b.model,'home_port',b.home_port,'photo_url',b.photo_url,'price_half_day',case when r in ('owner','admin','finance') then b.price_half_day else null end,'price_per_day',case when r in ('owner','admin','finance') then b.price_per_day else null end,'capacity',b.capacity,'verified',b.verified,'featured',b.featured,'listing_type',b.listing_type) order by b.created_at) from public.boats b where b.client_id=o),'[]'::jsonb),
    'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'boat_id',x.boat_id,'starts_at',x.starts_at,'ends_at',x.ends_at,'block_type',x.block_type,'title',x.title,'notes',x.notes) order by x.starts_at) from public.boat_availability_blocks x where x.owner_id=o),'[]'::jsonb),
    'rentals',coalesce((select jsonb_agg(
      case
        when r in ('owner','admin') then (to_jsonb(q)-'stripe_payment_intent_id'-'stripe_transfer_id') || jsonb_build_object('owner_payout_state',pay.state,'owner_payout_cents',pay.amount_cents,'owner_payout_finished_at',pay.finished_at)
        when r='finance' then jsonb_build_object('id',q.id,'boat_id',q.boat_id,'starts_at',q.starts_at,'ends_at',q.ends_at,'status',q.status,'payment_status',q.payment_status,'amount_cents',q.amount_cents,'owner_net_cents',q.owner_net_cents,'owner_platform_fee_cents',q.owner_platform_fee_cents,'created_at',q.created_at,'paid_at',q.paid_at,'currency',q.currency,'owner_payout_state',pay.state,'owner_payout_cents',pay.amount_cents,'owner_payout_finished_at',pay.finished_at)
        when r='reservations' then jsonb_build_object('id',q.id,'boat_id',q.boat_id,'renter_id',q.renter_id,'starts_at',q.starts_at,'ends_at',q.ends_at,'duration_type',q.duration_type,'guest_count',q.guest_count,'wants_skipper',q.wants_skipper,'status',q.status,'payment_status',q.payment_status,'amount_cents',q.amount_cents,'created_at',q.created_at)
        else jsonb_build_object('id',q.id,'boat_id',q.boat_id,'starts_at',q.starts_at,'ends_at',q.ends_at,'duration_type',q.duration_type,'guest_count',q.guest_count,'wants_skipper',q.wants_skipper,'status',q.status,'payment_status',q.payment_status,'created_at',q.created_at)
      end order by q.starts_at) from public.boat_rental_requests q left join public.boat_rental_payouts pay on pay.request_id=q.id where q.owner_id=o),'[]'::jsonb)
  );

  if r in ('owner','admin') then
    result:=result||jsonb_build_object(
      'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'user_id',m.user_id,'role',m.role,'status',m.status,'joined_at',m.joined_at,'full_name',p.full_name,'avatar_url',coalesce(p.profile_photo_url,p.avatar_url)) order by m.joined_at) from public.agency_members m left join public.profiles p on p.id=m.user_id where m.agency_id=aid),'[]'::jsonb),
      'invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'token',i.token,'email',i.email,'role',i.role,'status',i.status,'expires_at',i.expires_at,'created_at',i.created_at) order by i.created_at desc) from public.agency_invites i where i.agency_id=aid),'[]'::jsonb),
      'logs',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'actor_id',l.actor_id,'actor_name',p.full_name,'action',l.action,'entity_type',l.entity_type,'entity_id',l.entity_id,'metadata',l.metadata,'created_at',l.created_at) order by l.created_at desc) from (select * from public.agency_audit_logs where agency_id=aid order by created_at desc limit 100) l left join public.profiles p on p.id=l.actor_id),'[]'::jsonb)
    );
  end if;
  return result;
end $function$;
create or replace function public.set_boat_block_owner() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  select b.client_id into new.owner_id from public.boats b where b.id=new.boat_id;
  if new.owner_id is null then raise exception 'Boat owner required'; end if;
  new.updated_at:=now();
  return new;
end $$;
create or replace function private.agency_rename_v1(p_name text) returns text language plpgsql security definer set search_path='' as $$
declare ctx jsonb; label text:=trim(p_name); aid uuid;
begin
  ctx:=private.agency_context();
  if auth.uid() is null or coalesce(ctx->>'role','') not in ('owner','admin') then raise exception 'Agency admin required' using errcode='42501'; end if;
  if label is null or char_length(label)<2 or char_length(label)>100 then raise exception 'Invalid agency name'; end if;
  aid:=(ctx->>'agency_id')::uuid;
  update public.agency_accounts set name=label,updated_at=now() where id=aid;
  perform private.log_agency(aid,'agency_renamed','agency',aid::text,jsonb_build_object('name',label));
  return label;
end $$;
revoke all on function private.agency_rename_v1(text) from public,anon,authenticated;
grant execute on function private.agency_rename_v1(text) to authenticated;
create or replace function public.agency_rename_v1(p_name text) returns text language sql security invoker set search_path='' as $$ select private.agency_rename_v1(p_name); $$;
revoke all on function public.agency_rename_v1(text) from public,anon,authenticated;
grant execute on function public.agency_rename_v1(text) to authenticated;