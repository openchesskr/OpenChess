-- ============================================================================
-- OpenChess Supabase 설정 — 통합본 (20차)
-- ============================================================================
-- 이전에 여러 차수(16차/17차/18차/20차)에 걸쳐 나뉘어 있던 SQL을 이 한 파일로 합쳤습니다.
-- 새 Supabase 프로젝트에 처음부터 적용하거나, 기존 테이블·함수를 모두 지우고 다시 만들 때
-- 이 파일 하나만 SQL Editor에 붙여넣고 RUN 하면 됩니다(위에서 아래로 순서대로 실행됨).
--
-- 전제: src/App.jsx는 회원가입·로그인에 Supabase Auth(GoTrue)를 직접 사용합니다
-- (이메일/비밀번호는 /auth/v1/signup·/auth/v1/token, Google은 /auth/v1/authorize).
-- 비밀번호는 Supabase가 서버에서 안전하게 처리하므로 이 파일에는 별도의 계정/비밀번호 테이블이
-- 없습니다(과거 SHA-256 자체 해시 방식은 폐기).
--
-- 적용 후 Supabase 대시보드에서 한 가지 설정을 확인하세요:
--   Authentication → Providers → Email → "Confirm email"
--   켜두면(권장) 가입 후 메일 인증이 끝나야 로그인되고, 꺼두면 가입 즉시 로그인됩니다.
--   두 경우 모두 src/App.jsx 코드가 이미 처리합니다(authSignup의 confirm_required 분기).
--
-- (선택) 기존 프로젝트를 완전히 초기화하고 싶다면 아래 주석을 해제해 먼저 실행하세요.
-- 되돌릴 수 없으니 실행 전 필요한 데이터는 반드시 백업하세요.
-- drop trigger if exists on_auth_user_created on auth.users;
-- drop table if exists public.chat_messages, public.notifications, public.friend_edges,
--   public.puzzle_solve_events, public.puzzle_solvers, public.puzzle_likes, public.puzzle_reposts, public.puzzles,
--   public.app_content, public.user_progress, public.profiles, public.accounts cascade;
-- drop function if exists public.handle_new_user(), public.is_content_editor(uuid),
--   public.username_available(text), public.email_for_username(text), public.account_providers(text),
--   public.claim_username(text), public.friend_request(text), public.friend_accept(uuid),
--   public.friend_remove(uuid), public.puzzle_solve(bigint), public.puzzle_rank(text, int),
--   public.puzzle_like_toggle(bigint, uuid), public.friend_suggestions(int), public.leaderboard_top(int),
--   public.puzzle_share_inc(bigint), public.puzzle_repost_toggle(bigint, uuid), public.puzzle_share_reward(bigint, bigint),
--   public.app_signup(text, text), public.app_login(text, text), public.app_save(text, text, jsonb) cascade;

-- ============================================================================
-- 1) profiles — 계정의 공개 프로필(닉네임/사진/칭호/chess.com 연동 등은 pub jsonb에 저장)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9]{3,20}$'),
  pub jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_profiles_username on public.profiles (username);
alter table public.profiles enable row level security;
drop policy if exists "profiles select all" on public.profiles;
drop policy if exists "profiles insert self" on public.profiles;
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles select all"  on public.profiles for select using (true);
create policy "profiles insert self" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles update self" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
-- (v0.7.7 BUG-136) 탈퇴 유예 표시 컬럼을 여기서 먼저 만든다 — 아래 연락 경로 함수(chat_blocked_between 등)와 정책이 이 컬럼을 쓴다(자세한 설명은 "계정 탈퇴" 절).
alter table public.profiles add column if not exists deletion_scheduled_at timestamptz;
-- (v0.7.7 BUG-136) 내 계정이 탈퇴 유예 중인지 — 정책(with check)에서 쓰려고 인자 없이 auth.uid()만 본다(남의 유예 여부는 알려 주지 않는다).
--  유예 중에는 연락·대국·게시 같은 새 행동을 서버가 막는다(예전엔 앱 팝업으로만 막아 API를 직접 부르면 그대로 됐다).
-- (v0.9.5 BUG-370) 운영자 조치 기록 — 게시물 삭제, 프로필 항목 비우기, 이용 정지. 아래 moderate()만 쓰고, 브라우저는 표를 직접 읽거나 쓰지 못한다.
--  · 정지: action 'suspend', lifted_at이 비었고 until이 없거나(무기한) 아직 지나지 않았으면 정지 중이다.
--  · 삭제한 유산과 비운 프로필 값은 이 기록을 보고 _profiles_pub_guard가 계속 걸러 낸다. 이용자의 기기에 남은 값이 다시 올라와 되살아나지 않게.
--  탈퇴하면 함께 지워진다. 정책과 함수가 앞에서부터 쓰므로 맨 앞에 둔다.
create table if not exists public.moderation_actions (
  id bigint generated always as identity primary key,
  target_uid uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('remove_note', 'remove_legacy', 'remove_puzzle', 'clear_nickname', 'clear_bio', 'clear_photo', 'suspend')),
  ref text,                 -- 지운 게시물의 번호나 아이디
  value_md5 text,           -- 비운 프로필 값의 해시(값 자체는 남기지 않는다)
  until timestamptz,        -- 정지가 풀리는 시각. 비어 있으면 무기한
  lifted_at timestamptz,    -- 정지를 먼저 푼 시각
  report_id bigint,
  created_at timestamptz not null default now()
);
create index if not exists idx_moderation_actions_target on public.moderation_actions (target_uid, action);
alter table public.moderation_actions enable row level security;
revoke all on public.moderation_actions from public, anon, authenticated;
-- (v0.9.5 BUG-374) 운영자가 지운 퍼즐 번호. 누구의 것이었는지는 적지 않으므로 작성자가 탈퇴해도 남아, 탈퇴로 삭제 기록을 지우고 같은 퍼즐을 되살리지 못한다.
create table if not exists public.removed_puzzles (
  no bigint primary key,
  removed_at timestamptz not null default now()
);
alter table public.removed_puzzles enable row level security;
revoke all on public.removed_puzzles from public, anon, authenticated;
-- (v0.9.5) 서포터 구독 기한. 결제 확인(서버)만 쓴다. 브라우저는 표를 읽거나 쓰지 못하고, 본인 기한만 my_supporter()로 묻는다.
create table if not exists public.supporters (
  uid uuid primary key references auth.users(id) on delete cascade,
  until timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.supporters enable row level security;
revoke all on public.supporters from public, anon, authenticated;
create or replace function public.my_supporter()
returns timestamptz language sql stable security definer set search_path = public as $$
  select s.until from public.supporters s where s.uid = auth.uid() and s.until > now();
$$;
-- (v0.9.6) 서포터 정기결제(토스페이먼츠 자동결제). 모두 서버(api/_lib/billing.js, service_role)만 쓴다.
--  · supporter_subs: 카드 등록(빌링키)과 다음 결제 시각. 시험 키와 실제 키의 기록이 섞이지 않게 live로 나눈다. 빌링키는 그 카드로 결제할 수 있는 값이라 브라우저에 보내지 않는다.
--  · supporter_payments: 결제 기록. 전자상거래법에 따라 5년 보관하므로 탈퇴하면 uid만 비운다. 한 사람에게 처리 중(pending)인 결제는 하나뿐이다(중복 결제 방지).
--  · 순서: billing_begin이 pending 기록을 먼저 만들고 → 서버가 토스에 승인을 요청하고 → billing_settle이 결과를 적는다. 응답을 못 받으면 pending으로 남아, 나중에 주문번호로 조회해 맞춘다.
create table if not exists public.supporter_subs (
  uid uuid not null references auth.users(id) on delete cascade,
  live boolean not null,
  customer_key uuid not null unique default gen_random_uuid(),
  billing_key text,
  card text,
  status text not null default 'none' check (status in ('none', 'active', 'canceled', 'past_due')),
  price int,
  next_charge_at timestamptz,
  fails int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (uid, live)
);
create table if not exists public.supporter_payments (
  order_id text primary key,
  uid uuid references auth.users(id) on delete set null,
  live boolean not null,
  kind text not null check (kind in ('start', 'renew')),
  amount int not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed', 'refunded')),
  payment_key text,
  receipt_url text,
  fail_code text,
  period_start timestamptz not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create unique index if not exists supporter_payments_one_pending on public.supporter_payments (uid) where status = 'pending';
create index if not exists supporter_payments_uid on public.supporter_payments (uid, created_at desc);
alter table public.supporter_subs enable row level security;
alter table public.supporter_payments enable row level security;
revoke all on public.supporter_subs from public, anon, authenticated;
revoke all on public.supporter_payments from public, anon, authenticated;
-- 결제할 수 없는 계정: 탈퇴 유예 중이거나 이용 정지 중
create or replace function public._billing_blocked(p_uid uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public._account_suspended(p_uid) or not exists (select 1 from public.profiles p where p.id = p_uid and p.deletion_scheduled_at is null);
end; $$;
create or replace function public.billing_customer(p_uid uuid, p_live boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if public._billing_blocked(p_uid) then raise exception 'account restricted'; end if;
  insert into public.supporter_subs(uid, live) values (p_uid, p_live) on conflict do nothing;
  select customer_key into v from public.supporter_subs where uid = p_uid and live = p_live;
  return v;
end; $$;
-- 카드 등록. 이전 빌링키를 돌려준다(서버가 토스에서도 지운다).
create or replace function public.billing_key_set(p_uid uuid, p_live boolean, p_customer uuid, p_key text, p_card text)
returns text language plpgsql security definer set search_path = public as $$
declare s public.supporter_subs;
begin
  select * into s from public.supporter_subs where uid = p_uid and live = p_live and customer_key = p_customer for update;
  if s.uid is null or coalesce(p_key, '') = '' then raise exception 'customer mismatch'; end if;
  update public.supporter_subs set billing_key = p_key, card = left(p_card, 60), updated_at = now() where uid = p_uid and live = p_live;
  return nullif(s.billing_key, p_key);
end; $$;
-- 결제 시작. {state: 'charge'|'pending'|'active'|'none', order_id, amount, billing_key, customer_key}
--  start: 이미 구독 중이면 결제하지 않는다(카드만 바뀜). 해지했지만 기간이 남았으면 결제 없이 되살린다.
create or replace function public.billing_begin(p_uid uuid, p_live boolean, p_kind text, p_price int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.supporter_subs; pay public.supporter_payments; v_until timestamptz; v_from timestamptz;
begin
  if p_kind not in ('start', 'renew') then raise exception 'bad kind'; end if;
  select * into s from public.supporter_subs where uid = p_uid and live = p_live for update;
  if s.uid is null or s.billing_key is null then return jsonb_build_object('state', 'none'); end if;
  if public._billing_blocked(p_uid) then raise exception 'account restricted'; end if;
  select * into pay from public.supporter_payments where uid = p_uid and status = 'pending';
  if pay.order_id is not null then return jsonb_build_object('state', 'pending', 'order_id', pay.order_id); end if;
  select until into v_until from public.supporters where uid = p_uid and until > now();
  if p_kind = 'start' then
    if s.status = 'active' and v_until is not null then return jsonb_build_object('state', 'active'); end if;
    if s.status = 'canceled' and v_until is not null then
      update public.supporter_subs set status = 'active', fails = 0, next_charge_at = greatest(now(), v_until - interval '1 day'), updated_at = now() where uid = p_uid and live = p_live;
      return jsonb_build_object('state', 'active');
    end if;
    -- 이전 해지는 여기서 끝난다. 이 뒤의 'canceled'는 결제되는 사이에 해지했다는 뜻이라 billing_settle이 지킨다.
    update public.supporter_subs set price = p_price, status = case when status = 'canceled' then 'none' else status end, updated_at = now() where uid = p_uid and live = p_live returning * into s;
  elsif s.status not in ('active', 'past_due') or s.next_charge_at is null or s.next_charge_at > now() then
    return jsonb_build_object('state', 'none');
  end if;
  v_from := coalesce(v_until, now());
  insert into public.supporter_payments(order_id, uid, live, kind, amount, period_start, period_end)
    values ('ocs_' || replace(gen_random_uuid()::text, '-', ''), p_uid, p_live, p_kind, coalesce(s.price, p_price), v_from, v_from + interval '1 month') returning * into pay;
  return jsonb_build_object('state', 'charge', 'order_id', pay.order_id, 'amount', pay.amount, 'billing_key', s.billing_key, 'customer_key', s.customer_key);
end; $$;
-- 결제 결과 기록. 같은 주문을 두 번 적어도 기간은 한 번만 늘어난다. 금액이 다르면 거부한다.
create or replace function public.billing_settle(p_order text, p_ok boolean, p_amount int default null, p_payment_key text default null, p_receipt text default null, p_fail text default null)
returns text language plpgsql security definer set search_path = public as $$
declare pay public.supporter_payments; v_uid uuid; v_live boolean;
begin
  select uid, live into v_uid, v_live from public.supporter_payments where order_id = p_order;
  perform 1 from public.supporter_subs where uid = v_uid and live = v_live for update;   -- billing_begin과 같은 순서로 잠근다
  select * into pay from public.supporter_payments where order_id = p_order for update;
  if pay.order_id is null then raise exception 'order not found'; end if;
  if pay.status <> 'pending' then return pay.status; end if;
  if p_ok then
    if p_amount is distinct from pay.amount or coalesce(p_payment_key, '') = '' then raise exception 'amount mismatch'; end if;
    update public.supporter_payments set status = 'done', payment_key = p_payment_key, receipt_url = left(p_receipt, 500), settled_at = now() where order_id = p_order;
    if pay.uid is not null then
      insert into public.supporters(uid, until) values (pay.uid, pay.period_end)
        on conflict (uid) do update set until = greatest(public.supporters.until, excluded.until), updated_at = now();
      -- 결제되는 사이에 해지하거나 탈퇴를 요청했으면 첫 결제든 정기결제든 해지 상태를 지킨다(낸 기간만 준다).
      update public.supporter_subs set status = case when status = 'canceled' then status else 'active' end,
             next_charge_at = case when status = 'canceled' then null else pay.period_end - interval '1 day' end, fails = 0, updated_at = now()
       where uid = pay.uid and live = pay.live;
    end if;
    return 'done';
  end if;
  update public.supporter_payments set status = 'failed', fail_code = left(p_fail, 80), settled_at = now() where order_id = p_order;
  -- 다음 달 결제 실패: 하루 간격으로 모두 세 번 시도하고 해지한다.
  if pay.kind = 'renew' then
    update public.supporter_subs set fails = fails + 1, status = case when fails >= 2 then 'canceled' else 'past_due' end,
           next_charge_at = case when fails >= 2 then null else now() + interval '23 hours' end, updated_at = now()
     where uid = pay.uid and live = pay.live and status in ('active', 'past_due');
  end if;
  return 'failed';
end; $$;
-- 첫 결제 결과를 기다리는 중('none')에도 해지를 적는다. 적지 않으면 늦게 확인된 결제가 구독을 살린다.
create or replace function public.billing_cancel(p_uid uuid, p_live boolean)
returns void language sql security definer set search_path = public as $$
  update public.supporter_subs set status = 'canceled', next_charge_at = null, updated_at = now() where uid = p_uid and live = p_live and status <> 'canceled';
$$;
-- 첫 결제 뒤 7일 안에는 전액 환불할 수 있다. 계정마다 한 번(반복해서 쓰고 환불받는 것을 막음), 그 밖의 환불은 문의로 받는다.
create or replace function public._billing_refundable(p_uid uuid, p_live boolean)
returns text language sql stable security definer set search_path = public as $$
  select min(order_id) from public.supporter_payments where uid = p_uid and live = p_live and status in ('done', 'refunded')
  having count(*) = 1 and bool_and(status = 'done' and settled_at > now() - interval '7 days');
$$;
-- 환불 준비: 해지부터 하고(환불하는 사이 다음 결제가 나가지 않게) 취소할 결제를 돌려준다. 결제가 처리 중이면 거부한다.
create or replace function public.billing_refund_begin(p_uid uuid, p_live boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text;
begin
  perform 1 from public.supporter_subs where uid = p_uid and live = p_live for update;
  v := public._billing_refundable(p_uid, p_live);
  if v is null or exists (select 1 from public.supporter_payments where uid = p_uid and status = 'pending') then return null; end if;
  perform public.billing_cancel(p_uid, p_live);
  return (select jsonb_build_object('order_id', order_id, 'payment_key', payment_key, 'amount', amount) from public.supporter_payments where order_id = v);
end; $$;
-- 환불 완료: 그 결제로 받은 기간을 거둔다. 문의로 받은 환불은 토스 상점관리자에서 취소한 뒤 SQL Editor에서 select public.billing_refunded('주문번호'); 를 실행한다.
create or replace function public.billing_refunded(p_order text)
returns boolean language plpgsql security definer set search_path = public as $$
declare pay public.supporter_payments;
begin
  update public.supporter_payments set status = 'refunded', settled_at = now() where order_id = p_order and status = 'done' returning * into pay;
  if pay.order_id is null then return false; end if;
  perform public.billing_cancel(pay.uid, pay.live);
  update public.supporters set until = greatest(now(), until - (pay.period_end - pay.period_start)), updated_at = now() where uid = pay.uid;
  return true;
end; $$;
-- 구독 화면에 보일 상태. 빌링키와 결제 키는 넣지 않는다.
create or replace function public.billing_state(p_uid uuid, p_live boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.supporter_subs;
begin
  select * into s from public.supporter_subs where uid = p_uid and live = p_live;
  return jsonb_build_object('status', coalesce(s.status, 'none'), 'card', s.card, 'has_card', s.billing_key is not null, 'price', s.price, 'next_charge_at', s.next_charge_at,
    'until', (select until from public.supporters where uid = p_uid and until > now()),
    'pending', (select order_id from public.supporter_payments where uid = p_uid and live = p_live and status = 'pending'),
    'refundable', public._billing_refundable(p_uid, p_live) is not null,
    'payments', coalesce((select jsonb_agg(x order by x.at desc) from (
      select order_id, amount, status, coalesce(settled_at, created_at) as at, receipt_url from public.supporter_payments where uid = p_uid and live = p_live and status <> 'pending' order by created_at desc limit 24) x), '[]'::jsonb));
end; $$;
-- 매일 도는 정기결제 작업이 처리할 것: 결제할 사람, 결과를 모르는 결제, 더 쓰지 않는 카드
create or replace function public.billing_work(p_live boolean, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'due', coalesce((select jsonb_agg(uid) from (select uid from public.supporter_subs where live = p_live and status in ('active', 'past_due') and billing_key is not null and next_charge_at <= now() and not public._billing_blocked(uid) order by next_charge_at limit p_limit) a), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(order_id) from (select order_id from public.supporter_payments where live = p_live and status = 'pending' and created_at < now() - interval '2 minutes' order by created_at limit p_limit) b), '[]'::jsonb),
    'stale', coalesce((select jsonb_agg(jsonb_build_object('uid', uid, 'billing_key', billing_key)) from (select s.uid, s.billing_key from public.supporter_subs s where s.live = p_live and s.billing_key is not null and s.status in ('none', 'canceled') and s.updated_at < now() - interval '1 day'
      and (not exists (select 1 from public.supporters u where u.uid = s.uid and u.until > now()) or exists (select 1 from public.profiles p where p.id = s.uid and p.deletion_scheduled_at is not null))
      and not exists (select 1 from public.supporter_payments y where y.uid = s.uid and y.status = 'pending') limit p_limit) c), '[]'::jsonb));
end; $$;
create or replace function public.billing_key_clear(p_uid uuid, p_live boolean, p_key text)
returns void language sql security definer set search_path = public as $$
  update public.supporter_subs set billing_key = null, card = null, updated_at = now() where uid = p_uid and live = p_live and billing_key = p_key and status in ('none', 'canceled');
$$;
create or replace function public.purge_old_payments()
returns void language sql security definer set search_path = public as $$
  delete from public.supporter_payments where created_at < now() - interval '5 years';
$$;
create or replace function public._account_suspended(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderation_actions m where m.target_uid = p_uid and m.action = 'suspend' and m.lifted_at is null and (m.until is null or m.until > now()));
$$;
-- (v0.9.5 BUG-370) 이용 정지 중이어도 true다. 유예와 정지가 막는 행동(연락, 대국, 게시)이 같아, 모든 경로가 이미 거치는 이 함수 하나에 합쳤다.
create or replace function public.my_deletion_pending()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select pr.deletion_scheduled_at is not null from public.profiles pr where pr.id = auth.uid()), false) or public._account_suspended(auth.uid());
$$;
-- 비로그인(anon)은 늘 false — 정책이 이 함수를 부르므로 anon에게도 실행 권한을 준다(남의 정보는 다루지 않는다).
grant execute on function public.my_deletion_pending() to anon, authenticated;

-- 이메일/비밀번호로 가입할 때(user_metadata.username 포함) auth.users insert와 같은 트랜잭션에서
-- profiles 행을 원자적으로 생성 — username이 이미 있으면(UNIQUE 위반) 가입 전체가 롤백됨(레이스 방지).
-- Google OAuth 가입은 이 시점에 username이 없으므로 건너뛰고, 이후 claim_username()으로 확정한다.
-- 이미 다른 시그니처/반환형으로 만들어져 있을 수 있으므로(예: 이전에 대시보드에서 직접 만든 경우),
-- create or replace 가 "cannot change return type" 오류를 내지 않도록 먼저 지우고 새로 만든다.
-- (v0.9.2) 약관·개인정보처리방침 동의 기록 — 버전(시행일)마다 한 줄, 처음 동의한 시각을 남긴다. 본인도 고치거나 지울 수 없고 함수로만 다룬다.
--  이메일 가입은 가입 정보의 terms_version을 아래 트리거가 같은 트랜잭션에서 옮겨 적고, 소셜 가입과 재동의는 record_consent가 적는다. 탈퇴하면 함께 지워진다.
create table if not exists public.user_consents (
  uid uuid not null references auth.users(id) on delete cascade,
  version text not null check (version ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'),
  agreed_at timestamptz not null default now(),
  primary key (uid, version)
);
alter table public.user_consents enable row level security;
revoke all on public.user_consents from public, anon, authenticated;
create or replace function public.record_consent(p_version text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  -- 아직 오지 않은 버전을 미리 적어 두면 다음 재동의를 건너뛸 수 있으므로 막는다(시간대 차이로 하루는 허용).
  if p_version is null or p_version !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or p_version > to_char(now() + interval '1 day', 'YYYY-MM-DD') then raise exception 'bad version'; end if;
  insert into public.user_consents(uid, version) values (auth.uid(), p_version) on conflict do nothing;
end; $$;
revoke all on function public.record_consent(text) from public, anon;
grant execute on function public.record_consent(text) to authenticated;
-- 내가 마지막으로 동의한 버전(없으면 null)
create or replace function public.my_consent()
returns text language sql stable security definer set search_path = public as $$
  select max(version) from public.user_consents where uid = auth.uid();
$$;
revoke all on function public.my_consent() from public, anon;
grant execute on function public.my_consent() to authenticated;

drop function if exists public.handle_new_user() cascade;
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_uname text := lower(coalesce(new.raw_user_meta_data->>'username', '')); v_terms text := new.raw_user_meta_data->>'terms_version';
begin
  if v_uname <> '' then
    insert into public.profiles(id, username, pub) values (new.id, v_uname, '{}'::jsonb);
  end if;
  -- 형식이 틀린 값은 가입을 막지 않고 버린다(기록이 없으면 로그인할 때 동의 창이 뜬다)
  if v_terms ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' and v_terms <= to_char(now() + interval '1 day', 'YYYY-MM-DD') then
    insert into public.user_consents(uid, version) values (new.id, v_terms) on conflict do nothing;
  end if;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 가입 폼에서 아이디 중복을 실시간으로 확인(로그인 전이라 anon 필요)
drop function if exists public.username_available(text) cascade;
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where username = lower(p_username));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- 아이디로 로그인 시 GoTrue token 엔드포인트에 넘길 이메일을 찾기 위한 조회(로그인 전이라 anon 필요)
drop function if exists public.email_for_username(text) cascade;
create or replace function public.email_for_username(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select u.email into v_email from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(p_username);
  return v_email;
end; $$;
-- (v0.7.0 보안 BUG-107, P1) 예전에는 anon에게 열려 있어 아이디만 알면(리더보드·프로필에 공개) 누구나 이메일 주소를 받아 갈 수 있었다.
-- 이제 서버 전용: 아이디 로그인·비밀번호 재설정은 /api/auth-login·/api/auth-recover가 service_role로 이 함수를 불러 서버 안에서만 쓰고,
-- 브라우저에는 이메일이 내려가지 않는다.
revoke all on function public.email_for_username(text) from public, anon, authenticated;
grant execute on function public.email_for_username(text) to service_role;

-- 이메일이 어떤 방식(email/google)으로 가입돼 있는지 — 같은 메일로 다른 방식 재가입 시 안내용
drop function if exists public.account_providers(text) cascade;
create or replace function public.account_providers(p_email text)
returns text[] language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_providers text[];
begin
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then return array[]::text[]; end if;
  select array_agg(distinct provider) into v_providers from auth.identities where user_id = v_uid;
  return coalesce(v_providers, array[]::text[]);
end; $$;
grant execute on function public.account_providers(text) to anon, authenticated;

-- Google 최초 로그인 후 아이디를 확정해 profiles 행을 만든다(로그인된 상태 = authenticated).
drop function if exists public.claim_username(text) cascade;
create or replace function public.claim_username(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_uname text := lower(p_username);
begin
  if v_uid is null then return 'invalid'; end if;
  if v_uname !~ '^[a-z0-9]{3,20}$' then return 'invalid'; end if;
  if exists (select 1 from public.profiles where id = v_uid) then return 'already'; end if;
  insert into public.profiles(id, username, pub) values (v_uid, v_uname, '{}'::jsonb);
  return 'ok';
exception when unique_violation then
  return 'taken';
end; $$;
grant execute on function public.claim_username(text) to authenticated;

-- ============================================================================
-- 2) user_progress — 퍼즐 진도/코인/칭호 등 계정별 진행 상황(비공개, 본인만 접근)
-- ============================================================================
create table if not exists public.user_progress (
  id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_progress enable row level security;
drop policy if exists "progress select own" on public.user_progress;
drop policy if exists "progress upsert own" on public.user_progress;
drop policy if exists "progress update own" on public.user_progress;
create policy "progress select own" on public.user_progress for select using (auth.uid() = id);
create policy "progress upsert own" on public.user_progress for insert with check (auth.uid() = id);
create policy "progress update own" on public.user_progress for update using (auth.uid() = id) with check (auth.uid() = id);
grant select, insert, update on public.user_progress to authenticated;

-- ============================================================================
-- 3) app_content — 개발자/공동개발자가 만든 공유 콘텐츠(오프닝 트리·해설·키워드 등, 모든 방문자 공유)
-- ============================================================================
create table if not exists public.app_content (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_content enable row level security;

-- 개발자 계정(DEV_ACCOUNT, src/App.jsx와 동일한 값으로 유지) 또는 현재 콘텐츠의
-- value.codev 배열에 포함된 공동개발자만 쓰기를 허용 — 편집 UI가 아니라 서버(RLS)가 강제한다.
-- anon 키만으로는(REST를 직접 호출해도) 읽기만 가능하고 쓰기는 불가능하다.
drop function if exists public.is_content_editor(uuid) cascade;
create or replace function public.is_content_editor(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles pr
    where pr.id = p_uid
    and (
      pr.username = 'openchesskr'
      or pr.username in (
        select jsonb_array_elements_text(
          coalesce((select value from public.app_content where key = 'global') -> 'codev', '[]'::jsonb)
        )
      )
    )
  );
$$;
-- (v0.7.0 BUG-118) 임의의 uid가 편집자인지 묻는 이 함수는 브라우저에 열지 않는다(누가 관리자인지 알아낼 수 있었다). 서버 안(SECURITY DEFINER 함수·service_role)에서만 쓴다.
revoke all on function public.is_content_editor(uuid) from public, anon, authenticated;
grant execute on function public.is_content_editor(uuid) to service_role;
-- RLS 정책은 호출한 사용자 권한으로 함수를 실행하므로(비로그인 방문자의 퍼즐 읽기 정책도 포함), 정책에는 '호출자 본인이 편집자인가'만 답하는 이 함수를 쓴다.
drop function if exists public.am_content_editor() cascade;
create or replace function public.am_content_editor()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.is_content_editor(auth.uid());
$$;
revoke all on function public.am_content_editor() from public;
grant execute on function public.am_content_editor() to anon, authenticated, service_role;

drop policy if exists "content read"   on public.app_content;
drop policy if exists "content insert" on public.app_content;
drop policy if exists "content update" on public.app_content;
create policy "content read"                    on public.app_content for select using (true);
create policy "content insert (dev/codev only)" on public.app_content for insert with check (public.am_content_editor());
create policy "content update (dev/codev only)" on public.app_content for update using (true) with check (public.am_content_editor());
grant select on public.app_content to anon, authenticated;
grant insert, update on public.app_content to authenticated;

-- ============================================================================
-- 4) friend_edges — 친구 요청/수락 상태(from_uid → to_uid, status: pending|accepted)
-- ============================================================================
create table if not exists public.friend_edges (
  from_uid uuid not null references auth.users(id) on delete cascade,
  to_uid   uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (from_uid, to_uid)
);
alter table public.friend_edges enable row level security;
drop policy if exists "friend edges select own" on public.friend_edges;
create policy "friend edges select own" on public.friend_edges for select using (auth.uid() = from_uid or auth.uid() = to_uid);
grant select on public.friend_edges to authenticated;
-- insert/update/delete는 아래 RPC로만 가능(SECURITY DEFINER) — 테이블 직접 쓰기 권한은 부여하지 않는다.

-- (v0.5.7 기능, 스토어 심사 대비 → v0.6.0 친구 요청·도전장·추천까지 확대) 사용자 차단 — 둘 중 한쪽이라도 차단했으면 서로 메시지·친구 요청·도전장을 보낼 수 없고 친구 추천에도 뜨지 않는다.
-- (v0.6.0) friend_request·pvp_invite_friend가 쓰므로 그 함수들보다 앞에 둔다(chat insert own 정책도 같은 함수를 쓴다).
-- 차단 목록은 차단한 본인만 볼 수 있어, 정책 안에서 "상대가 나를 차단했는지"는 SECURITY DEFINER 함수로 확인한다.
create table if not exists public.user_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.user_blocks enable row level security;
drop policy if exists "blocks own" on public.user_blocks;
create policy "blocks own" on public.user_blocks for all using (auth.uid() = blocker) with check (auth.uid() = blocker);
grant select, insert, delete on public.user_blocks to authenticated;
create or replace function public.chat_blocked_between(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_blocks where (blocker = p_a and blocked = p_b) or (blocker = p_b and blocked = p_a))
    -- (v0.7.7 BUG-136) 둘 중 한쪽이 탈퇴 유예 중이어도 연락 불가(친구 요청·도전장·채팅 모두 이 함수를 거친다). 차단과 같은 응답이라 유예 여부는 드러나지 않는다.
    or exists (select 1 from public.profiles pr where pr.id in (p_a, p_b) and pr.deletion_scheduled_at is not null)
    or public._account_suspended(p_a) or public._account_suspended(p_b);   -- (v0.9.5 BUG-370) 이용 정지도 같은 응답
$$;
revoke all on function public.chat_blocked_between(uuid, uuid) from public, anon;
grant execute on function public.chat_blocked_between(uuid, uuid) to authenticated;

-- 요청 상대가 이미 나에게 보낸 요청이 있으면 자동으로 서로 수락(맞요청) 처리한다.
drop function if exists public.friend_request(text) cascade;
create or replace function public.friend_request(p_to_username text)
returns text language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_to uuid; v_existing text;
begin
  if v_me is null then return 'unauth'; end if;
  select id into v_to from public.profiles where username = lower(p_to_username);
  if v_to is null then return 'notfound'; end if;
  if v_to = v_me then return 'self'; end if;
  -- (v0.6.0) 차단 관계(어느 쪽이든)면 요청 불가. 누가 차단했는지는 알려주지 않는다.
  if public.chat_blocked_between(v_me, v_to) then return 'blocked'; end if;

  select status into v_existing from public.friend_edges where from_uid = v_me and to_uid = v_to;
  if v_existing is not null then return 'exists'; end if;

  select status into v_existing from public.friend_edges where from_uid = v_to and to_uid = v_me;
  if v_existing = 'accepted' then return 'exists'; end if;
  if v_existing = 'pending' then
    update public.friend_edges set status = 'accepted' where from_uid = v_to and to_uid = v_me;
    return 'accepted';
  end if;

  insert into public.friend_edges(from_uid, to_uid, status) values (v_me, v_to, 'pending');
  return 'pending';
end; $$;
grant execute on function public.friend_request(text) to authenticated;

-- (v0.4.4 기능, 사용자 요청) MID(회원 번호)로 친구 추가 — friend_request와 완전히 같은 로직이지만
-- username 대신 mid로 상대를 찾는다. 초대 링크(openchess.kr/user/<MID>?invite=friend)를 열면
-- 클라이언트가 이 RPC를 자동으로 한 번 호출한다.
drop function if exists public.friend_request_by_mid(text) cascade;
create or replace function public.friend_request_by_mid(p_mid text)
returns text language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_to uuid; v_existing text;
begin
  if v_me is null then return 'unauth'; end if;
  select id into v_to from public.profiles where mid = upper(p_mid);
  if v_to is null then return 'notfound'; end if;
  if v_to = v_me then return 'self'; end if;
  -- (v0.6.0) 차단 관계(어느 쪽이든)면 요청 불가. 누가 차단했는지는 알려주지 않는다.
  if public.chat_blocked_between(v_me, v_to) then return 'blocked'; end if;

  select status into v_existing from public.friend_edges where from_uid = v_me and to_uid = v_to;
  if v_existing is not null then return 'exists'; end if;

  select status into v_existing from public.friend_edges where from_uid = v_to and to_uid = v_me;
  if v_existing = 'accepted' then return 'exists'; end if;
  if v_existing = 'pending' then
    update public.friend_edges set status = 'accepted' where from_uid = v_to and to_uid = v_me;
    return 'accepted';
  end if;

  insert into public.friend_edges(from_uid, to_uid, status) values (v_me, v_to, 'pending');
  return 'pending';
end; $$;
grant execute on function public.friend_request_by_mid(text) to authenticated;

drop function if exists public.friend_accept(uuid) cascade;
create or replace function public.friend_accept(p_other_uid uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if public.chat_blocked_between(auth.uid(), p_other_uid) then return false; end if;   -- (v0.7.7 BUG-136) 유예·차단 관계면 수락 불가
  update public.friend_edges set status = 'accepted'
  where from_uid = p_other_uid and to_uid = auth.uid() and status = 'pending';
  return found;
end; $$;
grant execute on function public.friend_accept(uuid) to authenticated;

drop function if exists public.friend_remove(uuid) cascade;
create or replace function public.friend_remove(p_other_uid uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.friend_edges
  where (from_uid = auth.uid() and to_uid = p_other_uid) or (from_uid = p_other_uid and to_uid = auth.uid());
  return found;
end; $$;
grant execute on function public.friend_remove(uuid) to authenticated;

-- ============================================================================
-- 5) chat_messages — 친구 간 채팅(텍스트/이모티콘)
-- ============================================================================
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  from_uid uuid not null references auth.users(id) on delete cascade,
  to_uid uuid not null references auth.users(id) on delete cascade,
  body text,
  emoji text,               -- 이모티콘 코드(예: "milku_3") — body 대신 또는 함께 쓸 수 있음
  puzzle_no bigint,          -- (v0.1.0) 퍼즐 공유 카드 — 설정돼 있으면 이 메시지는 릴스 공유처럼 퍼즐 미리보기+풀러가기 버튼으로 렌더링됨
  share_reward jsonb,        -- (v0.1.0) 공유 보상 시스템 메시지 — from_uid=푼 사람, to_uid=공유한 사람. 모양과 만드는 곳은 economy_line_solved 참고(공유 한 번에 하나)
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_messages_pair on public.chat_messages(from_uid, to_uid, created_at);
-- (v0.1.1 버그 수정) 위 puzzle_no/share_reward 컬럼은 create table if not exists 블록 안에 있어서,
-- 이미 chat_messages 테이블이 있는 기존 프로젝트에서는 실제로 추가되지 않았다(신규 프로젝트에서만 동작).
-- 기존 프로젝트에도 확실히 반영되도록 별도 alter로 추가한다.
alter table public.chat_messages add column if not exists puzzle_no bigint;
alter table public.chat_messages add column if not exists share_reward jsonb;
-- (v0.1.4 기능) 채팅 메시지 수정 기능 — 발신자가 본인 텍스트 메시지를 고쳤는지 표시.
alter table public.chat_messages add column if not exists edited boolean not null default false;
-- (v0.3.3 기능) 유산 공유 카드 — puzzle_no와 같은 패턴. 설정돼 있으면 이 메시지는 유산 미리보기
-- 카드로 렌더링된다. 값은 슬롯 키 그 자체(best/only/brilliant, 그랜드마스터 보너스 칸이면
-- best2/only2/brilliant2) — 유산은 퍼즐과 달리 번호별 전역 저장소가 없으므로 데이터를 복제해
-- 두지 않고, 받는 쪽 화면이 from_uid(=유산 주인)의 "지금" 공개 프로필(profiles.pub.legacies)에서
-- 그 슬롯을 그대로 읽어와 보여준다(legacyShareSend).
alter table public.chat_messages add column if not exists legacy_slot text;
-- (v0.7.4 기능) 남의 유산 게시물도 채팅으로 보낼 수 있다 — legacy_owner는 그 게시물 주인의 uid.
-- null이면 보낸 사람(from_uid)이 주인(지금까지의 방식)이다. 받는 쪽 화면은 (legacy_owner 또는 from_uid)의
-- 공개 프로필(profiles.pub.legacies)에서 legacy_slot(게시물 아이디)을 읽어 미리보기를 그린다.
alter table public.chat_messages add column if not exists legacy_owner uuid references auth.users(id) on delete cascade;
do $$ begin
  alter table public.chat_messages drop constraint if exists chat_messages_legacy_owner_shape;
  alter table public.chat_messages add constraint chat_messages_legacy_owner_shape check (legacy_owner is null or legacy_slot is not null);
end $$;
-- (v0.3.4 기능) 리뷰 공유 카드 — puzzle_no/legacy_slot과 같은 패턴. 설정돼 있으면 이 메시지는 리뷰
-- 미리보기 카드로 렌더링된다. 값은 리뷰 딥링크 식별자 그 자체(reviewGameIdentifier가 만든 문자열 —
-- chess.com 대국은 숫자 ID, FEN 분석은 FEN 원문, PGN 분석은 암호화된 PGN)라 리뷰와 달리 별도 서버
-- 캐시가 필요 없다(chess.com 대국만 reviewed_games를 통해 복원되고, FEN/PGN은 식별자 자체가 데이터를
-- 담고 있다 — resolveReviewIdentifier 참고).
alter table public.chat_messages add column if not exists review_id text;
-- (v0.4.3 기능) 실시간 대국 신청 카드 — puzzle_no/legacy_slot/review_id와 같은 패턴(이 시점엔 아직
-- pvp_invites 테이블이 만들어지기 전이라, 같은 이유로 외래키 없이 값만 담는 컬럼으로 둔다). 설정돼
-- 있으면 이 메시지는 그 id의 pvp_invites 행을 참조해 "실시간 대국을 신청했어요" 카드(수락/거절, 또는
-- 보낸 쪽이면 응답 대기·취소)로 렌더링된다. 초대장 자체의 최신 상태(pending/accepted/declined/
-- cancelled)는 이 컬럼이 아니라 pvp_invites 테이블에서 그때그때 조회한다(둘이 어긋나지 않게).
alter table public.chat_messages add column if not exists pvp_invite_id bigint;
-- (v0.5.7 기능, 채팅 강화) 답장(인용) — 어느 메시지에 대한 답인지. 원문이 지워지면 인용만 사라진다(null).
alter table public.chat_messages add column if not exists reply_to bigint references public.chat_messages(id) on delete set null;
-- (v0.5.7) "여기서 뭐 둘래?" 수 투표 카드 — {fen}. 투표는 chat_poll_votes에(아래 채팅 강화 절).
alter table public.chat_messages add column if not exists poll jsonb;
-- (v0.5.7) 같이 보기(공동 분석) 보드 초대 카드 — {fen, sans}. 보드 조작 자체는 DB 없이 Realtime broadcast로만 주고받는다.
alter table public.chat_messages add column if not exists cobo jsonb;
-- (v0.7.1 기능, 사용자 요청) 채팅 퀴즈 카드 — { fen, opts:[{san, cp|mate}], best }. 보낸 사람이 정한 포지션에서 최선의 수를 오지선다로 맞힌다. 답은 chat_quiz_answers에(아래 채팅 강화 절).
alter table public.chat_messages add column if not exists quiz jsonb;
-- (v0.7.1 기능, 사용자 요청) 오프닝 룰렛 카드 — { ply, name, eco, sans, reel }. 오프닝 도감에서 같은 ply의 오프닝을 뽑은 결과(릴 이름 목록은 두 사람 화면의 같은 연출용).
alter table public.chat_messages add column if not exists roulette jsonb;
-- 클라이언트가 직접 넣는 JSON이라 모양·크기를 서버에서도 막는다(터무니없이 큰 값으로 대화방·알림 목록을 무겁게 만들 수 없게).
do $quizcheck$ begin
  if not exists (select 1 from pg_constraint where conname = 'chat_messages_quiz_shape') then
    alter table public.chat_messages add constraint chat_messages_quiz_shape check (quiz is null or (jsonb_typeof(quiz) = 'object' and octet_length(quiz::text) <= 2000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_messages_roulette_shape') then
    alter table public.chat_messages add constraint chat_messages_roulette_shape check (roulette is null or (jsonb_typeof(roulette) = 'object' and octet_length(roulette::text) <= 4000));
  end if;
end $quizcheck$;
create index if not exists idx_chat_messages_to_time on public.chat_messages(to_uid, created_at desc);
alter table public.chat_messages enable row level security;
drop policy if exists "chat select own" on public.chat_messages;
drop policy if exists "chat insert own" on public.chat_messages;
drop policy if exists "chat update own" on public.chat_messages;
drop policy if exists "chat delete own" on public.chat_messages;
create policy "chat select own" on public.chat_messages for select using (auth.uid() = from_uid or auth.uid() = to_uid);
-- (v0.0.5 보안) 예전에는 from_uid만 검증해, 친구 목록에 없는 임의 uid를 REST로 직접 지정해도
-- DM을 보낼 수 있었다(UI는 친구에게만 채팅 버튼을 보여줬을 뿐 서버가 강제하지 않았음). 서로
-- accepted 상태인 friend_edges가 있을 때만 메시지를 만들 수 있도록 서버에서도 강제한다.
create policy "chat insert own" on public.chat_messages for insert with check (
  auth.uid() = from_uid
  and exists (
    select 1 from public.friend_edges fe
    where fe.status = 'accepted'
      and ((fe.from_uid = auth.uid() and fe.to_uid = chat_messages.to_uid) or (fe.to_uid = auth.uid() and fe.from_uid = chat_messages.to_uid))
  )
  -- (v0.5.7) 둘 중 한쪽이라도 상대를 차단했으면 보낼 수 없다.
  and not public.chat_blocked_between(auth.uid(), chat_messages.to_uid)
  -- (v0.7.0 보안 BUG-122) 시스템 전용 컬럼은 클라이언트가 직접 넣지 못한다: share_reward(공유 보상 — puzzle_share_reward RPC만 만든다)와
  -- pvp_invite_id(대국 신청 카드 — pvp_invite_friend RPC만 만든다). 직접 넣으면 RPC의 금액 상한·호출 제한을 우회해 상대 XP를 마음대로 만들 수 있었다(100만 XP 재현).
  and share_reward is null and pvp_invite_id is null
);
create policy "chat update own" on public.chat_messages for update using (auth.uid() = to_uid) with check (auth.uid() = to_uid);
-- (v0.1.4 기능) 채팅 메시지 삭제 — puzzle_likes/puzzle_reposts와 동일한 패턴으로, 보낸 사람만
-- 본인 메시지를 지울 수 있다(수정은 auth.uid()=to_uid만 허용하는 위 정책과 충돌하므로 별도
-- SECURITY DEFINER RPC인 chat_edit_message로 처리한다 — 아래 참고).
create policy "chat delete own" on public.chat_messages for delete using (auth.uid() = from_uid);
grant select, insert, update, delete on public.chat_messages to authenticated;
-- (v0.5.7 보안 BUG-022, P1) 위 "chat update own"은 수신자의 읽음 처리 전용인데, update 권한이 테이블 전체(모든 컬럼)에 열려 있어
-- 수신자가 REST로 직접 "나에게 온" 메시지의 body·emoji·puzzle_no 등을 고칠 수 있었다 — 보낸 사람 화면에도 그대로 보여, 남이
-- 보낸 메시지를 조작할 수 있었다. 컬럼 단위 권한으로 좁혀 REST로 바꿀 수 있는 건 read뿐이다(본문 수정은 발신자 소유권을 검증하는
-- chat_edit_message RPC로만). puzzles.data와 같은 방식. scripts/check-sql-grants.mjs가 이런 전체 update 권한을 막는다.
revoke update on public.chat_messages from anon, authenticated;
grant update (read) on public.chat_messages to authenticated;
-- (v0.1.4 기능) 채팅 메시지 수정 — 발신자 본인의 텍스트 메시지(퍼즐 공유·보상 시스템 메시지 제외)만
-- 고칠 수 있고, 수정됨 표시(edited)를 함께 남긴다. "chat update own" 정책은 수신자의 읽음 처리
-- 전용이라 발신자의 본문 수정에는 쓸 수 없어, SECURITY DEFINER로 소유권을 직접 검증한다.
create or replace function public.chat_edit_message(p_id bigint, p_body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_deletion_pending() then raise exception 'account restricted'; end if;   -- (v0.9.5 BUG-370) 정지 중에는 보낸 메시지를 고쳐 새 말을 할 수 없다
  update public.chat_messages
    set body = p_body, edited = true
    -- (v0.3.3) 유산 공유 카드(legacy_slot)도 puzzle_no/share_reward와 마찬가지로 텍스트로 "수정"할
    -- 수 없는 특수 메시지라 같이 제외한다(클라이언트도 이런 메시지엔 수정 버튼을 안 보여주지만,
    -- 서버에서도 이중으로 막는다).
    -- (v0.5.7) 투표·같이 보기 카드와 리뷰·대국 신청 카드도 텍스트로 고칠 수 없다.
    where id = p_id and from_uid = auth.uid() and puzzle_no is null and share_reward is null and legacy_slot is null
      and review_id is null and pvp_invite_id is null and poll is null and cobo is null and quiz is null and roulette is null;
end; $$;
grant execute on function public.chat_edit_message(bigint, text) to authenticated;

-- ============================================================================
-- 6) notifications — 친구 요청/수락, 칭호 획득, 레벨 업 등 알림
-- ============================================================================
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  to_uid uuid not null references auth.users(id) on delete cascade,
  kind text not null,        -- 'friend_request' | 'friend_accepted' | 'title_earned' | 'level_up'
  payload jsonb not null default '{}'::jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_to_time on public.notifications(to_uid, created_at desc);
-- (v0.7.0 BUG-113) 보상 알림의 금액은 서버가 알림을 만들 때만 정한다 — payload는 받는 사람이 고칠 수 있어 보상 계산에 쓰지 않는다. economy_claim_notification 참고.
alter table public.notifications add column if not exists reward_amount bigint;
alter table public.notifications enable row level security;
drop policy if exists "notif select own" on public.notifications;
drop policy if exists "notif insert auth" on public.notifications;
drop policy if exists "notif update own" on public.notifications;
create policy "notif select own" on public.notifications for select using (auth.uid() = to_uid);
-- (v0.0.5 보안) 예전에는 로그인만 하면 누구에게든(to_uid 제한 없이) 어떤 kind든 알림을 만들 수 있어,
-- 임의 유저에게 위조된 title_earned/level_up/friend_accepted 알림을 보낼 수 있었다. src/App.jsx의
-- notifyCreate 호출 패턴(title_earned·level_up은 항상 본인에게, friend_request/friend_accepted는
-- 실제 friend_edges 관계가 막 생긴 직후에만 상대에게)만 허용하도록 좁힌다.
create policy "notif insert auth" on public.notifications for insert with check (
  auth.uid() is not null
  and kind in ('friend_request', 'friend_accepted', 'title_earned', 'level_up')
  and (
    (kind in ('title_earned', 'level_up') and to_uid = auth.uid())
    or (kind = 'friend_request' and exists (
      select 1 from public.friend_edges fe where fe.from_uid = auth.uid() and fe.to_uid = notifications.to_uid
    ))
    or (kind = 'friend_accepted' and exists (
      select 1 from public.friend_edges fe where fe.status = 'accepted'
        and ((fe.from_uid = auth.uid() and fe.to_uid = notifications.to_uid) or (fe.to_uid = auth.uid() and fe.from_uid = notifications.to_uid))
    ))
  )
);
create policy "notif update own" on public.notifications for update using (auth.uid() = to_uid) with check (auth.uid() = to_uid);
grant select, insert, update on public.notifications to authenticated;

-- ============================================================================
-- 7) puzzles / puzzle_solvers / puzzle_solve_events — 퍼즐 데이터 공유, 해결자 기록, 인기 랭킹
-- ============================================================================
-- 퍼즐 데이터(no = 6자리 해시 번호, data = 퍼즐 전체 JSON). 같은 실수는 항상 같은 no로 귀결되므로
-- 누구나 자신이 만난 퍼즐을 공유하는 크라우드소싱 방식이다(의도된 설계). 더 엄격하게 잠그고 싶다면
-- app_content처럼 is_content_editor 류의 검증을 추가하되, 그러면 첫 발견자 외에는 공유가 막히므로
-- 신중히 판단하세요.
create table if not exists public.puzzles (
  no bigint primary key,
  data jsonb not null default '{}'::jsonb,
  solves bigint not null default 0,
  created_at timestamptz not null default now()
);
-- (v0.5.7 BUG-029) 아래 "puzzles insert" 정책이 likes를 참조하므로, 새 프로젝트에서도 정책보다 먼저 컬럼이 있게 여기서 추가한다
-- (좋아요 절의 같은 문장은 이미 있는 프로젝트를 위한 것 — 둘 다 add column if not exists라 몇 번 실행해도 안전).
alter table public.puzzles add column if not exists likes bigint not null default 0;
alter table public.puzzles enable row level security;
drop policy if exists "puzzles read"   on public.puzzles;
drop policy if exists "puzzles insert" on public.puzzles;
drop policy if exists "puzzles update" on public.puzzles;
create policy "puzzles read"   on public.puzzles for select using (true);
-- (v0.0.5 보안) insert는 새 퍼즐 공유 목적이므로 여전히 열어두되, solves/likes를 0이 아닌 값으로
-- 미리 심어 랭킹·좋아요 집계를 조작하는 걸 막는다(정상 카운트는 puzzle_solve/puzzle_like_toggle
-- RPC가 SECURITY DEFINER로 올린다).
-- (v0.7.0 보안 BUG-110, P1) 예전에는 누구나 insert하고 data를 update할 수 있어(anon 포함) 남의 퍼즐 내용을 덮어쓸 수 있었다.
-- 이제 REST 직접 쓰기는 모두 막고, 새 퍼즐 공유·테마 병합은 puzzle_share_put RPC(아래 N+2 절)로만 한다.
grant select on public.puzzles to anon, authenticated;
-- (v0.0.5 보안) 기존에는 update가 테이블 전체(위 RLS와 함께 사실상 using(true)/with check(true))에
-- 열려 있어, 로그인 없이도 REST를 직접 호출해 임의 퍼즐의 solves/likes 카운터를 덮어쓸 수 있었다.
-- 컬럼 단위 권한으로 좁혀 REST를 통한 직접 update는 data(퍼즐 내용 보정)만 가능하게 하고, solves/
-- likes는 grant 자체가 없어 RLS가 true여도 권한 계층에서 막힌다 — 두 카운터는 오직 puzzle_solve/
-- puzzle_like_toggle RPC(SECURITY DEFINER, 테이블 소유자 권한으로 실행되어 이 grant를 우회함)로만
-- 바뀐다. src/App.jsx의 puzzleShare()는 비로그인 게스트도 새로 만난 퍼즐을 공유하므로(집중 학습은
-- 로그인 없이 쓸 수 있는 핵심 기능) data update는 anon도 유지하되, solves/likes는 어느 role도 직접
-- 건드릴 수 없다.
-- (v0.5.7 방어) 컬럼 단위 grant는 테이블 전체 update 권한이 이미 있으면(Supabase 기본 권한 등) 아무 제한도 못 한다 — 먼저 전체
-- update를 거둬 이 제한이 프로젝트 기본 설정과 무관하게 항상 먹게 한다(scripts/check-sql-grants.mjs).
revoke insert, update, delete on public.puzzles from anon, authenticated;

-- 퍼즐별 해결자 uid 기록 — "친구 OO 외 N명이 풀었습니다!" 표기용(1인 1행). 본인 명의로만 기록 가능.
create table if not exists public.puzzle_solvers (
  no bigint not null,
  uid uuid not null references auth.users(id) on delete cascade,
  solved_at timestamptz not null default now(),
  primary key (no, uid)
);
alter table public.puzzle_solvers enable row level security;
drop policy if exists "solvers read"   on public.puzzle_solvers;
drop policy if exists "solvers upsert" on public.puzzle_solvers;
drop policy if exists "solvers update" on public.puzzle_solvers;
create policy "solvers read"   on public.puzzle_solvers for select using (true);
create policy "solvers upsert" on public.puzzle_solvers for insert with check (auth.uid() = uid);
create policy "solvers update" on public.puzzle_solvers for update using (auth.uid() = uid) with check (auth.uid() = uid);
grant select on public.puzzle_solvers to anon, authenticated;
grant insert, update on public.puzzle_solvers to authenticated;

-- 퍼즐 해결 "이벤트" 로그 — 추천 랭킹 집계용(같은 사람이 여러 번 풀어도 매번 한 줄씩 쌓임).
-- 게스트(비로그인)는 uid 없이 기록 가능하지만, 로그인 상태라면 본인 uid로만 기록 가능(도용 방지).
create table if not exists public.puzzle_solve_events (
  id bigint generated always as identity primary key,
  no bigint not null,
  uid uuid references auth.users(id) on delete set null,
  solved_at timestamptz not null default now()
);
create index if not exists idx_puzzle_solve_events_no_time on public.puzzle_solve_events(no, solved_at);
alter table public.puzzle_solve_events enable row level security;
drop policy if exists "solve events read"   on public.puzzle_solve_events;
drop policy if exists "solve events insert" on public.puzzle_solve_events;
create policy "solve events read"   on public.puzzle_solve_events for select using (true);
-- (v0.7.0 보안 BUG-112) 비로그인(uid 없음) 기록은 막았다 — 무제한 삽입으로 DB를 채울 수 있었다. 로그인 사용자는 본인 uid로만, 분당 60건까지.
create policy "solve events insert" on public.puzzle_solve_events for insert with check (uid is not null and uid = auth.uid());
revoke insert on public.puzzle_solve_events from anon;
grant select on public.puzzle_solve_events to anon;
grant select, insert on public.puzzle_solve_events to authenticated;
create or replace function public._throttle_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.rate_limit_hit('ins:' || tg_table_name || ':' || new.uid, 60, 60) then raise exception 'rate limited'; end if;
  return new;
end; $$;
drop trigger if exists puzzle_solve_events_throttle on public.puzzle_solve_events;
create trigger puzzle_solve_events_throttle before insert on public.puzzle_solve_events for each row execute function public._throttle_insert();

-- 퍼즐 해결 시 solves 카운터를 원자적으로 1 증가(행이 없으면 새로 만들며 1로 시작)
drop function if exists public.puzzle_solve(bigint) cascade;
-- (v0.7.0 보안 BUG-112) 예전에는 비로그인도 무제한 호출해 풀이 수(인기 랭킹)를 부풀릴 수 있었다. 이제 같은 사람이 같은 퍼즐을 한 시간에 한 번만 센다
-- (로그인: 사용자+퍼즐당 1회/시간·사용자당 200회/시간, 비로그인: 퍼즐당 전체 3회/시간). 한도를 넘은 호출은 오류 없이 현재 값만 돌려준다.
create or replace function public.puzzle_solve(p_no bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_solves bigint; v_uid uuid := auth.uid(); v_over boolean;
begin
  if p_no is null or p_no <= 0 then raise exception 'invalid puzzle'; end if;
  if v_uid is null then
    v_over := public.rate_limit_hit('solve:anon:' || p_no, 3, 3600);
  else
    v_over := public.rate_limit_hit('solve:' || v_uid || ':' || p_no, 1, 3600);
    v_over := public.rate_limit_hit('solve:u:' || v_uid, 200, 3600) or v_over;
  end if;
  if v_over then
    select solves into v_solves from public.puzzles where no = p_no;
    return coalesce(v_solves, 0);
  end if;
  insert into public.puzzles(no, data, solves) values (p_no, '{}'::jsonb, 1)
  on conflict (no) do update set solves = public.puzzles.solves + 1
  returning solves into v_solves;
  return v_solves;
end; $$;
grant execute on function public.puzzle_solve(bigint) to anon, authenticated;

-- 기간별(day/week/month) 인기 퍼즐 랭킹 — 상위 N개를 풀이수 내림차순으로 반환
drop function if exists public.puzzle_rank(text, int) cascade;
create or replace function public.puzzle_rank(p_period text, p_limit int default 12)
returns table(no bigint, cnt bigint) language sql stable as $$
  select no, count(*) as cnt
  from public.puzzle_solve_events
  where solved_at >= now() - (case p_period
    when 'day' then interval '1 day'
    when 'week' then interval '7 days'
    when 'month' then interval '30 days'
    else interval '1 day'
  end)
  group by no
  order by cnt desc
  limit p_limit;
$$;
grant execute on function public.puzzle_rank(text, int) to anon, authenticated;

-- 퍼즐 좋아요 — 풀이수(solves)와 달리 취소 가능(토글)해야 하므로 1인 1행을 직접 만들고 지운다.
-- 기존에 만들어 둔 puzzles 테이블에는 likes 컬럼이 없으므로 별도로 추가한다.
alter table public.puzzles add column if not exists likes bigint not null default 0;

create table if not exists public.puzzle_likes (
  no bigint not null,
  uid uuid not null references auth.users(id) on delete cascade,
  liked_at timestamptz not null default now(),
  primary key (no, uid)
);
alter table public.puzzle_likes enable row level security;
drop policy if exists "likes read"   on public.puzzle_likes;
drop policy if exists "likes insert" on public.puzzle_likes;
drop policy if exists "likes delete" on public.puzzle_likes;
create policy "likes read"   on public.puzzle_likes for select using (true);
create policy "likes insert" on public.puzzle_likes for insert with check (auth.uid() = uid and not public.my_deletion_pending());
create policy "likes delete" on public.puzzle_likes for delete using (auth.uid() = uid);
grant select on public.puzzle_likes to anon, authenticated;
grant insert, delete on public.puzzle_likes to authenticated;

-- 좋아요 토글 — 이미 눌렀으면 취소(행 삭제 + likes-1), 아니면 등록(행 추가 + likes+1).
-- 반환값으로 이 호출 후의 상태(liked)와 갱신된 전체 좋아요 수(likes)를 함께 돌려줘, 클라이언트가
-- 별도 조회 없이 그 자리에서 화면(하트 채움/카운트)을 갱신할 수 있게 한다.
-- (v0.7.0 보안 BUG-109, P1) 행위자(p_uid)를 인자로 받던 옛 시그니처는 남의 uid로 좋아요를 위조할 수 있었다 — 지우고, auth.uid()만 쓰는 새 시그니처로 대체.
drop function if exists public.puzzle_like_toggle(bigint, uuid) cascade;
drop function if exists public.puzzle_like_toggle(bigint) cascade;
create or replace function public.puzzle_like_toggle(p_no bigint)
returns table(liked boolean, likes bigint) language plpgsql security definer set search_path = public as $$
declare v_likes bigint; v_liked boolean; p_uid uuid := auth.uid();
begin
  if p_uid is null then raise exception 'auth required'; end if;
  if public.my_deletion_pending() then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  if exists (select 1 from public.puzzle_likes where no = p_no and uid = p_uid) then
    delete from public.puzzle_likes where no = p_no and uid = p_uid;
    -- (v0.1.1 버그 수정) 아래 우변의 likes를 테이블 한정 없이 그냥 쓰면, 이 함수의 반환값
    -- RETURNS TABLE(liked boolean, likes bigint)의 likes 출력 변수와 이름이 겹쳐 실행 시점에
    -- "column reference likes is ambiguous" 에러가 난다(취소를 눌러도 좋아요가 그대로 돌아오는
    -- 원인). public.puzzles.likes로 완전히 한정해 컬럼임을 명시한다.
    update public.puzzles set likes = greatest(0, public.puzzles.likes - 1) where no = p_no returning public.puzzles.likes into v_likes;
    v_liked := false;
  else
    insert into public.puzzle_likes(no, uid) values (p_no, p_uid);
    insert into public.puzzles(no, data, likes) values (p_no, '{}'::jsonb, 1)
    on conflict (no) do update set likes = public.puzzles.likes + 1
    returning puzzles.likes into v_likes;
    v_liked := true;
  end if;
  return query select v_liked, coalesce(v_likes, 0);
end; $$;
grant execute on function public.puzzle_like_toggle(bigint) to authenticated;

-- ============================================================================
-- 7-1) puzzle_reposts / 공유·리포스트 카운터 / 공유 보상 (v0.1.0) — 소셜 기능 확장.
-- 퍼즐 공유는 친구 간 chat_messages 메시지(puzzle_no 설정)로 이뤄지고, 리포스트는 좋아요와 같은
-- 토글형 1인 1행 테이블이다. 공유 보상(친구가 내가 공유한 퍼즐을 풀면 그 XP의 10%를 내가 받는 것)은
-- XP 자체가 client가 소유한 user_progress jsonb 블롭이라 서버가 직접 그 값을 늘릴 수 없다(클라이언트가
-- 다음 저장 때 자기 로컬 값으로 통째로 덮어써 버림) — 대신 puzzle_share_reward RPC가 보상 내역을
-- chat_messages 시스템 메시지로 남기면, 수령자(공유자) 본인의 클라이언트가 그 메시지를 realtime으로
-- 받아 자기 자신의 XP에 더하고 읽음 처리한다(알림·좋아요와 같은 "본인 소유 데이터는 본인만 갱신" 원칙 유지).
-- ============================================================================
alter table public.puzzles add column if not exists shares bigint not null default 0;
alter table public.puzzles add column if not exists reposts bigint not null default 0;

create table if not exists public.puzzle_reposts (
  no bigint not null,
  uid uuid not null references auth.users(id) on delete cascade,
  reposted_at timestamptz not null default now(),
  primary key (no, uid)
);
alter table public.puzzle_reposts enable row level security;
drop policy if exists "reposts read"   on public.puzzle_reposts;
drop policy if exists "reposts insert" on public.puzzle_reposts;
drop policy if exists "reposts delete" on public.puzzle_reposts;
create policy "reposts read"   on public.puzzle_reposts for select using (true);
create policy "reposts insert" on public.puzzle_reposts for insert with check (auth.uid() = uid and not public.my_deletion_pending());
create policy "reposts delete" on public.puzzle_reposts for delete using (auth.uid() = uid);
grant select on public.puzzle_reposts to anon, authenticated;
grant insert, delete on public.puzzle_reposts to authenticated;

-- 공유 수 — 퍼즐 카드/풀이 화면의 종이비행기 아이콘을 눌러 친구에게 보낼 때마다 1 증가(받는 친구 수만큼).
drop function if exists public.puzzle_share_inc(bigint) cascade;
create or replace function public.puzzle_share_inc(p_no bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_shares bigint;
begin
  insert into public.puzzles(no, data, shares) values (p_no, '{}'::jsonb, 1)
  on conflict (no) do update set shares = public.puzzles.shares + 1
  returning shares into v_shares;
  return v_shares;
end; $$;
grant execute on function public.puzzle_share_inc(bigint) to authenticated;

-- 리포스트 토글 — puzzle_like_toggle과 동일한 패턴(이미 리포스트했으면 취소, 아니면 등록).
-- (v0.7.0 보안 BUG-109) puzzle_like_toggle과 같은 이유로 p_uid 인자를 없앴다.
drop function if exists public.puzzle_repost_toggle(bigint, uuid) cascade;
drop function if exists public.puzzle_repost_toggle(bigint) cascade;
create or replace function public.puzzle_repost_toggle(p_no bigint)
returns table(reposted boolean, reposts bigint) language plpgsql security definer set search_path = public as $$
declare v_reposts bigint; v_reposted boolean; p_uid uuid := auth.uid();
begin
  if p_uid is null then raise exception 'auth required'; end if;
  if public.my_deletion_pending() then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  if exists (select 1 from public.puzzle_reposts where no = p_no and uid = p_uid) then
    delete from public.puzzle_reposts where no = p_no and uid = p_uid;
    -- (v0.1.1 버그 수정) puzzle_like_toggle과 동일한 원인의 버그 — 아래 우변의 reposts가 이 함수의
    -- 반환 변수 reposts(RETURNS TABLE(reposted boolean, reposts bigint))와 이름이 겹쳐 "column
    -- reference reposts is ambiguous" 런타임 에러가 나서 리포스트 취소가 항상 실패하고 있었다.
    update public.puzzles set reposts = greatest(0, public.puzzles.reposts - 1) where no = p_no returning public.puzzles.reposts into v_reposts;
    v_reposted := false;
  else
    insert into public.puzzle_reposts(no, uid) values (p_no, p_uid);
    insert into public.puzzles(no, data, reposts) values (p_no, '{}'::jsonb, 1)
    on conflict (no) do update set reposts = public.puzzles.reposts + 1
    returning puzzles.reposts into v_reposts;
    v_reposted := true;
  end if;
  return query select v_reposted, coalesce(v_reposts, 0);
end; $$;
grant execute on function public.puzzle_repost_toggle(bigint) to authenticated;

-- 공유 보상 — 퍼즐 공유 메시지(chat_messages.puzzle_no)를 타고 들어온 수신자가 그 퍼즐의 라인을 풀 때마다
-- 호출된다. p_share_msg_id로 "실제로 나에게(to_uid=나) 온 퍼즐 공유 메시지"인지 검증해, 임의 메시지
-- id를 넣어 아무에게나 보상을 위조해 보낼 수 없도록 한다. 자기 자신이 공유한 퍼즐을 자기가 푸는
-- 경우(from_uid=to_uid 방지는 원 메시지 자체가 항상 다른 사람에게만 보내지므로 자연히 배제됨)는
-- 애초에 발생하지 않는다. 금액은 클라이언트가 계산해 보내지만(이 앱의 XP 자체가 이미 전부 클라이언트
-- 계산이라 신뢰 모델은 동일), 비정상적으로 큰 값이 들어오는 것만 서버에서 상한으로 방어한다.
drop function if exists public.puzzle_share_reward(bigint, bigint) cascade;
-- (v0.7.0 BUG-113·122) puzzle_share_reward RPC는 없앴다 — 공유 보상은 economy_line_solved가 서버에서 금액을 정해 직접 지급한다(클라이언트가 금액을 정하던 구조가 XP 파밍의 원인).
drop function if exists public.puzzle_share_reward(bigint, bigint) cascade;

-- ============================================================================
-- 7-2) puzzle_popularity_all — 퍼즐 탭 "인기순" 정렬용 인기 점수 (사용자 요청)
-- ============================================================================
-- 좋아요·리포스트·공유 각각의 전역 합계(puzzles.likes/reposts/shares)를 그대로 더하는 대신, "사람"
-- 단위로 결합한다 — 한 사람이 한 퍼즐에 좋아요·리포스트·공유 중 2가지를 함께 했으면 그 활동들에
-- 더 큰 가중치(combo_mult)를, 3가지 모두 했으면 2가지보다 더 강한 가중치를 준다. 또한 같은 사람이
-- 그 퍼즐을 여러 번 공유할수록(share_cnt) 그 사람의 좋아요·리포스트·공유 기여분 전부가 함께
-- 커진다(repeat_mult) — 무한정 커지지 않도록 로그로 완만하게 증가시킨다.
-- puzzle_likes/puzzle_reposts는 이미 누구나 읽을 수 있지만(위 7번 섹션 "likes read"/"reposts read"),
-- 공유는 별도 집계 테이블이 없어 친구 간 chat_messages(puzzle_no 설정)를 사람 단위로 묶어야 한다 —
-- chat_messages의 select 정책("chat select own")은 본인이 보낸/받은 것만 허용해 클라이언트가 남의
-- 공유 내역을 직접 집계할 수 없으므로, SECURITY DEFINER로 RLS를 우회해 "사람당 이 퍼즐 공유 횟수"라는
-- 집계값만(메시지 본문 등 내용은 전혀 노출하지 않고) 계산해 돌려준다. puzzleSolveCounts/
-- puzzleLikeCounts 등과 같은 "전체를 한 번에" 패턴 — 개별 퍼즐마다 왕복하지 않고 한 번의 호출로
-- 모든 퍼즐의 점수를 받아 온다.
drop function if exists public.puzzle_popularity_all() cascade;
create or replace function public.puzzle_popularity_all()
returns table(no bigint, score numeric)
language sql stable security definer set search_path = public as $$
  with share_agg as (
    select puzzle_no as no, from_uid as uid, count(*)::int as cnt
    from public.chat_messages
    where puzzle_no is not null and from_uid is not null
    group by puzzle_no, from_uid
  ),
  users as (
    select no, uid from public.puzzle_likes
    union
    select no, uid from public.puzzle_reposts
    union
    select no, uid from share_agg
  ),
  per_user as (
    select
      u.no, u.uid,
      exists(select 1 from public.puzzle_likes pl where pl.no = u.no and pl.uid = u.uid) as liked,
      exists(select 1 from public.puzzle_reposts pr where pr.no = u.no and pr.uid = u.uid) as reposted,
      coalesce(sa.cnt, 0) as share_cnt
    from users u
    left join share_agg sa on sa.no = u.no and sa.uid = u.uid
  ),
  weighted as (
    select
      no,
      liked, reposted, share_cnt,
      -- 좋아요/리포스트/공유(1회 이상) 중 이 사람이 몇 가지를 함께 했는지 — 1개=1.0배(가중치 없음),
      -- 2개=1.35배, 3개 모두=1.8배(2개보다 더 강하게).
      (case (
        (case when liked then 1 else 0 end) + (case when reposted then 1 else 0 end) + (case when share_cnt > 0 then 1 else 0 end)
      ) when 3 then 1.8 when 2 then 1.35 else 1.0 end) as combo_mult,
      -- 같은 사람이 이 퍼즐을 반복 공유할수록(share_cnt) 이 사람의 좋아요·리포스트·공유 기여분
      -- 전부가 함께 커진다 — 로그로 완만하게(1회=1.0배, 늘어날수록 서서히 증가).
      (1 + ln(1 + share_cnt) * 0.35) as repeat_mult
    from per_user
  )
  select
    no,
    sum(
      ((case when liked then 3.0 else 0 end) + (case when reposted then 5.0 else 0 end) + least(share_cnt, 20) * 2.0)
      * combo_mult * repeat_mult
    ) as score
  from weighted
  group by no;
$$;
grant execute on function public.puzzle_popularity_all() to anon, authenticated;

-- ============================================================================
-- 8) Realtime — 알림/채팅/친구요청 배지가 폴링 대신 실시간으로 갱신되려면(src/App.jsx의
--    useRealtimeTable, v0.0.5) 아래 3개 테이블이 supabase_realtime publication에 포함돼 있어야
--    한다. 신규 프로젝트는 기본적으로 포함돼 있지 않으므로 반드시 실행할 것 — 빠지면 클라이언트는
--    postgres_changes 이벤트를 받지 못하고 1~2분 안전망 재조회에만 의존하게 된다(조용히 느려질 뿐
--    에러는 나지 않아 누락을 알아채기 어려움).
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friend_edges') then
    alter publication supabase_realtime add table public.friend_edges;
  end if;
end $$;

-- ============================================================================
-- 9) friend_suggestions / leaderboard_top — 유저 검색창을 열었을 때(아직 아무것도 입력하기 전)
--    기본으로 보여줄 두 후보군. "친구의 친구"는 다른 사람의 friend_edges를 들여다봐야 하는데
--    위 4번 섹션의 RLS("friend edges select own")가 본인이 관련된 행만 읽도록 막아 두어 클라이언트
--    에서 직접 조합할 수 없다 — SECURITY DEFINER 함수로 서버에서 계산해, 원본 friend_edges 행이
--    아니라 결과(추천 유저 + 같이 아는 친구 수)만 돌려준다.
-- ============================================================================
drop function if exists public.friend_suggestions(int) cascade;
create or replace function public.friend_suggestions(p_limit int default 8)
returns table(id uuid, username text, pub jsonb, mutual int)
language sql stable security definer set search_path = public as $$
  with my_edges as (
    select from_uid, to_uid, status from public.friend_edges
    where from_uid = auth.uid() or to_uid = auth.uid()
  ),
  my_friends as (
    select case when from_uid = auth.uid() then to_uid else from_uid end as uid
    from my_edges where status = 'accepted'
  ),
  excluded as (
    select auth.uid() as uid
    union
    select case when from_uid = auth.uid() then to_uid else from_uid end from my_edges
    union
    -- (v0.6.0) 차단한 사람·나를 차단한 사람은 추천하지 않는다.
    select blocked from public.user_blocks where blocker = auth.uid()
    union
    select blocker from public.user_blocks where blocked = auth.uid()
  ),
  candidates as (
    select (case when fe.from_uid = mf.uid then fe.to_uid else fe.from_uid end) as uid,
           count(*)::int as mutual
    from public.friend_edges fe
    join my_friends mf on fe.status = 'accepted' and (fe.from_uid = mf.uid or fe.to_uid = mf.uid)
    where (case when fe.from_uid = mf.uid then fe.to_uid else fe.from_uid end) not in (select uid from excluded)
    group by 1
  )
  select p.id, p.username, p.pub, c.mutual
  from candidates c join public.profiles p on p.id = c.uid and p.deletion_scheduled_at is null   -- (v0.7.7 BUG-136) 탈퇴 유예 계정은 추천하지 않는다
  order by c.mutual desc, p.username asc
  limit p_limit;
$$;
grant execute on function public.friend_suggestions(int) to authenticated;

-- 티어(pub->xp) 상위 유저 — xp는 profiles.pub jsonb 안의 텍스트라, PostgREST의 문자열 정렬
-- (order=pub->>xp.desc)로는 "9000"이 "20000"보다 앞에 오는 등 자릿수가 다르면 숫자 크기와
-- 다르게 정렬된다. 숫자로 캐스팅해 정렬하도록 서버 함수로 만든다. profiles는 이미 누구나
-- 읽을 수 있어(위 1번 섹션 "profiles select all") SECURITY DEFINER가 필요 없다(puzzle_rank와 동일).
-- (v0.3.3) 경험치를 아직 하나도 얻지 못한 계정(신규 가입 직후 등)도 순위에서 빠지지 않도록
-- xp>0 필터를 없앤다 — 존재하는 모든 계정을 대상으로 순위를 매겨야 "0위 근처"의 유저도 검색 시
-- 리더보드에서 자신의 위치를 확인할 수 있다.
drop function if exists public.leaderboard_top(int) cascade;
create or replace function public.leaderboard_top(p_limit int default 8)
returns table(id uuid, username text, pub jsonb) language sql stable as $$
  select id, username, pub
  from public.profiles
  order by coalesce((pub->>'xp')::bigint, 0) desc, username asc
  limit least(greatest(coalesce(p_limit, 8), 1), 1000);   -- (v0.8.1) 상한이 없던 것을 1000으로(소셜 탭 랭킹이 20명씩 더 받는다)
$$;
grant execute on function public.leaderboard_top(int) to anon, authenticated;

-- (v0.7.8, 사용자 요청) 소셜 탭 오른쪽 영역의 "퍼즐 레이팅 리더보드" — leaderboard_top(퍼즐 XP 순)과 같은 모양으로, 퍼즐 레이팅(profiles.pub.puzzleRating) 높은 순.
--  pub은 jsonb라 PostgREST 문자열 정렬로는 "1000" < "900"이 되므로 서버에서 숫자로 바꿔 정렬한다. 숫자가 아니면(기록 없음) 기본 800으로 본다.
drop function if exists public.puzzle_rating_leaderboard(int) cascade;
create or replace function public.puzzle_rating_leaderboard(p_limit int default 20)
returns table(id uuid, username text, pub jsonb) language sql stable as $$
  select id, username, pub
  from public.profiles
  order by (case when jsonb_typeof(pub -> 'puzzleRating') = 'number' then (pub ->> 'puzzleRating')::numeric else 800 end) desc, username asc
  limit least(greatest(coalesce(p_limit, 20), 1), 1000);   -- (v0.8.1) 100 → 1000(소셜 탭 랭킹 끝없이)
$$;
grant execute on function public.puzzle_rating_leaderboard(int) to anon, authenticated;

-- (사용자 요청) /user 페이지에 "이 유저의 티어 리더보드 순위"를 작게 표시하기 위한 RPC — 위
-- leaderboard_top(상위 N명만)과 달리 특정 한 명의 정확한 순위를 구해야 한다. leaderboard_top과
-- 같은 정렬 기준(XP 내림차순, 동률이면 아이디순)으로 매긴 순위를 window 함수로 계산한다.
drop function if exists public.profile_rank(uuid) cascade;
create or replace function public.profile_rank(p_id uuid)
returns bigint language sql stable as $$
  select rank from (
    select id, row_number() over (order by coalesce((pub->>'xp')::bigint, 0) desc, username asc) as rank
    from public.profiles
  ) ranked where id = p_id;
$$;
grant execute on function public.profile_rank(uuid) to anon, authenticated;

-- ============================================================================
-- 12) master_games_dev — 개발자가 수동으로 추가하는 마스터 대국 (v0.2.3)
-- ============================================================================
-- Lichess 마스터 DB에 없는(또는 chessgames.com에서만 볼 수 있는) 유명 대국을 개발자 권한으로 직접
-- 등록한다. 화면에서는 Lichess 마스터 대국과 구분 없이 같은 목록에 섞여 표시된다(src/App.jsx의
-- fetchAllMasterGames 참고) — sans(jsonb 배열)는 클라이언트가 PGN을 파싱해 미리 채워 넣어, 특정
-- 수순이 "이 대국에서 두어졌는지"를 매 조회마다 PGN을 다시 파싱하지 않고 배열 접두사 비교만으로
-- 빠르게 걸러낼 수 있게 한다.
create table if not exists public.master_games_dev (
  id bigint generated always as identity primary key,
  white_name text not null,
  white_rating int,
  black_name text not null,
  black_rating int,
  year int,
  pgn text not null,
  sans jsonb not null,
  result text not null check (result in ('1-0', '0-1', '1/2-1/2')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.master_games_dev enable row level security;

drop policy if exists "master games dev read"   on public.master_games_dev;
drop policy if exists "master games dev insert" on public.master_games_dev;
drop policy if exists "master games dev delete" on public.master_games_dev;
-- 읽기는 누구나(로그인 없이도 마스터 대국 목록을 보므로), 쓰기·삭제는 개발자/공동개발자만
-- (app_content와 동일한 is_content_editor 헬퍼 재사용).
create policy "master games dev read"   on public.master_games_dev for select using (true);
create policy "master games dev insert" on public.master_games_dev for insert with check (public.am_content_editor());
create policy "master games dev delete" on public.master_games_dev for delete using (public.am_content_editor());
grant select on public.master_games_dev to anon, authenticated;
grant insert, delete on public.master_games_dev to authenticated;

-- ============================================================================
-- 13) daily_puzzle_themes — 오늘의 퍼즐 오프닝 테마 2주 로테이션 (v0.2.4)
-- ============================================================================
-- 리체스 퍼즐 DB에서 오프닝 테마별로 미리 걸러 둔 후보 풀(scripts/build-daily-puzzles.mjs가 만든
-- public/daily-puzzles/<opening_tag>.json)을 어느 날짜 구간에 쓸지 개발자가 그때그때 지정한다.
-- 한 날짜(KST)에 적용되는 테마 = starts_on이 그 날짜 이하인 행 중 가장 최근 것.
create table if not exists public.daily_puzzle_themes (
  id bigint generated always as identity primary key,
  starts_on date not null unique,
  opening_tag text not null,   -- public/daily-puzzles/<opening_tag>.json 파일명과 일치해야 함
  label text,                  -- 화면 표시용 이름(선택, 없으면 opening_tag 그대로 표시)
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.daily_puzzle_themes enable row level security;

drop policy if exists "daily puzzle themes read"   on public.daily_puzzle_themes;
drop policy if exists "daily puzzle themes insert" on public.daily_puzzle_themes;
drop policy if exists "daily puzzle themes delete" on public.daily_puzzle_themes;
create policy "daily puzzle themes read"   on public.daily_puzzle_themes for select using (true);
create policy "daily puzzle themes insert" on public.daily_puzzle_themes for insert with check (public.am_content_editor());
create policy "daily puzzle themes delete" on public.daily_puzzle_themes for delete using (public.am_content_editor());
grant select on public.daily_puzzle_themes to anon, authenticated;
grant insert, delete on public.daily_puzzle_themes to authenticated;

-- ============================================================================
-- 14) daily_puzzles_dev — 특정 날짜의 오늘의 퍼즐을 개발자가 PGN으로 직접 지정 (v0.2.4)
-- ============================================================================
-- 이 테이블에 그 날짜(KST) 행이 있으면, 테마 풀에서 뽑는 대신 이 PGN을 오늘의 퍼즐로 쓴다(주로
-- 미래 날짜를 미리 예약해 두는 용도). sans/puzzle_ply는 클라이언트가 PGN을 미리 파싱해 채운다 —
-- sans는 시작 위치부터의 전체 SAN 배열, puzzle_ply는 그중 몇 번째 수부터가 "퍼즐(상대의 실수)"
-- 인지를 가리키는 0-based 인덱스(setupSans = sans[0:puzzle_ply], mistakeSan = sans[puzzle_ply]).
create table if not exists public.daily_puzzles_dev (
  date date primary key,
  pgn text not null,
  sans jsonb not null,
  puzzle_ply int not null,
  opening text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.daily_puzzles_dev enable row level security;

drop policy if exists "daily puzzles dev read"   on public.daily_puzzles_dev;
drop policy if exists "daily puzzles dev insert" on public.daily_puzzles_dev;
drop policy if exists "daily puzzles dev update" on public.daily_puzzles_dev;
drop policy if exists "daily puzzles dev delete" on public.daily_puzzles_dev;
create policy "daily puzzles dev read"   on public.daily_puzzles_dev for select using (true);
create policy "daily puzzles dev insert" on public.daily_puzzles_dev for insert with check (public.am_content_editor());
create policy "daily puzzles dev update" on public.daily_puzzles_dev for update using (public.am_content_editor()) with check (public.am_content_editor());
create policy "daily puzzles dev delete" on public.daily_puzzles_dev for delete using (public.am_content_editor());
grant select on public.daily_puzzles_dev to anon, authenticated;
grant insert, update, delete on public.daily_puzzles_dev to authenticated;

-- ============================================================================
-- 15) move_notes — 학습 탭 "수 설명" 커뮤니티 게시판 (v0.2.9)
-- ============================================================================
-- 예전엔 특정 수(move_key = "<그 수까지의 SAN 공백연결>|<그 수 SAN>")에 대한 설명을 app_content(위
-- 3번 섹션, is_content_editor만 쓸 수 있는 단일 값 콘텐츠 블롭)에 개발자/공동개발자만 등록할 수
-- 있었다. 이제 로그인한 모든 유저가 짧은 설명을 남길 수 있도록 완전히 별도 테이블로 분리한다 —
-- app_content는 그대로 두고(다른 콘텐츠가 계속 그 테이블을 쓰므로) 이 기능만 여기로 옮겼다.
-- 1인당 같은 수에 남길 수 있는 개수는 계정 등급에 따라 다르다(v0.3.4, 사용자 요청) — 개발자/
-- 공동개발자(is_content_editor, app_content·master_games_dev와 동일한 헬퍼 재사용)는 무제한,
-- 그랜드마스터 티어에 도달한 일반 계정은 2개까지, 그 외는 기존과 같이 1개만(스팸 방지 —
-- puzzle_likes/puzzle_solvers와 같은 1인 1행 패턴의 확장). 그래서 고정된 unique(move_key, uid)
-- 제약 대신, 아래 move_notes_cap()이 계정마다 다른 한도를 계산하고 move_notes_moderate 트리거가
-- 삽입 시점에 그 한도를 검사한다. 수정·삭제는
-- 작성자 본인(자기 글에 한해)과 개발자/공동개발자(모든 글, is_content_editor)가 함께 할 수 있다
-- (v0.3.4 변경 — 예전엔 본인도 스스로 못 고치고 개발자에게만 최종 편집권이 있었다).
create table if not exists public.move_notes (
  id bigint generated always as identity primary key,
  move_key text not null,
  uid uuid not null references auth.users(id) on delete cascade,
  author_username text not null default '',
  body text not null check (char_length(body) between 1 and 150),
  created_at timestamptz not null default now()
);
-- (v0.3.4 변경) 예전엔 여기 unique(move_key, uid)로 "1인 1개"를 DB 제약으로 강제했다 — 계정 등급별로
-- 허용 개수가 달라지므로 고정 제약을 걷어내고, 그 자리를 아래 move_notes_moderate 트리거의 동적
-- 개수 검사로 대신한다(기존에 이미 이 제약이 걸려 있던 배포본을 위한 정리).
alter table public.move_notes drop constraint if exists move_notes_move_key_uid_key;
-- (v0.4.0 변경, 사용자 요청) 글자 수 제한을 100자 → 150자로 늘림 — 이미 100자 제약으로 배포된
-- 테이블에도 반영되도록 기존 체크 제약을 다시 건다(위 create table if not exists는 신규 생성 시에만
-- 적용되므로 이미 있는 테이블은 이 alter가 아니면 그대로 100자에 묶여 101~150자 등록이 서버에서
-- 조용히 거부된다).
alter table public.move_notes drop constraint if exists move_notes_body_check;
alter table public.move_notes add constraint move_notes_body_check check (char_length(body) between 1 and 150);
create index if not exists idx_move_notes_key on public.move_notes(move_key, created_at);
alter table public.move_notes enable row level security;

-- (v0.3.4 기능) 이 계정이 한 수에 남길 수 있는 수 설명 개수 한도 — 개발자/공동개발자
-- (is_content_editor, 처음엔 개발자 계정만이었다가 사용자 요청으로 공동개발자까지 넓힘)는
-- 사실상 무제한, 그랜드마스터
-- 티어(누적 XP가 src/App.jsx TIER_XP_REQ 총합인 200,000 이상 — 그 배열이 바뀌면 이 숫자도 함께
-- 맞춰야 한다)에 도달한 계정은 2개, 그 외는 1개. XP는 클라이언트가 소유한 user_progress.progress
-- 블롭 값을 그대로 신뢰한다(이 앱의 XP·티어 체계 전체가 이미 같은 신뢰 모델이다 — 서버가 직접
-- XP를 증감시키지 않는다, 7-1번 섹션 주석 참고). auth.uid()가 없으면(비로그인) 1을 돌려주는데,
-- 어차피 insert 정책이 로그인 없이는 애초에 막는다.
create or replace function public.move_notes_cap()
returns int language plpgsql stable security definer set search_path = public as $$
begin
  -- (v0.7.0 BUG-113) XP는 서버 원장(economy)에서 읽는다. economy 표가 이 함수보다 뒤에 만들어지므로 plpgsql로 둔다(본문은 실행할 때 해석).
  return case
    when public.is_content_editor(auth.uid()) then 2147483647
    when coalesce((select e.xp from public.economy e where e.uid = auth.uid()), 0) >= 200000 then 2
    else 1
  end;
end; $$;
grant execute on function public.move_notes_cap() to authenticated;

-- 등록·수정 시 서버에서도 흔한 욕설·혐오 표현을 다시 검사한다 — 클라이언트 필터(src/App.jsx의
-- containsBannedWord)는 REST를 직접 호출하면 우회할 수 있으므로, 실제 강제력은 이 트리거에서
-- 나온다. 숫자·영문·한글만 남기고 나머지(공백·구두점·이모지 등)는 전부 지운 뒤 부분 문자열로
-- 대조한다 — 같은 단어를 특수문자로 쪼개 피하는 경우("시🌟발")도 걸러진다. 완벽한 검열은 아니며,
-- 이를 뚫는 표현은 개발자가 delete 정책(아래)으로 사후에 지운다.
-- (v0.3.4 기능) INSERT일 때만 위 move_notes_cap()으로 이 계정이 이 수(move_key)에 이미 남긴 개수를
-- 검사한다 — UPDATE(기존 글 수정)는 새 글을 만드는 게 아니므로 이 검사와 무관하다.
create or replace function public.move_notes_moderate()
returns trigger language plpgsql as $$
declare v_norm text; v_word text; v_cnt int;
  v_words text[] := array[
    '시발','씨발','씨팔','시팔','개새끼','개새기','병신','븅신','좆','좃','자지','보지','걸레년',
    '미친놈','미친년','닥쳐','꺼져','죽어라','죽여버','강간','섹스','야동','포르노',
    'fuck','shit','bitch','asshole','cunt','nigger','nigga','faggot','rape','porn'
  ];
begin
  if TG_OP = 'INSERT' then
    select count(*) into v_cnt from public.move_notes where move_key = new.move_key and uid = new.uid;
    if v_cnt >= public.move_notes_cap() then
      raise exception 'move_notes_cap_exceeded';
    end if;
  end if;
  v_norm := lower(regexp_replace(new.body, '[^0-9a-zA-Zㄱ-ㆎ가-힣]', '', 'g'));
  foreach v_word in array v_words loop
    if v_norm like '%' || v_word || '%' then
      raise exception 'move_notes_moderation_blocked';
    end if;
  end loop;
  return new;
end; $$;
drop trigger if exists move_notes_moderate_trigger on public.move_notes;
create trigger move_notes_moderate_trigger
  before insert or update on public.move_notes
  for each row execute function public.move_notes_moderate();

drop policy if exists "move notes read"   on public.move_notes;
drop policy if exists "move notes insert" on public.move_notes;
drop policy if exists "move notes update" on public.move_notes;
drop policy if exists "move notes delete" on public.move_notes;
-- 읽기는 누구나(로그인 없이도 학습 탭을 쓸 수 있으므로), 등록은 로그인 유저 본인 이름으로만,
-- 수정·삭제는 작성자 본인(auth.uid() = uid, 자기 글만) 또는 개발자/공동개발자(app_content·
-- master_games_dev와 동일한 is_content_editor 재사용, 모든 글) 둘 중 하나만 만족하면 된다.
create policy "move notes read"   on public.move_notes for select using (true);
create policy "move notes insert" on public.move_notes for insert with check (auth.uid() = uid and not public.my_deletion_pending());
create policy "move notes update" on public.move_notes for update using (auth.uid() = uid or public.am_content_editor()) with check ((auth.uid() = uid and not public.my_deletion_pending()) or public.am_content_editor());
create policy "move notes delete" on public.move_notes for delete using (auth.uid() = uid or public.am_content_editor());
grant select on public.move_notes to anon, authenticated;
grant insert on public.move_notes to authenticated;
grant update, delete on public.move_notes to authenticated;

-- (v0.4.7 기능, 사용자 요청) 수 설명에 유튜브 댓글처럼 좋아요·싫어요를 달고, 그걸로 "인기순" 정렬을
-- 만든다. 1인 1글당 1행(좋아요/싫어요 중 하나만, puzzle_likes와 같은 패턴이지만 값이 두 가지라
-- like/dislike 두 테이블 대신 value 컬럼 하나로 합친다) — 같은 값을 다시 누르면 취소, 다른 값을
-- 누르면 그 값으로 바뀐다(좋아요→싫어요 전환 등, 유튜브와 동일한 동작).
create table if not exists public.move_note_votes (
  note_id bigint not null references public.move_notes(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  value smallint not null check (value in (1, -1)),
  created_at timestamptz not null default now(),
  primary key (note_id, uid)
);
alter table public.move_note_votes enable row level security;
drop policy if exists "move note votes read" on public.move_note_votes;
drop policy if exists "move note votes write" on public.move_note_votes;
create policy "move note votes read" on public.move_note_votes for select using (true);
create policy "move note votes write" on public.move_note_votes for all using (auth.uid() = uid) with check (auth.uid() = uid);
grant select on public.move_note_votes to anon, authenticated;
grant insert, update, delete on public.move_note_votes to authenticated;

-- 좋아요·싫어요 집계 + 내 투표 상태를 얹은 조회 전용 뷰 — 목록 화면(MoveExplainBlock)은 move_notes
-- 대신 이 뷰를 읽는다(글 등록·수정·삭제는 그대로 move_notes 테이블에 직접 한다). my_vote는
-- auth.uid()로 호출한 사람 기준이라 사람마다 다른 값이 자연스럽게 나온다(RLS와 같은 방식으로 세션의
-- JWT를 그대로 읽음). score(좋아요-싫어요)는 "인기순" 정렬에 쓴다.
create or replace view public.move_notes_with_votes as
select
  mn.*,
  coalesce(v.likes, 0) as likes,
  coalesce(v.dislikes, 0) as dislikes,
  coalesce(v.likes, 0) - coalesce(v.dislikes, 0) as score,
  (select mv.value from public.move_note_votes mv where mv.note_id = mn.id and mv.uid = auth.uid()) as my_vote
from public.move_notes mn
left join (
  select note_id,
    count(*) filter (where value = 1) as likes,
    count(*) filter (where value = -1) as dislikes
  from public.move_note_votes
  group by note_id
) v on v.note_id = mn.id
-- (v0.9.5 BUG-371) 내가 차단한 사람의 글은 빼고 준다. 뷰는 소유자 권한으로 읽으므로 차단 표의 RLS와 상관없이 내 차단 목록만 본다.
where not exists (select 1 from public.user_blocks b where b.blocker = auth.uid() and b.blocked = mn.uid);
grant select on public.move_notes_with_votes to anon, authenticated;

-- 좋아요/싫어요 토글 — puzzle_like_toggle과 같은 패턴으로, 이 호출 뒤의 집계값을 그 자리에서
-- 돌려줘 클라이언트가 별도 재조회 없이 화면을 갱신할 수 있게 한다.
drop function if exists public.move_note_vote(bigint, smallint) cascade;
create or replace function public.move_note_vote(p_note_id bigint, p_value smallint)
returns table(my_vote smallint, likes bigint, dislikes bigint) language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_existing smallint;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_value not in (1, -1) then raise exception 'invalid value'; end if;
  select value into v_existing from public.move_note_votes where note_id = p_note_id and uid = v_me;
  if v_existing is not null and v_existing = p_value then
    delete from public.move_note_votes where note_id = p_note_id and uid = v_me;
  else
    insert into public.move_note_votes(note_id, uid, value) values (p_note_id, v_me, p_value)
      on conflict (note_id, uid) do update set value = excluded.value, created_at = now();
  end if;
  return query
    select
      (select mv.value from public.move_note_votes mv where mv.note_id = p_note_id and mv.uid = v_me),
      (select count(*) from public.move_note_votes where note_id = p_note_id and value = 1),
      (select count(*) from public.move_note_votes where note_id = p_note_id and value = -1);
end; $$;
grant execute on function public.move_note_vote(bigint, smallint) to authenticated;

-- ============================================================================
-- 16) search_puzzles_prefix — 퍼즐 탭 "번호로 풀기" 검색 추천어용 (v0.3.1)
-- ============================================================================
-- 예전엔 입력 중인 번호로 시작하는 퍼즐을 클라이언트가 이미 들고 있는 puzzles(로컬 계정에서
-- 한 번이라도 열어본 퍼즐만 누적되는 배열)에서만 골라 추천했다 — 그래서 한 번도 안 열어본
-- 퍼즐은 번호를 다 알고 있어도 추천 목록에 뜨지 않았다. puzzles.no는 bigint라 PostgREST
-- 필터로는 "숫자로 시작하는지"를 직접 표현할 수 없어(문자열 like 연산자는 text 컬럼에만
-- 적용됨) 이 RPC로 no::text like 검사를 서버에서 대신 해 준다 — 테이블 자체가 이미
-- select using(true)로 전체 공개라 이 함수도 딱히 더 열어주는 권한은 없다(SECURITY DEFINER가
-- 아닌 일반 함수).
create or replace function public.search_puzzles_prefix(p_prefix text, p_limit int default 8)
returns table(no bigint, data jsonb)
language sql stable
as $$
  select no, data
  from public.puzzles
  where p_prefix is not null and p_prefix <> '' and no::text like p_prefix || '%'
  order by no
  limit least(coalesce(p_limit, 8), 20);
$$;
grant execute on function public.search_puzzles_prefix(text, int) to anon, authenticated;

-- ============================================================================
-- 16-0) MID(원래 N+5) — 계정 하나마다 부여되는 9자리 영문 대문자+숫자 회원 번호
-- ============================================================================
-- profiles.id(uuid)는 그대로 "계정 하나 = 고유 UID"의 진짜 식별자로 두고, MID는 사람이 계정 센터
-- 화면에서 보고 부르기 쉬운 짧은 번호일 뿐이다(로그인 수단과 무관 — 여러 OAuth를 연결해도 같은
-- profiles 행이라 MID는 하나 그대로 유지된다).
-- (v0.4.4 버그 수정) MID 형식을 "9자 중 아무 자리에나 영문/숫자가 섞인 9자리"에서, 사람이 부르고
-- 받아 적기 쉽도록 "앞 영문 대문자 5자리 + 뒤 숫자 4자리"로 고정했다(예: ABCDE1234).
-- (v0.5.7 BUG-031) 예전엔 여기서 "drop function ... gen_mid() cascade"를 먼저 했다 — cascade가 profiles.mid의 기본값(default gen_mid())까지
-- 지우고, 아래 "add column if not exists"는 컬럼이 이미 있으면 건너뛰어 기본값이 다시 걸리지 않았다. 그래서 이 파일을 두 번째로 실행한 뒤부터
-- 새로 가입한 계정은 MID가 비어 "#MID" 검색에 안 잡혔다. 시그니처가 같으니 create or replace로 충분하고, 기본값은 매번 명시적으로 다시 건다.
create or replace function public.gen_mid()
returns text language plpgsql volatile set search_path = public as $$
declare v_letters text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; v_digits text := '0123456789'; v_code text; v_exists boolean;
begin
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(v_letters, 1 + floor(random() * length(v_letters))::int, 1);
    end loop;
    for i in 1..4 loop
      v_code := v_code || substr(v_digits, 1 + floor(random() * length(v_digits))::int, 1);
    end loop;
    select exists(select 1 from public.profiles where mid = v_code) into v_exists;
    exit when not v_exists;
  end loop;
  return v_code;
end; $$;
-- 컬럼을 만들 때 이미 이 함수가 있어야 default로 걸 수 있으므로, 위에서 함수부터 만든 뒤 컬럼을
-- 추가한다. 새로 가입하는 계정(handle_new_user 트리거·claim_username RPC 등 profiles를 insert하는
-- 모든 경로)은 컬럼 default 덕분에 자동으로 MID를 받고, 이미 있던 계정은 아래 backfill로 한 번만
-- 채운다. 체크 제약도 새 형식(영문 5+숫자 4)으로 다시 걸고, 옛 형식(무작위 9자)으로 이미 발급된
-- MID는 새 형식으로 다시 발급한다.
alter table public.profiles drop constraint if exists profiles_mid_check;
alter table public.profiles add column if not exists mid text unique default public.gen_mid();
alter table public.profiles alter column mid set default public.gen_mid();
update public.profiles set mid = public.gen_mid() where mid is null or mid !~ '^[A-Z]{5}[0-9]{4}$';
alter table public.profiles add constraint profiles_mid_check check (mid ~ '^[A-Z]{5}[0-9]{4}$');

-- ============================================================================
-- 16-1) profiles_search_by_mid_prefix — 유저 검색 "#MID" 실시간 후보 목록 (사용자 요청)
-- ============================================================================
-- 예전엔 "#ABCDE1234"를 9자 전부 입력해 정확히 일치할 때만(MID_RE 정규식 통과) 조회됐다 — 입력
-- 도중에는 아무 후보도 보여주지 못했다. 이제 접두어만 입력해도(예: "#ABC") 그 접두어로 시작하는
-- MID를 가진 프로필을 계속 실시간으로 보여준다. 정렬 기준은 사용자 요청대로 (1) 입력 문자열과
-- MID의 유사도(pg_trgm의 similarity — 트라이그램 기반 문자열 유사도) 내림차순, (2) 동률이면 XP
-- 내림차순. profiles는 이미 누구나 읽을 수 있어(위 1번 섹션 "profiles select all") SECURITY
-- DEFINER가 필요 없다(search_puzzles_prefix·leaderboard_top과 동일한 판단).
create extension if not exists pg_trgm;
drop function if exists public.profiles_search_by_mid_prefix(text, int) cascade;
create or replace function public.profiles_search_by_mid_prefix(p_query text, p_limit int default 20)
returns table(id uuid, username text, pub jsonb, mid text)
language sql stable
as $$
  select id, username, pub, mid
  from public.profiles
  where p_query is not null and p_query <> '' and mid ilike upper(p_query) || '%'
  order by similarity(mid, upper(p_query)) desc, coalesce((pub->>'xp')::bigint, 0) desc
  limit least(coalesce(p_limit, 20), 30);
$$;
grant execute on function public.profiles_search_by_mid_prefix(text, int) to anon, authenticated;
-- 접두어(prefix) LIKE 검색을 인덱스로 태우기 위한 표현식 인덱스 — search_puzzles_prefix와 같은 이유
-- (계정이 계속 쌓이는 테이블에서 매번 순차 스캔이 되는 것을 방지).
create index if not exists idx_profiles_mid_text_pattern on public.profiles (mid text_pattern_ops);
-- (v0.3.1 성능) 위 no::text like 'prefix%' 조건에 맞는 인덱스가 없어, puzzles 테이블이 계속
-- 쌓이는 구조(대국을 둘 때마다·집중 학습에서 실수를 만날 때마다 새 퍼즐이 자동 생성·공유됨)라
-- 검색창에 숫자를 입력할 때마다 매번 테이블 전체를 훑는 순차 스캔이 됐다 — "퍼즐 검색으로 퍼즐을
-- 불러오는 시간이 길다"는 원인. text_pattern_ops 표현식 인덱스를 추가하면 이런 접두어(prefix)
-- LIKE 검색에 인덱스를 태울 수 있다.
create index if not exists idx_puzzles_no_text_pattern on public.puzzles ((no::text) text_pattern_ops);

-- ============================================================================
-- 17) daily_puzzle_cache — 오늘의 퍼즐 캐러셀 계산 결과 캐시 (v0.3.1)
-- ============================================================================
-- 오늘의 퍼즐(resolveDailyPuzzle)은 날짜를 시드로 결정적으로 계산되므로 항상 모든 유저에게 완전히
-- 같은 결과가 나온다. 그런데 이 계산은 로컬 체스 엔진으로 genPuzzleTree를 실제로 돌리는(수백 ms~
-- 수 초) 무거운 작업인데, 예전엔 이걸 매번 각자의 브라우저에서 처음부터 새로 돌렸다 — 캐러셀에
-- 최근 7일치가 한꺼번에 나열되다 보니 캐러셀을 열 때마다 며칠치 계산이 한꺼번에 밀려 느리게
-- 느껴졌다. date를 키로 계산 결과를 여기 캐시해 두면, 이미 누군가(대개 그 날짜가 시작된 직후
-- 가장 먼저 연 사람) 계산해 올려 둔 날짜는 이후 모든 유저가 로컬 엔진을 아예 돌리지 않고 이
-- 테이블에서 완성된 결과만 읽어 온다(puzzles 테이블과 같은 크라우드소싱 패턴 — 같은 날짜는
-- 항상 같은 내용으로 귀결되므로 누가 먼저 계산해 올리든 안전하다).
create table if not exists public.daily_puzzle_cache (
  date date primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.daily_puzzle_cache enable row level security;
drop policy if exists "daily puzzle cache read"   on public.daily_puzzle_cache;
drop policy if exists "daily puzzle cache insert" on public.daily_puzzle_cache;
create policy "daily puzzle cache read"   on public.daily_puzzle_cache for select using (true);
-- (v0.7.0 보안 BUG-111) 예전에는 비로그인 누구나 아무 날짜(PK)에 아무 내용이나 먼저 넣을 수 있어 미래 날짜 일일 퍼즐을 오염시킬 수 있었다. 직접 쓰기를 막고
-- RPC로만: 로그인 필요, 오늘 기준 -8일~+1일 날짜만, 크기 상한, 사용자당 시간당 20건, 이미 있는 날짜는 그대로 둔다(선착순).
-- 남는 한계: 올라오는 내용의 id만 서버가 고른 퍼즐과 대조한다(그 id에 맞춘 가짜 라인은 서버가 엔진 없이 판별할 수 없음 — BUGS.md BUG-111).
revoke insert, update, delete on public.daily_puzzle_cache from anon, authenticated;
grant select on public.daily_puzzle_cache to anon, authenticated;
drop function if exists public.daily_puzzle_cache_put(date, jsonb) cascade;
create or replace function public.daily_puzzle_cache_put(p_date date, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_pick bigint; v_dev boolean;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_date is null or p_date < current_date - 8 or p_date > current_date + 1 then raise exception 'date out of range'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 300000 then raise exception 'invalid data'; end if;
  -- (v0.8.5) 일일 퍼즐 = 퍼즐 번호 하나 + 라인 하나(src/lib/dailyLine.js) — id는 'daily:날짜', 원래 퍼즐 번호는 srcNo.
  --  예전엔 id 해시를 선정 번호와 비교했는데, 일일 퍼즐 id는 원래 퍼즐 id와 달라 언제나 'does not match'로 거부돼 캐시가 한 번도 쌓이지 않았다(BUG-251).
  if (p_data ->> 'id') is distinct from ('daily:' || p_date::text) or (p_data ->> 'v') is distinct from '2' then raise exception 'invalid puzzle id'; end if;
  -- 그날의 퍼즐은 서버가 정한다: 커뮤니티 선정(daily_puzzle_picks)이 있으면 내용의 원래 퍼즐 번호(srcNo)가 그 퍼즐과 같아야 하고,
  -- 개발자가 직접 등록한 날짜(daily_puzzles_dev)는 개발자/공동개발자만 캐시할 수 있다. 둘 다 없는 날짜는 받지 않는다(클라이언트가 직접 계산해 쓴다).
  select puzzle_no into v_pick from public.daily_puzzle_picks where date = p_date;
  v_dev := exists (select 1 from public.daily_puzzles_dev where date = p_date);
  if v_dev then
    if not public.am_content_editor() then raise exception 'not authorized'; end if;
  elsif v_pick is null or (p_data ->> 'srcNo') is distinct from v_pick::text then
    raise exception 'does not match the day puzzle';
  end if;
  if public.rate_limit_hit('dpc:' || auth.uid(), 20, 3600) then raise exception 'rate limited'; end if;
  insert into public.daily_puzzle_cache(date, data) values (p_date, p_data) on conflict (date) do nothing;
end; $$;
grant execute on function public.daily_puzzle_cache_put(date, jsonb) to authenticated;

-- ============================================================================
-- 18) puzzle_line_solve_times — 퍼즐 레이팅용 라인별 실제 풀이 시간 기록 (v0.3.4)
-- ============================================================================
-- 퍼즐 레이팅(src/App.jsx의 puzzleLineBaseRating)은 길이·긴장·유일수/탁월수 개수·평가치 표준편차
-- 같은 정적 요소로 먼저 기본값(100~3000)을 정하고, 실제 유저들이 그 라인을 푸는 데 걸린 시간으로
-- 가감(applySolveTimeAdjustment)한다. puzzle_solve_events와 같은 append-only 로그 패턴 — 같은
-- 사람이 같은 라인을 여러 번 풀어도(재도전) 매번 한 줄씩 쌓인다. 게스트(비로그인)는 uid 없이
-- 기록 가능하지만, 로그인 상태라면 본인 uid로만 기록 가능(도용 방지, puzzle_solve_events와 동일).
create table if not exists public.puzzle_line_solve_times (
  id bigint generated always as identity primary key,
  no bigint not null,
  tag text not null,
  uid uuid references auth.users(id) on delete set null,
  ms bigint not null,
  solved_at timestamptz not null default now()
);
create index if not exists idx_puzzle_line_solve_times_no_tag on public.puzzle_line_solve_times(no, tag);
alter table public.puzzle_line_solve_times enable row level security;
drop policy if exists "line solve times read"   on public.puzzle_line_solve_times;
drop policy if exists "line solve times insert" on public.puzzle_line_solve_times;
create policy "line solve times read"   on public.puzzle_line_solve_times for select using (true);
-- (v0.7.0 보안 BUG-112) 위와 같은 이유로 로그인 필요·분당 60건, 풀이 시간(ms)은 0.2초~1시간 범위만(터무니없는 값으로 퍼즐 레이팅을 흔들 수 없게).
create policy "line solve times insert" on public.puzzle_line_solve_times for insert with check (uid is not null and uid = auth.uid() and ms between 200 and 3600000);
revoke insert on public.puzzle_line_solve_times from anon;
grant select on public.puzzle_line_solve_times to anon;
grant select, insert on public.puzzle_line_solve_times to authenticated;
drop trigger if exists puzzle_line_solve_times_throttle on public.puzzle_line_solve_times;
create trigger puzzle_line_solve_times_throttle before insert on public.puzzle_line_solve_times for each row execute function public._throttle_insert();

-- 이상치를 제외한 평균 풀이 시간(ms)과 표본 수를 반환한다. 표본이 20개 이상 모이면 상하위 10%
-- (percentile_cont 0.1/0.9 경계 밖)를 잘라낸 절사평균(trimmed mean)을 쓰고, 그보다 적으면 자를
-- 만큼 표본이 충분치 않다고 보고 단순평균을 쓴다. 표본이 아예 없으면 avg_ms는 null — 클라이언트
-- (applySolveTimeAdjustment)는 표본 수가 RATING_MIN_SAMPLES(현재 5) 미만이면 이 값 자체를 무시하고
-- 정적 기본 레이팅을 그대로 쓰므로, 여기서는 표본 수를 항상 정확히 돌려주기만 하면 된다.
drop function if exists public.puzzle_line_avg_solve_ms(bigint, text) cascade;
create or replace function public.puzzle_line_avg_solve_ms(p_no bigint, p_tag text)
returns table(avg_ms numeric, sample_count bigint) language sql stable as $$
  with samples as (
    select ms from public.puzzle_line_solve_times where no = p_no and tag = p_tag
  ), bounds as (
    select
      count(*) as cnt,
      percentile_cont(0.1) within group (order by ms) as lo,
      percentile_cont(0.9) within group (order by ms) as hi
    from samples
  )
  select
    case
      when b.cnt = 0 then null
      when b.cnt >= 20 then (select avg(s.ms) from samples s where s.ms between b.lo and b.hi)
      else (select avg(s.ms) from samples s)
    end as avg_ms,
    b.cnt as sample_count
  from bounds b;
$$;
grant execute on function public.puzzle_line_avg_solve_ms(bigint, text) to anon, authenticated;

-- ============================================================================
-- 19) chat_conv_prefs — 채팅 목록의 대화방별 설정(고정/알림 끄기)과 "나에게서만 삭제" 워터마크 (v0.3.4)
-- ============================================================================
-- 대화(conversation) 자체는 별도 테이블 없이 chat_messages를 클라이언트가 상대별로 묶어서 쓰는
-- 구조라, 그 목록 화면에서만 의미 있는 "나만의" 설정(고정 여부·알림 끄기 여부·내가 지운 시점)을
-- 담을 곳이 없었다. (uid, other_uid) 조합마다 딱 한 행 — pinned/muted는 uid 본인이 자유롭게
-- 읽고 쓴다(일반 RLS, RPC 불필요). cleared_before(대화 삭제 워터마크)만은 상대방의 워터마크를
-- 함께 봐야 영구 삭제 여부를 판단할 수 있어 아래 SECURITY DEFINER RPC로 처리한다.
create table if not exists public.chat_conv_prefs (
  uid uuid not null references auth.users(id) on delete cascade,
  other_uid uuid not null references auth.users(id) on delete cascade,
  pinned boolean not null default false,
  muted boolean not null default false,
  cleared_before timestamptz,
  updated_at timestamptz not null default now(),
  primary key (uid, other_uid)
);
alter table public.chat_conv_prefs enable row level security;
drop policy if exists "conv prefs own" on public.chat_conv_prefs;
create policy "conv prefs own" on public.chat_conv_prefs for all using (auth.uid() = uid) with check (auth.uid() = uid);
grant select, insert, update, delete on public.chat_conv_prefs to authenticated;

-- 대화 삭제("나에게서만 삭제") — 내 워터마크(cleared_before)를 지금 시각으로 올려 두면, 클라이언트는
-- 이후 그 시각 이전 메시지를 더 이상 불러오지 않는다(나에게만 안 보임, 상대방 화면엔 그대로 남음).
-- 상대방도 이미 자신의 워터마크를 기록해 두었다면(=상대도 그 대화를 지운 적이 있다면), 두 워터마크
-- 중 더 이른 시점까지의 메시지는 이제 양쪽 어디에서도 다시 보일 일이 없으므로 서버에서 영구적으로
-- 삭제한다 — chat_edit_message와 같은 이유(상대 소유 행까지 들여다봐야 함)로 SECURITY DEFINER.
create or replace function public.chat_clear_conversation(p_other uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := now();
  v_other_cleared timestamptz;
begin
  insert into public.chat_conv_prefs(uid, other_uid, cleared_before, updated_at)
    values (v_me, p_other, v_now, v_now)
    on conflict (uid, other_uid) do update set cleared_before = v_now, updated_at = v_now;
  select cleared_before into v_other_cleared from public.chat_conv_prefs where uid = p_other and other_uid = v_me;
  if v_other_cleared is not null then
    delete from public.chat_messages
      where ((from_uid = v_me and to_uid = p_other) or (from_uid = p_other and to_uid = v_me))
        and created_at <= least(v_now, v_other_cleared);
  end if;
end; $$;
grant execute on function public.chat_clear_conversation(uuid) to authenticated;


-- ============================================================================
-- 20) puzzles 생성자 — 퍼즐 제작자 표시·본인 퍼즐 편집권(1시간 주기)·개발자의 재지정 (v0.3.4)
-- ============================================================================
-- 지금까지 puzzles(위 7번 섹션)는 "no"만으로 식별되는 완전한 크라우드소싱 데이터라 어느 유저가
-- 처음 만들었는지 전혀 기록하지 않았다. 이제 그 최초 생성자를 별도 컬럼으로 기록해 풀이 카드에
-- 표시하고, 생성자 본인에게는 그 퍼즐에 한해 개발자와 같은 라인 추가/삭제·재생성 권한을 준다.
-- data(퍼즐 본문 jsonb) 자체는 기존처럼 누구나 갱신할 수 있어야 한다(테마 태그 병합 등 크라우드
-- 소싱 자체는 그대로 유지 — puzzleShare 참고) — 그래서 생성자 식별 정보는 data 안이 아니라 별도
-- 컬럼으로 분리하고, 그 컬럼들은 REST 직접 update grant를 아예 주지 않는다(update(data)만 grant됨,
-- 아래 puzzle_solve/puzzle_like_toggle과 같은 패턴) — 오직 이 섹션의 SECURITY DEFINER RPC 세 개
-- (테이블 소유자 권한으로 실행되어 grant를 우회함)로만 바뀐다.
alter table public.puzzles add column if not exists creator_uid uuid references auth.users(id) on delete set null;
alter table public.puzzles add column if not exists creator_username text;
alter table public.puzzles add column if not exists creator_edited_at timestamptz;
create index if not exists idx_puzzles_creator_uid on public.puzzles(creator_uid);

-- 생성자 "선점" — 아직 아무도 생성자로 기록되지 않은 퍼즐(creator_uid is null)에 한해, 처음
-- 성공적으로 호출한 로그인 유저를 생성자로 기록한다. puzzleShare가 퍼즐을 서버에 새로 공유할
-- 때마다 호출하므로(멱등 — 이미 생성자가 있으면 조용히 아무 일도 안 함), 같은 실수를 나중에
-- 다시 만난 다른 유저가 재호출해도 원래 생성자가 바뀌지 않는다. 비로그인 게스트가 먼저 만들어
-- 공유한 퍼즐은 게스트가 생성자로 기록될 수 없으므로(auth.uid() is null) 생성자 없는 채로 남고,
-- 이후 처음 로그인한 상태로 다시 공유하는 유저가 대신 생성자가 된다.
create or replace function public.puzzle_claim_creator(p_no bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_username text;
begin
  if auth.uid() is null or public.my_deletion_pending() then return; end if;   -- (v0.9.5 BUG-374) 정지 중에는 작성자로 등록되지 않는다
  select username into v_username from public.profiles where id = auth.uid();
  update public.puzzles set creator_uid = auth.uid(), creator_username = coalesce(v_username, ''), creator_edited_at = null
  where no = p_no and creator_uid is null;
end; $$;
grant execute on function public.puzzle_claim_creator(bigint) to authenticated;

-- 라인 추가/삭제·재생성 저장 — 개발자/공동개발자(is_content_editor)는 언제든, 그 퍼즐의 생성자
-- 본인은 마지막으로 이 함수를 성공적으로 호출한 지 1시간이 지난 뒤에만(creator_edited_at 기준)
-- 호출할 수 있다. 개발자 호출은 creator_edited_at을 건드리지 않는다(생성자의 다음 편집 가능
-- 시점과 무관 — 개발자가 손댔다고 생성자의 주기가 당겨지거나 늦춰지지 않는다).
-- p_tag_seq/p_target/p_puzzle_type은 선택값 — null이면 기존 data의 해당 필드를 그대로 둔다.
-- 개발자가 CONTENT.puzzleOverrides(app_content, is_content_editor 전용 블롭)로 이 번호에 이미
-- 만들어 둔 재조정이 있으면 puzzleTreeOf가 그 override를 이 data보다 항상 우선시켜, 생성자가
-- 여기서 저장한 내용이 다음 로드 때 가려질 수 있다 — 그 충돌을 막기 위해 이 함수가 그 override
-- 항목이 있으면 함께 지운다(SECURITY DEFINER라 app_content RLS와 무관하게 가능).
-- (v0.8.7 보안, BUG-266) 예전엔 브라우저가 puzzle_creator_save를 직접 불러 정답 트리를 검증 없이 바꿀 수 있었다(불법 수·초대형 트리·임의 필드).
--  이제 /api/puzzle-share(mode: creator_save)가 chess.js로 트리·라인 합법성, 노드 필드(문제 표시·이유·제작자 설명) 형식을 검증한 뒤
--  서버 전용 puzzle_creator_save_verified(p_actor = 로그인 사용자)로만 저장한다. 옛 함수는 지운다.
drop function if exists public.puzzle_creator_save(bigint, jsonb, jsonb, int, int, text);
create or replace function public.puzzle_creator_save_verified(
  p_actor uuid, p_no bigint, p_tree jsonb, p_lines jsonb,
  p_tag_seq int default null, p_target int default null, p_puzzle_type text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_creator uuid; v_last timestamptz; v_is_editor boolean;
begin
  if p_actor is null then raise exception 'not_puzzle_creator'; end if;
  if public._account_suspended(p_actor) then raise exception 'account restricted'; end if;   -- (v0.9.5 BUG-374)
  if jsonb_typeof(p_tree) is distinct from 'object' or jsonb_typeof(p_lines) is distinct from 'array' or length(p_tree::text) > 300000 then raise exception 'invalid_tree'; end if;
  select creator_uid, creator_edited_at into v_creator, v_last from public.puzzles where no = p_no for update;
  if not found then raise exception 'puzzle_not_found'; end if;
  v_is_editor := public.is_content_editor(p_actor);
  if not v_is_editor then
    if v_creator is null or v_creator <> p_actor then raise exception 'not_puzzle_creator'; end if;
    if v_last is not null and now() < v_last + interval '1 hour' then raise exception 'edit_cooldown'; end if;
  end if;
  update public.puzzles set
    data = (data - 'qtree')   -- (v0.8.7 5단계) 트리를 고치면 옛 다시 분류본은 버린다(새 트리는 문제 표시를 직접 담는다)
      || jsonb_build_object('tree', p_tree, 'lines', p_lines)
      || case when p_tag_seq is null then '{}'::jsonb else jsonb_build_object('tagSeq', p_tag_seq) end
      || case when p_target is null then '{}'::jsonb else jsonb_build_object('target', p_target) end
      || case when p_puzzle_type is null then '{}'::jsonb else jsonb_build_object('puzzleType', p_puzzle_type) end,
    creator_edited_at = case when v_is_editor then creator_edited_at else now() end
  where no = p_no;
  update public.app_content set value = value #- array['puzzleOverrides', p_no::text]
  where key = 'global' and (value -> 'puzzleOverrides') ? p_no::text;
end; $$;
revoke all on function public.puzzle_creator_save_verified(uuid, bigint, jsonb, jsonb, int, int, text) from public, anon, authenticated;
grant execute on function public.puzzle_creator_save_verified(uuid, bigint, jsonb, jsonb, int, int, text) to service_role;

-- (v0.8.7 퍼즐 개편 5단계) 옛 퍼즐 다시 분류본(qtree) 저장 — 원본 tree는 그대로 두고, 판정기로 문제 수를 표시하고 같은 규칙으로 정리한 트리를 따로 둔다.
--  풀이 화면(puzzleTreeOf)과 라인 수(_puzzle_line_count)는 qtree가 있으면 그걸 쓴다. /api/puzzle-share(mode: quiz_classify)가 qtree가 원본의
--  부분 트리인지(같은 수만, 원래 태그만, 라인마다 문제 수)를 검증한 뒤 이 함수를 부른다. 생성자 본인·개발자만, p_actor null은 서버 일괄 작업(service_role 키).
--  p_qtree가 null이면 다시 분류본을 지운다(개발자·생성자가 되돌리기).
create or replace function public.puzzle_quiz_save_verified(p_actor uuid, p_no bigint, p_qtree jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_creator uuid;
begin
  if p_actor is not null and public._account_suspended(p_actor) then raise exception 'account restricted'; end if;   -- (v0.9.5 BUG-374)
  if p_qtree is not null and (jsonb_typeof(p_qtree) is distinct from 'object' or length(p_qtree::text) > 300000) then raise exception 'invalid_tree'; end if;
  select creator_uid into v_creator from public.puzzles where no = p_no for update;
  if not found then raise exception 'puzzle_not_found'; end if;
  if p_actor is not null and not public.is_content_editor(p_actor) and (v_creator is null or v_creator <> p_actor) then raise exception 'not_puzzle_creator'; end if;
  update public.puzzles set data = case when p_qtree is null then data - 'qtree' else data || jsonb_build_object('qtree', p_qtree) end where no = p_no;
end; $$;
revoke all on function public.puzzle_quiz_save_verified(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.puzzle_quiz_save_verified(uuid, bigint, jsonb) to service_role;

-- 생성자 재지정 — 개발자/공동개발자 전용. p_target_username이 비어 있으면 개발자 계정(DEV_ACCOUNT,
-- src/App.jsx와 동일한 값) 명의로 회수하고, 값이 있으면 그 아이디의 유저에게 생성 권한을 양도한다
-- (둘 다 원래 생성자의 그 퍼즐 편집권을 박탈하는 효과 — 대상이 바뀌므로). 새 생성자의 1시간 편집
-- 주기는 재지정 시점에 초기화된다(creator_edited_at을 null로).
-- (버그 수정, 사용자 제보) "양도·회수 기능이 작동하지 않는다" — 이 함수가 존재하지 않는 no에
-- update를 걸어도 영향받은 행이 0개일 뿐 에러 없이 조용히 끝났다(puzzle_delete는 미리
-- "select ... for update"로 존재를 확인하는데, 이 함수만 그 확인이 빠져 있었다). 클라이언트는
-- 예외가 안 났으니 "성공"으로 표시했지만 실제로는 아무것도 바뀌지 않았다 — 아직 전역 puzzles
-- 테이블에 없는(공유되지 않은) 퍼즐에서 이 기능을 쓰면 100% 재현됐다. select ... for update로
-- 먼저 존재를 확인해, 없으면 puzzle_delete와 동일하게 명확히 예외를 던진다.
-- (버그 수정, 사용자 제보) "여전히 양도가 안 된다" — profiles.username은 가입 시(handle_new_user)
-- 항상 소문자로 저장되고 다른 모든 아이디 조회(claim_username·friend_request·email_for_username
-- 등)도 lower()로 비교하는데, 이 함수만 btrim만 하고 대소문자를 그대로 비교했다 — 대문자가 하나라도
-- 섞인 아이디(실제 아이디 대부분)를 입력하면 항상 user_not_found로 조용히 실패했다.
create or replace function public.puzzle_reassign_creator(p_no bigint, p_target_username text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_uname text; v_exists boolean;
begin
  if not public.is_content_editor(auth.uid()) then raise exception 'not_authorized'; end if;
  select true into v_exists from public.puzzles where no = p_no for update;
  if not v_exists then raise exception 'puzzle_not_found'; end if;
  if p_target_username is null or btrim(p_target_username) = '' then
    select id, username into v_uid, v_uname from public.profiles where username = 'openchesskr';
    -- (버그 수정, 사용자 재제보) "회수·양도가 성공했다고 뜨는데 실제로는 안 바뀐다" — 양도(else 분기)는
    -- 대상을 못 찾으면 user_not_found로 막았지만, 이 회수 분기는 개발자 계정('openchesskr') 프로필을
    -- 못 찾는 경우를 전혀 검사하지 않았다 — 그러면 v_uid가 null인 채로 아래 update가 그대로 실행돼
    -- creator_uid를 null로 지워버리면서도 예외 없이(=클라이언트에는 "성공"으로) 끝났다. v_creator_uid가
    -- null이면 puzzleCreatorInfo가 "생성자 없음"으로 읽어 화면엔 아무것도 안 바뀐 것처럼 보인다.
    if v_uid is null then raise exception 'dev_account_missing'; end if;
  else
    select id, username into v_uid, v_uname from public.profiles where username = lower(btrim(p_target_username));
    if v_uid is null then raise exception 'user_not_found'; end if;
  end if;
  update public.puzzles set creator_uid = v_uid, creator_username = v_uname, creator_edited_at = null where no = p_no;
end; $$;
grant execute on function public.puzzle_reassign_creator(bigint, text) to authenticated;

-- (v0.4.9 기능, 사용자 요청) FEN 기반 사용자 생성 퍼즐의 이름 변경 — 오프닝 트리에서 이름을 따오는
-- 일반 퍼즐과 달리 FEN 퍼즐은 이름을 지을 오프닝이 없어 생성자가 직접 짓는데, 그 이름을 나중에
-- 고칠 방법이 없었다. 권한·쿨다운 모델은 puzzle_creator_save와 동일(생성자 본인은 1시간에 한 번,
-- 개발자/공동개발자는 언제든), 검열 기준은 move_notes_moderate 트리거와 동일한 금칙어 목록을 그대로
-- 재사용한다(수 설명과 같은 기준).
create or replace function public.puzzle_set_name(p_no bigint, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_creator uuid; v_last timestamptz; v_is_editor boolean; v_norm text; v_word text; v_name text;
  v_words text[] := array[
    '시발','씨발','씨팔','시팔','개새끼','개새기','병신','븅신','좆','좃','자지','보지','걸레년',
    '미친놈','미친년','닥쳐','꺼져','죽어라','죽여버','강간','섹스','야동','포르노',
    'fuck','shit','bitch','asshole','cunt','nigger','nigga','faggot','rape','porn'
  ];
begin
  v_name := btrim(p_name);
  if v_name = '' or char_length(v_name) > 60 then raise exception 'invalid_name'; end if;
  if public.my_deletion_pending() then raise exception 'account restricted'; end if;   -- (v0.9.5 BUG-370)
  v_norm := lower(regexp_replace(v_name, '[^0-9a-zA-Zㄱ-ㆎ가-힣]', '', 'g'));
  foreach v_word in array v_words loop
    if v_norm like '%' || v_word || '%' then raise exception 'name_moderation_blocked'; end if;
  end loop;
  select creator_uid, creator_edited_at into v_creator, v_last from public.puzzles where no = p_no for update;
  if not found then raise exception 'puzzle_not_found'; end if;
  v_is_editor := public.is_content_editor(auth.uid());
  if not v_is_editor then
    if v_creator is null or v_creator <> auth.uid() then raise exception 'not_puzzle_creator'; end if;
    if v_last is not null and now() < v_last + interval '1 hour' then raise exception 'edit_cooldown'; end if;
  end if;
  update public.puzzles set
    data = data || jsonb_build_object('name', v_name),
    creator_edited_at = case when v_is_editor then creator_edited_at else now() end
  where no = p_no;
end; $$;
grant execute on function public.puzzle_set_name(bigint, text) to authenticated;

-- 퍼즐 삭제 (v0.4.2) — 생성자 본인 또는 개발자/공동개발자만. public.puzzles에는 authenticated
-- role에 delete grant가 아예 없으므로(위 섹션 설명 참고 — 이 테이블의 민감한 변경은 전부 이
-- SECURITY DEFINER RPC 계열로만 이뤄진다), 클라이언트가 REST DELETE를 직접 호출해도 늘 거부돼
-- 왔다. 이 RPC가 그 유일한 창구다 — 호출자가 이 퍼즐의 생성자(creator_uid = auth.uid())이거나
-- 개발자/공동개발자일 때만 실제로 행을 지운다.
create or replace function public.puzzle_delete(p_no bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_creator uuid;
begin
  select creator_uid into v_creator from public.puzzles where no = p_no for update;
  if not found then return; end if;
  if not public.is_content_editor(auth.uid()) and (v_creator is null or v_creator <> auth.uid()) then
    raise exception 'not_authorized';
  end if;
  delete from public.puzzles where no = p_no;
end; $$;
grant execute on function public.puzzle_delete(bigint) to authenticated;

-- ============================================================================
-- 21) reviewed_games — 게임 리뷰 고유 URL의 chess.com 대국 캐시 (v0.3.4)
-- ============================================================================
-- 사용자 요청: 리뷰 페이지에 openchess.kr/review/(대국 식별자) 형태의 고유 URL을 붙인다. chess.com
-- 대국은 chess.com이 이미 발급한 숫자 게임 ID를 그대로 식별자로 쓰는데, chess.com 공개 API는 "이
-- ID의 대국 하나"를 바로 조회하는 엔드포인트를 제공하지 않는다(플레이어별 월간 아카이브로만 조회
-- 가능) — 그래서 그 링크를 처음 만든 사람이 아닌 다른 방문자가 딥링크로 열면 원본 대국을 되찾을
-- 방법이 없다. puzzles 테이블과 똑같은 크라우드소싱 방식으로: 어떤 유저든 chess.com 대국을 리뷰로
-- 열면 그 순간 이 테이블에 게임 데이터를 올려 두고(멱등 upsert), 이후 누구든 그 ID로 딥링크를 열면
-- 여기서 그대로 복원한다. FEN 분석·PGN 분석 리뷰는 식별자 자체가 그 내용을 담고 있어(URL만으로
-- 완전히 복원 가능) 이 캐시가 필요 없다.
create table if not exists public.reviewed_games (
  cc_id bigint primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- (v0.3.9 기능) 리뷰 결과 재현성 — analyzeGame은 movetime(벽시계 시간) 기준이라 같은 대국도 다시
-- 분석하면 값이 미세하게 달라질 수 있었다("같은 게임인데 리뷰를 다시 열 때마다 정확도가 다르다"는
-- 신고). 한 번 완결된 분석 결과(analyzeGame의 반환값, {v, result} 형태 — v는 App.jsx의
-- REVIEW_RESULT_CACHE_VERSION과 대조해 채점 로직이 바뀐 뒤의 옛 캐시를 무시하기 위함)를 여기 함께
-- 올려 두고, 이후 누구든 같은 cc_id로 리뷰를 열면 재분석 대신 이 값을 그대로 재사용한다.
alter table public.reviewed_games add column if not exists analysis jsonb;
alter table public.reviewed_games enable row level security;
drop policy if exists "reviewed games read"   on public.reviewed_games;
drop policy if exists "reviewed games insert" on public.reviewed_games;
drop policy if exists "reviewed games update" on public.reviewed_games;
-- (v0.5.7 보안 BUG-023) 예전엔 "조작해도 이득 볼 카운터가 없다"는 판단으로 insert/update를 모두(로그인 없이도) 열어 뒀다 —
-- 그 결과 누구든 REST로 임의 대국의 기보(data)·분석(analysis)을 덮어쓸 수 있었고, 그 대국의 공유 리뷰 링크를 여는 모든 사람에게
-- 조작된 기보·정확도가 보였다. 이제 표에는 읽기만 열고, 쓰기는 아래 두 RPC로만 한다:
--   reviewed_game_put     — 기보는 처음 올린 것이 그대로 남는다(이미 기보가 있으면 무시). 모양·크기 검사.
--   reviewed_analysis_put — 분석은 비어 있거나, 더 새 버전(v)이거나, 같은 버전에서 더 깊은(d) 분석일 때만 바뀐다.
--                           기보가 이미 있으면 분석의 수 개수가 기보와 같아야 한다.
create policy "reviewed games read"   on public.reviewed_games for select using (true);

-- ============================================================================
-- 22) legacy_likes / legacy_like_counts — 유산(Legacy) 블록 좋아요 (사용자 요청)
-- ============================================================================
-- 퍼즐과 달리 유산은 전역 번호가 없고 (등록한 유저 uid, 슬롯 키(예: brilliant/brilliant2))로만
-- 식별된다. puzzle_likes/puzzle_like_toggle과 완전히 같은 패턴(1인 1행 토글 + 집계 테이블)을 쓰되,
-- 집계를 puzzles.likes처럼 원본 테이블 컬럼에 얹을 수 없으므로(유산은 profiles.pub jsonb 안에만
-- 있고, 그 jsonb는 클라이언트가 통째로 덮어쓰는 소유 데이터라 서버가 원자적으로 못 늘림) 좋아요
-- 수만 담는 별도 집계 테이블(legacy_like_counts)을 둔다.
create table if not exists public.legacy_likes (
  owner_uid uuid not null references auth.users(id) on delete cascade,
  slot_key text not null,
  uid uuid not null references auth.users(id) on delete cascade,
  liked_at timestamptz not null default now(),
  primary key (owner_uid, slot_key, uid)
);
alter table public.legacy_likes enable row level security;
drop policy if exists "legacy likes read"   on public.legacy_likes;
drop policy if exists "legacy likes insert" on public.legacy_likes;
drop policy if exists "legacy likes delete" on public.legacy_likes;
create policy "legacy likes read"   on public.legacy_likes for select using (true);
create policy "legacy likes insert" on public.legacy_likes for insert with check (auth.uid() = uid and not public.my_deletion_pending());
create policy "legacy likes delete" on public.legacy_likes for delete using (auth.uid() = uid);
grant select on public.legacy_likes to anon, authenticated;
grant insert, delete on public.legacy_likes to authenticated;

create table if not exists public.legacy_like_counts (
  owner_uid uuid not null references auth.users(id) on delete cascade,
  slot_key text not null,
  likes bigint not null default 0,
  primary key (owner_uid, slot_key)
);
alter table public.legacy_like_counts enable row level security;
drop policy if exists "legacy like counts read" on public.legacy_like_counts;
create policy "legacy like counts read" on public.legacy_like_counts for select using (true);
-- insert/update 권한을 아예 주지 않는다 — puzzles.likes와 동일하게, 오직 아래 SECURITY DEFINER
-- RPC(legacy_like_toggle)만 이 카운터를 바꿀 수 있다.
grant select on public.legacy_like_counts to anon, authenticated;

-- 좋아요 토글 — puzzle_like_toggle과 동일한 패턴(이미 눌렀으면 취소, 아니면 등록).
-- (보안 수정) 처음엔 puzzle_like_toggle을 그대로 본떠 p_uid를 파라미터로 받았는데, 이 함수는
-- SECURITY DEFINER라 그러면 로그인한 아무나 임의의 p_uid를 넣어 "다른 사람 명의로" 좋아요를
-- 토글할 수 있었다(권한 우회) — 행위자를 인자로 받지 않고 auth.uid()에서 직접 가져와, 요청을
-- 보낸 세션의 실제 로그인 유저만 자기 자신 명의로 좋아요를 남길 수 있게 한다.
drop function if exists public.legacy_like_toggle(uuid, text, uuid) cascade;
create or replace function public.legacy_like_toggle(p_owner_uid uuid, p_slot_key text)
returns table(liked boolean, likes bigint) language plpgsql security definer set search_path = public as $$
declare v_likes bigint; v_liked boolean; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if public.my_deletion_pending() then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  if exists (select 1 from public.legacy_likes where owner_uid = p_owner_uid and slot_key = p_slot_key and uid = v_uid) then
    delete from public.legacy_likes where owner_uid = p_owner_uid and slot_key = p_slot_key and uid = v_uid;
    update public.legacy_like_counts set likes = greatest(0, public.legacy_like_counts.likes - 1)
      where owner_uid = p_owner_uid and slot_key = p_slot_key returning public.legacy_like_counts.likes into v_likes;
    v_liked := false;
  else
    insert into public.legacy_likes(owner_uid, slot_key, uid) values (p_owner_uid, p_slot_key, v_uid);
    insert into public.legacy_like_counts(owner_uid, slot_key, likes) values (p_owner_uid, p_slot_key, 1)
    on conflict (owner_uid, slot_key) do update set likes = public.legacy_like_counts.likes + 1
    returning public.legacy_like_counts.likes into v_likes;
    v_liked := true;
  end if;
  return query select v_liked, coalesce(v_likes, 0);
end; $$;
grant execute on function public.legacy_like_toggle(uuid, text) to authenticated;

-- ============================================================================
-- 22-2) legacy_reposts / legacy_repost_counts — 유산 게시물 리포스트 (v0.7.4, 사용자 요청)
-- ============================================================================
-- 남의 유산 게시물을 내 리포스트함에 담는 기능(퍼즐의 리포스트와 같은 개념). 담은 목록 자체는 내 비공개 진행 정보(progress.savedLegacies)에 있고,
-- 이 표는 "몇 명이 리포스트했는가"를 세기 위한 것이다. legacy_likes/legacy_like_toggle과 같은 패턴(1인 1행 토글 + 집계 표 + SECURITY DEFINER RPC).
-- 내 게시물은 리포스트할 수 없고, 주인의 공개 프로필(pub.legacies)에 실제로 있는 게시물 아이디만 받는다.
create table if not exists public.legacy_reposts (
  owner_uid uuid not null references auth.users(id) on delete cascade,
  slot_key text not null,
  uid uuid not null references auth.users(id) on delete cascade,
  reposted_at timestamptz not null default now(),
  primary key (owner_uid, slot_key, uid)
);
alter table public.legacy_reposts enable row level security;
drop policy if exists "legacy reposts read" on public.legacy_reposts;
create policy "legacy reposts read" on public.legacy_reposts for select using (true);
grant select on public.legacy_reposts to anon, authenticated;
-- insert/delete 권한은 주지 않는다 — 오직 아래 RPC만 이 표와 집계를 바꾼다.

create table if not exists public.legacy_repost_counts (
  owner_uid uuid not null references auth.users(id) on delete cascade,
  slot_key text not null,
  reposts bigint not null default 0,
  primary key (owner_uid, slot_key)
);
alter table public.legacy_repost_counts enable row level security;
drop policy if exists "legacy repost counts read" on public.legacy_repost_counts;
create policy "legacy repost counts read" on public.legacy_repost_counts for select using (true);
grant select on public.legacy_repost_counts to anon, authenticated;

drop function if exists public.legacy_repost_toggle(uuid, text) cascade;
create or replace function public.legacy_repost_toggle(p_owner_uid uuid, p_slot_key text)
returns table(reposted boolean, reposts bigint) language plpgsql security definer set search_path = public as $$
declare v_count bigint; v_on boolean; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if public.my_deletion_pending() then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  if p_owner_uid is null or p_slot_key is null or p_slot_key !~ '^[a-z][a-z0-9]{0,23}$' then raise exception 'bad legacy'; end if;
  if p_owner_uid = v_uid then raise exception 'cannot repost own legacy'; end if;
  if exists (select 1 from public.legacy_reposts where owner_uid = p_owner_uid and slot_key = p_slot_key and uid = v_uid) then
    delete from public.legacy_reposts where owner_uid = p_owner_uid and slot_key = p_slot_key and uid = v_uid;
    update public.legacy_repost_counts set reposts = greatest(0, public.legacy_repost_counts.reposts - 1)
      where owner_uid = p_owner_uid and slot_key = p_slot_key returning public.legacy_repost_counts.reposts into v_count;
    v_on := false;
  else
    -- 새로 담을 때만 그 게시물이 주인의 공개 프로필에 실제로 있는지 확인한다(없는 아이디로 집계를 부풀리지 못하게). 담은 것을 풀 때는 확인하지 않는다.
    if not exists (select 1 from public.profiles where id = p_owner_uid and jsonb_typeof(pub->'legacies') = 'object' and (pub->'legacies') ? p_slot_key) then
      raise exception 'legacy not found';
    end if;
    insert into public.legacy_reposts(owner_uid, slot_key, uid) values (p_owner_uid, p_slot_key, v_uid);
    insert into public.legacy_repost_counts(owner_uid, slot_key, reposts) values (p_owner_uid, p_slot_key, 1)
    on conflict (owner_uid, slot_key) do update set reposts = public.legacy_repost_counts.reposts + 1
    returning public.legacy_repost_counts.reposts into v_count;
    v_on := true;
  end if;
  return query select v_on, coalesce(v_count, 0);
end; $$;
grant execute on function public.legacy_repost_toggle(uuid, text) to authenticated;
grant select on public.reviewed_games to anon, authenticated;
revoke insert, update on public.reviewed_games from anon, authenticated;
create or replace function public.reviewed_game_put(p_cc_id bigint, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_moves jsonb := coalesce(p_data -> 'moves', p_data -> 'sans');
begin
  if p_cc_id is null or p_cc_id <= 0 or p_data is null or jsonb_typeof(p_data) <> 'object' then return false; end if;
  if v_moves is null or jsonb_typeof(v_moves) <> 'array' or jsonb_array_length(v_moves) = 0 or jsonb_array_length(v_moves) > 1000 then return false; end if;
  if pg_column_size(p_data) > 200000 then return false; end if;
  insert into public.reviewed_games(cc_id, data) values (p_cc_id, p_data)
  on conflict (cc_id) do update set data = excluded.data
    where public.reviewed_games.data is null or public.reviewed_games.data = '{}'::jsonb;  -- 분석이 먼저 올라와 기보만 비어 있던 행만 채운다
  return true;
end; $$;
revoke all on function public.reviewed_game_put(bigint, jsonb) from public;
grant execute on function public.reviewed_game_put(bigint, jsonb) to anon, authenticated;
create or replace function public.reviewed_analysis_put(p_cc_id bigint, p_analysis jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_row public.reviewed_games; v_n int; v_len int;
  v_new_v int := (p_analysis ->> 'v')::int; v_new_d int := coalesce((p_analysis ->> 'd')::int, 0);
begin
  if p_cc_id is null or p_cc_id <= 0 or p_analysis is null or v_new_v is null then return false; end if;
  if jsonb_typeof(p_analysis #> '{result,moves}') is distinct from 'array' then return false; end if;
  if pg_column_size(p_analysis) > 1000000 then return false; end if;
  v_n := jsonb_array_length(p_analysis #> '{result,moves}');
  select * into v_row from public.reviewed_games where cc_id = p_cc_id for update;
  -- (v0.7.0 보안 BUG-115) 서버가 검증해 저장한 기보가 있는 대국에만 분석을 붙인다(기보 없는 번호에 분석만 먼저 올려 선점하는 것 방지).
  v_len := jsonb_array_length(coalesce(v_row.data -> 'moves', v_row.data -> 'sans', '[]'::jsonb));
  if not found or v_len = 0 or v_len <> v_n then return false; end if;
  -- 분석의 각 수(SAN)가 저장된 기보의 같은 순번 수와 같아야 한다(+ # ! ? 표기는 무시) — 다른 대국의 분석을 붙일 수 없다.
  if exists (
    select 1 from jsonb_array_elements(p_analysis #> '{result,moves}') with ordinality a(m, i)
    join jsonb_array_elements(coalesce(v_row.data -> 'moves', v_row.data -> 'sans')) with ordinality g(m, i) on g.i = a.i
    where regexp_replace(a.m ->> 'san', '[+#!?]', '', 'g') is distinct from regexp_replace(g.m #>> '{}', '[+#!?]', '', 'g')
  ) then return false; end if;
  if v_row.analysis is not null and not (
    v_new_v > coalesce((v_row.analysis ->> 'v')::int, 0)
    or (v_new_v = coalesce((v_row.analysis ->> 'v')::int, 0) and v_new_d > coalesce((v_row.analysis ->> 'd')::int, 0))
  ) then return false; end if;
  update public.reviewed_games set analysis = p_analysis where cc_id = p_cc_id;
  return true;
end; $$;
revoke all on function public.reviewed_analysis_put(bigint, jsonb) from public;
grant execute on function public.reviewed_analysis_put(bigint, jsonb) to anon, authenticated;

-- ============================================================================
-- N) presence — OpenChess 실시간 접속 여부(Discord 스타일 초록 점) + 마지막 접속 시각
-- ============================================================================
-- 로그인해 있는 동안 클라이언트가 주기적으로(약 25초) touch_presence()를 호출해 이 행을 최신화한다.
-- 프로필·친구 목록은 last_seen이 최근(약 90초 이내)이면 "온라인"으로, 아니면 "n분 전 접속"으로 보여준다.
create table if not exists public.presence (
  uid uuid primary key references auth.users(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.presence enable row level security;
drop policy if exists "presence select all" on public.presence;
create policy "presence select all" on public.presence for select using (true);
grant select on public.presence to anon, authenticated;
-- 쓰기는 이 RPC로만 허용한다(SECURITY DEFINER) — auth.uid()로 본인 행만 갱신 가능, 테이블 직접
-- insert/update 권한은 아무에게도 주지 않는다.
drop function if exists public.touch_presence() cascade;
create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.presence(uid, last_seen) values (auth.uid(), now())
  on conflict (uid) do update set last_seen = now();
end; $$;
grant execute on function public.touch_presence() to authenticated;
-- (신규 기능) 사용자 요청 — 친구가 /play가 아니라 어떤 화면에 있든 접속 상태가 실시간으로 뜨도록,
-- presence 변경을 클라이언트가 postgres_changes로 즉시 받을 수 있게 publication에 등록한다(위 8),
-- N+1) 섹션과 같은 이유 — 이 테이블은 그 두 섹션보다 나중에 추가돼 여기서 별도로 등록해야 한다).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'presence') then
    alter publication supabase_realtime add table public.presence;
  end if;
end $$;

-- (v0.9.1, 사용자 요청) 지금 하는 일 — 채팅방 위쪽의 "퍼즐 푸는 중" 같은 상태. 접속 여부(presence)는 누구나 보지만, 무엇을 하는지는 본인과 친구만 본다(차단한 사이 제외).
-- 종류는 아래 목록만 받는다(자유로운 글은 저장하지 않는다). 앱의 목록은 src/lib/myActivity.js ACTIVITY_KINDS이고 scripts/check-activity.mjs가 둘을 비교한다.
create table if not exists public.presence_activity (
  uid uuid primary key references auth.users(id) on delete cascade,
  kind text,
  updated_at timestamptz not null default now()
);
alter table public.presence_activity enable row level security;
revoke all on public.presence_activity from public, anon, authenticated;
grant select on public.presence_activity to authenticated;
drop policy if exists "activity select friends" on public.presence_activity;
create policy "activity select friends" on public.presence_activity for select using (
  auth.uid() = uid
  or (exists (select 1 from public.friend_edges fe where fe.status = 'accepted'
        and ((fe.from_uid = auth.uid() and fe.to_uid = presence_activity.uid) or (fe.to_uid = auth.uid() and fe.from_uid = presence_activity.uid)))
      and not public.chat_blocked_between(auth.uid(), presence_activity.uid))
);
create or replace function public.set_presence_activity(p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if p_kind is not null and p_kind not in ('puzzle', 'daily', 'lesson', 'review', 'analysis', 'dex', 'bot', 'pvp', 'deckmate', 'coord', 'knight', 'attack', 'rush') then raise exception 'invalid activity'; end if;
  if public.rate_limit_hit('activity:' || auth.uid(), 40, 60) then return; end if;
  insert into public.presence_activity(uid, kind, updated_at) values (auth.uid(), p_kind, now())
  on conflict (uid) do update set kind = excluded.kind, updated_at = now();
end; $$;
revoke all on function public.set_presence_activity(text) from public, anon;
grant execute on function public.set_presence_activity(text) to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'presence_activity') then
    alter publication supabase_realtime add table public.presence_activity;
  end if;
end $$;

-- ============================================================================
-- N+1) pvp_queue / pvp_games — /play 페이지의 OpenChess 사용자 간 실시간 대국(빠른 매칭)
-- ============================================================================
-- 매칭 대기열. 클라이언트는 이 테이블을 직접 읽거나 쓰지 않고(테이블 자체엔 아무 권한도 주지 않는다)
-- 오직 아래 SECURITY DEFINER RPC로만 드나든다.
create table if not exists public.pvp_queue (
  uid uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pvp_queue enable row level security;
-- (정책을 하나도 만들지 않는다 = anon/authenticated의 직접 접근을 전부 차단. RPC는 SECURITY DEFINER라
-- RLS를 우회해 정상 동작한다.)
-- (신규 기능) 사용자 요청 — 타임 컨트롤별로 대기열을 나눈다("초기시간(초)-증가시간(초)" 형식, 예:
-- "600-0"=10|0). 같은 타임 컨트롤끼리만 짝짓는다.
alter table public.pvp_queue add column if not exists time_control text not null default '600-0';
-- (v0.4.8 기능) v0.5.0 예정인 보드 위 오리지널 미니게임 PvP를 대비 — 같은 game_type끼리만 짝짓는다.
-- 지금은 'chess'뿐이라 실질적인 매칭 동작은 바뀌지 않는다.
alter table public.pvp_queue add column if not exists game_type text not null default 'chess';

-- 대국 기록. sans(둔 수순, SAN 배열)는 pvp_move RPC로만 늘어난다. 참가자 본인만 select 가능 —
-- Realtime(postgres_changes) 구독도 이 RLS를 그대로 따르므로, 남의 대국 이벤트는 애초에 전달되지 않는다.
create table if not exists public.pvp_games (
  id bigserial primary key,
  white_uid uuid references auth.users(id) on delete set null,
  black_uid uuid references auth.users(id) on delete set null,
  sans jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active','white_won','black_won','draw','aborted')),
  result_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- (v0.7.7 BUG-065) 한 사람이 탈퇴해도 상대의 대국 기록(기보)은 남긴다 — 참가자 칸은 cascade(행 삭제)가 아니라 set null(탈퇴한 쪽 칸만 비움).
--  진행 중인 대국은 탈퇴 말소(_erase_account) 직전에 기권 처리되므로, 칸이 빈 대국은 늘 끝난 대국이다. 아래 check가 이를 못 박아 재대결·매칭이
--  빈 칸으로 새 대국을 만들지 못하게 한다. 두 사람 모두 탈퇴해 양쪽이 다 빈 대국은 _erase_account가 지운다.
alter table public.pvp_games alter column white_uid drop not null;
alter table public.pvp_games alter column black_uid drop not null;
alter table public.pvp_games drop constraint if exists pvp_games_white_uid_fkey;
alter table public.pvp_games add constraint pvp_games_white_uid_fkey foreign key (white_uid) references auth.users(id) on delete set null;
alter table public.pvp_games drop constraint if exists pvp_games_black_uid_fkey;
alter table public.pvp_games add constraint pvp_games_black_uid_fkey foreign key (black_uid) references auth.users(id) on delete set null;
alter table public.pvp_games drop constraint if exists pvp_games_active_has_players;
alter table public.pvp_games add constraint pvp_games_active_has_players check (status <> 'active' or (white_uid is not null and black_uid is not null));
alter table public.pvp_games enable row level security;
drop policy if exists "pvp games select own" on public.pvp_games;
create policy "pvp games select own" on public.pvp_games for select using (auth.uid() = white_uid or auth.uid() = black_uid);
grant select on public.pvp_games to authenticated;
-- (신규 기능) 봇/실시간 대국 모두 타임 컨트롤을 고를 수 있게 — pvp_queue와 같은 "초-증가초" 형식.
-- 매칭된 두 클라이언트가 서로 다른 값을 로컬에서 고르는 사고를 막기 위해, 실제 클럭은 이 서버
-- 값(대기열이면 매칭 당시 time_control, 초대면 초대한 사람이 고른 값)을 그대로 따른다.
alter table public.pvp_games add column if not exists time_control text not null default '600-0';
-- (v0.5.1 기능) 시간 초과(플래그) 좀비 대국 근본 수정 — 체크메이트/스테일메이트는 pvp_finish_verified가
-- sans만으로 서버가 독립 검증할 수 있지만, "시간이 다 됐다"는 sans만으로는 계산할 수 없다(실제 경과한
-- 벽시계 시간이 필요). 그래서 각 진영의 남은 시간(ms)과 그 값이 마지막으로 맞춰진 시각을 서버에
-- 권위 있게 들고 다니게 한다 — 매 수(pvp_move)마다 "그 사이 실제로 지난 시간"만큼 두는 쪽의 남은
-- 시간에서 빼고 증가시간을 더해 갱신한다. 이러면 클라이언트의 로컬 시계를 전혀 신뢰하지 않고도(양쪽
-- 다 사라져도) 서버 스스로 "지금 이 순간 정말 시간이 다 됐는지"를 계산할 수 있다 — 아래 pvp_check_flag
-- 참고. 시계가 없는 게임(0-0, 코드/나이트 미니게임 매칭 등)은 둘 다 null로 남아 이 로직 전체를 건너뛴다.
alter table public.pvp_games add column if not exists white_ms integer;
alter table public.pvp_games add column if not exists black_ms integer;
alter table public.pvp_games add column if not exists clock_synced_at timestamptz not null default now();
-- (v0.4.7 기능, 사용자 요청) 합의 무승부 제안 — null이면 제안 없음, 값이 있으면 그 uid가 상대에게
-- 무승부를 제안해 응답을 기다리는 중이라는 뜻. 어느 한쪽이 일방적으로 무승부를 선언할 수는 없고
-- (아래 pvp_draw_accept 참고), 수를 두면(pvp_move) 자동으로 취소된다.
alter table public.pvp_games add column if not exists draw_offered_by uuid references auth.users(id) on delete set null;
-- (v0.4.7 기능, 사용자 요청) 재대결 제안 — draw_offered_by와 같은 패턴. rematch_game_id는 제안이
-- 수락돼 실제로 새 대국이 만들어지면 그 새 행의 id를 가리킨다 — 양쪽 클라이언트 모두 이 (끝난) 대국
-- 행을 실시간 구독하고 있으므로, rematch_game_id가 채워지는 순간을 보고 자동으로 새 대국으로
-- 넘어간다(별도 알림 폴링 없이).
alter table public.pvp_games add column if not exists rematch_offered_by uuid references auth.users(id) on delete set null;
alter table public.pvp_games add column if not exists rematch_game_id bigint references public.pvp_games(id) on delete set null;
-- (v0.4.8 기능) v0.5.0 예정인 보드 위 오리지널 미니게임 PvP를 대비 — 매칭/초대/재대결이 만드는 새
-- 대국이 모두 이 값을 물려받게 해서, 나중에 새 게임 타입이 추가돼도 서로 다른 타입끼리 잘못 매칭되지
-- 않게 한다. 지금은 모든 행이 'chess'뿐이라 실질적인 동작 변화는 없다.
alter table public.pvp_games add column if not exists game_type text not null default 'chess';
-- (v0.5.4) 미니게임 레이팅 — rated면 끝날 때 두 사람의 미니게임 레이팅이 바뀐다(랜덤 매칭만 true).
-- rating_delta는 끝나는 순간 트리거(_minigame_on_game_end)가 채운다: {"w":{"before":1200,"after":1216},"b":{...}}.
alter table public.pvp_games add column if not exists rated boolean not null default false;
alter table public.pvp_games add column if not exists rating_delta jsonb;
comment on column public.pvp_games.sans is
  '수순 토큰 배열 — game_type이 ''chess''일 때만 SAN 문자열이다. 다른 game_type이 추가되면 그 타입
   전용 인코딩을 담는 불투명한 배열로 취급할 것(하위 호환을 위해 컬럼명은 그대로 둔다).';
-- 위 8) Realtime 섹션과 동일한 이유로, 매칭·수·대국 종료를 실시간으로 받으려면 이 테이블도
-- supabase_realtime publication에 포함되어야 한다(신규 테이블이라 이 파일 앞부분의 8) 섹션이 실행될
-- 때는 아직 존재하지 않으므로 여기서 별도로 등록한다).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pvp_games') then
    alter publication supabase_realtime add table public.pvp_games;
  end if;
end $$;

-- 대기열 합류 — 이미 나를 기다리는 상대가 있으면 즉시 짝지어 대국을 만들고 그 행을 반환, 없으면
-- 나를 대기열에 넣고 null을 반환한다(그 뒤 pvp_games에 대한 Realtime 구독으로 매칭을 통보받는다).
-- 재접속 시 이미 진행 중인 내 대국이 있으면(새로고침 등으로 대기열 재합류를 눌렀을 때) 그 대국을
-- 그대로 돌려준다.
-- (신규 기능) 사용자 요청 — 타임 컨트롤 인자 추가, 같은 타임 컨트롤끼리만 짝짓는다.
-- (버그 수정, 사용자 제보) 클라이언트가 대국을 끝까지 진행하지 못하고 사라지면(브라우저를 그냥
-- 닫거나, 예전 버전에서 대국이 봇 모드로 잘못 시작돼 pvp_finish가 한 번도 불리지 않는 등) 그
-- pvp_games 행은 status='active'로 영원히 남는다 — 위 "재접속 시 그대로 돌려준다" 로직이 이런
-- 좀비 대국까지 무조건 즉시 돌려주는 바람에, 랜덤 매칭을 눌러도 대기 화면 한 번 못 보고 곧장 응답
-- 없는 상대와 매칭된 것처럼 보이는 문제가 있었다. 최근에 실제로 움직임이 있었던 대국만 "재접속"으로
-- 보고 그대로 돌려주고, 그보다 오래된 대국은 중단 처리한 뒤 정상적으로 대기열에 합류시킨다.
-- (시도했다가 되돌림, 보안 검토) 이 기준을 2분에서 10초로 줄여, 체크메이트가 난 대국을 패자 쪽이
-- 미처 보고하지 못하고 나간 경우 승자가 "대국 상대 찾기"를 다시 눌러도 오래 막히지 않게 하려 했다.
-- 하지만 이 기준은 대칭적이다 — "내 대국이 오래 조용하면 좀비로 보고 정리한다"는 규칙은 지금 지고
-- 있는 쪽에게도 그대로 적용된다. 시간제어가 있는 대국에서는 상대 차례일 때 몇 초쯤 조용한 게 정상인데,
-- 10초는 지고 있는 쪽이 그 몇 초를 그냥 기다렸다가 "대국 상대 찾기"를 눌러 자기 대국을 스스로
-- aborted로 만들어 패배를 회피하기에 충분히 짧은 시간이었다(원래 2분은 그렇게 하기엔 대국 시계상
-- 손해가 너무 커서 사실상 쓸모없는 회피 수단이었다). 서버가 sans를 직접 재생해 "정말 조용한 것"과
-- "정말 끝난 것"을 구분하지 않는 한 안전한 기준을 고를 수 없어 원래의 2분으로 되돌린다.
-- (버그 수정, 사용자 제보) 대기 중(pvpWaiting)에는 클라이언트가 white_uid/black_uid 두 realtime
-- 구독 각각의 5초 안전망 폴백으로 이 함수를 다시 부른다 — 둘 다 같은 조건에서 켜지므로 사실상 거의
-- 동시에 같은 사용자가 이 함수를 두 번 동시 호출하는 셈이었다. 예전엔 "delete → insert" 방식이라,
-- 두 호출이 겹치면(한쪽이 커밋되기 전에 다른 쪽이 이미 없는 걸 보고 각자 insert를 시도) uid 기본키
-- 충돌로 한쪽 호출이 그대로 에러를 내며 실패했다(클라이언트에는 "대기열 합류에 실패했어요"로 보임 —
-- 즉시 패배 버그를 고치고 나서야 대기 화면이 5초 넘게 유지되며 처음 드러난 문제). insert를
-- "on conflict (uid) do update"로 바꿔, 같은 사용자가 거의 동시에 여러 번 불러도 항상 안전하게
-- 자기 자리만 갱신하도록(경쟁 상태 자체가 없도록) 한다.
-- (v0.5.1 기능) 위 시계 컬럼을 채우는 헬퍼 — time_control("초기시간-증가시간")의 초기시간 부분을
-- ms로 변환한다. 초기시간이 0이거나 형식이 이상하면(코드/나이트 미니게임의 "0-0" 등) null을 돌려줘
-- "이 대국엔 서버 시계가 없다"는 뜻으로 쓴다.
create or replace function public._pvp_initial_ms(p_time_control text)
returns integer language sql immutable as $$
  select case
    when split_part(coalesce(p_time_control, ''), '-', 1) ~ '^[0-9]+$'
      and split_part(p_time_control, '-', 1)::int > 0
    then split_part(p_time_control, '-', 1)::int * 1000
    else null
  end;
$$;

-- (v0.5.1 기능) 시간 초과를 서버가 독립적으로 확정하는 핵심 로직 — pvp_move·pvp_check_flag·
-- pvp_queue_join(재접속 시 좀비 판정)이 모두 이 함수 하나를 공유한다. 대국 행을 for update로 잠근 뒤,
-- 지금 둘 차례인 진영의 남은 시간을 "마지막으로 시계를 맞춘 시각(clock_synced_at) 이후 실제로 지난
-- 시간"만큼 깎아 계산해, 0 이하면 그 자리에서 상대 승리로 확정한다(클라이언트가 무엇을 주장하든
-- 상관없이 서버에 저장된 타임스탬프만으로 계산하므로 어느 쪽이 불러도, 심지어 참가자가 아닌 시스템
-- 경로가 불러도 안전하다). 아직 시간이 남아 있거나 애초에 서버 시계가 없는 대국(white_ms/black_ms가
-- null)이면 대국을 그대로 돌려준다.
create or replace function public._pvp_resolve_timeout(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_game public.pvp_games; v_ply int; v_white_turn boolean; v_elapsed_ms bigint; v_mover_ms int;
begin
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found or v_game.status <> 'active' or v_game.white_ms is null or v_game.black_ms is null then
    return v_game;
  end if;
  v_ply := jsonb_array_length(v_game.sans);
  v_white_turn := (v_ply % 2) = 0;
  v_mover_ms := case when v_white_turn then v_game.white_ms else v_game.black_ms end;
  v_elapsed_ms := extract(epoch from (now() - v_game.clock_synced_at)) * 1000;
  if v_mover_ms - v_elapsed_ms > 0 then return v_game; end if;
  -- (v0.9.5, BUG-377) 상대에게 킹만 남았으면 이길 방법이 없으므로 무승부여야 한다. 그러나 pvp_move는 수가 합법인지 확인하지 않아 기보의 x는 꾸며 낼 수 있다.
  --  그래서 여기서는 무승부로 정하지 않고, 그럴 가능성(시간이 다 된 쪽의 x가 15번 이상)이 있을 때만 30초 동안 확정을 미룬다. 그사이 api/pvp-finish.js(action "flag")가
  --  chess.js로 재생해 _pvp_finish_flag로 확정한다. 30초가 지나면 원래대로 시간패다(대국이 묶이지 않는다).
  if v_game.game_type = 'chess' and v_elapsed_ms - v_mover_ms < 30000
     and (select count(*) from jsonb_array_elements_text(v_game.sans) with ordinality s(san, n) where s.san like '%x%' and ((s.n % 2) = 1) = v_white_turn) >= 15 then
    return v_game;
  end if;
  update public.pvp_games
    set status = case when v_white_turn then 'black_won' else 'white_won' end,
        result_reason = 'timeout', updated_at = now()
    where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public._pvp_resolve_timeout(bigint) to authenticated;

-- (v0.5.1 기능) 실시간 대국 화면이 주기적으로(그리고 자기 쪽 로컬 시계가 0에 닿는 순간) 불러 "정말
-- 시간이 다 됐는지"를 서버에 확인·확정 요청한다. pvp_finish와 달리 자기 승리 선언 금지 가드가 없다 —
-- 위 _pvp_resolve_timeout이 클라이언트가 넘긴 값을 전혀 쓰지 않고 서버에 저장된 시계만으로 계산하므로
-- 누가 불러도(이긴 쪽·진 쪽·참가자가 아닌 사람 누구든) 결과가 같다(악용 여지가 없다).
-- (기능7 대비, 코드 리뷰 수정) 처음엔 참가자만 부를 수 있게 막아 뒀는데, 그러면 관전 모드에서
-- "참가자 둘 다 탭을 닫아 아무도 부르지 않는 채로 시간이 다 되는" 경우 서버가 영영 그 사실을
-- 확정하지 못해(관전 화면도 이 함수를 부를 수 없으니) 관전자 화면 시계가 0:00에서 멈춘 채 대국은
-- 계속 'active'로 남는다. 위 주석대로 이 함수는 애초에 "누가 불러도 안전"하게 설계됐으므로, 참가자
-- 제한을 없애 로그인한 누구나(관전자 포함) 불러 시간 초과를 확정할 수 있게 한다.
drop function if exists public.pvp_check_flag(bigint) cascade;
create or replace function public.pvp_check_flag(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if not exists (select 1 from public.pvp_games where id = p_game_id) then raise exception 'game not found'; end if;
  return public._pvp_resolve_timeout(p_game_id);
end; $$;
grant execute on function public.pvp_check_flag(bigint) to authenticated;

-- (v0.9.5, BUG-380, 사용자 결정) 시계가 없는 실시간 대전(미니게임)에서 2분 넘게 자리를 비우면 자동으로 패배한다.
--  대전 화면이 20초마다 pvp_heartbeat로 접속 중임을 알리고, 마지막 소식이 2분을 넘긴 쪽이 진다. 둘 다 떠났으면 먼저 떠난 쪽이 진다.
--  소식을 pvp_games에 적으면 20초마다 두 사람에게 실시간 변경 알림이 가므로 따로 둔다. 브라우저는 이 표를 직접 읽거나 쓰지 못한다(정책 없음).
create table if not exists public.pvp_presence (
  game_id bigint not null references public.pvp_games(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (game_id, uid)
);
alter table public.pvp_presence enable row level security;
revoke all on public.pvp_presence from anon, authenticated;
create or replace function public._pvp_resolve_absent(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_game public.pvp_games; v_w timestamptz; v_b timestamptz;
begin
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found or v_game.status <> 'active' or v_game.white_ms is not null or v_game.game_type = 'chess' then return v_game; end if;
  v_w := (select seen_at from public.pvp_presence where game_id = p_game_id and uid = v_game.white_uid);
  v_b := (select seen_at from public.pvp_presence where game_id = p_game_id and uid = v_game.black_uid);
  if least(coalesce(v_w, v_game.created_at), coalesce(v_b, v_game.created_at)) > now() - interval '2 minutes' then return v_game; end if;
  -- 이미 승부가 난 대전이면 그 점수로 끝낸다(이긴 사람이 결과 확정 전에 나갔다고 지면 안 된다)
  --  점수를 계산하다 오류가 나도(망가진 기록) 자리를 비운 판정은 그대로 한다. 오류를 그냥 두면 떠난 쪽이 상대를 끝나지 않는 대전에 묶어 둘 수 있다.
  begin
  if v_game.game_type = 'attack' then v_game := public.attack_finish(p_game_id);
  elsif v_game.game_type = 'knight' then v_game := public.knight_resolve_round(p_game_id);
  elsif v_game.game_type = 'rush' then v_game := public.rush_resolve_round(p_game_id);
  elsif v_game.game_type = 'coord' and jsonb_array_length(v_game.sans) >= 15 and (v_game.sans -> -1 ->> 'winner') is not null then v_game := public.coord_finish(p_game_id);
  end if;
  exception when others then
    select * into v_game from public.pvp_games where id = p_game_id;
  end;
  if v_game.status <> 'active' then delete from public.pvp_presence where game_id = p_game_id; return v_game; end if;
  -- 데크메이트의 카드 내기는 서버를 거쳐 와 누가 냈는지 아래 트리거가 모른다. 진행된 대전이면 화면을 열었던 것으로 본다.
  if v_game.game_type = 'deckmate' and jsonb_array_length(v_game.sans) >= 2 then v_w := coalesce(v_w, v_game.created_at); v_b := coalesce(v_b, v_game.created_at); end if;
  -- 한 번도 들어오지 않은 사람이 있으면(대기열에 이름만 남은 채 매칭됨) 승패 없이 중단
  update public.pvp_games set status = case when v_w is null or v_b is null or v_w = v_b then 'aborted' when v_w < v_b then 'black_won' else 'white_won' end,
      result_reason = v_game.game_type || '_forfeit', updated_at = now()
    where id = p_game_id returning * into v_game;
  delete from public.pvp_presence where game_id = p_game_id;
  return v_game;
end; $$;
-- 접속 신호를 일부러 보내지 않으면서 대전만 하는 화면도 들어온 것으로 센다: 참가자의 동작으로 기록(sans)이 바뀌면 소식으로 적는다
create or replace function public._pvp_note_presence()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() in (new.white_uid, new.black_uid) then
    insert into public.pvp_presence(game_id, uid, seen_at) values (new.id, auth.uid(), now())
      on conflict (game_id, uid) do update set seen_at = now() where pvp_presence.seen_at > now() - interval '2 minutes';   -- 2분 넘게 비운 사람이 한 번 움직여 기록을 지우지 못하게
  end if;
  return null;
end; $$;
drop trigger if exists pvp_games_note_presence on public.pvp_games;
create trigger pvp_games_note_presence after update of sans on public.pvp_games for each row
  when (new.status = 'active' and new.game_type <> 'chess' and new.white_ms is null and new.sans is distinct from old.sans) execute function public._pvp_note_presence();
create or replace function public.pvp_heartbeat(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  -- 먼저 판정하고 나서 소식을 적는다: 2분 넘게 비웠다가 돌아온 사람이 방금 온 것으로 바뀌어 상대를 지게 만들지 못한다
  v_game := public._pvp_resolve_absent(p_game_id);
  if v_game.status = 'active' then
    insert into public.pvp_presence(game_id, uid, seen_at) values (p_game_id, v_me, now()) on conflict (game_id, uid) do update set seen_at = now();
  end if;
  return v_game;
end; $$;
grant execute on function public.pvp_heartbeat(bigint) to authenticated;

drop function if exists public.pvp_queue_join() cascade;
drop function if exists public.pvp_queue_join(text) cascade;
-- (v0.4.8 기능) p_game_type 인자 추가 — 같은 time_control이면서 같은 game_type인 상대끼리만 짝짓는다.
-- (v0.5.1 버그 수정) 재접속 시 "최근" 대국인지 판단하기 전에 먼저 _pvp_resolve_timeout으로 그 대국이
-- 실제로 시간 초과되지 않았는지부터 서버 시계 기준으로 확정한다 — 예전엔 updated_at 2분 경과 여부라는
-- 무딘 침묵 기준 하나로만 좀비를 판정해, 시간제어가 긴 대국(예: 60|30)에서 상대가 정상적으로 오래
-- 생각 중이어도 좀비로 오판하거나(v0.4.5에서 좁혀 고침), 반대로 진짜 시간 초과가 났는데도 상대가
-- 결과를 보고하지 못하고 사라지면(탭을 닫는 등) 승자가 다시 매칭을 시도할 때마다 계속 그 끝난 대국으로
-- 되돌아가는(README v0.4.5 "다음 버전으로 미룬다"던 항목) 문제가 있었다. 이제 시간제어가 있는 대국은
-- 침묵 시간을 추측하는 대신 서버 시계로 정말 끝났는지를 먼저 확정하므로, 그 즉시 status가 바뀌어
-- 아래 "이미 active가 아니면" 분기를 타고 곧장 새 매칭으로 넘어간다. 시계가 없는 대국·아직 시간이
-- 남은 대국에는 기존 2분 침묵 기준을 그대로 안전망으로 둔다.
create or replace function public.pvp_queue_join(p_time_control text default '600-0', p_game_type text default 'chess')
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_other uuid; v_game public.pvp_games; v_w uuid; v_b uuid;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if public.my_deletion_pending() then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  select * into v_game from public.pvp_games
    where status = 'active' and (white_uid = v_me or black_uid = v_me)
    order by created_at desc limit 1;
  if found then
    v_game := public._pvp_resolve_timeout(v_game.id);
    if v_game.status = 'active' then
      -- (v0.9.5, BUG-379) 시계가 있는 대국은 중단시키지 않는다. 지는 쪽이 2분 넘게 생각한 뒤 상대 찾기를 눌러 레이팅 손실 없이 끝낼 수 있었다. 시계가 다 되면 결과가 정해진다.
      if v_game.white_ms is not null and v_game.black_ms is not null then return v_game; end if;
      -- (BUG-380) 시계 없는 미니게임은 중단시키지 않고 자리를 비운 쪽을 가려 끝낸다. 아직 아무도 2분을 넘기지 않았으면 그 대전으로 돌아간다.
      if v_game.game_type <> 'chess' then
        v_game := public._pvp_resolve_absent(v_game.id);
        if v_game.status = 'active' then
          insert into public.pvp_presence(game_id, uid, seen_at) values (v_game.id, v_me, now()) on conflict (game_id, uid) do update set seen_at = now();   -- 대전을 돌려받았으면 들어온 것
          return v_game;
        end if;
      else
        if v_game.updated_at > now() - interval '2 minutes' then return v_game; end if;
        update public.pvp_games set status = 'aborted', updated_at = now() where id = v_game.id;
      end if;
    end if;
  end if;
  -- (v0.9.5, BUG-380) 기다리는 화면은 몇 초마다 이 함수를 다시 불러 created_at을 새로 고친다. 90초 넘게 그대로면 탭을 닫고 떠난 것이므로 짝짓지 않고 지운다.
  delete from public.pvp_queue where created_at < now() - interval '90 seconds' and uid <> v_me;
  select uid into v_other from public.pvp_queue
    where uid <> v_me and time_control = p_time_control and game_type = p_game_type
      and not public.chat_blocked_between(v_me, uid)   -- (v0.9.5 BUG-371) 어느 쪽이든 차단했으면 짝짓지 않는다(정지, 탈퇴 유예도)
    order by created_at asc limit 1 for update skip locked;
  if v_other is null then
    insert into public.pvp_queue(uid, time_control, game_type) values (v_me, p_time_control, p_game_type)
      on conflict (uid) do update set time_control = excluded.time_control, game_type = excluded.game_type, created_at = now();
    return null;
  end if;
  delete from public.pvp_queue where uid = v_me;
  delete from public.pvp_queue where uid = v_other;
  if random() < 0.5 then v_w := v_me; v_b := v_other; else v_w := v_other; v_b := v_me; end if;
  -- (v0.5.4) 랜덤 매칭만 레이팅 대전(rated)이다 — 친구 도전·재대결은 전적만 남고 레이팅은 그대로.
  -- (v0.6.1) 일반 체스 랜덤 매칭도 레이팅 대전이다(예전엔 미니게임만).
  insert into public.pvp_games(white_uid, black_uid, time_control, game_type, white_ms, black_ms, clock_synced_at, rated)
    values (v_w, v_b, p_time_control, p_game_type, public._pvp_initial_ms(p_time_control), public._pvp_initial_ms(p_time_control), now(), true)
    returning * into v_game;
  -- (BUG-380) 짝을 만든 사람은 대전을 바로 받으므로 들어온 것으로 적는다(접속 신호를 일부러 보내지 않고 무효로 만들지 못하게)
  if v_game.game_type <> 'chess' then insert into public.pvp_presence(game_id, uid) values (v_game.id, v_me) on conflict (game_id, uid) do nothing; end if;
  return v_game;
end; $$;
grant execute on function public.pvp_queue_join(text, text) to authenticated;

drop function if exists public.pvp_queue_leave() cascade;
create or replace function public.pvp_queue_leave()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  delete from public.pvp_queue where uid = auth.uid();
end; $$;
grant execute on function public.pvp_queue_leave() to authenticated;

-- 수 두기 — 서버는 "지금이 내 차례인지"만 확인하고(합법성 자체는 클라이언트가 이미 검증한 SAN을
-- 신뢰한다 — 앱 전반의 퍼즐·리뷰 채점과 같은 신뢰 모델), sans 배열에 이어 붙인다.
-- (v0.5.1 버그 수정) 좀비 대국 근본 수정의 일부 — 수를 두기 전에 먼저 _pvp_resolve_timeout으로 내가
-- 이미 시간 초과된 상태는 아닌지부터 서버 시계로 확인한다. 이 함수 호출 자체가 (시간 초과라면) 상태를
-- 확정하는 update를 커밋하므로, 그 직후 곧장 raise exception으로 넘어가면 안 된다 — plpgsql에서 예외는
-- "이 함수 호출 전체"를 하나의 (암시적) 트랜잭션으로 보고 롤백시키기 때문에, 방금 _pvp_resolve_timeout이
-- 커밋해 둔 시간 초과 확정까지 함께 지워져 버려(실제로 재현 확인 — 시간 초과 후 아무 수나 다시 시도하면
-- "game not active" 예외로 실패하는 건 맞지만 그 대국이 조용히 다시 active로 되돌아가 있었다) 결국 아무도
-- 결과를 확정하지 못하는 좀비 대국이 그대로 남았다. 그래서 "이미 (내가 손대기 전부터) 끝나 있던 대국"과
-- "방금 내가 확정한 시간 초과"를 구분한다 — 전자만 기존처럼 예외를 던지고(잃을 상태 변화가 없으므로
-- 안전), 후자는 예외 없이 그 결과를 그대로 반환해 커밋을 보존한다.
drop function if exists public.pvp_move(bigint, text) cascade;
create or replace function public.pvp_move(p_game_id bigint, p_san text)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_pre public.pvp_games; v_game public.pvp_games; v_ply int; v_white_turn boolean; v_expected uuid;
        v_inc_sec int; v_elapsed_ms bigint; v_mover_ms int; v_remaining_ms int;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_pre from public.pvp_games where id = p_game_id;
  if not found then raise exception 'game not found'; end if;
  if v_pre.status <> 'active' then raise exception 'game not active'; end if;
  -- (v0.8.7 BUG-262) 체스 대국 전용 — 미니게임 대국(sans가 게임별 인코딩)에 SAN 문자열을 끼워 넣어 기록을 망가뜨리지 못하게 한다.
  if v_pre.game_type <> 'chess' then raise exception 'wrong game type'; end if;
  v_game := public._pvp_resolve_timeout(p_game_id);
  if v_game.status <> 'active' then return v_game; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  v_ply := jsonb_array_length(v_game.sans);
  v_white_turn := (v_ply % 2) = 0;
  v_expected := case when v_white_turn then v_game.white_uid else v_game.black_uid end;
  if v_me <> v_expected then raise exception 'not your turn'; end if;
  -- (v0.4.7 기능) 수를 두면 대기 중이던 무승부 제안은 자동으로 취소된다(표준적인 체스 클라이언트
  -- 동작과 동일 — 제안을 무시하고 그냥 다음 수를 두면 그 제안은 무효가 된다).
  if v_game.white_ms is not null and v_game.black_ms is not null then
    v_inc_sec := coalesce(nullif(split_part(v_game.time_control, '-', 2), '')::int, 0);
    v_mover_ms := case when v_white_turn then v_game.white_ms else v_game.black_ms end;
    v_elapsed_ms := extract(epoch from (now() - v_game.clock_synced_at)) * 1000;
    if v_mover_ms - v_elapsed_ms <= 0 then return v_game; end if;   -- (v0.9.5, BUG-377) 시간은 다 됐고 결과 확인만 기다리는 중: 더 둘 수 없다
    v_remaining_ms := greatest(v_mover_ms - v_elapsed_ms, 0) + (v_inc_sec * 1000);
    update public.pvp_games set
        sans = sans || to_jsonb(p_san), draw_offered_by = null, updated_at = now(),
        white_ms = case when v_white_turn then v_remaining_ms else v_game.white_ms end,
        black_ms = case when v_white_turn then v_game.black_ms else v_remaining_ms end,
        clock_synced_at = now()
      where id = p_game_id returning * into v_game;
  else
    update public.pvp_games set sans = sans || to_jsonb(p_san), draw_offered_by = null, updated_at = now()
      where id = p_game_id returning * into v_game;
  end if;
  return v_game;
end; $$;
grant execute on function public.pvp_move(bigint, text) to authenticated;

-- 기권/무승부 등 대국 종료 — 참가자만, 진행 중인 대국만 종료할 수 있다.
-- (보안 수정) 처음엔 참가자면 아무 상태나 넣을 수 있었다 — 예를 들어 지고 있는 쪽이
-- pvp_finish(id, 'white_won')을 자기가 백이라는 이유만으로 그대로 호출해 실제로 이기지 않고도
-- "내가 이겼다"고 서버에 우겨 넣을 수 있었다(권한 우회). 체크메이트/스테일메이트는 양쪽 클라이언트가
-- 같은 sans 배열로 동일하게 계산하므로 결과가 협상 대상이 아니다 — 그래서 "내가 이겼다"를 스스로
-- 선언하는 것만 막는다: 자신을 패자(또는 무승부·중단)로 보고하는 것만 허용하고, 승자 쪽 클라이언트의
-- 중복 호출은 조용히 실패해도 무방하다(패자 쪽 호출 하나만 성공하면 충분 — 클라이언트는 이미 실패를
-- 무시하도록 되어 있다). 무승부는 "제안"이 아니라 실제 수순에서 객관적으로 계산되는 상태라 양쪽 모두
-- 그대로 허용한다.
-- (시도했다가 되돌림, 보안 검토) 한때 이 가드에 p_objective 플래그를 추가해, 체크메이트를 당한 쪽의
-- 클라이언트가 결과 보고 전에 탭을 닫아버리는 경우에도 "이긴 쪽"이 대신 결과를 확정할 수 있게 하려
-- 했었다. 하지만 pvp_move가 SAN 합법성 자체를 검증하지 않는(위 설명대로 클라이언트가 이미 검증했다고
-- "신뢰"만 하는) 구조라, p_objective=true는 결국 클라이언트가 "이 결과는 객관적이다"라고 스스로 주장하는
-- 값에 불과했다 — 악의적인 클라이언트가 pvp_move로 조작된(불법인) 수순을 넣어 스스로 승리하는 가짜
-- 체크메이트를 만든 뒤 pvp_finish(id, '내_승리', true)를 그대로 불러 즉시 승리를 우겨 넣을 수 있는,
-- 이 가드가 애초에 막으려던 것과 정확히 같은 종류의 권한 우회였다(보안 리뷰에서 지적됨). 이 RPC
-- 자체(브라우저가 anon/authenticated로 직접 호출)에는 그런 검증을 안전하게 넣을 방법이 없어 원래
-- 가드로 되돌린다 — 대신 아래 pvp_finish_verified + api/pvp-finish.js가 진짜 해결책이다.
drop function if exists public.pvp_finish(bigint, text, boolean) cascade;
create or replace function public.pvp_finish(p_game_id bigint, p_status text)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_my_win_status text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_status not in ('white_won','black_won','draw','aborted') then raise exception 'invalid status'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  v_my_win_status := case when v_me = v_game.white_uid then 'white_won' else 'black_won' end;
  if p_status = v_my_win_status then raise exception 'cannot self-declare victory'; end if;
  -- (v0.8.7 BUG-262) 기권(상대 승리)만 받는다. 'draw'·'aborted'를 열어 두면 지고 있는 쪽이 레이팅 대국을 일방적으로 무승부(레이팅 이득)나
  --  중단(레이팅 변동 없음)으로 끝낼 수 있었다. 객관적인 무승부(스테일메이트·3회 동형)는 api/pvp-finish.js(pvp_finish_verified)가,
  --  합의 무승부는 pvp_draw_accept가, 좀비 대국 중단은 pvp_queue_join이 서버 안에서 처리한다(check-pvp-guards).
  if p_status <> (case when v_me = v_game.white_uid then 'black_won' else 'white_won' end) then raise exception 'only resignation allowed'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set status = p_status, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_finish(bigint, text) to authenticated;

-- (v0.4.7 기능, 사용자 요청) 합의 무승부 — 위 pvp_finish는 자기 승리 선언만 막을 뿐 'draw'는 누구든
-- 그대로 통과시키므로(스테일메이트·3회 동형 반복처럼 "객관적으로 계산되는" 무승부 전용), 그걸 그대로
-- 써서 한쪽이 일방적으로 무승부를 강제하게 둘 수는 없다. 대신 제안(draw_offered_by만 기록)과 실제
-- 종료(상대만 수락 가능)를 분리한 별도 RPC 세 개를 둔다.
drop function if exists public.pvp_draw_offer(bigint) cascade;
create or replace function public.pvp_draw_offer(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set draw_offered_by = v_me, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_draw_offer(bigint) to authenticated;

-- 상대가 제안한 무승부를 수락한다 — 내가 방금 스스로 제안한 것(draw_offered_by = 나)은 수락할 수 없다.
drop function if exists public.pvp_draw_accept(bigint) cascade;
create or replace function public.pvp_draw_accept(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  if v_game.draw_offered_by is null or v_game.draw_offered_by = v_me then raise exception 'no pending draw offer from opponent'; end if;
  update public.pvp_games set status = 'draw', draw_offered_by = null, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_draw_accept(bigint) to authenticated;

-- 무승부 제안을 거절하거나(상대가 부름) 스스로 취소한다(제안한 쪽이 다시 부름) — 참가자면 누가
-- 불러도 그냥 제안을 지운다.
drop function if exists public.pvp_draw_decline(bigint) cascade;
create or replace function public.pvp_draw_decline(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  update public.pvp_games set draw_offered_by = null, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_draw_decline(bigint) to authenticated;

-- (v0.4.7 기능, 사용자 요청) 재대결 — 결과 팝업의 "재대결" 버튼. 무승부 제안과 달리 게임이 이미
-- 끝난(status<>'active') 뒤에 걸리고, 수락되면 진짜로 새 pvp_games 행을 만들어 이어 붙인다. 두
-- 참가자가 서로 도전할 필요 없이(랜덤 매칭 상대는 친구가 아닐 수 있어 pvp_invite_friend를 쓸 수
-- 없다) 방금 그 대국 자체에 제안 상태(rematch_offered_by)를 기록해 두는 방식.
-- (동시성) "제안"과 "수락"을 굳이 분리하지 않고 이 함수 하나로 합친다 — 이미 상대가 먼저 제안해
-- 두었다면 내가 다시 부르는 순간 그 자리에서 곧바로 새 대국을 만든다(=수락). 두 사람이 "재대결"을
-- 정확히 동시에 눌러도 이 함수 전체가 그 대국 행에 대한 for update 잠금 안에서 실행되므로, 먼저
-- 잠금을 얻은 호출이 rematch_offered_by를 자신으로 세우고, 그 다음 잠금을 얻은 호출은 이미 상대로
-- 채워진 값을 보고 즉시 새 대국을 만든다 — 두 클라이언트 중 누가 실시간 이벤트를 먼저 받는지와
-- 무관하게 항상 정확히 한 번만 새 대국이 만들어진다. 이미 만들어진 뒤(rematch_game_id가 있음)의
-- 중복 호출(재클릭·경합)은 그 기존 대국을 그대로 돌려준다.
drop function if exists public.pvp_rematch_offer(bigint) cascade;
create or replace function public.pvp_rematch_offer(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_new public.pvp_games; v_w uuid; v_b uuid;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status = 'active' then raise exception 'game still active'; end if;
  if v_game.rematch_game_id is null and public.chat_blocked_between(v_game.white_uid, v_game.black_uid) then raise exception 'blocked'; end if;   -- (v0.9.5 BUG-371)
  if v_game.rematch_game_id is not null then
    select * into v_new from public.pvp_games where id = v_game.rematch_game_id;
    return v_new;
  end if;
  if v_game.rematch_offered_by is null or v_game.rematch_offered_by = v_me then
    update public.pvp_games set rematch_offered_by = v_me, updated_at = now() where id = p_game_id returning * into v_game;
    return v_game;
  end if;
  -- 상대가 이미 제안해 둔 상태에서 내가 불렀다 = 수락. 진영은 뒤바꿔(맞바꿈) 새 대국을 만든다.
  if random() < 0.5 then v_w := v_game.white_uid; v_b := v_game.black_uid; else v_w := v_game.black_uid; v_b := v_game.white_uid; end if;
  insert into public.pvp_games(white_uid, black_uid, time_control, game_type, white_ms, black_ms, clock_synced_at)
    values (v_w, v_b, v_game.time_control, v_game.game_type, public._pvp_initial_ms(v_game.time_control), public._pvp_initial_ms(v_game.time_control), now())
    returning * into v_new;
  update public.pvp_games set rematch_offered_by = null, rematch_game_id = v_new.id, updated_at = now() where id = p_game_id;
  return v_new;
end; $$;
grant execute on function public.pvp_rematch_offer(bigint) to authenticated;

-- 재대결 제안을 거절하거나(상대가 부름) 스스로 취소한다(제안한 쪽이 다시 부름).
drop function if exists public.pvp_rematch_decline(bigint) cascade;
create or replace function public.pvp_rematch_decline(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  update public.pvp_games set rematch_offered_by = null, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_rematch_decline(bigint) to authenticated;

-- (v0.4.5 기능, 사용자 요청) pvp_finish의 자기 승리 선언 금지 가드를 브라우저에서 직접 우회할 방법은
-- 없지만("체크메이트 여부"를 클라이언트가 주장하는 값 그대로 믿을 수 없다는 게 핵심 문제), 서버 쪽
-- (브라우저가 아닌) 신뢰할 수 있는 실행 환경이라면 sans를 실제 체스 규칙 엔진(chess.js)으로 재생해
-- 그 결과가 진짜 맞는지 독립적으로 검증할 수 있다 — 그러면 "클라이언트 주장을 믿는다"는 문제 자체가
-- 사라진다. api/pvp-finish.js(Vercel 서버리스 함수)가 그 검증을 chess.js로 수행한 뒤에만 이 함수를
-- 호출한다. 이 함수는 자기 승리 선언 가드가 아예 없다 — 그래도 안전한 이유는 authenticated에는 실행
-- 권한을 주지 않고 service_role에만 줘서, SUPABASE_SERVICE_ROLE_KEY(Vercel 서버 환경변수로만 존재,
-- 브라우저 번들에는 절대 포함되지 않는다)를 쥔 그 서버리스 함수만 호출할 수 있기 때문이다 — 브라우저는
-- 이 함수의 존재 자체를 REST API로 발견할 수는 있어도 PostgREST가 role 기준으로 실행을 거부한다.
drop function if exists public.pvp_finish_verified(bigint, text) cascade;
create or replace function public.pvp_finish_verified(p_game_id bigint, p_status text)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_game public.pvp_games;
begin
  if p_status not in ('white_won','black_won','draw') then raise exception 'invalid status'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set status = p_status, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.pvp_finish_verified(bigint, text) to service_role;
-- (v0.9.5, BUG-377) 시간 초과 확정(서버 전용). api/pvp-finish.js가 기보를 재생해 "상대에게 킹만 남았는가"(p_bare)를 넘긴다. 시계는 여기서 다시 확인하고,
--  재생한 뒤 수가 더 두어졌으면(p_ply) 아무것도 하지 않는다.
create or replace function public._pvp_finish_flag(p_game_id bigint, p_ply int, p_bare boolean)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_game public.pvp_games; v_white_turn boolean;
begin
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.status <> 'active' or v_game.game_type <> 'chess' or v_game.white_ms is null or v_game.black_ms is null or jsonb_array_length(v_game.sans) <> p_ply then return v_game; end if;
  v_white_turn := (p_ply % 2) = 0;
  if (case when v_white_turn then v_game.white_ms else v_game.black_ms end) - extract(epoch from (now() - v_game.clock_synced_at)) * 1000 > 0 then return v_game; end if;
  update public.pvp_games set status = case when p_bare then 'draw' when v_white_turn then 'black_won' else 'white_won' end, result_reason = 'timeout', updated_at = now()
    where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
revoke all on function public._pvp_finish_flag(bigint, int, boolean) from public, anon, authenticated;
grant execute on function public._pvp_finish_flag(bigint, int, boolean) to service_role;

-- ============================================================================
-- N+2) puzzles 공개/비공개 — 퍼즐 생성 마법사 4단계 + 퍼즐 풀이 카드 2페이지(생성자 권한 박스)에서
-- 설정/수정한다.
-- ============================================================================
-- 기존 "puzzles read" 정책(using(true))은 비공개 퍼즐도 아무나 읽을 수 있게 두므로, 아래에서 이
-- 컬럼을 감안해 다시 만든다. is_public은 data(jsonb, 누구나 update 가능)가 아니라 별도 컬럼으로
-- 둔다 — data에 넣으면 위 puzzles update(data) grant가 열려 있어 아무나 남의 퍼즐을 비공개로
-- 바꿀 수 있게 된다. 이 컬럼은 REST 직접 update grant를 주지 않고, 아래 puzzle_set_visibility
-- RPC(SECURITY DEFINER)로만 바뀐다.
alter table public.puzzles add column if not exists is_public boolean not null default true;
drop policy if exists "puzzles read" on public.puzzles;
create policy "puzzles read" on public.puzzles for select using (
  is_public or auth.uid() = creator_uid or public.am_content_editor()
);

-- 생성자 본인(또는 개발자/공동개발자)만 공개 여부를 바꿀 수 있다 — puzzle_creator_save와 달리
-- 1시간 편집 주기와 무관하게(내용을 바꾸는 게 아니라 노출 여부만 바꾸는 것이므로) 언제든 호출 가능.
drop function if exists public.puzzle_set_visibility(bigint, boolean) cascade;
create or replace function public.puzzle_set_visibility(p_no bigint, p_public boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_creator uuid; v_data jsonb; v_key text; v_len int; v_cnt int; v_max int;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_public and public.my_deletion_pending() then raise exception 'account restricted'; end if;   -- (v0.9.5 BUG-374) 숨기기는 정지 중에도 된다
  select creator_uid, data into v_creator, v_data from public.puzzles where no = p_no for update;
  if not found then raise exception 'puzzle not found'; end if;
  if v_creator is distinct from auth.uid() and not public.is_content_editor(auth.uid()) then
    raise exception 'not authorized';
  end if;
  -- (v0.7.7 보안) 게임 끝내기 퍼즐을 공개로 바꿀 때 중복 방지 규칙(api/puzzle-share.js·src/lib/matePuzzle.js)을 다시 적용한다 —
  --  비공개로 올렸다가 공개로 바꿔 같은 체크메이트 장면의 상한(2개)·"더 긴 퍼즐만" 규칙을 우회하지 못하게. 같은 장면의 다른 공개 퍼즐을 잠그고 센다.
  v_key := v_data ->> 'mateKey';
  if p_public and v_key is not null and v_key <> '' then
    v_len := coalesce(nullif(v_data ->> 'mateLen', '')::int, 0);
    perform pg_advisory_xact_lock(hashtext('mate:' || v_key));   -- 같은 장면의 판정을 한 번에 하나씩(동시 요청 경쟁 방지)
    select count(*), coalesce(max(nullif(data ->> 'mateLen', '')::int), 0) into v_cnt, v_max
      from public.puzzles where data ->> 'mateKey' = v_key and no <> p_no and is_public;
    if v_cnt > 0 and (v_max >= v_len or v_cnt >= 2) then raise exception 'duplicate_mate'; end if;
  end if;
  update public.puzzles set is_public = p_public where no = p_no;
end; $$;
grant execute on function public.puzzle_set_visibility(bigint, boolean) to authenticated;

-- (v0.7.0 보안 BUG-110, P1) 퍼즐 공유(첫 발견자가 서버에 올리기·다른 사람이 테마 태그 합치기)의 유일한 쓰기 경로.
--  · 없는 퍼즐(또는 카운터만 먼저 생긴 data={} 빈 행): 누구나(게스트 포함) 올릴 수 있다. 크기 상한 있음.
--  · 이미 내용이 있는 퍼즐: 개발자/공동개발자만 data 전체를 바꿀 수 있고, 그 외에는 themes 배열에 허용된 테마를 합치는 것만 된다
--    (퍼즐 본문·생성자·카운터는 건드릴 수 없다). 라인 편집은 puzzle_creator_save가 따로 맡는다.
-- 퍼즐 번호 = 퍼즐 id의 FNV-1a 32비트 해시 % 900000 + 100000 (src/app/common.jsx puzzleNo와 같은 식, id는 ASCII). 번호와 id가 안 맞는 올리기를 거부해
-- 아무 번호나 임의 내용으로 선점하는 것을 막는다(실제 id에 가짜 내용을 올리는 것까지는 서버가 엔진 없이 판별할 수 없다 — BUGS.md BUG-121).
create or replace function public.puzzle_no_of(p_id text)
returns bigint language plpgsql immutable set search_path = public as $$
declare h bigint := 2166136261; i int;
begin
  if p_id is null or p_id = '' or p_id ~ '[^\x01-\x7f]' then return null; end if;
  for i in 1..length(p_id) loop
    h := ((h # ascii(substr(p_id, i, 1))) * 16777619) % 4294967296;
  end loop;
  return h % 900000 + 100000;
end; $$;
revoke all on function public.puzzle_no_of(text) from public;
grant execute on function public.puzzle_no_of(text) to anon, authenticated, service_role;
-- (v0.7.0 보안 BUG-121) 브라우저가 부르던 puzzle_share_put은 없앴다 — 서버 API(/api/puzzle-share)가 chess.js로 퍼즐의 시작 위치·정답 트리 수순이 합법인지 확인한 뒤에만
-- 이 함수를 service_role로 부른다(p_actor = 올린 사람, 비로그인이면 null).
drop function if exists public.puzzle_share_put(bigint, jsonb, boolean) cascade;
drop function if exists public.puzzle_share_put_verified(uuid, bigint, jsonb, boolean) cascade;
create or replace function public.puzzle_share_put_verified(p_actor uuid, p_no bigint, p_data jsonb, p_public boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_exists boolean; v_themes jsonb;
begin
  if p_no is null or p_no <= 0 then raise exception 'invalid puzzle'; end if;
  if p_actor is not null and exists (select 1 from public.profiles pr where pr.id = p_actor and pr.deletion_scheduled_at is not null) then raise exception 'account deletion pending'; end if;   -- (v0.7.7 BUG-136)
  -- (v0.9.5 BUG-370) 정지 중이거나, 운영자가 지운 내 퍼즐을 다시 올리는 경우
  --  (BUG-374) 지운 퍼즐은 누가 올리든 막는다. 올린 사람만 보면 로그아웃하거나 다른 계정으로 같은 퍼즐을 되살릴 수 있었다. 개발자는 되살릴 수 있다.
  if p_actor is not null and public._account_suspended(p_actor) then raise exception 'account restricted'; end if;
  if exists (select 1 from public.removed_puzzles r where r.no = p_no) then
    if p_actor is null or not public.is_content_editor(p_actor) then raise exception 'account restricted'; end if;
    delete from public.removed_puzzles where no = p_no;   -- 개발자가 되살리면 보통 퍼즐로 돌아간다
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'invalid data'; end if;
  if length(p_data::text) > 300000 then raise exception 'data too large'; end if;
  if public.puzzle_no_of(p_data ->> 'id') is distinct from p_no then raise exception 'puzzle number does not match id'; end if;
  p_data := p_data - 'qtree';   -- (v0.8.7 5단계) 다시 분류본은 puzzle_quiz_save_verified로만 쓴다(올리는 사람이 임의 정리본으로 라인 수를 정하지 못하게)
  if p_actor is null then p_public := true; end if;   -- 비로그인은 비공개로 올릴 수 없다(비공개 지정으로 남의 번호를 숨겨 선점하는 것 방지)
  -- (v0.7.0 BUG-112) 올리기 속도 제한: 로그인 사용자당 분당 30회, 비로그인은 전체 합쳐 분당 30회.
  if public.rate_limit_hit(case when p_actor is null then 'share:anon' else 'share:' || p_actor end, 30, 60) then raise exception 'rate limited'; end if;
  select data into v_old from public.puzzles where no = p_no for update;
  v_exists := found;
  -- (BUG-121) 같은 번호에 이미 다른 id의 퍼즐이 있으면(번호 충돌) 합치지도 덮어쓰지도 않고 거부한다 — 충돌을 일부러 만들어 남의 퍼즐 테마를 오염시키지 못하게.
  if v_exists and v_old is not null and v_old ? 'id' and (v_old ->> 'id') is distinct from (p_data ->> 'id') then raise exception 'collision'; end if;
  -- (v0.7.7 보안) 게임 끝내기 중복 규칙을 DB 안에서도 잠금 아래 다시 판정한다(api/puzzle-share.js의 사전 조회와 같은 규칙: 공개 + 올리는 사람 본인 비공개 기준,
  --  같은 장면에 같거나 더 긴 퍼즐이 있거나 이미 2개면 거부). p_data를 실제로 쓰는 모든 경로(새 행·빈 행 채우기·개발자 교체) 앞에서 한 번 판정한다 — 테마 합치기만 하는 경로는 본문을 쓰지 않는다.
  --  장면별 advisory lock으로 동시에 올리는 경쟁을 막는다. 같은 번호(자기 자신)는 세지 않는다.
  if coalesce(p_data ->> 'mateKey', '') <> ''
     and (not v_exists or v_old is null or v_old = '{}'::jsonb or (p_actor is not null and public.is_content_editor(p_actor))) then
    perform pg_advisory_xact_lock(hashtext('mate:' || (p_data ->> 'mateKey')));
    if exists (
      select 1 from (select count(*) as n, coalesce(max(nullif(data ->> 'mateLen', '')::int), 0) as mx
                     from public.puzzles where data ->> 'mateKey' = p_data ->> 'mateKey' and no <> p_no and (is_public or creator_uid = p_actor)) x
      where x.n > 0 and (x.mx >= coalesce(nullif(p_data ->> 'mateLen', '')::int, 0) or x.n >= 2)
    ) then raise exception 'duplicate_mate'; end if;
  end if;
  if not v_exists then
    -- (v0.7.7 보안) 로그인 사용자가 올리면 생성자를 같은 문장에서 기록한다(나중에 따로 선점하던 사이 빈틈을 줄임)
    insert into public.puzzles(no, data, is_public, creator_uid) values (p_no, p_data, coalesce(p_public, true), p_actor) on conflict (no) do nothing;
    return;
  end if;
  if v_old is null or v_old = '{}'::jsonb then
    -- (v0.7.7 보안) 카운터만 먼저 생긴 빈 행을 채울 때도 생성자·공개 여부를 새 행과 같게 기록한다
    update public.puzzles set data = p_data, creator_uid = coalesce(creator_uid, p_actor), is_public = coalesce(p_public, true) where no = p_no;
  elsif p_actor is not null and public.is_content_editor(p_actor) then
    update public.puzzles set data = p_data where no = p_no;
  else
    -- (v0.7.7 보안) 이미 저장된 테마는 그대로 두고(서버가 확인한 'checkmate' 포함), 새로 들어온 테마는 합칠 수 있는 것만 받는다.
    --  'checkmate'는 합치기로 새로 붙일 수 없다 — 서버가 체크메이트를 확인한 첫 저장(새 행)에서만 붙는다.
    --  (v0.8.3) 퍼즐 테마는 'sacrifice'·'checkmate' 두 가지만 남았다 — 없앤 'punish'·'advantage'는 남기지도 받지도 않는다.
    select coalesce(jsonb_agg(distinct t), '[]'::jsonb) into v_themes from (
      select t from jsonb_array_elements_text(coalesce(v_old -> 'themes', '[]'::jsonb)) as t where t in ('sacrifice', 'checkmate')
      union
      select t from jsonb_array_elements_text(coalesce(p_data -> 'themes', '[]'::jsonb)) as t where t in ('sacrifice')
    ) x;
    if jsonb_array_length(v_themes) > 0 then
      update public.puzzles set data = data || jsonb_build_object('themes', v_themes) where no = p_no;
    end if;
  end if;
end; $$;
revoke all on function public.puzzle_share_put_verified(uuid, bigint, jsonb, boolean) from public, anon, authenticated;
-- (v0.7.7) 게임 끝내기 퍼즐 중복 방지 — api/puzzle-share.js와 퍼즐 만들기 화면이 같은 체크메이트 장면(data->>'mateKey')의 기존 퍼즐을 찾는다.
create index if not exists idx_puzzles_mate_key on public.puzzles ((data ->> 'mateKey')) where data ? 'mateKey';
grant execute on function public.puzzle_share_put_verified(uuid, bigint, jsonb, boolean) to service_role;

-- (v0.8.8, 사용자 요청) 학습 탭 "추가 학습" 퍼즐 등록 — 카드에 나오는 퍼즐(레슨 퍼즐 은행·Lichess 테마 퍼즐)을 openchesskr 명의의 공개 퍼즐로 넣는다.
--  본문은 서버(api/_lib/studyPuzzles.js)가 자기 자료로만 만들고, 이 함수는 service_role만 부른다. 같은 퍼즐을 다시 넣어도 그대로다(멱등).
--  반환: [{ no, id }] = 그 번호에 지금 있는 퍼즐 id(다른 퍼즐이 있으면 그 id — 부른 쪽이 salt를 붙여 다시 정한다).
drop function if exists public.study_puzzles_put(jsonb) cascade;
create or replace function public.study_puzzles_put(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g jsonb; d jsonb; v_no bigint; v_uid uuid; v_out jsonb := '[]'::jsonb; v_id text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60 then raise exception 'invalid items'; end if;
  select id into v_uid from public.profiles where username = 'openchesskr';
  if v_uid is null then raise exception 'creator missing'; end if;
  for g in select * from jsonb_array_elements(p_items) loop
    d := g -> 'data'; v_no := (g ->> 'no')::bigint;
    if d is null or jsonb_typeof(d) <> 'object' or length(d::text) > 8000 or coalesce(d ->> 'id', '') not like 'study:%'
       or public.puzzle_no_of(d ->> 'id') is distinct from v_no or not coalesce((d -> 'themes') ? 'study', false) then raise exception 'invalid study puzzle'; end if;
    insert into public.puzzles(no, data, is_public, creator_uid, creator_username) values (v_no, d, true, v_uid, 'openchesskr')
      on conflict (no) do update set data = excluded.data, is_public = true, creator_uid = excluded.creator_uid, creator_username = excluded.creator_username
      where public.puzzles.data is null or public.puzzles.data = '{}'::jsonb;   -- 카운터만 먼저 생긴 빈 행만 채운다. 이미 퍼즐이 있으면 건드리지 않는다
    select data ->> 'id' into v_id from public.puzzles where no = v_no;
    v_out := v_out || jsonb_build_object('no', v_no, 'id', v_id);
  end loop;
  return v_out;
end; $$;
revoke all on function public.study_puzzles_put(jsonb) from public, anon, authenticated;
grant execute on function public.study_puzzles_put(jsonb) to service_role;


-- (v0.7.0 보안) 서버리스 함수들이 인스턴스와 상관없이 공유하는 호출 제한 — 고정 창 카운터. service_role 전용.
-- 반환값 true = 제한 초과. 키는 호출하는 서버 코드가 정한다(예: login:ip:<주소>).
create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  n int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
drop function if exists public.rate_limit_hit(text, int, int) cascade;
drop function if exists public.rate_limit_hit(text, int, int, int) cascade;
-- p_cost = 이번 호출이 더하는 횟수(기본 1). 0이면 세지 않고 초과 여부만 보고, 음수면 환불한다(시도 전에 미리 잡고 성공하면 돌려주는 방식에 쓴다).
create or replace function public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int, p_cost int default 1)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_n int;
begin
  if p_key is null or length(p_key) > 200 or p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then raise exception 'invalid args'; end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  if p_cost < -10 or p_cost > 10 then raise exception 'invalid args'; end if;
  if p_cost = 0 then
    select n into v_n from public.rate_limits where key = p_key and window_start = v_start;
    return coalesce(v_n, 0) > p_limit;
  end if;
  -- p_cost < 0 은 앞서 미리 잡아 둔 횟수를 돌려주는 환불(로그인 성공 시). 0 미만으로 내려가지 않는다.
  insert into public.rate_limits(key, window_start, n) values (p_key, v_start, greatest(0, p_cost))
  on conflict (key, window_start) do update set n = greatest(0, public.rate_limits.n + p_cost)
  returning n into v_n;
  if random() < 0.02 then delete from public.rate_limits where window_start < now() - interval '2 days'; end if;
  return v_n > p_limit;
end; $$;
revoke all on function public.rate_limit_hit(text, int, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int, int) to service_role;

-- ============================================================================
-- N+3) pvp_invites — /play "친구와 플레이" 초대(신청/수락/거절)
-- ============================================================================
-- 친구 목록 드롭다운에서 특정 친구를 골라 도전장을 보낸다. 수락되면 pvp_games 행을 새로 만들어
-- game_id에 연결한다 — 이후 진행은 랜덤 매칭과 완전히 같은 pvp_games/pvp_move/pvp_finish 경로를 탄다.
create table if not exists public.pvp_invites (
  id bigserial primary key,
  from_uid uuid not null references auth.users(id) on delete cascade,
  to_uid uuid not null references auth.users(id) on delete cascade,
  time_control text not null default '600-0',
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  game_id bigint references public.pvp_games(id) on delete set null,
  -- (v0.4.8 기능) 수락 시 만들어지는 대국이 물려받을 game_type — v0.5.0 예정인 보드 위 오리지널
  -- 미니게임 PvP를 대비한 선행 정리. 지금은 'chess'뿐이다.
  game_type text not null default 'chess',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- (v0.5.9 BUG-035) game_type은 위 create table 안에만 있어, v0.4.8 이전에 만들어진 기존 프로젝트에서는 이 파일만 다시 실행해도
-- 컬럼이 생기지 않는다(pvp_queue·pvp_games는 따로 add column이 있는데 이 표만 빠져 있었음) — 그러면 pvp_invite_friend가 매번 실패한다.
alter table public.pvp_invites add column if not exists game_type text not null default 'chess';
alter table public.pvp_invites enable row level security;
drop policy if exists "pvp invites select own" on public.pvp_invites;
create policy "pvp invites select own" on public.pvp_invites for select using (auth.uid() = from_uid or auth.uid() = to_uid);
grant select on public.pvp_invites to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pvp_invites') then
    alter publication supabase_realtime add table public.pvp_invites;
  end if;
end $$;

-- 친구에게 도전장 보내기 — 실제로 친구 사이인지(friend_edges, status='accepted')를 서버가 검사한다.
-- (v0.4.4 버그 수정, 사용자 제보) "상대에게 이미 보낸 pending 초대가 있으면 새로 만들지 않고 그
-- 초대를 그대로 돌려준다"는 중복 방지 규칙이, 채팅 "/play n" 명령어를 사실상 먹통으로 만들고
-- 있었다 — 이전에 보낸 초대가 하나라도 응답되지 않은 채 남아 있으면(상대가 놓쳤거나 그냥 무시한
-- 경우가 흔하다) 그 뒤로는 이 함수가 행을 건드리지도, 채팅 메시지를 새로 남기지도 않고 옛 행을
-- 그대로 돌려주기만 해서, 보낸 사람 입장에서는 "/play 3"을 입력해도(입력창은 비워지니 성공한 것
-- 처럼 보이지만) 채팅에 아무것도 새로 남지 않고 받는 사람 화면에도 아무 변화가 없어 "명령어가 안
-- 된다"는 것과 정확히 같은 증상으로 재현됐다. 이제 이미 pending 초대가 있어도 time_control과
-- updated_at을 새 요청으로 갱신하고(받는 쪽 GlobalPvpInviteBanner는 이 테이블을 event:"*"로
-- 구독하므로 update만으로도 다시 뜬다) 채팅에도 매번 새 카드를 남긴다 — 재요청이 항상 눈에 보이게.
drop function if exists public.pvp_invite_friend(uuid, text) cascade;
-- (v0.4.8 기능) p_game_type 인자 추가 — 수락 시 만들어지는 대국이 이 값을 물려받는다.
create or replace function public.pvp_invite_friend(p_to_uid uuid, p_time_control text default '600-0', p_game_type text default 'chess')
returns public.pvp_invites language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_are_friends boolean; v_inv public.pvp_invites;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if v_me = p_to_uid then raise exception 'cannot invite self'; end if;
  -- (v0.6.0) 차단 관계면 도전장 불가.
  if public.chat_blocked_between(v_me, p_to_uid) then raise exception 'blocked'; end if;
  select exists (
    select 1 from public.friend_edges
    where status = 'accepted' and ((from_uid = v_me and to_uid = p_to_uid) or (from_uid = p_to_uid and to_uid = v_me))
  ) into v_are_friends;
  if not v_are_friends then raise exception 'not friends'; end if;
  select * into v_inv from public.pvp_invites where from_uid = v_me and to_uid = p_to_uid and status = 'pending' order by created_at desc limit 1;
  if found then
    update public.pvp_invites set time_control = p_time_control, game_type = p_game_type, updated_at = now() where id = v_inv.id returning * into v_inv;
  else
    insert into public.pvp_invites(from_uid, to_uid, time_control, game_type) values (v_me, p_to_uid, p_time_control, p_game_type) returning * into v_inv;
  end if;
  -- (v0.4.3 기능, 사용자 요청) 전역 알람 박스와 같은 신청을 채팅에도 남긴다 — 이미 여기 친구
  -- 사이임을 확인했고 이 함수 자체가 SECURITY DEFINER라 RLS(친구 사이만 채팅 가능)를 우회해도
  -- 안전하다. (v0.4.4) 기존 초대를 재사용하는 경우에도, 재요청이 실제로 상대에게 전달됐다는 걸
  -- 보낸 사람이 채팅에서 확인할 수 있도록 매번 새 카드를 남긴다.
  insert into public.chat_messages(from_uid, to_uid, body, pvp_invite_id) values (v_me, p_to_uid, '실시간 대국을 신청했어요.', v_inv.id);
  return v_inv;
end; $$;
grant execute on function public.pvp_invite_friend(uuid, text, text) to authenticated;

-- 초대 응답 — 받은 사람(to_uid)만 수락/거절할 수 있다. 수락하면 대국을 만들어 연결한다.
drop function if exists public.pvp_invite_respond(bigint, boolean) cascade;
create or replace function public.pvp_invite_respond(p_invite_id bigint, p_accept boolean)
returns public.pvp_invites language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_inv public.pvp_invites; v_game public.pvp_games; v_w uuid; v_b uuid;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_inv from public.pvp_invites where id = p_invite_id for update;
  if not found then raise exception 'invite not found'; end if;
  if v_me <> v_inv.to_uid then raise exception 'not authorized'; end if;
  if v_inv.status <> 'pending' then return v_inv; end if;
  if p_accept and public.chat_blocked_between(v_inv.from_uid, v_me) then raise exception 'blocked'; end if;   -- (v0.7.7 BUG-136) 한쪽이 탈퇴 유예·차단이면 수락 불가
  if not p_accept then
    update public.pvp_invites set status = 'declined', updated_at = now() where id = p_invite_id returning * into v_inv;
    return v_inv;
  end if;
  if random() < 0.5 then v_w := v_inv.from_uid; v_b := v_inv.to_uid; else v_w := v_inv.to_uid; v_b := v_inv.from_uid; end if;
  insert into public.pvp_games(white_uid, black_uid, time_control, game_type, white_ms, black_ms, clock_synced_at)
    values (v_w, v_b, v_inv.time_control, v_inv.game_type, public._pvp_initial_ms(v_inv.time_control), public._pvp_initial_ms(v_inv.time_control), now())
    returning * into v_game;
  update public.pvp_invites set status = 'accepted', game_id = v_game.id, updated_at = now() where id = p_invite_id returning * into v_inv;
  return v_inv;
end; $$;
grant execute on function public.pvp_invite_respond(bigint, boolean) to authenticated;

-- 초대 취소 — 보낸 사람(from_uid)만, 아직 대기 중일 때만 취소할 수 있다.
drop function if exists public.pvp_invite_cancel(bigint) cascade;
create or replace function public.pvp_invite_cancel(p_invite_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_from uuid; v_status text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select from_uid, status into v_from, v_status from public.pvp_invites where id = p_invite_id for update;
  if not found then return; end if;
  if v_me <> v_from then raise exception 'not authorized'; end if;
  if v_status <> 'pending' then return; end if;
  update public.pvp_invites set status = 'cancelled', updated_at = now() where id = p_invite_id;
end; $$;
grant execute on function public.pvp_invite_cancel(bigint) to authenticated;

-- ============================================================================
-- N+3.2) 앱 푸시 알림 (v0.9.0, 사용자 요청) — 채팅, 친구 요청·수락, 대국 신청·수락
-- ============================================================================
-- 흐름: ① 메시지·친구·도전장이 저장되면 트리거가 push_outbox에 "보낼 알림"을 적는다(받는 사람이 앱을 쓰는 기기를 등록했을 때만).
--       ② 행동한 사람의 브라우저·앱이 서버(api/pvp-finish.js의 push_flush → api/_lib/push.js)를 깨운다. 서버가 그 사람이 만든 것만 꺼내 Firebase로 보낸다.
-- 알림의 종류·받는 사람·보낸 사람은 모두 트리거가 실제 행에서 정하므로 클라이언트가 내용을 꾸밀 수 없다. 채팅 본문은 담지 않는다(보낸 사람 아이디만).
create table if not exists public.push_devices (
  token text primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  locale text not null default 'ko',
  chat boolean not null default true,
  friend boolean not null default true,
  invite boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists idx_push_devices_uid on public.push_devices(uid, updated_at desc);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;
grant all on public.push_devices to service_role;

create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  from_uid uuid not null references auth.users(id) on delete cascade,
  to_uid uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chat', 'invite', 'invite_accepted', 'friend_request', 'friend_accepted', 'feedback_reply')),
  ref bigint,   -- chat: 메시지 id, invite: 도전장 id, invite_accepted: 대국 id, feedback_reply: 의견 id
  created_at timestamptz not null default now()
);
-- (v0.9.7) 종류가 늘어(feedback_reply) 이미 만들어진 표의 조건도 바꾼다.
alter table public.push_outbox drop constraint if exists push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check check (kind in ('chat', 'invite', 'invite_accepted', 'friend_request', 'friend_accepted', 'feedback_reply'));
create index if not exists idx_push_outbox_from on public.push_outbox(from_uid, created_at);
create index if not exists idx_push_outbox_time on public.push_outbox(created_at);
alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from public, anon, authenticated;
grant all on public.push_outbox to service_role;

-- 이 기기를 지금 로그인한 계정의 알림 기기로 등록한다. 같은 기기에서 계정을 바꾸면 주인도 바뀐다. 한 계정에 최근 10대까지.
drop function if exists public.push_register(text, text, text, boolean, boolean, boolean) cascade;
create or replace function public.push_register(p_token text, p_platform text, p_locale text, p_chat boolean, p_friend boolean, p_invite boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_token is null or length(p_token) < 20 or length(p_token) > 4096 or p_platform not in ('android', 'ios') then raise exception 'invalid args'; end if;
  insert into public.push_devices as d (token, uid, platform, locale, chat, friend, invite, updated_at)
    values (p_token, v_me, p_platform, left(coalesce(p_locale, 'ko'), 5), coalesce(p_chat, true), coalesce(p_friend, true), coalesce(p_invite, true), now())
  on conflict (token) do update set uid = excluded.uid, platform = excluded.platform, locale = excluded.locale,
    chat = excluded.chat, friend = excluded.friend, invite = excluded.invite, updated_at = now();
  delete from public.push_devices where uid = v_me and token not in (
    select token from public.push_devices where uid = v_me order by updated_at desc, token limit 10);
end; $$;
grant execute on function public.push_register(text, text, text, boolean, boolean, boolean) to authenticated;

-- 로그아웃한 폰의 등록을 지운다. 연결이 없을 때 로그아웃하면 나중에(이미 로그인이 풀린 뒤) 다시 부르므로 로그인 없이도 부를 수 있다.
-- 토큰은 그 폰만 아는 긴 무작위 값이라, 값을 아는 것 자체가 그 폰이라는 증거다. 할 수 있는 일도 그 폰의 알림을 끊는 것뿐이고 결과를 알려 주지 않는다.
create or replace function public.push_unregister(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_devices where token = p_token;
$$;
grant execute on function public.push_unregister(text) to anon, authenticated;

-- 보낼 알림 적기(내부 전용). 알림 때문에 채팅·친구·대국 자체가 실패하면 안 되므로 오류는 경고만 남긴다.
create or replace function public._push_enqueue(p_from uuid, p_to uuid, p_kind text, p_ref bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_from is null or p_to is null or p_from = p_to then return; end if;
  if not exists (select 1 from public.push_devices where uid = p_to) then return; end if;
  insert into public.push_outbox(from_uid, to_uid, kind, ref) values (p_from, p_to, p_kind, p_ref);
exception when others then raise warning 'push enqueue failed: %', sqlerrm;
end; $$;
revoke all on function public._push_enqueue(uuid, uuid, text, bigint) from public, anon, authenticated;   -- 맨 끝 권한 블록도 막지만, 실행이 중간에 멈춰도 열려 있지 않게

-- 채팅. 대국 신청은 pvp_invite_friend가 채팅 카드를 함께 남기므로 여기서 도전장 알림으로 보낸다(재신청도 매번 카드가 남는다).
-- 알림을 꺼 둔 대화는 보내지 않는다. 대국 신청은 앱 안에서도 대화 알림 끄기와 상관없이 뜨므로 그대로 보낸다.
create or replace function public._push_on_chat()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.share_reward is not null then return new; end if;
  if new.pvp_invite_id is not null then
    perform public._push_enqueue(new.from_uid, new.to_uid, 'invite', new.pvp_invite_id);
  elsif not exists (select 1 from public.chat_conv_prefs where uid = new.to_uid and other_uid = new.from_uid and muted) then
    perform public._push_enqueue(new.from_uid, new.to_uid, 'chat', new.id);
  end if;
  return new;
end; $$;
drop trigger if exists push_on_chat on public.chat_messages;
create trigger push_on_chat after insert on public.chat_messages for each row execute function public._push_on_chat();

create or replace function public._push_on_friend()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then perform public._push_enqueue(new.from_uid, new.to_uid, 'friend_request', null); end if;
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform public._push_enqueue(new.to_uid, new.from_uid, 'friend_accepted', null);
  end if;
  return new;
end; $$;
drop trigger if exists push_on_friend on public.friend_edges;
create trigger push_on_friend after insert or update of status on public.friend_edges for each row execute function public._push_on_friend();

-- 신청한 사람이 앱을 떠나 있어도 수락되는 순간 시계가 흐르므로 바로 알린다.
create or replace function public._push_on_invite()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending' and new.status = 'accepted' then perform public._push_enqueue(new.to_uid, new.from_uid, 'invite_accepted', new.game_id); end if;
  return new;
end; $$;
drop trigger if exists push_on_invite on public.pvp_invites;
create trigger push_on_invite after update of status on public.pvp_invites for each row execute function public._push_on_invite();

-- p_from이 만든 알림을 꺼내면서 지우고, 보낼 기기와 함께 돌려준다(service_role 전용). 지우면서 꺼내므로 동시에 불려도 두 번 가지 않는다.
-- 10분이 지났거나, 그사이 읽은 메시지·취소된 신청·이미 처리된 요청은 보내지 않는다.
drop function if exists public.push_claim(uuid) cascade;
create or replace function public.push_claim(p_from uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_out jsonb;
begin
  delete from public.push_outbox where created_at < now() - interval '1 day';
  with taken as (
    delete from public.push_outbox where from_uid = p_from returning *
  ), live as (
    select distinct on (t.to_uid, t.kind) t.* from taken t
    where t.created_at > now() - interval '10 minutes'
      and case t.kind
        when 'chat' then exists (select 1 from public.chat_messages m where m.id = t.ref and not m.read)
        when 'invite' then exists (select 1 from public.pvp_invites i where i.id = t.ref and i.status = 'pending')
        when 'invite_accepted' then exists (select 1 from public.pvp_games g where g.id = t.ref and g.status = 'active')
        when 'friend_request' then exists (select 1 from public.friend_edges e where e.from_uid = t.from_uid and e.to_uid = t.to_uid and e.status = 'pending')
        when 'feedback_reply' then exists (select 1 from public.user_feedback f where f.id = t.ref and f.uid = t.to_uid and f.reply is not null)
        else exists (select 1 from public.friend_edges e where e.from_uid = t.to_uid and e.to_uid = t.from_uid and e.status = 'accepted') end
    order by t.to_uid, t.kind, t.id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'to', l.to_uid, 'ref', l.ref, 'sender', p.username, 'token', d.token, 'locale', d.locale)), '[]'::jsonb) into v_out
  from live l
  join public.profiles p on p.id = l.from_uid
  join public.push_devices d on d.uid = l.to_uid
    and case when l.kind = 'chat' then d.chat when l.kind in ('invite', 'invite_accepted') then d.invite when l.kind = 'feedback_reply' then true else d.friend end;   -- 의견 답장은 본인이 물은 일의 답이라 종류별 설정이 없다
  return v_out;
end; $$;
revoke all on function public.push_claim(uuid) from public, anon, authenticated;
grant execute on function public.push_claim(uuid) to service_role;

-- ============================================================================
-- N+3.5) 좌표 인지 게임(coord) — 플레이 페이지 "스페셜" 미니게임 PvP #1 (v0.5.0, 사용자 설계)
-- ============================================================================
-- 규칙: 무작위 좌표(칸)가 나타나면 두 참가자 중 먼저 그 칸을 클릭한 쪽이 그 라운드를 가져간다.
-- 총 15라운드, 라운드마다 제한시간(4초) 안에 못 맞히면 아무도 못 가져간 채 다음 라운드로 넘어간다.
-- 15라운드가 끝난 뒤 더 많이 맞힌 쪽이 승리 — 라운드 수가 홀수라 전체 게임이 무승부로 끝나는 경우는
-- 없다. (v0.5.1 변경, 사용자 요청) 라운드에 제한시간이 없다 — 오답을 눌러도(양쪽 다) 그 라운드가
-- 끝나지 않고, 누군가 정답을 맞힐 때까지 계속 진행된다(무승부 라운드 자체가 사라졌다).
--
-- 매칭(대기열 합류·친구 초대)은 기존 pvp_queue_join/pvp_invite_friend(p_game_type='coord')를 그대로
-- 재사용한다 — 그 두 함수는 game_type을 몰라도 되게 이미 일반화돼 있다(대국 행을 만들 뿐, 체스에
-- 특화된 어떤 것도 하지 않는다). pvp_games.sans 컬럼(주석에 이미 "game_type별 불투명한 인코딩을
-- 담는 배열로 취급할 것"이라 명시돼 있다)에 이 게임만의 라운드 기록을 담는다:
--   [{ "sq": "e4", "revealedAt": <timestamptz>, "winner": "w"|"b"|null, "resolvedAt": <timestamptz>|null }, ...]
-- 체스 전용인 pvp_move(턴 검증)·pvp_finish(자기 승리 선언 금지 가드)는 이 게임의 규칙과 맞지 않아
-- 쓰지 않는다 — 대신 아래 세 함수만 쓴다. coord_finish는 클라이언트의 주장을 전혀 신뢰하지 않고
-- sans에 이미 서버가 기록해 둔 라운드 결과만으로 승자를 다시 계산하므로(체스의 pvp_finish_verified
-- 같은 별도 검증 서비스가 필요 없다), 어느 쪽이 불러도 "자기가 이겼다고 우기는" 조작이 불가능하다.
create or replace function public.coord_reveal_next(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_last jsonb; v_last_idx int;
  v_total_rounds constant int := 15;
  v_sq text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'coord' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  if jsonb_array_length(v_rounds) > 0 then
    v_last_idx := jsonb_array_length(v_rounds) - 1;
    v_last := v_rounds -> v_last_idx;
    -- (v0.5.1 변경, 사용자 요청) 제한시간이 없으므로, 마지막 라운드에 아직 승자가 없으면(=아직
    -- 아무도 정답을 못 맞혔으면) 너무 이른 호출이니 그대로 반환한다 — 이 라운드는 누군가 coord_click
    -- 으로 정답을 맞혀 winner를 채울 때까지 다음 라운드로 넘어가지 않는다.
    if (v_last ->> 'winner') is null then
      return v_game;
    end if;
  end if;
  if jsonb_array_length(v_rounds) >= v_total_rounds then
    -- (v0.5.7 BUG-033) 마지막 라운드까지 승자가 났으면 여기서 결과를 확정한다(예전엔 행을 그대로 돌려줘 정산 화면이 안 떴다).
    return public.coord_finish(p_game_id);
  end if;
  v_sq := chr(97 + floor(random() * 8)::int) || (floor(random() * 8)::int + 1)::text;
  -- (v0.5.0 기능, 사용자 요청) clicks — 이번 라운드에 각자 마지막으로 시도한 클릭(오답 포함)을 담아
  -- 둔다. coord_click이 오답이어도 이 필드를 갱신해 두면, 상대 클라이언트가 이 행을 realtime으로
  -- 받아 "상대가 방금 어느 칸을 클릭했고 맞았는지"를 바로 알 수 있다(빨강/초록 피드백용) — 지금까지는
  -- 정답을 맞힌 클릭만 기록되고 오답은 서버에 아무 흔적도 안 남아, 상대 화면에 보여줄 방법이 없었다.
  v_rounds := v_rounds || jsonb_build_object('sq', v_sq, 'revealedAt', now(), 'winner', null, 'resolvedAt', null, 'clicks', jsonb_build_object('w', null, 'b', null));
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.coord_reveal_next(bigint) to authenticated;

-- 클릭 보고 — 이 라운드가 아직 안 끝났으면(제한시간은 v0.5.1부터 없다) 오답이어도 clicks.<색>에
-- 이번 시도를 항상 기록해 상대 화면에 실시간으로 보여준다(정답/오답 표시용) — 좌표가 맞을 때만
-- 추가로 승자로도 기록한다. 서버 시각(now())만 신뢰하고 클라이언트가 보낸 시각은 절대 쓰지 않는다
-- (시계 오차·조작 방지) — 두 참가자가 거의 동시에 정답을 맞혀도 "for update" 행 잠금이 순서를
-- 강제하므로, 먼저 커밋되는 호출 하나만 승자로 기록되고 그 뒤에 도착하는 호출은 이미 "winner is
-- not null"이라 조용히 무시된다.
create or replace function public.coord_click(p_game_id bigint, p_round int, p_sq text)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb;
  v_mycolor text; v_correct boolean;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'coord' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_mycolor := 'w'; elsif v_me = v_game.black_uid then v_mycolor := 'b'; else raise exception 'not a participant'; end if;
  v_rounds := v_game.sans;
  if p_round < 0 or p_round >= jsonb_array_length(v_rounds) then return v_game; end if;
  v_round := v_rounds -> p_round;
  if (v_round ->> 'winner') is not null then return v_game; end if; -- 이미 끝난 라운드
  v_correct := (v_round ->> 'sq' = p_sq);
  -- clicks 필드가 없는 옛 대국(이 기능 배포 전에 시작된 라운드)도 안전하게 다루도록 없으면 만든다.
  if v_round -> 'clicks' is null or jsonb_typeof(v_round -> 'clicks') <> 'object' then
    v_round := jsonb_set(v_round, array['clicks'], jsonb_build_object('w', null, 'b', null));
  end if;
  v_round := jsonb_set(v_round, array['clicks', v_mycolor], jsonb_build_object('sq', p_sq, 'correct', v_correct, 'at', now()));
  if v_correct then
    v_round := v_round || jsonb_build_object('winner', v_mycolor, 'resolvedAt', now());
  end if;
  v_rounds := jsonb_set(v_rounds, array[p_round::text], v_round);
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  -- (v0.5.7 BUG-033) 마지막(15번째) 라운드의 정답이면 그 자리에서 결과까지 확정한다 — 두 참가자 모두 realtime으로 곧장 정산 화면을 받는다.
  if v_correct and p_round = jsonb_array_length(v_rounds) - 1 and jsonb_array_length(v_rounds) >= 15 then
    return public.coord_finish(p_game_id);
  end if;
  return v_game;
end; $$;
grant execute on function public.coord_click(bigint, int, text) to authenticated;

-- 최종 승패 확정 — 총 라운드가 다 끝난 뒤에만 호출 가능하고, sans에 이미 기록된 라운드별 승자만 세어
-- 승패를 계산한다(v0.5.1부터 라운드에 제한시간이 없어 무승부 라운드가 나올 수 없고, 총 라운드 수도
-- 15로 홀수라 v_w=v_b인 경우 자체가 생기지 않는다 — else 'draw' 분기는 이제 이론상 도달하지 않는
-- 방어 코드로만 남는다). 참가자 아무나 불러도 결과가 항상 같다.
create or replace function public.coord_finish(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_w int := 0; v_b int := 0;
  v_total_rounds constant int := 15; r jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'coord' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  if jsonb_array_length(v_rounds) < v_total_rounds then raise exception 'not finished yet'; end if;
  for r in select * from jsonb_array_elements(v_rounds) loop
    if r ->> 'winner' = 'w' then v_w := v_w + 1; elsif r ->> 'winner' = 'b' then v_b := v_b + 1; end if;
  end loop;
  update public.pvp_games set
    status = case when v_w > v_b then 'white_won' when v_b > v_w then 'black_won' else 'draw' end,
    result_reason = 'coord_score',
    updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.coord_finish(bigint) to authenticated;

-- 기권 — 진행 중인 대전을 벗어나려는(뒤로가기·닫기) 참가자가 확인 절차를 거친 뒤 부른다. 체스의
-- pvp_finish와 같은 이유로 "자기 자신을 패자로" 보고하는 것만 허용한다(상대를 강제로 지게 만드는
-- 방향은 없음 — 반대쪽이 자신을 패자로 선언할 방법이 없으므로 애초에 우회할 여지가 없다).
create or replace function public.coord_forfeit(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'coord' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set
    status = case when v_me = v_game.white_uid then 'black_won' else 'white_won' end,
    result_reason = 'coord_forfeit',
    updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.coord_forfeit(bigint) to authenticated;

-- ============================================================================
-- N+3.6) 나이트 경주(knight) — 플레이 페이지 "스페셜" 미니게임 PvP #2 (v0.5.0, 사용자 설계 →
-- v0.5.1 재설계)
-- ============================================================================
-- 규칙: 두 참가자의 나이트·목표 칸을 한 보드 위에 함께 그린다(v0.5.1부터 — 예전엔 "내 보드"·
-- "상대 보드"를 따로 그렸다). 공정성을 위해 목표 칸을 기준으로 두 나이트의 시작 칸을 점대칭(180도
-- 회전 대칭)으로 배치한다 — 나이트의 이동 벡터(df,dr)는 부호를 두 축 모두 뒤집어도(-df,-dr) 여전히
-- 유효한 나이트 수라서, 점대칭인 두 시작 칸은 목표 칸까지의 최短 나이트 거리가 항상 정확히 같다.
-- 예전의 "방해 칸(착지 자체가 금지된 칸)" 대신, 서로 상대 색의 기물(비숍·룩)을 시작 칸 근처가 아닌
-- 자리에 역시 점대칭으로 배치해 둔다 — 그 기물이 실제로 "지배"(공격)하는 칸에 내 나이트가 들어가면
-- 그 기물에게 잡혀 더 이상 그 경로로 목표에 도달할 수 없다(자기 편 나이트를 위협하는 기물은 항상
-- 상대 색이라 실제 체스의 포획 규칙과 같다). 목표 도달까지 이동 수·제한시간은 두 참가자에게 동일하게
-- 주어진다(생성 시점에 보장해 둔 그 경로 하나만 두고 보면 두 참가자의 최短 거리가 항상 정확히
-- 같다). 5전 3선승제(Bo5). 시간·수 제한 안에 아무도 도달하지 못하면 타이브레이커: ①목표 칸까지
-- 나이트 최단 거리(자기 색 기준 위협 칸 제외) ②남은 수 ③남은 시간 순.
--
-- **알려진 한계**: 위협 기물이 있는 라운드(3라운드부터)에서는, 타이브레이커 ①(전체 보드 기준 최短
-- 거리)이 아주 드물게(로컬 시뮬레이션 30회 중 1회 수준) 두 참가자 사이에 완전히 같지 않을 수 있다 —
-- 목표 칸이 보드 정중앙이 아니라 위협 칸이 많아질수록 한쪽이 보드 가장자리를 살짝 더 잘 활용하는
-- 우회 경로를 찾을 여지가 생기기 때문이다(생성 시점에 보장해 둔 "기본 경로"는 항상 대칭이지만, 그
-- 경로 밖의 임의 우회로까지 완전히 대칭이라는 보장은 없다). 정작 중요한 "먼저 도달하는 쪽이 이긴다"는
-- 규칙 자체(같은 목표·같은 이동 수 제한·같은 시간 제한)는 항상 대칭이며, 이 한계는 양쪽 다 실패했을
-- 때만 개입하는 3순위 타이브레이커 안에서만 이론상 존재한다.
--
-- 매칭은 coord 게임과 동일하게 기존 pvp_queue_join/pvp_queue_leave(p_game_type='knight')를 그대로
-- 재사용한다. pvp_games.sans에 라운드 기록 배열을 담는다:
--   [{ target, whiteStart, blackStart, hazards:[{sq,type:"B"|"R",color:"w"|"b"}, ...],
--      wIllegal:[...], bIllegal:[...], moveBudget, timeLimitMs, startedAt,
--      reports:{ w:{reached,movesUsed,finalSq,at}|null, b:{...}|null }, winner:"w"|"b"|"draw"|null,
--      resolvedAt }, ...]
-- hazards의 각 기물은 color와 반대 색 나이트를 위협한다(백 기물 = 흑 나이트 위협). wIllegal/bIllegal은
-- 그 위협을 생성 시점에 미리 계산해 둔 "백/흑 나이트가 들어가면 잡히는 칸" 목록이다(매번 다시
-- 계산하지 않도록 캐시). 각 참가자는 자기 나이트의 실제 수순(어느 칸을 거쳐갔는지)은 서버에 보고하지
-- 않는다 — 체스의 pvp_move가 SAN 합법성을 재검증하지 않고 신뢰하는 것과 같은 모델로, 최종 요약(도달
-- 여부·사용한 수·마지막 칸)만 knight_report로 한 번 보고하면 된다.

-- 나이트 이동 규칙 헬퍼 — 한 칸에서 갈 수 있는 이웃 칸(보드 밖 제외)을 계산한다. p_blocked는 이제
-- "방해 칸"이 아니라 그 나이트 색 기준으로 위협받는(들어가면 잡히는) 칸 목록으로 쓰인다 — 이름은
-- 유지했지만(호출부가 여전히 knight_distance 등에서 이 시그니처를 그대로 재사용) 의미가 바뀌었다.
create or replace function public.knight_neighbors(p_sq text, p_blocked text[])
returns text[] language plpgsql immutable as $$
declare
  f int := ascii(substr(p_sq,1,1)) - 97;
  r int := substr(p_sq,2)::int - 1;
  d int[] := array[1,2, 1,-2, -1,2, -1,-2, 2,1, 2,-1, -2,1, -2,-1];
  i int; nf int; nr int; nsq text; out text[] := '{}';
begin
  for i in 0..7 loop
    nf := f + d[i*2+1]; nr := r + d[i*2+2];
    if nf between 0 and 7 and nr between 0 and 7 then
      nsq := chr(97+nf) || (nr+1)::text;
      if p_blocked is null or not (nsq = any(p_blocked)) then out := out || nsq; end if;
    end if;
  end loop;
  return out;
end; $$;

-- 두 칸 사이 나이트 최단 거리(방해 칸 제외 경로) — 반복적 BFS(방문 배열로 재방문 차단). 라운드 설정
-- 시점(경로 생성)에는 쓰이지 않고, 라운드 종료 시 타이브레이커 계산에만 쓰인다(호출 빈도가 낮아
-- 비용 걱정 없음). 6수 안에 못 찾으면(방해 칸이 많아 사실상 막힌 경우) null 대신 아주 큰 값으로
-- 취급하도록 호출부에서 coalesce한다.
create or replace function public.knight_distance(p_start text, p_target text, p_blocked text[])
returns int language plpgsql stable as $$
declare
  visited text[] := array[p_start]; frontier text[] := array[p_start]; next_frontier text[];
  dist int := 0; sq text; nb text;
begin
  if p_start = p_target then return 0; end if;
  -- (v0.5.7) 예전엔 dist < 6에서 멈춰 7수 이상은 null(=경로 없음)이 됐다 — 4·5라운드의 par 7(~8) 라운드가 서버에선 절대 안 나왔다.
  -- BFS는 방문 배열로 알아서 끝나므로 보드 전체(64칸)까지 찾는다.
  while array_length(frontier,1) > 0 and dist < 64 loop
    next_frontier := '{}';
    foreach sq in array frontier loop
      foreach nb in array public.knight_neighbors(sq, p_blocked) loop
        if nb = p_target then return dist + 1; end if;
        if not (nb = any(visited)) then visited := visited || nb; next_frontier := next_frontier || nb; end if;
      end loop;
    end loop;
    frontier := next_frontier; dist := dist + 1;
  end loop;
  return null;
end; $$;

-- 무작위 나이트 걸음(경로) — 라운드의 시작 칸에서 p_steps만큼 무작위로 이동해 목표 칸을 만든다.
-- 이렇게 만들면 "이 경로 그대로 따라가면 반드시 p_steps수 안에 도달 가능하다"가 생성 즉시 보장되므로,
-- 별도의 도달 가능성 검증(무거운 탐색) 없이도 항상 풀 수 있는 라운드만 나온다.
create or replace function public.knight_random_walk(p_start text, p_steps int)
returns text[] language plpgsql volatile as $$
declare path text[] := array[p_start]; cur text := p_start; nbs text[]; i int;
begin
  for i in 1..p_steps loop
    nbs := public.knight_neighbors(cur, '{}');
    if nbs is null or array_length(nbs,1) = 0 then exit; end if;
    cur := nbs[1 + floor(random() * array_length(nbs,1))::int];
    path := path || cur;
  end loop;
  return path;
end; $$;

-- 무작위 방해 칸(v0.5.1부터: 위협 기물을 둘 후보 칸) p_count개를 p_exclude(시작·목표·생성 경로) 밖에서
-- 고른다 — 그래서 생성 시점의 정답 경로는 위협 기물이 추가된 뒤에도 항상 그대로 유효하다.
create or replace function public.knight_pick_blocked(p_count int, p_exclude text[])
returns text[] language plpgsql volatile as $$
declare
  all_sqs text[] := array(select chr(97+f) || r::text from generate_series(0,7) f, generate_series(1,8) r);
  candidates text[]; result text[] := '{}'; pick text;
begin
  if p_count <= 0 then return result; end if;
  select array_agg(s) into candidates from unnest(all_sqs) s where not (s = any(p_exclude));
  while (array_length(result,1) is null or array_length(result,1) < p_count) and array_length(candidates,1) > 0 loop
    pick := candidates[1 + floor(random()*array_length(candidates,1))::int];
    result := result || pick;
    candidates := array(select c from unnest(candidates) c where c <> pick);
  end loop;
  return result;
end; $$;

-- (v0.5.1 신규) 칸 p_sq를 중심 칸 p_center 기준으로 점대칭(180도 회전) 이동한 칸을 구한다 — 보드
-- 밖으로 나가면 null. 목표 칸을 중심으로 두 참가자의 시작 칸·위협 기물을 서로 점대칭으로 배치해
-- "누가 더 유리한 조건을 받는" 일이 없도록 하는 데 쓴다(나이트 이동 벡터는 두 축 부호를 모두
-- 뒤집어도 여전히 유효한 나이트 수라, 점대칭인 두 칸은 같은 목표까지 최短 나이트 거리가 항상 같다).
create or replace function public.knight_reflect_sq(p_sq text, p_center text)
returns text language plpgsql immutable as $$
declare
  f int := ascii(substr(p_sq,1,1)) - 97; r int := substr(p_sq,2)::int - 1;
  cf int := ascii(substr(p_center,1,1)) - 97; cr int := substr(p_center,2)::int - 1;
  nf int := 2*cf - f; nr int := 2*cr - r;
begin
  if nf < 0 or nf > 7 or nr < 0 or nr > 7 then return null; end if;
  return chr(97+nf) || (nr+1)::text;
end; $$;

-- (v0.5.1 신규 → v0.5.7 BUG-020 수정) 위협 기물 p_sq(R 룩·B 비숍·Q 퀸)가 공격하는 칸 — src/lib/knightRace.js의
-- knightAttackedSquares와 같은 규칙. 예전엔 다른 기물을 뚫고 보드 끝까지 이어졌지만, 이제 실제 체스처럼 p_blockers(남아 있는
-- 기물 칸, 색 무관)에 닿으면 그 칸까지만 공격한다(그 칸 자체는 공격 = 보호). 나이트는 움직이므로 막지 않는다.
drop function if exists public.knight_attacked_squares(text, text);
create or replace function public.knight_attacked_squares(p_sq text, p_type text, p_blockers text[] default '{}')
returns text[] language plpgsql immutable as $$
declare
  f int := ascii(substr(p_sq,1,1)) - 97; r int := substr(p_sq,2)::int - 1;
  dirs int[][] := case when p_type = 'R' then array[[1,0],[-1,0],[0,1],[0,-1]]
                       when p_type = 'B' then array[[1,1],[1,-1],[-1,1],[-1,-1]]
                       else array[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] end;
  out text[] := '{}'; i int; step int; nf int; nr int; nsq text;
begin
  for i in 1..array_length(dirs, 1) loop
    step := 1;
    loop
      nf := f + dirs[i][1]*step; nr := r + dirs[i][2]*step;
      exit when nf < 0 or nf > 7 or nr < 0 or nr > 7;
      nsq := chr(97+nf) || (nr+1)::text;
      out := out || nsq;
      exit when nsq = any(coalesce(p_blockers, '{}'));
      step := step + 1;
    end loop;
  end loop;
  return out;
end; $$;

-- (v0.5.7) 잡지 않고도 확실히 가는 길의 금지 칸 — 처음 위협 칸 + 모든 기물 칸(src/lib/knightRace.js knightSafeWalls와 같음).
-- 이 칸들만 피하면 도중에 아무것도 잡지 않아 위협 칸이 처음 그대로이므로, 이 기준으로 잰 par 경로는 규칙대로 반드시 통한다.
create or replace function public.knight_safe_walls(p_round jsonb, p_color text)
returns text[] language plpgsql immutable as $$
begin
  return public.knight_danger(p_round, p_color, '{}')
      || coalesce(array(select h ->> 'sq' from jsonb_array_elements(coalesce(p_round -> 'hazards', '[]'::jsonb)) h), '{}');
end; $$;

-- (v0.5.7) p_start에서 최단(p_par수)으로 가는 첫 수가 몇 개인지 — 5라운드의 "첫 수가 딱 하나" 조건용.
create or replace function public.knight_first_moves(p_start text, p_target text, p_walls text[], p_par int)
returns int language plpgsql stable as $$
declare nb text; n int := 0;
begin
  foreach nb in array public.knight_neighbors(p_start, p_walls) loop
    if (nb = p_target and p_par = 1) or (nb <> p_target and public.knight_distance(nb, p_target, p_walls) = p_par - 1) then n := n + 1; end if;
  end loop;
  return n;
end; $$;

-- (v0.5.9, BUG-040) 기물 잡기까지 모두 고려한 실제 최단 수 — src/lib/knightRace.js knightExactPath와 같은 규칙((칸, 잡은 기물 집합)
-- 상태 BFS). 잡은 기물 집합은 상대 색 기물 순서대로 비트마스크(최대 5쌍 = 32가지). 못 가면 null.
-- par는 "잡지 않고 가는" 경로 기준이라 잡아서 길을 여는 지름길이 있으면 실제 최단보다 크다 — _knight_gen_round는 둘이 같을 때만 쓴다.
create or replace function public.knight_exact_dist(p_round jsonb, p_color text, p_start text)
returns int language plpgsql stable as $$
declare
  v_target text := p_round ->> 'target';
  v_opp text[] := array(select h ->> 'sq' from jsonb_array_elements(coalesce(p_round -> 'hazards', '[]'::jsonb)) h where h ->> 'color' <> p_color);
  v_own text[] := array(select h ->> 'sq' from jsonb_array_elements(coalesce(p_round -> 'hazards', '[]'::jsonb)) h where h ->> 'color' = p_color);
  v_dang jsonb := '{}'::jsonb;
  v_seen boolean[] := array_fill(false, array[2048]);
  v_front int[]; v_next int[]; v_depth int := 0;
  v_st int; v_sq text; v_mask int; v_nb text; v_nmask int; v_k int; v_key text; v_taken text[]; v_i2 int;
begin
  if p_start = v_target then return 0; end if;
  v_front := array[((ascii(substr(p_start,1,1)) - 97) * 8 + (substr(p_start,2)::int - 1)) * 32];
  v_seen[v_front[1] + 1] := true;
  while coalesce(array_length(v_front, 1), 0) > 0 loop
    v_depth := v_depth + 1; v_next := '{}';
    foreach v_st in array v_front loop
      v_sq := chr(97 + (v_st / 32) / 8) || (((v_st / 32) % 8) + 1)::text;
      v_mask := v_st % 32;
      foreach v_nb in array public.knight_neighbors(v_sq, v_own) loop
        v_nmask := v_mask; v_k := array_position(v_opp, v_nb);
        if v_k is not null then v_nmask := v_nmask | (1 << (v_k - 1)); end if;
        v_key := v_nmask::text;
        if not (v_dang ? v_key) then
          v_taken := array(select v_opp[i] from generate_series(1, coalesce(array_length(v_opp, 1), 0)) i where (v_nmask & (1 << (i - 1))) <> 0);
          v_dang := v_dang || jsonb_build_object(v_key, to_jsonb(public.knight_danger(p_round, p_color, v_taken)));
        end if;
        continue when (v_dang -> v_key) ? v_nb;
        if v_nb = v_target then return v_depth; end if;
        v_i2 := ((ascii(substr(v_nb,1,1)) - 97) * 8 + (substr(v_nb,2)::int - 1)) * 32 + v_nmask;
        if not v_seen[v_i2 + 1] then v_seen[v_i2 + 1] := true; v_next := v_next || v_i2; end if;
      end loop;
    end loop;
    v_front := v_next;
  end loop;
  return null;
end; $$;

-- (v0.5.4 난이도 대폭 상향 → v0.5.7 개편) 라운드 하나를 만든다 — src/lib/knightRace.js의 knightTryGen/knightGenRound와 같은 규칙.
-- par = 위협 칸과 모든 기물 칸을 피한(잡지 않고 가는) 최단 수(knight_safe_walls). 라운드별 조건(minDist~maxDist, 기물 쌍,
-- 기물이 없을 때보다 최소 minDetour수 더 돌아가기, 퀸 쌍 수, 첫 수가 하나뿐인지)을 만족할 때만 채택한다. moveBudget(par+1)은 (v0.6.1) 플레이어의 이동 제한이 아니라 봇이 따라갈 수 있는 경로 길이의 상한일 뿐이다.
--   1: par 3~4, 1쌍, 5초 / 2: par 4~5, 2쌍, +1 / 3: par 5~6, 3쌍, +1 / 4: par 6~7, 4쌍, +1, 14초
--   5: par 6~8, 5쌍(1쌍은 반드시 퀸), +2, 첫 수 하나뿐, 17초 — (v0.5.7, 사용자 요청) 반드시 상대 퀸이 나오는 매우 어려운 라운드
-- 시작 칸·기물은 목표를 중심으로 점대칭이고, 흑 쪽 par도 같을 때만 쓴다. 4000번 안에 못 찾으면 조건을 한 단계씩 낮추되,
-- 5라운드는 퀸을 빼지 않고 나머지 조건만 낮춘다(knightGenRound의 ladder와 같은 순서). 제한시간은 원래 라운드 것 그대로.
create or replace function public._knight_gen_round(p_round_idx int)
returns jsonb language plpgsql volatile as $$
declare
  v_idx int := least(greatest(p_round_idx, 0), 6);
  -- 행: minDist, maxDist, pairs, minDetour, queens, onlyFirst(0/1), timeMs
  -- (v0.5.8, 사용자 요청) Bo7 — 1·2라운드는 방해 기물 없이, 3라운드부터 한 쌍씩 늘고, 7라운드는 퀸 — 시간 10초부터 라운드마다 +2.5초.
  -- src/lib/knightRace.js KNIGHT_ROUND_SPECS와 같아야 한다(scripts/check-knight-rounds.mjs가 비교).
  v_specs int[][] := array[[3,4,0,0,0,0,10000],[4,5,0,0,0,0,12500],[4,5,1,0,0,0,15000],[5,6,2,1,0,0,17500],[5,6,3,1,0,0,20000],[6,7,4,1,0,0,22500],[6,8,5,2,1,1,25000]];
  -- 7라운드(퀸) 조건을 낮춰 가는 순서 — 퀸은 끝까지 유지
  v_queen_ladder int[][] := array[[6,8,5,2,1,1,25000],[6,8,5,2,1,0,25000],[6,8,5,1,1,0,25000],[5,8,4,1,1,0,25000],[4,8,3,0,1,0,25000],[3,8,2,0,1,0,25000]];
  v_is_queen boolean; v_time int; v_steps int; v_step int; v_row int[];
  v_try int; v_t int; v_p int;
  v_min int; v_max int; v_pairs int; v_detour int; v_queens int; v_only boolean;
  v_target text; v_ws text; v_bs text; v_sq text; v_m text; v_used text[];
  v_haz_w text[]; v_haz_b text[]; v_hazards jsonb; v_type text; v_round jsonb;
  v_w_ill text[]; v_b_ill text[]; v_w_walls text[]; v_b_walls text[]; v_par int; v_plain int;
begin
  v_is_queen := v_specs[v_idx + 1][5] > 0;
  v_time := v_specs[v_idx + 1][7];
  v_steps := case when v_is_queen then array_length(v_queen_ladder, 1) else v_idx + 1 end;
  for v_step in 1..v_steps loop
    -- 퀸 라운드는 v_queen_ladder 순서대로, 아니면 원래 라운드 → 1라운드 조건 순서로
    if v_is_queen then
      v_min := v_queen_ladder[v_step][1]; v_max := v_queen_ladder[v_step][2]; v_pairs := v_queen_ladder[v_step][3];
      v_detour := v_queen_ladder[v_step][4]; v_queens := v_queen_ladder[v_step][5]; v_only := v_queen_ladder[v_step][6] = 1;
    else
      v_p := v_idx + 2 - v_step;
      v_min := v_specs[v_p][1]; v_max := v_specs[v_p][2]; v_pairs := v_specs[v_p][3];
      v_detour := v_specs[v_p][4]; v_queens := v_specs[v_p][5]; v_only := v_specs[v_p][6] = 1;
    end if;
    for v_try in 1..4000 loop
      v_target := chr(97 + (2 + floor(random()*4))::int) || (3 + floor(random()*4))::int::text;
      v_ws := chr(97 + floor(random()*8)::int) || (1 + floor(random()*8))::int::text;
      v_bs := public.knight_reflect_sq(v_ws, v_target);
      if v_bs is null or v_ws = v_target or substr(v_ws,2)::int > substr(v_bs,2)::int then continue; end if;
      v_used := array[v_ws, v_bs, v_target]; v_haz_w := '{}'; v_haz_b := '{}';
      for v_p in 1..v_pairs loop
        for v_t in 1..50 loop
          v_sq := chr(97 + floor(random()*8)::int) || (1 + floor(random()*8))::int::text;
          v_m := public.knight_reflect_sq(v_sq, v_target);
          if v_m is null or v_sq = v_m or v_sq = any(v_used) or v_m = any(v_used) then continue; end if;
          v_used := v_used || array[v_sq, v_m]; v_haz_w := v_haz_w || v_sq; v_haz_b := v_haz_b || v_m;
          exit;
        end loop;
      end loop;
      if coalesce(array_length(v_haz_w,1),0) < v_pairs then continue; end if;
      v_hazards := '[]'::jsonb;
      for v_p in 1..v_pairs loop
        v_type := case when v_p <= v_queens then 'Q' when random() < 0.5 then 'B' else 'R' end;
        v_hazards := v_hazards || jsonb_build_object('sq', v_haz_w[v_p], 'type', v_type, 'color', 'w')
                               || jsonb_build_object('sq', v_haz_b[v_p], 'type', v_type, 'color', 'b');
      end loop;
      v_round := jsonb_build_object('target', v_target, 'hazards', v_hazards);
      v_w_ill := public.knight_danger(v_round, 'w', '{}');
      if v_target = any(v_w_ill) or v_ws = any(v_w_ill) then continue; end if;
      v_w_walls := public.knight_safe_walls(v_round, 'w');
      v_par := public.knight_distance(v_ws, v_target, v_w_walls);
      if v_par is null or v_par < v_min or v_par > v_max then continue; end if;
      -- 점대칭이라도 보드 끝·공격선 막힘은 대칭이 아니어서, 흑 쪽도 재서 같을 때만 쓴다.
      v_b_ill := public.knight_danger(v_round, 'b', '{}');
      if v_target = any(v_b_ill) or v_bs = any(v_b_ill) then continue; end if;
      v_b_walls := public.knight_safe_walls(v_round, 'b');
      if public.knight_distance(v_bs, v_target, v_b_walls) is distinct from v_par then continue; end if;
      if v_detour > 0 then
        v_plain := least(public.knight_distance(v_ws, v_target, '{}'), public.knight_distance(v_bs, v_target, '{}'));
        if v_par < v_plain + v_detour then continue; end if;
      end if;
      if v_only then
        if public.knight_first_moves(v_ws, v_target, v_w_walls, v_par) <> 1 then continue; end if;
        if public.knight_first_moves(v_bs, v_target, v_b_walls, v_par) <> 1 then continue; end if;
      end if;
      -- (v0.5.9, BUG-040) 기물을 잡는 지름길로 par보다 빨리 갈 수 있는 라운드는 쓰지 않는다(knightTryGen과 같음).
      if public.knight_exact_dist(v_round, 'w', v_ws) is distinct from v_par then continue; end if;
      if public.knight_exact_dist(v_round, 'b', v_bs) is distinct from v_par then continue; end if;
      return jsonb_build_object('target', v_target, 'whiteStart', v_ws, 'blackStart', v_bs, 'hazards', v_hazards,
        'wIllegal', to_jsonb(v_w_ill), 'bIllegal', to_jsonb(v_b_ill), 'par', v_par, 'moveBudget', v_par + 1, 'timeLimitMs', v_time);
    end loop;
  end loop;
  return jsonb_build_object('target', 'd4', 'whiteStart', 'a1', 'blackStart', 'g7', 'hazards', '[]'::jsonb,
    'wIllegal', '[]'::jsonb, 'bIllegal', '[]'::jsonb, 'par', 2, 'moveBudget', 3, 'timeLimitMs', v_time);
end; $$;

-- 다음 라운드 시작 — 마지막 라운드가 아직 안 끝났거나 이미 한쪽이 4승(Bo7, v0.5.8)했거나 7라운드를 다
-- 치렀으면 새 라운드를 만들지 않고 그대로 반환한다(호출부가 knight_resolve_round로 매치를 확정한다).
-- 라운드 내용은 _knight_gen_round가 만든다.
create or replace function public.knight_start_round(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_last jsonb; r jsonb;
  v_w_wins int := 0; v_b_wins int := 0;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'knight' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  if jsonb_array_length(v_rounds) > 0 then
    v_last := v_rounds -> (jsonb_array_length(v_rounds) - 1);
    if (v_last ->> 'winner') is null then return v_game; end if;
  end if;
  for r in select * from jsonb_array_elements(v_rounds) loop
    if r ->> 'winner' = 'w' then v_w_wins := v_w_wins + 1; elsif r ->> 'winner' = 'b' then v_b_wins := v_b_wins + 1; end if;
  end loop;
  if v_w_wins >= 4 or v_b_wins >= 4 or jsonb_array_length(v_rounds) >= 7 then return v_game; end if;
  -- (v0.5.3 연출 강화) startedAt을 3초 뒤로 잡는다 — 두 클라이언트가 이 시각까지 "3·2·1" 카운트다운을
  -- 보여주고 그 뒤에야 보드를 조작할 수 있게 해, 라운드 시작 순간을 양쪽이 같은 서버 시각으로 맞춘다.
  -- positions — 각자 "지금 나이트가 어디 있는지"(knight_move_ping이 매 수마다 갱신, 판정과 무관한 표시용).
  v_rounds := v_rounds || (public._knight_gen_round(jsonb_array_length(v_rounds)) || jsonb_build_object(
    'startedAt', now() + interval '3 seconds',
    'positions', jsonb_build_object('w', null, 'b', null),
    'reports', jsonb_build_object('w', null, 'b', null), 'winner', null, 'resolvedAt', null
  ));
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.knight_start_round(bigint) to authenticated;

-- (v0.5.4 규칙 변경, 사용자 요청) 상대 기물은 이제 "못 가는 칸"을 만드는 벽이 아니다 — 나이트가 상대
-- 기물 칸에 도달하면 그 기물을 잡아 없애고(그 기물이 지배하던 칸도 함께 안전해진다), 상대 기물이
-- 지배하는 칸에 들어가면 나이트가 잡혀 그 라운드 시도가 그대로 끝난다(p_captured). 자기 색 기물 칸에는
-- 설 수 없다. 이 함수는 p_taken(내가 잡은 상대 기물 칸들)을 빼고 남은 상대 기물의 위협 칸을 돌려준다.
-- (v0.5.7 BUG-020 수정) 예전엔 "목표 칸 기준 점대칭 반사점이 보드 안인 칸"만 셌다 — 목표 e5·흑 룩 f4일 때 룩이 공격하는
-- f1(반사점 d9)이 안전 칸으로 취급돼, 보기엔 답이 없는 라운드가 나왔다. 이제 실제 체스처럼 모든 공격 칸을 세고, 공격선은
-- 남아 있는 기물(색 무관)에 막힌다 — src/lib/knightRace.js knightDangerFor와 같다.
create or replace function public.knight_danger(p_round jsonb, p_color text, p_taken text[])
returns text[] language sql immutable as $$
  with live as (
    select h from jsonb_array_elements(coalesce(p_round -> 'hazards', '[]'::jsonb)) h
    where not ((h ->> 'sq') = any(coalesce(p_taken, '{}')))
  ), blockers as (
    select coalesce(array_agg(h ->> 'sq'), '{}') b from live
  )
  select coalesce(array_agg(distinct a), '{}')
  from live, blockers, unnest(public.knight_attacked_squares(live.h ->> 'sq', live.h ->> 'type', blockers.b)) a
  where live.h ->> 'color' <> p_color;
$$;

-- 내 시도 결과 보고 — 도달했든 못 했든(수 소진·시간 초과·잡힘) 라운드당 한 번만 허용한다(이미 보고했으면
-- 조용히 무시). 실제 이동 수순 자체는 검증하지 않고(신뢰 모델은 위 설명 참고) 요약만 기록한다.
-- (v0.5.4) p_captured(내 나이트가 잡혔는지)·p_taken(내가 잡은 상대 기물 칸) 추가 — 인자가 바뀌어
-- 옛 5인자 판을 지운다(남겨 두면 PostgREST가 두 판 중 무엇을 부를지 모호해진다).
drop function if exists public.knight_report(bigint, int, boolean, int, text);
create or replace function public.knight_report(p_game_id bigint, p_round int, p_reached boolean, p_moves_used int, p_final_sq text, p_captured boolean default false, p_taken text[] default '{}')
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_mycolor text; v_reports jsonb; v_mine jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'knight' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_mycolor := 'w'; elsif v_me = v_game.black_uid then v_mycolor := 'b'; else raise exception 'not a participant'; end if;
  v_rounds := v_game.sans;
  if p_round < 0 or p_round >= jsonb_array_length(v_rounds) then return v_game; end if;
  v_round := v_rounds -> p_round;
  if (v_round ->> 'winner') is not null then return v_game; end if;
  v_reports := v_round -> 'reports';
  v_mine := v_reports -> v_mycolor;
  if v_mine is not null and jsonb_typeof(v_mine) <> 'null' then return v_game; end if; -- 이미 보고함
  -- (v0.9.5, BUG-381) 칸 이름이 아닌 값이 들어가면 라운드 판정(knight_distance)이 계속 오류를 내 대전이 끝나지 않는다. 시작 칸에 머문 것으로 본다.
  if p_final_sq is null or p_final_sq !~ '^[a-h][1-8]$' then p_final_sq := v_round ->> (case when v_mycolor = 'w' then 'whiteStart' else 'blackStart' end); p_reached := false; end if;
  p_taken := array(select x from unnest(coalesce(p_taken, '{}')) x where x ~ '^[a-h][1-8]$' limit 64);
  v_reports := jsonb_set(v_reports, array[v_mycolor], jsonb_build_object(
    'reached', coalesce(p_reached, false) and not coalesce(p_captured, false), 'movesUsed', greatest(0, coalesce(p_moves_used, 0)), 'finalSq', p_final_sq,
    'captured', coalesce(p_captured, false), 'taken', to_jsonb(coalesce(p_taken, '{}')), 'at', now()
  ));
  v_round := jsonb_set(v_round, array['reports'], v_reports);
  v_rounds := jsonb_set(v_rounds, array[p_round::text], v_round);
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.knight_report(bigint, int, boolean, int, text, boolean, text[]) to authenticated;

-- (v0.5.0 기능, 사용자 요청) 내 나이트 위치 실시간 중계 — 이동할 때마다(knight_report와 별개로) 호출해
-- positions.<내색>만 갱신한다. 판정에는 전혀 관여하지 않는 순수 표시용이라(지금 위치를 검증 없이
-- 그대로 믿고 상대 화면에 보여주기만 한다) 이미 라운드가 끝났거나 이미 보고를 마쳤어도 조용히
-- 무시하면 그만이라 knight_report처럼 엄격한 "한 번만" 가드가 필요 없다 — 그냥 최신 위치로 덮어쓴다.
-- (v0.5.4) p_taken — 지금까지 잡은 상대 기물 칸도 함께 알려, 상대 화면에서도 그 기물이 사라지게 한다.
-- (v0.5.5, 사용자 요청) 상대 나이트 잡기 — 내가 옮긴 칸이 서버에 기록된 상대 나이트의 마지막 위치(아직 안 움직였으면 시작 칸)와
-- 같고 상대가 아직 보고 전이면, 상대의 이번 라운드 시도를 "잡힘"(captured, 도착 실패)으로 끝낸다. 이미 보고를 마친 쪽의
-- 위치 중계는 더 받지 않는다(잡힌 나이트가 상대 화면에서 계속 움직이지 않게).
drop function if exists public.knight_move_ping(bigint, int, text, int);
create or replace function public.knight_move_ping(p_game_id bigint, p_round int, p_sq text, p_moves_used int, p_taken text[] default '{}')
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_mycolor text; v_oppcolor text;
  v_opp_pos jsonb; v_opp_sq text; v_opp_rep jsonb; v_my_rep jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'knight' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_mycolor := 'w'; elsif v_me = v_game.black_uid then v_mycolor := 'b'; else raise exception 'not a participant'; end if;
  if p_sq is null or p_sq !~ '^[a-h][1-8]$' then return v_game; end if;   -- (BUG-381)
  p_taken := array(select x from unnest(coalesce(p_taken, '{}')) x where x ~ '^[a-h][1-8]$' limit 64);
  v_oppcolor := case when v_mycolor = 'w' then 'b' else 'w' end;
  v_rounds := v_game.sans;
  if p_round < 0 or p_round >= jsonb_array_length(v_rounds) then return v_game; end if;
  v_round := v_rounds -> p_round;
  if (v_round ->> 'winner') is not null then return v_game; end if; -- 이미 끝난 라운드는 위치를 더 알릴 필요 없다
  v_my_rep := v_round -> 'reports' -> v_mycolor;
  if v_my_rep is not null and jsonb_typeof(v_my_rep) <> 'null' then return v_game; end if; -- 이미 보고를 마쳤다(잡힘 포함)
  if v_round -> 'positions' is null or jsonb_typeof(v_round -> 'positions') <> 'object' then
    v_round := jsonb_set(v_round, array['positions'], jsonb_build_object('w', null, 'b', null));
  end if;
  v_opp_pos := v_round -> 'positions' -> v_oppcolor;
  v_opp_sq := coalesce(case when jsonb_typeof(v_opp_pos) = 'object' then v_opp_pos ->> 'sq' end,
    v_round ->> (case when v_oppcolor = 'w' then 'whiteStart' else 'blackStart' end));
  v_opp_rep := v_round -> 'reports' -> v_oppcolor;
  if p_sq = v_opp_sq and (v_opp_rep is null or jsonb_typeof(v_opp_rep) = 'null') then
    v_round := jsonb_set(v_round, array['reports', v_oppcolor], jsonb_build_object(
      'reached', false, 'movesUsed', coalesce((v_opp_pos ->> 'movesUsed')::int, 0), 'finalSq', v_opp_sq, 'captured', true, 'byKnight', true,
      'taken', coalesce(case when jsonb_typeof(v_opp_pos) = 'object' then v_opp_pos -> 'taken' end, '[]'::jsonb), 'at', now()));
  end if;
  v_round := jsonb_set(v_round, array['positions', v_mycolor], jsonb_build_object('sq', p_sq, 'movesUsed', greatest(0, coalesce(p_moves_used, 0)), 'taken', to_jsonb(coalesce(p_taken, '{}')), 'at', now()));
  v_rounds := jsonb_set(v_rounds, array[p_round::text], v_round);
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.knight_move_ping(bigint, int, text, int, text[]) to authenticated;

-- 라운드 확정 — 둘 다 보고했거나 제한시간(+2초 여유)이 지났을 때만 승자를 정한다. 한쪽만 보고했으면
-- 보고한 쪽이 이기고(도달 여부 무관 — 시도조차 안 보고한 쪽보다 항상 우선), 둘 다 도달했으면 더 적은 수,
-- 같으면 서버가 기록한 보고 시각이 빠른 쪽(v0.5.4), 둘 다 도달 못 했으면 목표까지 거리 → (v0.5.7, 사용자 요청) 거리도 같으면 소모 시간이
-- 적은 쪽(예전의 "남은 수" 단계는 뺐다 — 화면 연출과 같은 순서). 판정 근거는 round.judge에 남겨 두 화면이 같은 연출(금색 퍼짐 + 승자 왕관,
-- 거리 동률이면 시간 표시)을 한다 — src/lib/knightRace.js knightJudge와 같은 규칙.
-- 이 라운드 결과로 한쪽이 4승(Bo7, v0.5.8)에 닿거나 7라운드를 다 치렀으면 매치 결과도 함께 확정한다.
create or replace function public.knight_resolve_round(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_round_idx int;
  v_wrep jsonb; v_brep jsonb; v_grace constant int := 2000; v_winner text;
  v_w_reached boolean; v_b_reached boolean; v_w_dist int; v_b_dist int;
  v_w_ms numeric; v_b_ms numeric; v_basis text; v_w_wins int := 0; v_b_wins int := 0; r jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'knight' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  if jsonb_array_length(v_rounds) = 0 then return v_game; end if;
  v_round_idx := jsonb_array_length(v_rounds) - 1;
  v_round := v_rounds -> v_round_idx;
  if (v_round ->> 'winner') is not null then return v_game; end if;
  v_wrep := v_round #> '{reports,w}'; if jsonb_typeof(v_wrep) = 'null' then v_wrep := null; end if;
  v_brep := v_round #> '{reports,b}'; if jsonb_typeof(v_brep) = 'null' then v_brep := null; end if;
  if not (v_wrep is not null and v_brep is not null)
     and (v_round ->> 'startedAt')::timestamptz + ((v_round->>'timeLimitMs')::int + v_grace || ' ms')::interval > now() then
    return v_game; -- 아직 확정할 때가 아니다(둘 다 보고 전이고 시간도 안 지남)
  end if;
  v_w_ms := case when v_wrep is null then null else round(extract(epoch from ((v_wrep->>'at')::timestamptz - (v_round->>'startedAt')::timestamptz)) * 1000) end;
  v_b_ms := case when v_brep is null then null else round(extract(epoch from ((v_brep->>'at')::timestamptz - (v_round->>'startedAt')::timestamptz)) * 1000) end;
  v_basis := 'report';
  v_w_reached := coalesce((v_wrep ->> 'reached')::boolean, false);
  v_b_reached := coalesce((v_brep ->> 'reached')::boolean, false);
  if v_wrep is not null and v_brep is null then v_winner := 'w';
  elsif v_brep is not null and v_wrep is null then v_winner := 'b';
  elsif v_wrep is null and v_brep is null then v_winner := 'draw';
  elsif v_w_reached and not v_b_reached then v_winner := 'w'; v_basis := 'reach';
  elsif v_b_reached and not v_w_reached then v_winner := 'b'; v_basis := 'reach';
  elsif v_w_reached and v_b_reached then
    v_basis := case when (v_wrep->>'movesUsed')::int <> (v_brep->>'movesUsed')::int then 'moves' else 'time' end;
    -- (v0.5.4, 사용자 요청) 둘 다 도착했으면 더 적은 수, 수가 같으면 서버가 기록한 도착(보고) 시각이 빠른 쪽.
    if (v_wrep->>'movesUsed')::int <> (v_brep->>'movesUsed')::int then
      v_winner := case when (v_wrep->>'movesUsed')::int < (v_brep->>'movesUsed')::int then 'w' else 'b' end;
    else
      v_winner := case when (v_wrep->>'at')::timestamptz = (v_brep->>'at')::timestamptz then 'draw'
        when (v_wrep->>'at')::timestamptz < (v_brep->>'at')::timestamptz then 'w' else 'b' end;
    end if;
  else
    -- (v0.5.4) 잡힌 나이트는 가장 먼 것으로 친다. 거리는 내가 잡은 기물을 뺀 남은 위협 칸을 피해 잰다.
    v_w_dist := case when coalesce((v_wrep->>'captured')::boolean, false) then 99 else coalesce(public.knight_distance(v_wrep->>'finalSq', v_round->>'target',
      public.knight_danger(v_round, 'w', array(select jsonb_array_elements_text(coalesce(v_wrep->'taken', '[]'::jsonb))))), 99) end;
    v_b_dist := case when coalesce((v_brep->>'captured')::boolean, false) then 99 else coalesce(public.knight_distance(v_brep->>'finalSq', v_round->>'target',
      public.knight_danger(v_round, 'b', array(select jsonb_array_elements_text(coalesce(v_brep->'taken', '[]'::jsonb))))), 99) end;
    if v_w_dist <> v_b_dist then
      v_winner := case when v_w_dist < v_b_dist then 'w' else 'b' end;
      v_basis := 'distance';
    else
      v_winner := case when v_w_ms = v_b_ms then 'draw' when v_w_ms < v_b_ms then 'w' else 'b' end;
      v_basis := 'distanceTime';
    end if;
  end if;
  v_round := jsonb_set(v_round, array['winner'], to_jsonb(v_winner));
  v_round := jsonb_set(v_round, array['judge'], jsonb_strip_nulls(jsonb_build_object('basis', v_basis, 'wDist', v_w_dist, 'bDist', v_b_dist, 'wMs', v_w_ms, 'bMs', v_b_ms)));
  v_round := jsonb_set(v_round, array['resolvedAt'], to_jsonb(now()));
  v_rounds := jsonb_set(v_rounds, array[v_round_idx::text], v_round);
  for r in select * from jsonb_array_elements(v_rounds) loop
    if r ->> 'winner' = 'w' then v_w_wins := v_w_wins + 1; elsif r ->> 'winner' = 'b' then v_b_wins := v_b_wins + 1; end if;
  end loop;
  if v_w_wins >= 4 or v_b_wins >= 4 or jsonb_array_length(v_rounds) >= 7 then
    update public.pvp_games set sans = v_rounds,
      status = case when v_w_wins > v_b_wins then 'white_won' when v_b_wins > v_w_wins then 'black_won' else 'draw' end,
      result_reason = 'knight_score', updated_at = now()
    where id = p_game_id returning * into v_game;
  else
    update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  end if;
  return v_game;
end; $$;
grant execute on function public.knight_resolve_round(bigint) to authenticated;

-- 기권 — coord_forfeit과 같은 이유로 "자기 자신을 패자로"만 허용한다.
create or replace function public.knight_forfeit(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'knight' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set
    status = case when v_me = v_game.white_uid then 'black_won' else 'white_won' end,
    result_reason = 'knight_forfeit', updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.knight_forfeit(bigint) to authenticated;

-- ============================================================================
-- N+3.7) 러시아워(rush) — 플레이 페이지 "스페셜" 미니게임 PvP #3 (v0.5.3, 사용자 설계)
-- ============================================================================
-- "그로테스크 퍼즐 + 러시아워": 내 기물들로 엉켜 있는 포지션에서 주인공 룩을 탈출시켜 상대 백랭크로
-- 보내 킹을 메이트한다. 규칙 엔진·레벨은 전부 클라이언트(src/lib/rushHour.js, src/data/rushLevels.json)
-- 에 있다 — 서버는 라운드마다 "몇 번째 레벨인지"를 정하는 무작위 정수(seed)와 난이도만 기록하고, 두
-- 클라이언트는 같은 배포본의 같은 레벨 목록에서 seed % (그 난이도 레벨 수)번째 레벨을 똑같이 꺼낸다.
-- 3라운드(쉬움→보통→어려움), 2선승. 라운드당 제한시간 120초. 라운드 판정: 푼 쪽 > 못 푼 쪽, 둘 다
-- 풀었으면 더 적은 수(되돌리기·초기화로 버린 수는 세지 않는다 — 최종 풀이 라인의 수), 같으면 서버가
-- 기록한 보고 시각이 빠른 쪽, 둘 다 못 풀었으면 무승부 라운드. 신뢰 모델은 knight_report와 같다(수순
-- 자체는 검증하지 않고 요약만 받는다 — 풀이 시각만은 서버 now()로 기록해 조작할 수 없다).
--   sans: [{ "diff": "easy"|"normal"|"hard", "seed": int, "startedAt": ts, "timeLimitMs": 120000,
--            "reports": {"w": {...}|null, "b": ...}, "progress": {"w": {"moves": n}, ...}, "winner": "w"|"b"|"draw"|null }]
create or replace function public.rush_start_round(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_n int; v_diff text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'rush' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  v_n := jsonb_array_length(v_rounds);
  if v_n > 0 and (v_rounds -> (v_n - 1) ->> 'winner') is null then return v_game; end if; -- 진행 중인 라운드가 있다
  if v_n >= 3 then return v_game; end if;
  v_diff := (array['easy', 'normal', 'hard'])[v_n + 1];
  v_rounds := v_rounds || jsonb_build_object(
    'diff', v_diff, 'seed', floor(random() * 1000000)::int, 'startedAt', now() + interval '3 seconds', 'timeLimitMs', 120000,
    'reports', jsonb_build_object('w', null, 'b', null), 'progress', jsonb_build_object('w', null, 'b', null), 'winner', null
  );
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.rush_start_round(bigint) to authenticated;

-- 진행 상황 중계(현재 수 개수) — 판정과 무관한 표시용이라 최신 값으로 덮어쓰기만 한다.
create or replace function public.rush_ping(p_game_id bigint, p_round int, p_moves int)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_mycolor text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'rush' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_mycolor := 'w'; elsif v_me = v_game.black_uid then v_mycolor := 'b'; else raise exception 'not a participant'; end if;
  v_rounds := v_game.sans;
  if p_round < 0 or p_round >= jsonb_array_length(v_rounds) then return v_game; end if;
  v_round := v_rounds -> p_round;
  if (v_round ->> 'winner') is not null then return v_game; end if;
  v_round := jsonb_set(v_round, array['progress', v_mycolor], jsonb_build_object('moves', greatest(0, coalesce(p_moves, 0)), 'at', now()));
  v_rounds := jsonb_set(v_rounds, array[p_round::text], v_round);
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.rush_ping(bigint, int, int) to authenticated;

-- 결과 보고 — 라운드당 한 번(풀었을 때 또는 시간 초과·포기 시).
-- (v0.5.4 규칙 변경, 사용자 요청) 주인공 룩이 상대 기물이 지배하는 칸에 들어가 잡히면 그 수를 되돌리지 않고
-- 그 즉시 라운드 시도가 끝난다 — p_captured로 "잡혀서 끝났는지"를 함께 남겨 정산 화면에 보여준다(판정은
-- 못 푼 것과 같다). 인자가 바뀌어 옛 4인자 판을 지운다(PostgREST 오버로드 모호성 방지).
drop function if exists public.rush_report(bigint, int, boolean, int);
create or replace function public.rush_report(p_game_id bigint, p_round int, p_solved boolean, p_moves int, p_captured boolean default false)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_mycolor text; v_mine jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'rush' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_mycolor := 'w'; elsif v_me = v_game.black_uid then v_mycolor := 'b'; else raise exception 'not a participant'; end if;
  v_rounds := v_game.sans;
  if p_round < 0 or p_round >= jsonb_array_length(v_rounds) then return v_game; end if;
  v_round := v_rounds -> p_round;
  if (v_round ->> 'winner') is not null then return v_game; end if;
  v_mine := v_round #> array['reports', v_mycolor];
  if v_mine is not null and jsonb_typeof(v_mine) <> 'null' then return v_game; end if;
  -- 제한시간(+2초 여유)이 지난 뒤의 "풀었다" 보고는 인정하지 않는다.
  if coalesce(p_solved, false) and (v_round ->> 'startedAt')::timestamptz + (((v_round ->> 'timeLimitMs')::int + 2000) || ' ms')::interval < now() then
    p_solved := false;
  end if;
  v_round := jsonb_set(v_round, array['reports', v_mycolor], jsonb_build_object('solved', coalesce(p_solved, false) and not coalesce(p_captured, false), 'moves', greatest(0, coalesce(p_moves, 0)),
    'captured', coalesce(p_captured, false), 'at', now()));
  v_rounds := jsonb_set(v_rounds, array[p_round::text], v_round);
  update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.rush_report(bigint, int, boolean, int, boolean) to authenticated;

-- 라운드 확정 — 둘 다 보고했거나 제한시간(+2초)이 지났을 때만. 2선승 또는 3라운드 종료 시 매치 확정.
create or replace function public.rush_resolve_round(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_rounds jsonb; v_round jsonb; v_idx int;
  v_w jsonb; v_b jsonb; v_ws boolean; v_bs boolean; v_winner text; v_w_wins int := 0; v_b_wins int := 0; r jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'rush' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  v_rounds := v_game.sans;
  if jsonb_array_length(v_rounds) = 0 then return v_game; end if;
  v_idx := jsonb_array_length(v_rounds) - 1;
  v_round := v_rounds -> v_idx;
  if (v_round ->> 'winner') is not null then return v_game; end if;
  v_w := v_round #> '{reports,w}'; if jsonb_typeof(v_w) = 'null' then v_w := null; end if;
  v_b := v_round #> '{reports,b}'; if jsonb_typeof(v_b) = 'null' then v_b := null; end if;
  if not (v_w is not null and v_b is not null)
     and (v_round ->> 'startedAt')::timestamptz + (((v_round ->> 'timeLimitMs')::int + 2000) || ' ms')::interval > now() then
    return v_game;
  end if;
  v_ws := coalesce((v_w ->> 'solved')::boolean, false);
  v_bs := coalesce((v_b ->> 'solved')::boolean, false);
  if v_ws and not v_bs then v_winner := 'w';
  elsif v_bs and not v_ws then v_winner := 'b';
  elsif not v_ws and not v_bs then v_winner := 'draw';
  elsif (v_w ->> 'moves')::int <> (v_b ->> 'moves')::int then
    v_winner := case when (v_w ->> 'moves')::int < (v_b ->> 'moves')::int then 'w' else 'b' end;
  else
    v_winner := case when (v_w ->> 'at')::timestamptz = (v_b ->> 'at')::timestamptz then 'draw'
                     when (v_w ->> 'at')::timestamptz < (v_b ->> 'at')::timestamptz then 'w' else 'b' end;
  end if;
  v_round := jsonb_set(v_round, array['winner'], to_jsonb(v_winner));
  v_round := jsonb_set(v_round, array['resolvedAt'], to_jsonb(now()));
  v_rounds := jsonb_set(v_rounds, array[v_idx::text], v_round);
  for r in select * from jsonb_array_elements(v_rounds) loop
    if r ->> 'winner' = 'w' then v_w_wins := v_w_wins + 1; elsif r ->> 'winner' = 'b' then v_b_wins := v_b_wins + 1; end if;
  end loop;
  if v_w_wins >= 2 or v_b_wins >= 2 or jsonb_array_length(v_rounds) >= 3 then
    update public.pvp_games set sans = v_rounds,
      status = case when v_w_wins > v_b_wins then 'white_won' when v_b_wins > v_w_wins then 'black_won' else 'draw' end,
      result_reason = 'rush_score', updated_at = now()
    where id = p_game_id returning * into v_game;
  else
    update public.pvp_games set sans = v_rounds, updated_at = now() where id = p_game_id returning * into v_game;
  end if;
  return v_game;
end; $$;
grant execute on function public.rush_resolve_round(bigint) to authenticated;

create or replace function public.rush_forfeit(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'rush' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set
    status = case when v_me = v_game.white_uid then 'black_won' else 'white_won' end,
    result_reason = 'rush_forfeit', updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.rush_forfeit(bigint) to authenticated;

-- ============================================================================
-- N+3.8) 공격 모드(attack) — 플레이 페이지 "스페셜" 미니게임 PvP #4 (v0.5.3, 사용자 설계)
-- ============================================================================
-- "FIFA Mobile 공격 모드 + 체스": 강제 체크메이트 수순이 있는 포지션을 "공격 기회"로 두 참가자에게
-- 각자 계속 부여한다. 제한시간(3분) 동안 기회는 무제한 — 하나를 끝내면(성공/실패) 바로 다음 기회가
-- 온다. 더 많이 메이트시킨 쪽이 승리.
-- 공격 기회 등급: 메이트 수순이 짧을수록(간단하고 빠를수록) 좋은 등급 — S(1수 메이트)·A(2수)·B(3수)·
-- C(4수). 등급은 서버가 정한다: 기본 분포 S 25%·A 35%·B 25%·C 15%에서, 대전 시작 시 스냅샷해 둔 두
-- 참가자의 퍼즐 레이팅(profiles.pub.puzzleRating) 차이만큼 레이팅이 낮은 쪽은 좋은 등급(S·A) 확률이
-- 올라가고 높은 쪽은 내려간다(400점 차이에서 최대 폭).
-- 동점 타이브레이커: ① 가장 낮은 등급(C)부터 B→A→S 순으로 등급별 성공 횟수를 비교해 먼저 더 많은 쪽
-- ② 등급별로도 전부 같으면, 불리한 확률로 플레이한(레이팅이 높은) 쪽 ③ 레이팅도 같으면 무승부.
-- 포지션 풀: 저장소에 번들된 시드(src/data/attackPositions.json — 실전 마스터 대국에서 Stockfish로
-- 검증해 뽑은 강제 메이트) + 개발자가 추가한 포지션(아래 attack_positions 테이블 — 직접 FEN 입력 또는
-- 리체스 퍼즐 API에서 가져오기). 서버는 등급과 무작위 정수(pick)만 정하고, 각 클라이언트는 자기 기회의
-- 포지션을 번들+테이블 풀의 그 등급 목록에서 직접 고른다(src/lib/attackPool.js — 이 브라우저에서 아직 안 나온
-- 포지션 중, 테마를 균등하게 섞어 pick을 시드로 추첨). 상대 화면에는 포지션이 보이지 않으므로 두 클라이언트가
-- 같은 포지션을 고를 필요는 없다(v0.6.1부터).
--   sans[0] = { "h": 1, "startAt": ts, "endAt": ts, "wr": int, "br": int }  (헤더)
--   sans[i>0] = { "c": "w"|"b", "g": "S"|"A"|"B"|"C", "pick": int, "at": ts, "ok": true|false|null, "doneAt": ts|null, "prog": { "s": "ok"|"bad"|"win", "left", "n", "t" }|없음 }
create table if not exists public.attack_positions (
  id bigint generated always as identity primary key,
  fen text not null,
  moves jsonb not null,           -- UCI 수순 배열(공격·수비 번갈아, 마지막은 메이트 수)
  mate_in int not null check (mate_in between 1 and 6),
  source text,                    -- 'lichess:<퍼즐ID>' 또는 'dev'
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_attack_positions_fen on public.attack_positions (fen);
alter table public.attack_positions enable row level security;
drop policy if exists "attack positions read"   on public.attack_positions;
drop policy if exists "attack positions insert" on public.attack_positions;
drop policy if exists "attack positions delete" on public.attack_positions;
create policy "attack positions read"   on public.attack_positions for select using (true);
create policy "attack positions insert" on public.attack_positions for insert with check (public.am_content_editor());
create policy "attack positions delete" on public.attack_positions for delete using (public.am_content_editor());

create or replace function public._attack_grade(p_my int, p_opp int)
returns text language plpgsql as $$
declare t numeric := greatest(-1, least(1, (coalesce(p_opp, 800) - coalesce(p_my, 800)) / 400.0));
  ws numeric := 0.25 * (1 + 0.8 * t); wa numeric := 0.35 * (1 + 0.3 * t);
  wb numeric := 0.25 * (1 - 0.3 * t); wc numeric := 0.15 * (1 - 0.8 * t); x numeric;
begin
  x := random() * (ws + wa + wb + wc);
  if x < ws then return 'S'; end if;
  if x < ws + wa then return 'A'; end if;
  if x < ws + wa + wb then return 'B'; end if;
  return 'C';
end; $$;

-- 대전 시작(헤더 생성) — 두 참가자 중 먼저 부르는 쪽이 만든다. 3초 카운트다운 뒤 3분.
create or replace function public.attack_start(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_wr int; v_br int;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'attack' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' or jsonb_array_length(v_game.sans) > 0 then return v_game; end if;
  select coalesce((pub ->> 'puzzleRating')::int, 800) into v_wr from public.profiles where id = v_game.white_uid;
  select coalesce((pub ->> 'puzzleRating')::int, 800) into v_br from public.profiles where id = v_game.black_uid;
  update public.pvp_games set sans = jsonb_build_array(jsonb_build_object(
      'h', 1, 'startAt', now() + interval '3 seconds', 'endAt', now() + interval '183 seconds', 'wr', coalesce(v_wr, 800), 'br', coalesce(v_br, 800))),
    updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.attack_start(bigint) to authenticated;

-- 다음 공격 기회 받기 — 내 직전 기회가 끝났을 때만(진행 중이면 그대로 반환), 시간 안에서만.
create or replace function public.attack_next(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_h jsonb; v_c text; v_last jsonb; e jsonb; v_my int; v_opp int;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'attack' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_c := 'w'; elsif v_me = v_game.black_uid then v_c := 'b'; else raise exception 'not a participant'; end if;
  if jsonb_array_length(v_game.sans) = 0 then return v_game; end if;
  v_h := v_game.sans -> 0;
  if now() >= (v_h ->> 'endAt')::timestamptz then return v_game; end if;
  for e in select * from jsonb_array_elements(v_game.sans) loop
    if e ->> 'c' = v_c then v_last := e; end if;
  end loop;
  if v_last is not null and (v_last -> 'ok' is null or jsonb_typeof(v_last -> 'ok') = 'null') then return v_game; end if;
  v_my := case when v_c = 'w' then (v_h ->> 'wr')::int else (v_h ->> 'br')::int end;
  v_opp := case when v_c = 'w' then (v_h ->> 'br')::int else (v_h ->> 'wr')::int end;
  update public.pvp_games set sans = sans || jsonb_build_object(
      'c', v_c, 'g', public._attack_grade(v_my, v_opp), 'pick', floor(random() * 1000000)::int, 'at', greatest(now(), (v_h ->> 'startAt')::timestamptz), 'ok', null, 'doneAt', null),
    updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.attack_next(bigint) to authenticated;

-- 내 공격 기회 결과 보고 — 내 것이고 아직 안 끝난 기회만. 종료 시각(+2초 여유) 뒤의 성공은 무효.
create or replace function public.attack_report(p_game_id bigint, p_idx int, p_ok boolean)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_c text; v_e jsonb; v_ok boolean := coalesce(p_ok, false);
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'attack' or v_game.status <> 'active' then return v_game; end if;
  if v_me = v_game.white_uid then v_c := 'w'; elsif v_me = v_game.black_uid then v_c := 'b'; else raise exception 'not a participant'; end if;
  if p_idx < 1 or p_idx >= jsonb_array_length(v_game.sans) then return v_game; end if;
  v_e := v_game.sans -> p_idx;
  if v_e ->> 'c' <> v_c then return v_game; end if;
  if v_e -> 'ok' is not null and jsonb_typeof(v_e -> 'ok') <> 'null' then return v_game; end if;
  if v_ok and now() > ((v_game.sans -> 0 ->> 'endAt')::timestamptz + interval '2 seconds') then v_ok := false; end if;
  v_e := v_e || jsonb_build_object('ok', v_ok, 'doneAt', now());
  update public.pvp_games set sans = jsonb_set(sans, array[p_idx::text], v_e), updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.attack_report(bigint, int, boolean) to authenticated;

-- (v0.6.1) 내 진행 상황 알림 — 상대 화면의 "상대 상황 표시"(체크메이트 수순을 찾는 중 / 정확한 수순 / 실패 / n수 메이트 성공)용.
-- 내 것이고 아직 안 끝난 기회에만 prog = { s: 'ok'|'bad'|'win', left, n, t }를 붙인다. 판정(attack_report·attack_finish)에는 쓰이지 않는 표시값이다.
create or replace function public.attack_progress(p_game_id bigint, p_idx int, p_state text, p_left int, p_n int)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_c text; v_e jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_state is null or p_state not in ('ok', 'bad', 'win') then return; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then return; end if;
  if v_game.game_type <> 'attack' or v_game.status <> 'active' then return; end if;
  if v_me = v_game.white_uid then v_c := 'w'; elsif v_me = v_game.black_uid then v_c := 'b'; else raise exception 'not a participant'; end if;
  if p_idx < 1 or p_idx >= jsonb_array_length(v_game.sans) then return; end if;
  v_e := v_game.sans -> p_idx;
  if v_e ->> 'c' <> v_c then return; end if;
  if v_e -> 'ok' is not null and jsonb_typeof(v_e -> 'ok') <> 'null' then return; end if;
  v_e := v_e || jsonb_build_object('prog', jsonb_build_object('s', p_state, 'left', least(greatest(coalesce(p_left, 0), 0), 9), 'n', least(greatest(coalesce(p_n, 0), 0), 9), 't', now()));
  update public.pvp_games set sans = jsonb_set(sans, array[p_idx::text], v_e), updated_at = now() where id = p_game_id;
end; $$;
grant execute on function public.attack_progress(bigint, int, text, int, int) to authenticated;

-- 결과 확정 — 종료 시각(+3초 여유, 마지막 보고를 기다린다)이 지난 뒤에만. 규칙은 위 설명 참고.
create or replace function public.attack_finish(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_game public.pvp_games; v_h jsonb; e jsonb; g text; v_winner text;
  v_w int := 0; v_b int := 0; v_wg jsonb := '{"S":0,"A":0,"B":0,"C":0}'; v_bg jsonb := '{"S":0,"A":0,"B":0,"C":0}';
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'attack' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' or jsonb_array_length(v_game.sans) = 0 then return v_game; end if;
  v_h := v_game.sans -> 0;
  if now() < (v_h ->> 'endAt')::timestamptz + interval '3 seconds' then return v_game; end if;
  for e in select * from jsonb_array_elements(v_game.sans) loop
    if (e ->> 'ok') = 'true' then
      if e ->> 'c' = 'w' then v_w := v_w + 1; v_wg := jsonb_set(v_wg, array[e ->> 'g'], to_jsonb((v_wg ->> (e ->> 'g'))::int + 1));
      else v_b := v_b + 1; v_bg := jsonb_set(v_bg, array[e ->> 'g'], to_jsonb((v_bg ->> (e ->> 'g'))::int + 1)); end if;
    end if;
  end loop;
  if v_w <> v_b then v_winner := case when v_w > v_b then 'w' else 'b' end;
  else
    foreach g in array array['C', 'B', 'A', 'S'] loop
      if (v_wg ->> g)::int <> (v_bg ->> g)::int then
        v_winner := case when (v_wg ->> g)::int > (v_bg ->> g)::int then 'w' else 'b' end;
        exit;
      end if;
    end loop;
    if v_winner is null then
      v_winner := case when (v_h ->> 'wr')::int > (v_h ->> 'br')::int then 'w' when (v_h ->> 'br')::int > (v_h ->> 'wr')::int then 'b' else 'draw' end;
    end if;
  end if;
  update public.pvp_games set
    status = case v_winner when 'w' then 'white_won' when 'b' then 'black_won' else 'draw' end,
    result_reason = 'attack_score', updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.attack_finish(bigint) to authenticated;

create or replace function public.attack_forfeit(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'attack' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set
    status = case when v_me = v_game.white_uid then 'black_won' else 'white_won' end,
    result_reason = 'attack_forfeit', updated_at = now()
  where id = p_game_id returning * into v_game;
  return v_game;
end; $$;
grant execute on function public.attack_forfeit(bigint) to authenticated;

-- ============================================================================
-- (v0.5.4) 미니게임 전적·레이팅·랭킹
-- ============================================================================
-- 게임(coord/knight/rush/attack)마다 한 사람당 한 행. 실시간 대전(pvp_games)이 끝나는 순간 아래
-- 트리거가 두 사람의 전적(승·패·무·연승)을 올리고, 랜덤 매칭(rated)이면 Elo 레이팅도 바꾼다 —
-- coord_finish·knight_resolve_round·rush_resolve_round·attack_finish·*_forfeit 등 대전을 끝내는
-- 경로가 여럿이라, 각 RPC를 고치는 대신 "status가 active에서 결과로 바뀌는 순간" 하나에 건다.
-- aborted(좀비 정리)는 결과가 아니므로 세지 않는다.
-- 혼자 플레이하기 최고 기록(best_*)도 같은 행에 둔다 — 높을수록 좋은 점수 하나(best_score)로 줄세우고,
-- 화면에 보여줄 원래 형태는 best_detail에 둔다(나이트 경주: {"reached":4,"ms":38200}).
-- 테이블 직접 쓰기 권한은 없다 — 전적·레이팅은 트리거만, 최고 기록은 minigame_submit_best만 바꾼다.
create table if not exists public.minigame_stats (
  uid uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('coord', 'knight', 'rush', 'attack', 'deckmate', 'chess', 'chess_bullet', 'chess_blitz', 'chess_rapid', 'chess_standard')),
  rating int not null default 1200,
  peak_rating int not null default 1200,
  rated_games int not null default 0,
  games int not null default 0,
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  best_score numeric,
  best_detail jsonb,
  best_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (uid, game)
);
-- (v0.6.1) 일반 체스 대국('chess')도 같은 표에 전적·레이팅을 쌓는다. 이미 만들어진 표는 위 create table을 건너뛰므로 제약을 따로 바꾼다.
-- 이 제약이 먼저 넓혀져야 아래 트리거가 'chess' 행을 넣을 수 있다(순서 중요).
alter table public.minigame_stats drop constraint if exists minigame_stats_game_check;
alter table public.minigame_stats add constraint minigame_stats_game_check check (game in ('coord', 'knight', 'rush', 'attack', 'deckmate', 'chess', 'chess_bullet', 'chess_blitz', 'chess_rapid', 'chess_standard'));
create index if not exists idx_minigame_stats_rating on public.minigame_stats (game, rating desc) where rated_games >= 3;
create index if not exists idx_minigame_stats_best on public.minigame_stats (game, best_score desc) where best_score is not null;
alter table public.minigame_stats enable row level security;
drop policy if exists "minigame stats select all" on public.minigame_stats;
create policy "minigame stats select all" on public.minigame_stats for select using (true);
grant select on public.minigame_stats to anon, authenticated;

-- Elo — 처음 20판은 K=40으로 빨리 제자리를 찾고, 그 뒤로는 K=24. 레이팅은 100 아래로 내려가지 않는다.
create or replace function public._minigame_elo(p_me int, p_opp int, p_score numeric, p_rated_games int)
returns int language sql immutable as $$
  select greatest(100, p_me + round((case when p_rated_games < 20 then 40 else 24 end)
    * (p_score - 1.0 / (1.0 + power(10.0, (p_opp - p_me) / 400.0))))::int);
$$;

-- (v0.6.2) 일반 체스 대국의 레이팅은 타임 컨트롤 분류별로 따로 쌓는다 — minigame_stats.game에 'chess_bullet' | 'chess_blitz' | 'chess_rapid' | 'chess_standard'.
-- 분류 기준: 예상 대국 시간 = 초기시간(초) + 40 × 증가시간(초)가 180 미만 불렛, 480 미만 블리츠, 1500 미만 래피드, 그 이상 스탠다드.
-- src/lib/chessRating.js의 상수와 같아야 한다(scripts/check-chess-rating.mjs가 대조). 형식이 이상한 값은 래피드.
create or replace function public._chess_tc_category(p_time_control text)
returns text language sql immutable as $$
  select case
    when p_time_control ~ '^[0-9]{1,6}-[0-9]{1,4}$' then
      case
        when split_part(p_time_control, '-', 1)::bigint + 40 * split_part(p_time_control, '-', 2)::bigint < 180 then 'bullet'
        when split_part(p_time_control, '-', 1)::bigint + 40 * split_part(p_time_control, '-', 2)::bigint < 480 then 'blitz'
        when split_part(p_time_control, '-', 1)::bigint + 40 * split_part(p_time_control, '-', 2)::bigint < 1500 then 'rapid'
        else 'standard'
      end
    else 'rapid'
  end;
$$;

create or replace function public._minigame_on_game_end()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  w public.minigame_stats; b public.minigame_stats;
  v_ws numeric; v_wr int; v_br int; v_game text;
begin
  -- (v0.6.1) 전적·레이팅 집계가 어떤 이유로 실패해도(제약·권한 등) 대국 결과를 확정하는 update 자체는 막지 않는다 — 집계는 부가 기능이고,
  -- 일반 체스까지 이 트리거를 타므로 여기서 예외가 나면 모든 대국이 끝나지 못하는 사고가 된다.
  begin
  -- (v0.6.2) 일반 체스('chess')는 타임 컨트롤 분류별 행('chess_blitz' 등)에 집계한다. 미니게임은 game_type 그대로.
  v_game := case when new.game_type = 'chess' then 'chess_' || public._chess_tc_category(new.time_control) else new.game_type end;
  insert into public.minigame_stats(uid, game) values (new.white_uid, v_game), (new.black_uid, v_game)
    on conflict (uid, game) do nothing;
  select * into w from public.minigame_stats where uid = new.white_uid and game = v_game for update;
  select * into b from public.minigame_stats where uid = new.black_uid and game = v_game for update;
  v_ws := case new.status when 'white_won' then 1 when 'black_won' then 0 else 0.5 end;
  v_wr := w.rating; v_br := b.rating;
  if new.rated then
    v_wr := public._minigame_elo(w.rating, b.rating, v_ws, w.rated_games);
    v_br := public._minigame_elo(b.rating, w.rating, 1 - v_ws, b.rated_games);
    new.rating_delta := jsonb_build_object(
      'w', jsonb_build_object('before', w.rating, 'after', v_wr),
      'b', jsonb_build_object('before', b.rating, 'after', v_br));
  end if;
  update public.minigame_stats set
    rating = v_wr, peak_rating = greatest(peak_rating, v_wr),
    rated_games = rated_games + (case when new.rated then 1 else 0 end),
    games = games + 1,
    wins = wins + (case when v_ws = 1 then 1 else 0 end),
    losses = losses + (case when v_ws = 0 then 1 else 0 end),
    draws = draws + (case when v_ws = 0.5 then 1 else 0 end),
    streak = case when v_ws = 1 then streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when v_ws = 1 then streak + 1 else 0 end),
    updated_at = now()
  where uid = new.white_uid and game = v_game;
  update public.minigame_stats set
    rating = v_br, peak_rating = greatest(peak_rating, v_br),
    rated_games = rated_games + (case when new.rated then 1 else 0 end),
    games = games + 1,
    wins = wins + (case when v_ws = 0 then 1 else 0 end),
    losses = losses + (case when v_ws = 1 then 1 else 0 end),
    draws = draws + (case when v_ws = 0.5 then 1 else 0 end),
    streak = case when v_ws = 0 then streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when v_ws = 0 then streak + 1 else 0 end),
    updated_at = now()
  where uid = new.black_uid and game = v_game;
  exception when others then
    raise warning 'minigame stats skipped for game %: %', new.id, sqlerrm;
  end;
  return new;
end; $$;
-- BEFORE 트리거라 rating_delta를 같은 update 안에서 채운다 — 대전 화면이 구독 중인 그 한 번의 실시간
-- 변경에 결과와 레이팅 변화가 함께 실려 온다(두 번째 update·재귀 트리거 없음).
drop trigger if exists minigame_game_end_trigger on public.pvp_games;
create trigger minigame_game_end_trigger
  before update of status on public.pvp_games
  for each row
  when (old.status = 'active' and new.status in ('white_won', 'black_won', 'draw') and new.game_type in ('coord', 'knight', 'rush', 'attack', 'deckmate', 'chess'))
  execute function public._minigame_on_game_end();

-- 혼자 플레이하기 기록 제출 — 이전 기록보다 좋을 때만 바꾸고, 바뀌었는지 돌려준다. 클라이언트가 계산한
-- 점수라 완전한 검증은 불가능하므로, 게임 규칙상 나올 수 없는 값만 막는다(좌표 30초 150개·나이트 5회
-- 도달·러시아워 전체 별 수·공격 모드 3분 120회).
create or replace function public.minigame_submit_best(p_game text, p_score numeric, p_detail jsonb default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_prev numeric;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_game not in ('coord', 'knight', 'rush', 'attack', 'deckmate') then raise exception 'bad game'; end if;
  if p_score is null or p_score <= 0 then return false; end if;
  -- (v0.7.0 BUG-123) 본인에게만 보이는 개인 기록이므로 위조해도 남에게 영향이 없다. 그래도 도배는 막는다(시간당 120회).
  if public.rate_limit_hit('mgbest:' || v_me, 120, 3600) then return false; end if;
  if (p_game = 'coord' and p_score > 150) or (p_game = 'attack' and p_score > 120) or (p_game = 'rush' and p_score > 300)
     or (p_game = 'knight' and p_score > 5000000)
     or (p_game = 'deckmate' and p_score > 50000) then raise exception 'score out of range'; end if;   -- (v0.8.7) 메이트 러시: 한 문제 최대 780점(카드 6장·보너스 2장·×3) × 2분에 60문제
  insert into public.minigame_stats(uid, game) values (v_me, p_game) on conflict (uid, game) do nothing;
  select best_score into v_prev from public.minigame_stats where uid = v_me and game = p_game for update;
  if v_prev is not null and v_prev >= p_score then return false; end if;
  update public.minigame_stats set best_score = p_score, best_detail = p_detail, best_at = now(), updated_at = now()
    where uid = v_me and game = p_game;
  return true;
end; $$;
grant execute on function public.minigame_submit_best(text, numeric, jsonb) to authenticated;

-- 랭킹 — p_kind: 'rating'(레이팅 대전 3판 이상) | 'best'(혼자 플레이 최고 기록), p_scope: 'all' | 'friends'
-- (나 + 수락된 친구). 상위 p_limit명과, 그 안에 내가 없으면 내 행을 하나 더 붙여 돌려준다(is_me).
-- 같은 점수는 먼저 달성한 사람이 앞선다.
-- (v0.7.0 보안 BUG-123) 순위는 서버가 대국을 진행·확정한 레이팅만으로 매긴다. 혼자 플레이 기록(best)은 브라우저가 신고한 점수라 검증할 수 없어 순위에서 뺐다
-- (p_kind 인자는 옛 클라이언트 호환을 위해 남겨 두지만 무시한다). 본인의 혼자 기록은 minigame_my_best()로만 읽는다.
create or replace function public.minigame_leaderboard(p_game text, p_kind text default 'rating', p_scope text default 'all', p_limit int default 50)
returns table (rank bigint, uid uuid, username text, pub jsonb, rating int, rated_games int, wins int, losses int, draws int, best_score numeric, best_detail jsonb, is_me boolean)
language sql stable security definer set search_path = public as $$
  with pool as (
    select s.* from public.minigame_stats s
    where s.game = p_game
      and s.rated_games >= 3
      and not exists (select 1 from public.profiles d where d.id = s.uid and d.deletion_scheduled_at is not null and d.id is distinct from auth.uid())   -- (v0.7.7 BUG-136) 순위 번호에서도 뺀다
      and (p_scope <> 'friends' or s.uid = auth.uid() or s.uid in (
        select case when e.from_uid = auth.uid() then e.to_uid else e.from_uid end
        from public.friend_edges e
        where e.status = 'accepted' and (e.from_uid = auth.uid() or e.to_uid = auth.uid())))
  ), ranked as (
    select row_number() over (order by p.rating desc, p.updated_at asc) as rank, p.*
    from pool p
  )
  select r.rank, r.uid, pr.username,
    jsonb_build_object('nickname', pr.pub -> 'nickname', 'photo', pr.pub -> 'photo', 'displayId', pr.pub -> 'displayId', 'xp', pr.pub -> 'xp'),
    r.rating, r.rated_games, r.wins, r.losses, r.draws, null::numeric, null::jsonb, r.uid = auth.uid()
  from ranked r join public.profiles pr on pr.id = r.uid and (pr.deletion_scheduled_at is null or pr.id = auth.uid())   -- (v0.7.7 BUG-136)
  where r.rank <= least(greatest(p_limit, 1), 1000) or r.uid = auth.uid()   -- (v0.8.1) 100 → 1000: 소셜 탭 랭킹을 아래로 끝없이(20명씩 더 받음)
  order by r.rank;
$$;
grant execute on function public.minigame_leaderboard(text, text, text, int) to anon, authenticated;

-- 혼자 플레이 기록(best_*)은 본인만 본다: 다른 사람이 읽을 수 있는 컬럼에서 뺀다(표 전체 select 권한을 거두고 안전한 컬럼만 다시 준다).
revoke select on public.minigame_stats from anon, authenticated;
grant select (uid, game, rating, peak_rating, rated_games, games, wins, losses, draws, streak, best_streak, updated_at) on public.minigame_stats to anon, authenticated;
create or replace function public.minigame_my_best()
returns table(uid uuid, game text, best_score numeric, best_detail jsonb) language sql stable security definer set search_path = public as $$
  select s.uid, s.game, s.best_score, s.best_detail from public.minigame_stats s where s.uid = auth.uid() and s.best_score is not null;
$$;

-- (v0.6.2) 봇과 둔 일반 대국 기록 — 실시간 대국(pvp_games)과 달리 서버에 남는 곳이 없어 "내 일반 대국 기록"에서 빠졌다. 대국이 끝나면 클라이언트가 bot_game_record로
-- 한 번 올린다. 레이팅·랭킹에는 전혀 반영되지 않는 순수 기록이라(클라이언트가 보내는 값이므로) 입력 크기·범위만 검증하고, 사람마다 최근 100판만 남긴다.
create table if not exists public.bot_games (
  id bigserial primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  sans text[] not null,
  color text not null check (color in ('w', 'b')),
  result text not null check (result in ('win', 'loss', 'draw')),
  bot_elo int not null,
  time_control text not null default '600-0',
  created_at timestamptz not null default now()
);
create index if not exists idx_bot_games_uid on public.bot_games (uid, created_at desc);
alter table public.bot_games enable row level security;
drop policy if exists "bot games select own" on public.bot_games;
create policy "bot games select own" on public.bot_games for select using (auth.uid() = uid);
grant select on public.bot_games to authenticated;
-- (v0.7.0 보안 BUG-124) 예전 bot_game_record(브라우저가 결과를 신고한 대로 저장)는 없앴다 — 이기지 않은 대국을 승리로 기록할 수 있었다.
-- 이제 서버 API(/api/bot-game)가 chess.js로 수순을 처음부터 재생해 합법·결과(체크메이트 승패·무승부)를 확인한 뒤에만 이 함수를 service_role로 부른다.
drop function if exists public.bot_game_record(text[], text, text, int, text) cascade;
create or replace function public.bot_game_record_verified(p_uid uuid, p_sans text[], p_color text, p_result text, p_bot_elo int, p_time_control text default '600-0')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_me uuid := p_uid; v_id bigint;
begin
  if v_me is null then raise exception 'uid required'; end if;
  if p_color not in ('w', 'b') or p_result not in ('win', 'loss', 'draw') then raise exception 'bad value'; end if;
  if p_sans is null or coalesce(array_length(p_sans, 1), 0) < 2 or array_length(p_sans, 1) > 600 then raise exception 'bad sans'; end if;
  if p_bot_elo is null or p_bot_elo < 100 or p_bot_elo > 3200 then raise exception 'bad bot'; end if;
  if p_time_control is null or p_time_control !~ '^[0-9]{1,6}-[0-9]{1,4}$' then p_time_control := '600-0'; end if;
  insert into public.bot_games(uid, sans, color, result, bot_elo, time_control)
    values (v_me, p_sans, p_color, p_result, p_bot_elo, p_time_control) returning id into v_id;
  delete from public.bot_games where uid = v_me and id not in (select id from public.bot_games where uid = v_me order by created_at desc, id desc limit 100);
  return v_id;
end; $$;
revoke all on function public.bot_game_record_verified(uuid, text[], text, text, int, text) from public, anon, authenticated;
grant execute on function public.bot_game_record_verified(uuid, text[], text, text, int, text) to service_role;

-- (v0.6.2) /user 프로필의 "일반 대국 기록" — 누구의 프로필이든(내 것·남의 것) 같은 함수로 읽는다. pvp_games·bot_games는 본인만 select할 수 있어 남의 기록은 직접 못 읽으므로,
-- 끝난 일반 대국(실시간 pvp_games + 봇 bot_games)의 공개해도 되는 필드(수순·결과·시간 규정·레이팅 증감·상대 이름)만 돌려준다. 채팅·무승부 제안 등 다른 컬럼은 노출하지 않는다.
-- 상대 이름은 닉네임(없으면 아이디). 대국마다 p_uid 기준으로 색(color)과 결과(result)를 계산해 주고, p_offset부터 p_limit판(한 번에 최대 500).
-- (v0.6.6) 실시간 대국은 서버에 영구 저장돼 있으므로 읽을 때 100판으로 자르지 않는다 — p_offset으로 한 번에 최대 500판씩 이어 읽는다(집중 분석 "내 통계"가 전부 모은다). 봇 대국은 저장 자체가 사람당 최근 100판(bot_game_record).
drop function if exists public.profile_recent_games(uuid, int);
create or replace function public.profile_recent_games(p_uid uuid, p_limit int default 100, p_offset int default 0)
returns table (kind text, id bigint, color text, result text, sans jsonb, time_control text, rated boolean, rating_delta jsonb, bot_elo int, opp_name text, ended_at timestamptz)
language sql stable security definer set search_path = public as $$
  with lim as (select least(greatest(coalesce(p_limit, 100), 1), 500) as n, greatest(coalesce(p_offset, 0), 0) as off),
  pvp as (
    select 'pvp'::text as kind, g.id, case when g.white_uid = p_uid then 'w' else 'b' end as color,
      case g.status when 'draw' then 'draw' when 'white_won' then (case when g.white_uid = p_uid then 'win' else 'loss' end)
        else (case when g.black_uid = p_uid then 'win' else 'loss' end) end as result,
      g.sans, g.time_control, g.rated, g.rating_delta, null::int as bot_elo,
      coalesce(nullif(pr.pub ->> 'nickname', ''), pr.username) as opp_name, g.updated_at as ended_at
    from public.pvp_games g
    left join public.profiles pr on pr.id = case when g.white_uid = p_uid then g.black_uid else g.white_uid end and pr.deletion_scheduled_at is null   -- (v0.7.7 BUG-136) 유예 중인 상대 이름은 숨긴다
    where g.game_type = 'chess' and g.status in ('white_won', 'black_won', 'draw')
      and not exists (select 1 from public.profiles d where d.id = p_uid and d.deletion_scheduled_at is not null and d.id is distinct from auth.uid())   -- 유예 중인 계정의 대국 목록은 본인만
      and (g.white_uid = p_uid or g.black_uid = p_uid) and jsonb_array_length(g.sans) > 0
    order by g.updated_at desc limit (select n + off from lim)
  ), bots as (
    select 'bot'::text, b.id, b.color, b.result, to_jsonb(b.sans), b.time_control, false, null::jsonb, b.bot_elo, null::text, b.created_at
    from public.bot_games b where b.uid = p_uid
      and not exists (select 1 from public.profiles d where d.id = p_uid and d.deletion_scheduled_at is not null and d.id is distinct from auth.uid())
    order by b.created_at desc limit (select n + off from lim)
  )
  select * from (select * from pvp union all select * from bots) x order by x.ended_at desc offset (select off from lim) limit (select n from lim);
$$;
grant execute on function public.profile_recent_games(uuid, int, int) to anon, authenticated;

-- ============================================================================
-- N+4) 계정 센터 — Apple/Facebook OAuth 추가 + 계정 탈퇴
-- ============================================================================
-- Apple/Facebook 로그인 자체는 Supabase 대시보드 설정(Authentication → Providers)만으로 동작한다 —
-- src/App.jsx가 이미 Google과 똑같은 방식(GoTrue /auth/v1/authorize?provider=... 리다이렉트)을
-- provider 이름만 바꿔 그대로 재사용하므로 이 파일에서 추가로 만들 것은 없다. SETUP_OAUTH.md에 각
-- 제공자 콘솔에서 클라이언트ID·시크릿을 발급받아 대시보드에 입력하는 절차를 정리해 뒀다.
--
-- "OAuth 간 호환성"(이메일/Google/Apple/Facebook 중 무엇으로 로그인해도 같은 계정 = 같은 UID)은
-- Supabase Auth의 "Identity Linking"으로 해결한다 — auth.users 한 행에 auth.identities 여러 행이
-- 붙는 구조라, profiles.id(=auth.users.id)가 이미 "계정 하나에 대응하는 고유 UID" 그 자체다. 계정
-- 센터(AccountCenterModal)에서 로그인 상태로 다른 제공자를 추가 연결(manual linking, GoTrue
-- "/user/identities/authorize")하거나 연결을 해제(DELETE "/user/identities/{id}")할 수 있다 —
-- 이 두 엔드포인트도 Supabase가 이미 제공하므로 별도 SQL 함수가 필요 없다. 다만 대시보드에서
-- Authentication → Providers → "Allow manual linking"을 켜야 계정 센터의 연결 기능이 동작한다
-- (SETUP_OAUTH.md 참고).
--
-- 계정 탈퇴만 별도 SQL 함수가 필요하다 — auth.users 삭제는 REST(PostgREST)로 직접 열 수 없고
-- (그 테이블은 애초에 REST에 노출되지 않는다), Admin API(서비스 롤 키)는 클라이언트에 절대 노출하면
-- 안 되므로, SECURITY DEFINER 함수로 우회한다. 이 함수는 SQL Editor에서 만들면
-- 소유자가 postgres(Supabase가 auth 스키마에 대한 권한을 이미 준 역할)가 되므로, authenticated로는
-- 원래 불가능한 auth.users delete가 함수 안에서는 가능하다. profiles/pvp_games/chat_messages 등
-- 이 프로젝트의 모든 사용자 데이터 테이블이 auth.users(id)를 on delete cascade로 참조하고 있으므로
-- (일부 "작성자" 컬럼만 on delete set null로 콘텐츠 자체는 남긴다 — 예: puzzles.creator_uid), 이
-- 한 번의 삭제로 계정과 관련 데이터가 함께 정리된다. 되돌릴 수 없다.
--
-- (v0.7.2) 탈퇴는 즉시 삭제가 아니라 1주 유예 뒤 말소다.
--   · request_account_deletion(): 본인 프로필에 deletion_scheduled_at = 지금 + 7일을 기록한다. 진행 중인 대국은 이때 기권 처리한다(상대가 일주일을 기다리지 않게).
--   · 유예 중에는 프로필이 다른 사람에게 보이지 않는다(profiles select 정책). 본인은 다시 로그인해 cancel_account_deletion()으로 취소할 수 있다.
--   · purge_due_account_deletions(): pg_cron이 매시간 실행해 기한이 지난 계정을 _erase_account로 말소한다(아래 pg_cron 블록).
--   · deletion_scheduled_at은 클라이언트가 직접 바꿀 수 없다(_profiles_pub_guard가 되돌린다) — 위 세 함수만 바꾼다.
alter table public.profiles add column if not exists deletion_scheduled_at timestamptz;
create index if not exists idx_profiles_deletion_scheduled on public.profiles (deletion_scheduled_at) where deletion_scheduled_at is not null;
-- 유예 중인 계정은 본인 외에는 프로필을 볼 수 없다.
drop policy if exists "profiles select all" on public.profiles;
create policy "profiles select all" on public.profiles for select using (deletion_scheduled_at is null or id = auth.uid());
drop function if exists public.delete_own_account() cascade;
-- 실제 말소(되돌릴 수 없음) — 내부 전용(_로 시작해 service_role만 실행). request·purge 함수만 이 함수를 부른다.
drop function if exists public._erase_account(uuid) cascade;
create or replace function public._erase_account(p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := p_uid;
begin
  if v_me is null then raise exception 'uid required'; end if;
  -- (v0.6.4, BUG-061) 진행 중인 대국은 지우기 전에 기권 처리한다 — 그대로 지우면 상대 화면에서 대국이 아무 결과 없이 사라지고 레이팅·전적에도 반영되지 않는다.
  -- 상태를 바꾸는 update가 결과 집계 트리거(_minigame_on_game_end)를 거치므로 상대는 정상적인 승리로 기록된다. (v0.7.7 BUG-065) 대국 행은 남고 내 칸만 비워진다.
  update public.pvp_games
     set status = case when white_uid = v_me then 'black_won' else 'white_won' end, updated_at = now()
   where status = 'active' and (white_uid = v_me or black_uid = v_me);
  -- (v0.6.4, BUG-061) 내가 만든 퍼즐은 같이 지운다. puzzles.creator_uid는 on delete set null이라 그냥 두면 퍼즐 행이 작성자 아이디(creator_username)를 단 채 남고,
  -- creator_uid가 비어 "생성자 선점"(위 puzzle_claim_creator) 대상이 돼 아무나 그 퍼즐의 작성자가 될 수 있었다. 방침("퍼즐 등 모든 데이터 영구 삭제")과도 맞지 않았다.
  delete from public.puzzles where creator_uid = v_me;
  delete from auth.users where id = v_me;
  -- (v0.7.7 BUG-065) 대국 행은 참가자 칸만 비워 상대 기록으로 남긴다(set null). 두 사람 모두 탈퇴해 아무도 볼 수 없게 된 대국은 여기서 지운다.
  delete from public.pvp_games where white_uid is null and black_uid is null;
end; $$;
-- 탈퇴 요청 — 유예 기한(지금 + 7일)을 돌려준다. 이미 요청했다면 처음 기한을 그대로 돌려준다(다시 눌러도 기한이 늘어나지 않는다).
create or replace function public.request_account_deletion()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_at timestamptz;
begin
  if v_me is null then raise exception 'auth required'; end if;
  -- 진행 중인 대국은 지금 기권 처리한다(결과 집계 트리거를 거쳐 상대는 정상 승리로 기록된다).
  update public.pvp_games
     set status = case when white_uid = v_me then 'black_won' else 'white_won' end, updated_at = now()
   where status = 'active' and (white_uid = v_me or black_uid = v_me);
  perform set_config('oc.allow_deletion_flag', '1', true);
  update public.profiles set deletion_scheduled_at = coalesce(deletion_scheduled_at, now() + interval '7 days')
   where id = v_me returning deletion_scheduled_at into v_at;
  if v_at is null then raise exception 'profile required'; end if;
  perform public.billing_cancel(v_me, true), public.billing_cancel(v_me, false);   -- (v0.9.6) 탈퇴를 요청하면 정기결제도 그날 멈춘다
  return v_at;
end; $$;
-- 탈퇴 취소 — 유예 중에 다시 로그인한 본인만.
create or replace function public.cancel_account_deletion()
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'auth required'; end if;
  perform set_config('oc.allow_deletion_flag', '1', true);
  update public.profiles set deletion_scheduled_at = null where id = v_me;
end; $$;
-- 내 탈퇴 예정 시각(없으면 null).
create or replace function public.my_account_deletion()
returns timestamptz language sql stable security definer set search_path = public as $$
  select deletion_scheduled_at from public.profiles where id = auth.uid();
$$;
-- 기한이 지난 계정을 말소한다 — pg_cron 전용(목록에 없어 service_role만 실행). 한 계정이 실패해도 나머지는 계속한다. 말소한 계정 수를 돌려준다.
create or replace function public.purge_due_account_deletions()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.profiles where deletion_scheduled_at is not null and deletion_scheduled_at <= now() order by deletion_scheduled_at limit 100 loop
    begin
      perform public._erase_account(r.id); n := n + 1;
    exception when others then
      raise warning 'account purge failed for %: %', r.id, sqlerrm;
    end;
  end loop;
  return n;
end; $$;
-- (v0.9.7, BUG-342) 소셜 로그인만 하고 아이디를 정하지 않은 계정(프로필 없음)을 30일 뒤 지운다 — pg_cron 전용. 지운 계정 수를 돌려준다.
--  · 마지막으로 로그인한 날부터 센다. 이메일 가입은 가입과 함께 프로필이 생기므로 대상이 아니고, 소셜 로그인이 연결된 계정만 본다.
--  · 프로필은 없는데 진행 기록이 있는 계정은 정상적인 미완료 가입이 아니므로 건드리지 않는다(기록을 잃지 않게). 하루 100명까지.
--  · 지우기 전에 대상을 보려면 SQL Editor에서: select count(*) from public._unfinished_signups();
create or replace function public._unfinished_signups()
returns table (uid uuid, last_seen timestamptz) language sql stable security definer set search_path = public as $$
  select u.id, greatest(u.created_at, u.last_sign_in_at) from auth.users u
  where greatest(u.created_at, u.last_sign_in_at) < now() - interval '30 days'
    and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email')
    and not exists (select 1 from public.profiles pr where pr.id = u.id)
    and not exists (select 1 from public.user_progress up where up.id = u.id);
$$;
revoke all on function public._unfinished_signups() from public, anon, authenticated;
create or replace function public.purge_unfinished_signups()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select s.uid from public._unfinished_signups() s order by s.last_seen limit 100 loop
    begin
      -- 그사이 아이디를 정했으면 지우지 않는다. 사용자 행을 먼저 잠가, 동시에 진행 중인 아이디 등록(profiles의 외래키)이 끝나기를 기다린 뒤 확인한다.
      perform 1 from auth.users where id = r.uid for update;
      if exists (select 1 from public.profiles where id = r.uid) then continue; end if;
      perform public._erase_account(r.uid); n := n + 1;
    exception when others then
      raise warning 'unfinished signup purge failed for %: %', r.uid, sqlerrm;
    end;
  end loop;
  return n;
end; $$;
revoke all on function public.purge_unfinished_signups() from public, anon, authenticated;
-- (v0.6.4, BUG-061) 위 수정 이전에 탈퇴한 계정이 남긴 작성자 아이디 정리 — 작성자(creator_uid)가 비었는데 아이디만 남은 퍼즐 중, 그 아이디를 쓰는 현재 계정이 없는 것은 탈퇴 계정의 흔적이다.
update public.puzzles set creator_username = null
 where creator_uid is null and creator_username is not null and creator_username <> ''
   and not exists (select 1 from public.profiles pr where pr.username = puzzles.creator_username);
-- (v0.7.9, 사용자 요청) 생성자 정보가 없는 게시물의 생성자는 openchesskr로 — 작성자가 비었거나(탈퇴·자동 생성) 아이디가 빈 퍼즐을 개발자 계정으로 넘긴다.
--  개발자 계정 프로필이 있을 때만(작성자 uid까지 채워 위의 정리 문장이 다시 비우지 않게). 몇 번 실행해도 결과가 같다.
update public.puzzles pz set creator_uid = oc.id, creator_username = 'openchesskr'
  from public.profiles oc
 where oc.username = 'openchesskr' and pz.creator_uid is null and coalesce(pz.creator_username, '') = '';
-- (v0.7.9, 사용자 요청) 날짜 정보가 없는 게시물(저장 시각 savedAt이 없는 옛 유산)의 날짜는 이 SQL을 실행한 날로 — 한 번 채우면 고정된다.
--  앱도 불러올 때 같은 규칙으로 찍어 다시 공개한다(src/lib/legacyPosts.js stampMissingSavedAt). 퍼즐은 created_at이 not null default now()라 비지 않는다.
update public.profiles pr
   set pub = jsonb_set(pr.pub, '{legacies}', (
     select jsonb_object_agg(e.key, case
       when jsonb_typeof(e.value) = 'object' and coalesce(e.value ->> 'savedAt', '') !~ '^[1-9][0-9]{9,13}$'
         then e.value || jsonb_build_object('savedAt', (extract(epoch from now()) * 1000)::bigint)
       else e.value end)
     from jsonb_each(pr.pub -> 'legacies') e))
 where jsonb_typeof(pr.pub -> 'legacies') = 'object'
   and exists (select 1 from jsonb_each(pr.pub -> 'legacies') e
                where jsonb_typeof(e.value) = 'object' and coalesce(e.value ->> 'savedAt', '') !~ '^[1-9][0-9]{9,13}$');

-- ============================================================================
-- N+5) MID — (v0.5.7 BUG-029) 16-1) profiles_search_by_mid_prefix가 mid 컬럼을 쓰므로 그 앞(16-0)으로 옮겼다.
-- ============================================================================

-- ============================================================================
-- N+6) daily_puzzle_picks — 커뮤니티 인기 퍼즐 기반 "오늘의 퍼즐" 자동 선정 (v0.5.0, 사용자 요청)
-- ============================================================================
-- (기존 방식 폐기) 예전엔 개발자가 2주 단위로 오프닝 태그(daily_puzzle_themes)를 수동 등록하고,
-- 그 태그에 맞는 리체스 퍼즐 후보 JSON을 scripts/build-daily-puzzles.mjs로 미리 만들어
-- public/daily-puzzles/에 배포해 둬야 했다 — 태그 문자열 오타 하나로 그날부터 오늘의 퍼즐이
-- 통째로 안 뜨는 등 관리 부담·실수 위험이 컸다(daily_puzzle_themes 테이블 자체는 더 이상 이
-- 코드가 참조하지 않으니 원하면 나중에 직접 drop해도 무방하다).
-- 대신 이미 커뮤니티가 만들어 puzzles 테이블에 올린 퍼즐 중, puzzle_popularity_all()(좋아요·
-- 리포스트·공유를 사람 단위로 결합한 기존 "인기순" 정렬 지표, 위 7-2번 섹션)이 가장 높은 것을
-- 매일 밤 KST 23:50(다음 날 자정 10분 전, pg_cron)에 자동으로 하나 뽑아 그날의 "오늘의 퍼즐"로
-- 확정해 둔다 — 인기 점수는 계속 바뀌므로, 특정 시각에 한 번 스냅샷을 떠 둬야 그날 하루 모든
-- 유저에게 항상 같은 결과가 보장된다(daily_puzzle_cache와 같은 이유). 이미 한 번 뽑힌 퍼즐은
-- 다시 뽑히지 않는다(같은 퍼즐이 반복 등장하는 것을 막음). 후보 자격은 지금은 "공개 설정 +
-- 실제 풀이 가능한 라인 데이터 보유"만 요구하고 그 외 품질 기준(최소 풀이 수 등)은 아직 두지
-- 않는다 — 커뮤니티 퍼즐이 충분히 쌓이면 나중에 이 함수만 고쳐 기준을 추가하면 된다.
create table if not exists public.daily_puzzle_picks (
  date date primary key,
  puzzle_no bigint references public.puzzles(no) on delete set null,
  score numeric,
  picked_at timestamptz not null default now()
);
alter table public.daily_puzzle_picks enable row level security;
drop policy if exists "daily puzzle picks read" on public.daily_puzzle_picks;
create policy "daily puzzle picks read" on public.daily_puzzle_picks for select using (true);
grant select on public.daily_puzzle_picks to anon, authenticated;

-- 매일 밤 KST 23:50에 다음 날짜(KST 기준) 몫을 확정한다. 이미 그 날짜가 확정돼 있으면(같은
-- 날 재실행 등) 새로 뽑지는 않는다(멱등). 개발자/공동개발자는 설정 탭 패널에서 테스트를
-- 위해 이 함수를 직접 호출할 수 있고, 그 외 로그인 유저는 호출할 수 없다 — pg_cron은 postgres
-- 소유자 권한으로 실행돼 auth.uid()가 null이라 이 검사에 걸리지 않는다.
-- (버그 수정, 사용자 제보) "오늘의 퍼즐로 뽑혔는데 제작자에게 알림이 안 온다" — 예전엔 그 날짜가
-- 이미 확정돼 있으면 맨 위에서 곧장 return해 버려, 알림을 시도하는 순간은 그 퍼즐이 처음 뽑히는
-- 그 한 번뿐이었다. 그런데 그 순간 creator_uid가 아직 null이면(비로그인 게스트가 만들었거나,
-- puzzle_claim_creator가 puzzleShare의 fire-and-forget 호출이라 아직 서버에 반영되기 전이면)
-- 조용히 알림을 건너뛰고, 이후 그 제작자가 로그인해 창작자로 확정돼도(creator_uid가 나중에
-- 채워져도) 그 날짜는 이미 확정된 뒤라 다시는 알림을 시도할 기회가 없었다 — 카드에는 제작자
-- 아이디가 멀쩡히 보이는데 알림만 영영 안 오는 것으로 보였을 것이다. 이제 이미 확정된 날짜라도
-- "그 퍼즐의 지금 creator_uid에게 아직 이 알림이 없으면" 되짚어 보내도록 해, 매일 밤(또는 개발자가
-- 즉시 실행할 때마다) 놓친 알림이 있으면 스스로 복구한다(같은 퍼즐·같은 kind로 이미 알림이 있으면
-- 다시 만들지 않아 중복 알림 걱정은 없다).
-- (v0.5.4 버그 수정, 사용자 제보 "일일 퍼즐이 안 뜬다") 후보를 puzzle_popularity_all()과 inner join하고
-- 있었는데, 그 함수는 좋아요·리포스트·공유가 한 번이라도 있는 퍼즐만 돌려준다. 게다가 한 번 뽑힌 퍼즐은
-- 다시 뽑지 않으므로, 반응이 있는 공개 퍼즐이 전부 한 번씩 뽑히고 나면 후보가 0개가 되어 그날부터 선정
-- 자체가 조용히 멈췄다(v_no is null → return — daily_puzzle_picks에 그 날짜 행이 아예 안 생겨 클라이언트는
-- "아직 미배정"으로만 본다). 이제 ① 반응이 없는 공개 퍼즐도 점수 0으로 후보에 넣고(left join) ② 그래도
-- 모든 공개 퍼즐이 이미 한 번씩 뽑혔으면 가장 오래전에 뽑혔던 퍼즐부터 다시 쓴다. 또 선정된 퍼즐이 나중에
-- 삭제돼 puzzle_no가 null이 된(on delete set null) 날짜도 다시 뽑는다. 뽑는 로직은 _daily_puzzle_pick_for
-- 하나로 모아, 밤 스케줄(내일 몫)과 아래 daily_puzzle_pick_ensure_today(오늘 몫 자가 복구)가 함께 쓴다.
create or replace function public._daily_puzzle_pick_for(p_date date)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_no bigint; v_score numeric; v_creator uuid; v_exists boolean;
  v_reward constant int := 30; -- (사용자 요청) 오늘의 퍼즐로 선정된 제작자에게 지급하는 OC 나이트 코인 보상
begin
  select true, puzzle_no into v_exists, v_no from public.daily_puzzle_picks where date = p_date;
  if v_no is null then
    -- ① 아직 한 번도 안 뽑힌 공개 퍼즐 중 인기 점수가 가장 높은 것(반응이 없으면 0점 — 같은 점수면 번호순)
    select p.no, coalesce(s.score, 0) into v_no, v_score
    from public.puzzles p
    left join public.puzzle_popularity_all() s on s.no = p.no
    where p.is_public
      and jsonb_typeof(p.data -> 'lines') = 'array' and jsonb_array_length(p.data -> 'lines') > 0
      and coalesce(p.data ->> 'isDaily', '') <> 'true'   -- (v0.8.5) 예전 일일 퍼즐 복사본은 후보가 아니다
      and p.data ->> 'study' is null   -- (v0.8.8) 추가 학습 퍼즐도 후보가 아니다
      and not exists (select 1 from public.daily_puzzle_picks d where d.puzzle_no = p.no)
    order by coalesce(s.score, 0) desc, p.no asc
    limit 1;
    -- ② 모든 공개 퍼즐이 이미 한 번씩 뽑혔으면 — 가장 오래전(마지막 선정일이 가장 이른) 퍼즐을 다시 쓴다.
    if v_no is null then
      select p.no, coalesce(s.score, 0) into v_no, v_score
      from public.puzzles p
      join (select puzzle_no, max(date) as last_date from public.daily_puzzle_picks where puzzle_no is not null group by puzzle_no) d on d.puzzle_no = p.no
      left join public.puzzle_popularity_all() s on s.no = p.no
      where p.is_public
        and jsonb_typeof(p.data -> 'lines') = 'array' and jsonb_array_length(p.data -> 'lines') > 0
        and coalesce(p.data ->> 'isDaily', '') <> 'true'
        and p.data ->> 'study' is null   -- (v0.8.8) 추가 학습 퍼즐은 일일 퍼즐 후보가 아니다
      order by d.last_date asc, coalesce(s.score, 0) desc, p.no asc
      limit 1;
    end if;
    if v_no is null then return null; end if; -- 공개 퍼즐이 정말 하나도 없음
    if coalesce(v_exists, false) then
      -- 선정됐던 퍼즐이 삭제돼 비어 있던 날짜 — 다시 채운다(동시에 다른 호출이 먼저 채웠으면 그 값을 쓴다).
      update public.daily_puzzle_picks set puzzle_no = v_no, score = v_score, picked_at = now() where date = p_date and puzzle_no is null;
    else
      insert into public.daily_puzzle_picks(date, puzzle_no, score) values (p_date, v_no, v_score) on conflict (date) do nothing;
    end if;
    select puzzle_no into v_no from public.daily_puzzle_picks where date = p_date; -- 동시 실행으로 먼저 확정된 값이 있으면 그걸 따른다
  end if;
  if v_no is null then return null; end if;
  -- (사용자 요청) 선정된 퍼즐의 제작자에게 알림 + 보상을 준다 — 이 함수가 SECURITY DEFINER(테이블
  -- 소유자 권한)로 실행되므로 notifications의 "notif insert auth" RLS(본인 관련 kind만 클라이언트가
  -- 직접 insert 가능)를 그대로 우회해 다른 사람(제작자)에게도 알림을 만들 수 있다 — puzzle_delete 등
  -- 다른 SECURITY DEFINER 함수들과 같은 패턴. claimed:false로 시작해, 클라이언트의 "받기" 버튼을
  -- 눌러야 보상이 지급된 것으로 표시된다(실제 코인 지급 자체는 이 앱의 다른 보상과 동일하게
  -- 클라이언트 progress에 반영 — user_progress 전체가 이미 클라이언트 신뢰 구조임, 20번 섹션 참고).
  -- 같은 퍼즐이 ②로 다시 뽑혀도 같은 no·kind의 알림이 이미 있으면 다시 만들지 않는다(보상 중복 방지).
  select creator_uid into v_creator from public.puzzles where no = v_no;
  if v_creator is not null and not exists (
    select 1 from public.notifications
    where to_uid = v_creator and kind = 'daily_puzzle_selected' and (payload ->> 'no')::bigint = v_no
  ) then
    insert into public.notifications(to_uid, kind, payload, reward_amount)
    values (v_creator, 'daily_puzzle_selected', jsonb_build_object('no', v_no, 'date', p_date, 'reward', v_reward, 'claimed', false), v_reward);
  end if;
  return v_no;
end; $$;
revoke all on function public._daily_puzzle_pick_for(date) from public, anon, authenticated;

-- 매일 밤 KST 23:50에 다음 날짜(KST 기준) 몫을 확정한다(pg_cron). 개발자/공동개발자는 설정 탭 패널에서
-- 테스트를 위해 직접 호출할 수 있고, 그 외 로그인 유저는 호출할 수 없다 — pg_cron은 postgres 소유자
-- 권한으로 실행돼 auth.uid()가 null이라 이 검사에 걸리지 않는다. 이미 확정된 날짜라도 그 퍼즐 제작자에게
-- 알림이 아직 없으면 되짚어 보낸다(creator_uid가 나중에 채워지는 경우의 놓친 알림 자가 복구).
create or replace function public.daily_puzzle_pick_run()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_content_editor(auth.uid()) then raise exception 'not_authorized'; end if;
  perform public._daily_puzzle_pick_for((now() at time zone 'Asia/Seoul')::date + 1);
end; $$;
grant execute on function public.daily_puzzle_pick_run() to authenticated;

-- (v0.5.4 버그 수정) 오늘(KST) 몫 자가 복구 — pg_cron이 꺼져 있거나 밤 실행이 실패해(또는 위 후보 소진
-- 버그로) 오늘 날짜 행이 없으면, 퍼즐 탭을 연 첫 사람의 호출로 그 자리에서 오늘 몫을 확정한다. 오늘
-- 날짜만 다룰 수 있고 이미 확정돼 있으면 그 값을 그대로 돌려주기만 하므로, 누가 불러도 결과는 밤 스케줄과
-- 같은 규칙의 한 번뿐인 확정이다.
create or replace function public.daily_puzzle_pick_ensure_today()
returns bigint language plpgsql security definer set search_path = public as $$
begin
  return public._daily_puzzle_pick_for((now() at time zone 'Asia/Seoul')::date);
end; $$;
grant execute on function public.daily_puzzle_pick_ensure_today() to anon, authenticated;

-- ============================================================================
-- N+7) PvP 관전 모드 (신규 기능, 사용자 요청) — 진행 중인(친구의) 실시간 대국을 참가자가 아닌
-- 다른 로그인 유저도 읽기 전용으로 볼 수 있게 한다. 지금까지 pvp_games는 "참가자 본인만 select"
-- 였는데(그 위 N+1 섹션), 관전은 그 원칙을 "진행 중(active)인 대국은 공개"로 한 번 완화한다 —
-- 체스 사이트들의 일반적인 "라이브 대국은 누구나 볼 수 있다" 관례와 같은 선택이고, sans/시계 같은
-- 대국 내용 자체가 노출될 뿐 계정 정보(이메일 등)는 여전히 노출되지 않는다.
-- (코드 리뷰 수정) 처음엔 끝난 대국을 참가자만 계속 볼 수 있게 막았는데, 그러면 관전 중이던 대국이
-- 체크메이트/시간초과 등으로 막 끝나는 그 순간 상태가 'active'에서 벗어나 이 정책을 더는 통과하지
-- 못해 realtime 갱신도 폴백 폴링도 조용히 아무것도 못 받아오고, 관전자 화면은 끝나기 직전 위치에서
-- 영원히 멈춘 채 결과도 못 본다. 끝난 직후 10분까지는 계속 공개해 관전자가 결과를 볼 수 있게 하고,
-- 그 창을 넘기면(더는 "지금 보는" 용도가 아니게 되면) 다시 참가자만 볼 수 있게 좁힌다.
-- (코드 리뷰 수정) 이 파일 전체를 다시 실행해도 안전해야 하는데(pg_cron 재등록 안내와 같은 원칙),
-- 두 번째 실행부터는 위 N+1 섹션이 "own" 정책을 다시 만들어 두고 여기서 다시 드롭하므로, 이 정책
-- 이름 자체도 미리 드롭해 두지 않으면 두 번째 CREATE POLICY가 "이미 있다" 오류로 실패해 그 뒤의
-- 모든 문(pg_cron 스케줄 등)이 적용되지 않은 채 스크립트가 중단된다.
drop policy if exists "pvp games select own" on public.pvp_games;
drop policy if exists "pvp games select own or spectate" on public.pvp_games;
-- (v0.7.0 보안 BUG-119) 예전에는 진행 중인 모든 대국이 비로그인에게까지 공개돼 대국자 uid·수순·시계를 누구나 긁어 갈 수 있었다. 관전은 '친구의 대국을 구경하는 기능'이므로
-- 대국자의 친구(수락된 friend_edges)인 로그인 사용자에게만 연다 — 참가자 본인은 언제나 읽는다.
create policy "pvp games select own or spectate" on public.pvp_games for select using (
  auth.uid() = white_uid or auth.uid() = black_uid
  or (
    auth.uid() is not null
    and (status = 'active' or updated_at > now() - interval '10 minutes')
    and exists (
      select 1 from public.friend_edges fe
      where fe.status = 'accepted'
        and ((fe.from_uid = auth.uid() and fe.to_uid in (pvp_games.white_uid, pvp_games.black_uid))
          or (fe.to_uid = auth.uid() and fe.from_uid in (pvp_games.white_uid, pvp_games.black_uid)))
    )
  )
);

-- ============================================================================
-- 채팅 강화 (v0.5.7, 사용자 요청 "실제 SNS 수준으로") — 이모지 반응·수 투표·신고·대화방 목록 요약
-- (답장 reply_to, 투표 poll, 같이 보기 cobo 컬럼과 차단 user_blocks는 위 5) chat_messages 절에 있다)
-- ============================================================================
-- 이모지 반응 — 메시지 하나에 사람마다 여러 개(서로 다른 이모지)를 달 수 있다. 그 대화의 두 사람만 보고 달 수 있다.
create table if not exists public.chat_reactions (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🔥')),
  created_at timestamptz not null default now(),
  primary key (message_id, uid, emoji)
);
alter table public.chat_reactions enable row level security;
drop policy if exists "reactions read" on public.chat_reactions;
drop policy if exists "reactions insert" on public.chat_reactions;
drop policy if exists "reactions delete" on public.chat_reactions;
-- chat_messages의 select 정책이 그 대화의 두 사람에게만 행을 보여 주므로, exists가 참이면 곧 대화 당사자다.
create policy "reactions read" on public.chat_reactions for select using (exists (select 1 from public.chat_messages m where m.id = message_id));
create policy "reactions insert" on public.chat_reactions for insert with check (auth.uid() = uid and exists (select 1 from public.chat_messages m where m.id = message_id) and not public.my_deletion_pending());
create policy "reactions delete" on public.chat_reactions for delete using (auth.uid() = uid);
grant select, insert, delete on public.chat_reactions to authenticated;

-- "여기서 뭐 둘래?" 투표 — 투표 카드(chat_messages.poll) 하나에 사람마다 한 표(수 SAN), 다시 두면 바뀐다.
create table if not exists public.chat_poll_votes (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  san text not null check (char_length(san) between 2 and 10),
  created_at timestamptz not null default now(),
  primary key (message_id, uid)
);
alter table public.chat_poll_votes enable row level security;
drop policy if exists "poll votes read" on public.chat_poll_votes;
drop policy if exists "poll votes insert" on public.chat_poll_votes;
drop policy if exists "poll votes update" on public.chat_poll_votes;
create policy "poll votes read" on public.chat_poll_votes for select using (exists (select 1 from public.chat_messages m where m.id = message_id));
create policy "poll votes insert" on public.chat_poll_votes for insert with check (auth.uid() = uid and exists (select 1 from public.chat_messages m where m.id = message_id and m.poll is not null) and not public.my_deletion_pending());
-- 표를 바꿀 땐 upsert(merge-duplicates)가 모든 컬럼을 다시 쓰므로, 본인 표(uid)를 투표 카드(poll) 메시지 안에서만 바꿀 수 있게 with check로 묶는다.
create policy "poll votes update" on public.chat_poll_votes for update using (auth.uid() = uid)
  with check (auth.uid() = uid and exists (select 1 from public.chat_messages m where m.id = message_id and m.poll is not null));
grant select, insert, update on public.chat_poll_votes to authenticated;

-- (v0.7.1 기능, 사용자 요청) 퀴즈 답 — 퀴즈 카드(chat_messages.quiz) 하나에 받는 사람이 한 번만 답한다(한 번 낸 답은 바꿀 수 없다: update·delete 권한 없음).
-- 보낸 사람은 자기 퀴즈에 답할 수 없고(받는 사람만), 두 사람 모두 읽을 수 있다(select 정책의 서브쿼리가 chat_messages RLS를 거치므로 참가자만).
create table if not exists public.chat_quiz_answers (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  san text not null check (char_length(san) between 2 and 10),
  created_at timestamptz not null default now(),
  primary key (message_id, uid)
);
alter table public.chat_quiz_answers enable row level security;
drop policy if exists "quiz answers read" on public.chat_quiz_answers;
drop policy if exists "quiz answers insert" on public.chat_quiz_answers;
create policy "quiz answers read" on public.chat_quiz_answers for select using (exists (select 1 from public.chat_messages m where m.id = message_id));
create policy "quiz answers insert" on public.chat_quiz_answers for insert with check (auth.uid() = uid and exists (select 1 from public.chat_messages m where m.id = message_id and m.quiz is not null and m.to_uid = auth.uid()) and not public.my_deletion_pending());
grant select, insert on public.chat_quiz_answers to authenticated;
do $quizrt$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_quiz_answers') then
    alter publication supabase_realtime add table public.chat_quiz_answers;
  end if;
end $quizrt$;

-- 신고 — 신고 대상 메시지의 그 순간 본문을 서버가 복사해 둔다(나중에 지워져도 검토할 수 있게, 클라이언트가 본문을 위조할 수 없게).
-- 신고한 사람은 자기 신고만 볼 수 있고, 검토는 대시보드(service role)에서 한다.
create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  reporter uuid not null,     -- (v0.7.7 BUG-064) 외래키 없음: 탈퇴해도 신고는 보관 기간 동안 남는다(아래 설명)
  target_uid uuid not null,
  message_id bigint references public.chat_messages(id) on delete set null,
  message_snapshot jsonb,
  reason text not null check (reason ~ '^(spam|abuse|sexual|cheating|other)(,(spam|abuse|sexual|cheating|other))*$'),
  detail text check (detail is null or char_length(detail) <= 500),
  status text not null default 'open',
  created_at timestamptz not null default now(),
  check (reporter <> target_uid)
);
-- (v0.6.1) 신고 사유를 여러 개("spam,abuse") 고를 수 있고, 신고 순간의 최근 대화(context)도 함께 남긴다. 이미 만들어진 표는 위 create table을 건너뛰므로 따로 바꾼다.
alter table public.user_reports drop constraint if exists user_reports_reason_check;
alter table public.user_reports add constraint user_reports_reason_check check (reason ~ '^(spam|abuse|sexual|cheating|other)(,(spam|abuse|sexual|cheating|other))*$');
alter table public.user_reports add column if not exists context jsonb;
-- (v0.7.7 BUG-064) 신고 보관 — 예전엔 신고자·피신고자 칸이 사용자 cascade라, 신고당한 사람이 탈퇴하면 증거(메시지 사본 포함)가 즉시 사라져
--  개인정보처리방침("처리 완료 후 일정 기간 보관 후 삭제")과 달랐다. 이제 두 칸은 값으로만 남기고(외래키 해제), 신고 순간의 아이디를 함께 복사해 둔다.
--  처리 완료(done)된 신고는 1년 뒤, 처리되지 않은 신고도 2년 뒤에는 purge_old_reports(매일 cron)가 지운다.
alter table public.user_reports drop constraint if exists user_reports_reporter_fkey;
alter table public.user_reports drop constraint if exists user_reports_target_uid_fkey;
alter table public.user_reports add column if not exists reporter_username text;
alter table public.user_reports add column if not exists target_username text;
alter table public.user_reports add column if not exists resolved_at timestamptz;
update public.user_reports r set reporter_username = pr.username from public.profiles pr where pr.id = r.reporter and r.reporter_username is null;
update public.user_reports r set target_username = pr.username from public.profiles pr where pr.id = r.target_uid and r.target_username is null;
update public.user_reports set resolved_at = created_at where status = 'done' and resolved_at is null;
create index if not exists idx_user_reports_reporter_created on public.user_reports (reporter, created_at desc);
alter table public.user_reports enable row level security;
drop policy if exists "reports read own" on public.user_reports;
create policy "reports read own" on public.user_reports for select using (auth.uid() = reporter);
grant select on public.user_reports to authenticated;
-- (v0.9.5 BUG-368, BUG-370) 게시물 신고 — p_kind('note' 수 설명, 'legacy' 유산과 대국, 'puzzle' 퍼즐)와 p_ref(번호나 아이디)를 받으면 신고 순간의 내용을 서버가 복사한다.
--  인자가 늘어 예전 4개짜리 함수는 지운다(둘 다 있으면 예전 앱의 호출이 어느 쪽인지 정해지지 않는다). 예전 앱의 4개 인자 호출은 기본값으로 그대로 된다.
drop function if exists public.user_report(uuid, bigint, text, text);
create or replace function public.user_report(p_target uuid, p_message_id bigint, p_reason text, p_detail text, p_kind text default null, p_ref text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_snap jsonb; v_id bigint; v_ctx jsonb;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if p_target is null or p_target = v_me then raise exception 'bad target'; end if;
  if p_message_id is not null then
    -- 내가 받은(또는 보낸) 그 사람의 메시지만 신고할 수 있다.
    select to_jsonb(m) - 'read' into v_snap from public.chat_messages m
    where m.id = p_message_id and m.from_uid = p_target and m.to_uid = v_me;
    if v_snap is null then raise exception 'message not found'; end if;
    -- (v0.6.1) 신고 순간 두 사람의 최근 대화 15개를 복사해 둔다 — 앞뒤 맥락을 보고 판단하고, 나중에 지워져도 남게(서버가 복사하므로 위조 불가).
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'from_uid', x.from_uid, 'body', x.body, 'emoji', x.emoji, 'created_at', x.created_at) order by x.created_at, x.id), '[]'::jsonb)
      into v_ctx from (
        select c.id, c.from_uid, c.body, c.emoji, c.created_at from public.chat_messages c
        where (c.from_uid = v_me and c.to_uid = p_target) or (c.from_uid = p_target and c.to_uid = v_me)
        order by c.created_at desc, c.id desc limit 15) x;
  elsif p_kind is not null then
    if p_kind = 'note' and p_ref ~ '^[0-9]{1,18}$' then
      select jsonb_build_object('kind', 'note', 'ref', p_ref, 'body', n.body, 'move_key', left(n.move_key, 2000)) into v_snap
        from public.move_notes n where n.id = p_ref::bigint and n.uid = p_target;
    elsif p_kind = 'legacy' then
      select jsonb_build_object('kind', 'legacy', 'ref', p_ref, 'entry', case when length((pr.pub -> 'legacies' -> p_ref)::text) <= 20000 then pr.pub -> 'legacies' -> p_ref end) into v_snap
        from public.profiles pr where pr.id = p_target and jsonb_typeof(pr.pub -> 'legacies' -> p_ref) = 'object';
    elsif p_kind = 'puzzle' and p_ref ~ '^[0-9]{1,18}$' then
      select jsonb_build_object('kind', 'puzzle', 'ref', p_ref, 'name', left(z.data ->> 'name', 200)) into v_snap
        from public.puzzles z where z.no = p_ref::bigint and z.creator_uid = p_target;   -- 작성자를 모르는 퍼즐을 아무에게나 씌우지 못하게
    end if;
    if v_snap is null then raise exception 'content not found'; end if;
  else
    -- (v0.6.0) 프로필 신고 — 신고 순간의 아이디·닉네임·소개·사진 여부를 서버가 복사해 둔다(나중에 고쳐도 검토 가능, 위조 불가).
    select jsonb_build_object('kind', 'profile', 'username', pr.username, 'nickname', pr.pub ->> 'nickname',
                              'bio', pr.pub ->> 'bio', 'has_photo', (pr.pub ->> 'photo') is not null)
      into v_snap from public.profiles pr where pr.id = p_target;
    if v_snap is null then raise exception 'target not found'; end if;
  end if;
  -- 같은 사람이 짧은 시간에 신고를 쏟아내지 못하게(스팸 신고) 하루 20건으로 제한한다.
  if (select count(*) from public.user_reports where reporter = v_me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports';
  end if;
  insert into public.user_reports(reporter, target_uid, message_id, message_snapshot, context, reason, detail, reporter_username, target_username)
  values (v_me, p_target, p_message_id, v_snap, v_ctx, p_reason, nullif(left(coalesce(p_detail, ''), 500), ''),
          (select username from public.profiles where id = v_me), (select username from public.profiles where id = p_target))
  returning id into v_id;
  return v_id;
end; $$;
grant execute on function public.user_report(uuid, bigint, text, text, text, text) to authenticated;

-- (v0.6.1, 사용자 요청) 개발자 모드에서 신고 열람 — 개발자 계정(openchesskr)만. 신고한 사람·신고당한 사람 아이디, 사유, 신고된 메시지와 최근 대화를 돌려준다.
-- 공동 개발자에게는 열지 않는다(개인 대화 내용이 들어 있어서). 표 자체는 신고자 본인만 읽을 수 있고(RLS), 이 함수만 개발자에게 전체를 보여 준다.
create or replace function public._is_dev_account(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles pr where pr.id = p_uid and pr.username = 'openchesskr');
$$;
-- (v0.9.5 BUG-370) 신고당한 사람(target_uid, 탈퇴했으면 null)과 지금 정지 상태, 그 신고로 한 조치(actions)를 함께 준다. 돌려주는 칸이 늘어 먼저 지우고 만든다.
drop function if exists public.reports_for_dev(int);
create or replace function public.reports_for_dev(p_limit int default 100)
returns table (id bigint, reporter_username text, target_username text, reason text, detail text, message_id bigint, message_snapshot jsonb, context jsonb, status text, created_at timestamptz,
               target_uid uuid, suspended boolean, suspended_until timestamptz, actions jsonb)
language sql stable security definer set search_path = public as $$
  -- (v0.7.7 BUG-064) 탈퇴한 사람의 신고도 보이게 left join + 신고 순간 아이디 사본
  select r.id, coalesce(rp.username, r.reporter_username, '(탈퇴)'), coalesce(tp.username, r.target_username, '(탈퇴)'), r.reason, r.detail, r.message_id, r.message_snapshot, r.context, r.status, r.created_at,
    tp.id, public._account_suspended(tp.id),
    (select m.until from public.moderation_actions m where m.target_uid = tp.id and m.action = 'suspend' and m.lifted_at is null and (m.until is null or m.until > now()) order by m.id desc limit 1),
    coalesce((select jsonb_agg(m.action order by m.id) from public.moderation_actions m where m.report_id = r.id), '[]'::jsonb)
  from public.user_reports r
  left join public.profiles rp on rp.id = r.reporter
  left join public.profiles tp on tp.id = r.target_uid
  where public._is_dev_account(auth.uid())
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 300);
$$;
grant execute on function public.reports_for_dev(int) to authenticated;
create or replace function public.report_set_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._is_dev_account(auth.uid()) then raise exception 'dev only'; end if;
  if p_status not in ('open', 'done') then raise exception 'bad status'; end if;
  update public.user_reports set status = p_status, resolved_at = case when p_status = 'done' then coalesce(resolved_at, now()) else null end where id = p_id;
end; $$;
-- (v0.9.5 BUG-370) 운영자 조치 — 개발자 계정만. 신고 화면의 버튼이 부른다. 조치는 모두 moderation_actions에 남는다.
--  p_action: remove_note, remove_legacy, remove_puzzle(p_ref = 번호나 아이디) / clear_nickname, clear_bio, clear_photo / suspend(p_days, 비우면 무기한) / unsuspend
--  반환: { changed: 실제로 바뀌었는지, suspended, until }. 이미 지워진 게시물이면 changed가 false다.
create or replace function public.moderate(p_action text, p_target uuid, p_ref text default null, p_days int default null, p_report_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_changed boolean := false; v_field text; v_val text; v_until timestamptz;
begin
  if not public._is_dev_account(auth.uid()) then raise exception 'dev only'; end if;
  if not exists (select 1 from public.profiles where id = p_target) then raise exception 'target not found'; end if;
  if p_action in ('remove_note', 'remove_puzzle') and coalesce(p_ref, '') !~ '^[0-9]{1,18}$' then raise exception 'bad ref'; end if;
  if p_action = 'remove_note' then
    delete from public.move_notes where id = p_ref::bigint and uid = p_target;
    v_changed := found;
  elsif p_action = 'remove_puzzle' then
    delete from public.puzzles where no = p_ref::bigint and creator_uid = p_target;
    v_changed := found;
    if v_changed then insert into public.removed_puzzles(no) values (p_ref::bigint) on conflict (no) do nothing; end if;
  elsif p_action = 'remove_legacy' then
    v_changed := exists (select 1 from public.profiles where id = p_target and pub -> 'legacies' ? p_ref);
  elsif p_action in ('clear_nickname', 'clear_bio', 'clear_photo') then
    v_field := substr(p_action, 7);
    select nullif(pub ->> v_field, '') into v_val from public.profiles where id = p_target;
    v_changed := v_val is not null;
  elsif p_action = 'suspend' then
    if public._is_dev_account(p_target) then raise exception 'cannot suspend dev'; end if;
    if p_days is not null and p_days not between 1 and 3650 then raise exception 'bad days'; end if;
    update public.moderation_actions set lifted_at = now() where target_uid = p_target and action = 'suspend' and lifted_at is null;
    delete from public.pvp_queue where uid = p_target;
    v_changed := true;
  elsif p_action = 'unsuspend' then
    update public.moderation_actions set lifted_at = now() where target_uid = p_target and action = 'suspend' and lifted_at is null;
    v_changed := found;
  else raise exception 'bad action';
  end if;
  if v_changed and p_action <> 'unsuspend' then
    insert into public.moderation_actions(target_uid, action, ref, value_md5, until, report_id)
    values (p_target, p_action, p_ref, md5(v_val), case when p_action = 'suspend' then now() + make_interval(days => p_days) end, p_report_id);
    -- 유산과 프로필 값은 위 기록을 보고 _profiles_pub_guard가 지운다. 지우는 규칙을 한 곳에만 두려고 여기서는 다시 저장만 한다.
    if p_action = 'remove_legacy' or v_field is not null then update public.profiles set pub = pub where id = p_target; end if;
  end if;
  select m.until into v_until from public.moderation_actions m where m.target_uid = p_target and m.action = 'suspend' and m.lifted_at is null order by m.id desc limit 1;
  return jsonb_build_object('changed', v_changed, 'suspended', public._account_suspended(p_target), 'until', v_until);
end; $$;
-- 내 정지 상태 — 정지 중이 아니면 null, 정지 중이면 { until }(무기한이면 until이 null).
create or replace function public.my_suspension()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('until', m.until) from public.moderation_actions m
  where m.target_uid = auth.uid() and m.action = 'suspend' and m.lifted_at is null and (m.until is null or m.until > now()) order by m.id desc limit 1;
$$;
-- (v0.7.7 BUG-064) 보관 기간이 지난 신고 삭제 — 처리 완료 후 1년, 처리되지 않은 신고는 접수 후 2년. 서버 전용(cron).
create or replace function public.purge_old_reports()
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  delete from public.user_reports
   where (status = 'done' and resolved_at < now() - interval '1 year')
      or created_at < now() - interval '2 years';
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
grant execute on function public.report_set_status(bigint, text) to authenticated;

-- (v0.9.7, 사용자 요청) 의견 보내기 — 버그, 제안, 기타 의견을 앱 안에서 보내고 개발자 계정이 답장한다. 답장하면 알림(종, 앱 푸시)이 간다.
--  · 본인 것만 읽을 수 있고(RLS), 쓰기는 아래 함수로만 한다. 전체 목록과 답장은 개발자 계정(openchesskr)만.
--  · 탈퇴하면 함께 지워진다(cascade). 처리 완료 후 1년, 처리 전이면 접수 후 2년이 지나면 purge_old_feedback(매일 cron)이 지운다.
create table if not exists public.user_feedback (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  body text not null check (char_length(body) between 1 and 2000),
  screen text check (char_length(screen) <= 40),
  app_version text check (char_length(app_version) <= 20),
  device text check (char_length(device) <= 200),
  status text not null default 'open' check (status in ('open', 'done')),
  reply text check (char_length(reply) between 1 and 2000),
  replied_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_user_feedback_uid_created on public.user_feedback (uid, created_at desc);
create index if not exists idx_user_feedback_created on public.user_feedback (created_at desc);
alter table public.user_feedback enable row level security;
revoke all on public.user_feedback from public, anon, authenticated;
drop policy if exists "feedback read own" on public.user_feedback;
create policy "feedback read own" on public.user_feedback for select using (auth.uid() = uid);
grant select on public.user_feedback to authenticated;
grant all on public.user_feedback to service_role;
create or replace function public.feedback_send(p_kind text, p_body text, p_screen text, p_version text, p_device text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_body text := btrim(coalesce(p_body, ''), E' \t\r\n'); v_id bigint;
begin
  if v_me is null then raise exception 'auth required'; end if;
  if not exists (select 1 from public.profiles where id = v_me) then raise exception 'profile required'; end if;
  if p_kind is null or p_kind not in ('bug', 'idea', 'other') or char_length(v_body) not between 1 and 2000 then raise exception 'invalid feedback'; end if;
  -- 하루 10건까지. 동시에 여러 번 눌러도 넘지 않게 사람마다 한 줄로 세운다.
  perform pg_advisory_xact_lock(hashtextextended('feedback:' || v_me::text, 0));
  if (select count(*) from public.user_feedback where uid = v_me and created_at > now() - interval '1 day') >= 10 then raise exception 'too many feedback'; end if;
  insert into public.user_feedback(uid, kind, body, screen, app_version, device)
    values (v_me, p_kind, v_body, nullif(left(p_screen, 40), ''), nullif(left(p_version, 20), ''), nullif(left(p_device, 200), ''))
    returning id into v_id;
  return v_id;
end; $$;
grant execute on function public.feedback_send(text, text, text, text, text) to authenticated;
drop function if exists public.feedback_for_dev(int);
create or replace function public.feedback_for_dev(p_limit int default 100)
returns table (id bigint, username text, kind text, body text, screen text, app_version text, device text, status text, reply text, replied_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  -- 처리 전인 것을 먼저 준다. 처리한 의견이 많이 쌓여도 기다리는 의견이 목록에서 밀려나지 않게.
  select f.id, pr.username, f.kind, f.body, f.screen, f.app_version, f.device, f.status, f.reply, f.replied_at, f.created_at
  from public.user_feedback f left join public.profiles pr on pr.id = f.uid
  where public._is_dev_account(auth.uid())
  order by (f.status = 'open') desc, f.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 300);
$$;
grant execute on function public.feedback_for_dev(int) to authenticated;
-- 답장 — 처리 완료로 바꾸고 보낸 사람에게 알린다. 답장을 고치면 새로 알리고 앞의 알림은 지운다. 같은 글을 다시 보내면 아무 일도 하지 않고 false.
create or replace function public.feedback_reply(p_id bigint, p_reply text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_reply text := btrim(coalesce(p_reply, ''), E' \t\r\n'); v_row public.user_feedback;
begin
  if not public._is_dev_account(v_me) then raise exception 'dev only'; end if;
  if char_length(v_reply) not between 1 and 2000 then raise exception 'invalid reply'; end if;
  select * into v_row from public.user_feedback where id = p_id for update;
  if not found then raise exception 'feedback not found'; end if;
  if v_row.reply is not distinct from v_reply then return false; end if;
  update public.user_feedback set reply = v_reply, replied_at = now(), status = 'done', resolved_at = coalesce(resolved_at, now()) where id = p_id;
  delete from public.notifications where to_uid = v_row.uid and kind = 'feedback_reply' and payload ->> 'id' = p_id::text;
  insert into public.notifications(to_uid, kind, payload) values (v_row.uid, 'feedback_reply', jsonb_build_object('id', p_id));
  perform public._push_enqueue(v_me, v_row.uid, 'feedback_reply', p_id);
  return true;
end; $$;
grant execute on function public.feedback_reply(bigint, text) to authenticated;
create or replace function public.feedback_set_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._is_dev_account(auth.uid()) then raise exception 'dev only'; end if;
  if p_status is null or p_status not in ('open', 'done') then raise exception 'bad status'; end if;
  update public.user_feedback set status = p_status, resolved_at = case when p_status = 'done' then coalesce(resolved_at, now()) else null end where id = p_id;
end; $$;
grant execute on function public.feedback_set_status(bigint, text) to authenticated;
-- 서버 전용(cron).
create or replace function public.purge_old_feedback()
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  delete from public.user_feedback where (status = 'done' and resolved_at < now() - interval '1 year') or created_at < now() - interval '2 years';
  get diagnostics v_n = row_count;
  return v_n;
end; $$;

-- 대화방 목록 요약(BUG-019 수정) — 예전엔 나와 관련된 최근 메시지 200개로 클라이언트가 방 목록을 추정해, 오래된 대화방이
-- 목록에서 빠지고 안 읽은 수도 200개 안에 든 것만 셌다. 대화 상대마다 "나에게서만 삭제" 워터마크 뒤의 마지막 메시지와
-- 안 읽은 수를 서버가 한 번에 돌려준다(호출자 권한 그대로 실행 — chat_messages RLS가 그대로 적용된다).
create or replace function public.chat_rooms()
returns table(other_uid uuid, last_message jsonb, unread int, last_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with mine as (
    select m.*, case when m.from_uid = auth.uid() then m.to_uid else m.from_uid end as other
    from public.chat_messages m
    where m.from_uid = auth.uid() or m.to_uid = auth.uid()
  ), vis as (
    select mine.* from mine
    left join public.chat_conv_prefs p on p.uid = auth.uid() and p.other_uid = mine.other
    where p.cleared_before is null or mine.created_at > p.cleared_before
  ), unread as (
    select other, count(*)::int n from vis where to_uid = auth.uid() and not read group by other
  ), last as (
    select distinct on (other) other, to_jsonb(vis) - 'other' as msg, created_at from vis order by other, created_at desc, id desc
  )
  select last.other, last.msg, coalesce(unread.n, 0), last.created_at
  from last left join unread using (other)
  order by last.created_at desc;
$$;
grant execute on function public.chat_rooms() to authenticated;

-- 반응·투표도 실시간으로 반영되도록 Realtime publication에 넣는다(8) Realtime 절과 같은 방식).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_reactions') then
      alter publication supabase_realtime add table public.chat_reactions;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_poll_votes') then
      alter publication supabase_realtime add table public.chat_poll_votes;
    end if;
  end if;
end $$;

-- ============================================================================
-- (v0.6.5, 사용자 요청) 사용자가 쓴 글(수 설명·프로필 소개글) 번역 저장소 — api/translate.js 전용.
-- 같은 글을 여러 사람이 보므로 (원문 해시, 대상 언어)별 번역을 한 번만 만들어 다시 쓴다. 작성자 정보는 담지 않는다(해시 + 번역문).
-- RLS를 켜고 정책을 하나도 만들지 않으며 anon·authenticated의 권한도 모두 거둔다 — 서버(SUPABASE_SERVICE_ROLE_KEY)만 읽고 쓴다.
-- 30일이 지난 줄은 서버가 읽지 않고 가끔 지운다. 채팅 메시지는 번역 대상이 아니므로 여기에 들어오지 않는다(서버가 kind를 note·bio로 제한).
-- ============================================================================
create table if not exists public.text_translations (
  hash text not null,
  target text not null check (target in ('ko','en','es','hi','ja','zh','uz')),
  translated text not null check (char_length(translated) <= 1300),
  same boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (hash, target)
);
create index if not exists idx_text_translations_created on public.text_translations (created_at);
-- (v0.8.3, 우즈베크어 추가) 대상 언어에 'uz'를 더한다. 처음 만든 표의 check 이름은 Postgres 기본값(text_translations_target_check)이라 지우고 다시 건다(여러 번 실행해도 안전).
alter table public.text_translations drop constraint if exists text_translations_target_check;
alter table public.text_translations add constraint text_translations_target_check check (target in ('ko','en','es','hi','ja','zh','uz'));
alter table public.text_translations enable row level security;
revoke all on public.text_translations from anon, authenticated;
-- (v0.9.2 BUG-347) 자동 번역을 껐다(BUG-344). 30일 지난 번역문은 번역을 요청할 때만 지워지므로, 끈 뒤에는 남은 번역문이 계속 남는다. 원문에서 다시 만들 수 있는 저장본이라 비운다.
delete from public.text_translations where true;

-- ============================================================================
-- N+8) game_analyses, OpenChess 대국(실시간·봇)의 리뷰 분석 저장 (v0.6.7, 프로필 "최근 N판 퍼포먼스 레이팅")
-- ============================================================================
-- 프로필의 퍼포먼스 레이팅은 대국마다 엔진 분석이 필요하다. chess.com 대국은 reviewed_games.analysis에 이미 쌓이지만 OpenChess 대국(pvp_games·bot_games)은 분석이 기기에만 남았다.
-- 대국을 리뷰할 때 분석 결과를 함께 올려 두면 프로필(누가 보든)이 그 분석을 읽어 쓴다. 대국 식별자는 (kind, game_id), kind 'pvp' = pvp_games.id, 'bot' = bot_games.id.
-- 쓰기는 RPC로만: 기보(sans)로 "내가 참가한 가장 최근의 같은 기보 대국"을 서버가 찾아 그 대국에 묶는다(클라이언트가 대국 번호를 말하지 않는다 → 남의 대국에 분석을 붙일 수 없다).
-- 분석은 올린 사람(uid)별로 따로 두고, 같은 사람이 올릴 때는 비어 있거나 더 새 버전(v)이거나 같은 버전에서 더 깊은(d) 분석일 때만 바뀐다(reviewed_analysis_put과 같은 규칙). d는 현실적인 깊이(60 이하)만 받는다. 분석 내용 자체는 서버가 검증할 수 없다 ,
-- 참가자가 자기 대국에 조작한 분석을 올리면 자기 퍼포먼스 레이팅이 바뀔 수 있다(이득이 걸린 카운터가 아니라 표시용 수치라 허용).
create table if not exists public.game_analyses (
  kind text not null check (kind in ('pvp', 'bot')),
  game_id bigint not null,
  uid uuid not null references auth.users(id) on delete cascade,   -- 올린 사람, 프로필은 그 프로필 주인이 올린 분석만 읽는다(상대가 올린 값으로 덮어쓸 수 없다)
  analysis jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (kind, game_id, uid)
);
alter table public.game_analyses enable row level security;
drop policy if exists "game analyses read" on public.game_analyses;
create policy "game analyses read" on public.game_analyses for select using (true);
revoke insert, update, delete on public.game_analyses from anon, authenticated;
grant select on public.game_analyses to anon, authenticated;
create or replace function public.game_analysis_put(p_sans jsonb, p_analysis jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid(); v_kind text; v_id bigint; v_n int; v_old jsonb;
  v_new_v int := (p_analysis ->> 'v')::int; v_new_d int := coalesce((p_analysis ->> 'd')::int, 0);
begin
  if v_me is null or p_sans is null or p_analysis is null or v_new_v is null then return false; end if;
  if jsonb_typeof(p_sans) is distinct from 'array' or jsonb_array_length(p_sans) = 0 or jsonb_array_length(p_sans) > 600 then return false; end if;
  if jsonb_typeof(p_analysis #> '{result,moves}') is distinct from 'array' then return false; end if;
  if pg_column_size(p_analysis) > 1000000 or v_new_d not between 0 and 60 then return false; end if;
  v_n := jsonb_array_length(p_analysis #> '{result,moves}');
  if v_n <> jsonb_array_length(p_sans) then return false; end if;   -- 기보와 수 개수가 다른 분석은 받지 않는다
  select 'pvp', g.id into v_kind, v_id from public.pvp_games g
   where g.game_type = 'chess' and g.status in ('white_won', 'black_won', 'draw') and g.sans = p_sans and (g.white_uid = v_me or g.black_uid = v_me)
   order by g.updated_at desc limit 1;
  if v_id is null then
    select 'bot', b.id into v_kind, v_id from public.bot_games b where b.uid = v_me and to_jsonb(b.sans) = p_sans order by b.created_at desc limit 1;
  end if;
  if v_id is null then return false; end if;   -- 내 OpenChess 대국이 아니다(PGN 붙여넣기·남의 대국 등)
  select analysis into v_old from public.game_analyses where kind = v_kind and game_id = v_id and uid = v_me for update;
  if found and v_old is not null and not (
    v_new_v > coalesce((v_old ->> 'v')::int, 0)
    or (v_new_v = coalesce((v_old ->> 'v')::int, 0) and v_new_d > coalesce((v_old ->> 'd')::int, 0))
  ) then return false; end if;
  insert into public.game_analyses(kind, game_id, uid, analysis) values (v_kind, v_id, v_me, p_analysis)
  on conflict (kind, game_id, uid) do update set analysis = excluded.analysis, updated_at = now();
  return true;
end; $$;
revoke all on function public.game_analysis_put(jsonb, jsonb) from public;
grant execute on function public.game_analysis_put(jsonb, jsonb) to authenticated;

-- ============================================================================
-- 경제 원장 (v0.7.0 보안, BUG-113) — XP·코인·보유 스킨은 서버가 주인이다
-- ============================================================================
-- 예전에는 브라우저가 XP·코인·스킨을 계산해 user_progress에 통째로 저장했고 서버는 값을 확인하지 않아, 개발자 도구로 코인 999,999,999·리더보드 1위·스킨 전부 보유가
-- 가능했다. 이제 값은 이 절의 표(economy)에만 있고 브라우저는 읽기만 한다. 값을 바꾸는 유일한 길은 아래 SECURITY DEFINER RPC들이며, 금액·확률은 서버가 정한다.
-- 설계 문서: SECURITY_PLAN_BUG-113.md
--  · 경제 상수(티어 문턱·뽑기 가격/확률·퀘스트 보상)는 economy_params()에 한 곳으로 모았다. 클라이언트 상수와는 scripts/check-economy-constants.mjs가 일치를 검사한다.
--  · 한 번만 받을 수 있는 보상(라인 첫 풀이·퀘스트·챕터·알림)은 economy_claims의 (uid, kind, ref) 기본키로 서버가 중복을 막는다.
--  · 자동화로 퍼즐 XP를 긁는 것은 라인 수 상한(서버가 정답 트리에서 센 실제 라인 수)·하루 150라인·4초 간격으로 막는다.
--  · 변동은 economy_ledger에 모두 남는다(감사용). 이상치는 economy_anomalies에 기록된다.
create table if not exists public.economy (
  uid uuid primary key references auth.users(id) on delete cascade,
  xp bigint not null default 0 check (xp >= 0),
  coins bigint not null default 0 check (coins >= 0),
  owned_skins text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.economy_ledger (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref text,
  xp_delta bigint not null default 0,
  coins_delta bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_economy_ledger_uid_time on public.economy_ledger(uid, created_at desc);
create table if not exists public.economy_claims (
  uid uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref text not null,
  created_at timestamptz not null default now(),
  primary key (uid, kind, ref)
);
create table if not exists public.economy_anomalies (
  id bigint generated always as identity primary key,
  uid uuid references auth.users(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now()
);
alter table public.economy enable row level security;
alter table public.economy_ledger enable row level security;
alter table public.economy_claims enable row level security;
alter table public.economy_anomalies enable row level security;
drop policy if exists "economy select own" on public.economy;
drop policy if exists "economy ledger select own" on public.economy_ledger;
create policy "economy select own" on public.economy for select using (auth.uid() = uid);
create policy "economy ledger select own" on public.economy_ledger for select using (auth.uid() = uid);
revoke all on public.economy, public.economy_ledger, public.economy_claims, public.economy_anomalies from public, anon, authenticated;
grant select on public.economy, public.economy_ledger to authenticated;

-- 경제 상수 한 곳 — 클라이언트 상수(tierSystem.js·gacha.js·App.jsx 보상)와 같아야 한다(check-economy-constants).
create or replace function public.economy_params()
returns jsonb language sql immutable as $$
  select '{
    "tierXpCum": [500, 2000, 10000, 50000, 100000, 200000],
    "tierUpCoinsPerIndex": 50,
    "gachaPrice": {"1": 500, "5": 2400},
    "gachaDupRefund": 150,
    "gachaPool": [
      {"id": "coral", "weight": 28, "rarity": "common"},
      {"id": "forest", "weight": 26, "rarity": "common"},
      {"id": "deco", "weight": 22, "rarity": "rare"},
      {"id": "stars", "weight": 15, "rarity": "epic"},
      {"id": "crystal", "weight": 9, "rarity": "legend"}
    ],
    "pieces": ["P", "N", "B", "R", "Q", "K"],
    "questCoins": {"puzzle": 10, "dailypuzzle": 10, "cc_0": 10, "cc_1": 10, "cc_2": 10},
    "questBonus": {"xp": 20, "coins": 100},
    "attendWeekCoins": 100,
    "seedChapters": {"b_board": 20, "b_rook": 20, "b_bishop": 20, "b_queen": 20, "b_knight": 20, "b_pawn": 20, "b_king": 20, "r_check": 20, "r_mate": 20, "r_stalemate": 20, "r_castle": 20, "r_enpassant": 20, "r_values": 20, "t_hanging": 20, "t_fork": 20, "t_pin": 20, "t_skewer": 20, "t_discovered": 20, "m_backrank": 20, "m_queen": 20, "m_ladder": 20, "m_smothered": 20, "o_center": 20, "o_develop": 20, "o_safety": 20, "o_trap": 20, "e_square": 20, "e_opposition": 20, "e_rookmate": 20, "op_italian": 20, "op_ruy": 20, "op_scotch": 20, "op_qgd": 20, "op_london": 20, "op_najdorf": 20, "op_french": 20, "op_caro": 20, "op_scandi": 20, "op_slav": 20, "op_kid": 20, "op_nimzo": 20, "op_grunfeld": 20, "t_double": 20, "t_removal": 20, "t_doublecheck": 20, "m_arabian": 20, "st_openfile": 20, "st_outpost": 20, "st_passed": 20, "st_badbishop": 20, "e_activeking": 20, "e_rookbehind": 20, "e_keysquare": 20, "op_berlin": 20, "op_twoknights": 20, "op_petrov": 20, "op_philidor": 20, "op_kingsgambit": 20, "op_vienna": 20, "op_dragon": 20, "op_scheveningen": 20, "op_sveshnikov": 20, "op_alapin": 20, "op_closedsicilian": 20, "op_pirc": 20, "op_alekhine": 20, "op_qga": 20, "op_semislav": 20, "op_qid": 20, "op_catalan": 20, "op_benko": 20, "op_dutch": 20, "op_english": 20, "op_reti": 20, "t_trapped": 20, "t_counting": 20, "t_breakthrough": 20, "st_seventh": 20, "st_isolated": 20, "st_doubled": 20, "e_cutoff": 20, "e_promote": 20, "m_boden": 20, "m_epaulette": 20, "m_anastasia": 20, "m_h7": 20, "m_corridor": 20, "r_promotion": 20, "r_draws": 20, "r_notation": 20, "o_tempo": 20, "g_protect": 20, "g_candidate": 20, "g_threat": 20, "g_trade": 20, "g_activity": 20, "g_rooks": 20, "i_twice": 20, "i_earlyqueen": 20, "i_kingpawns": 20, "i_passive": 20, "x_ignore": 20, "x_scholar": 20, "x_f7": 20, "x_greedy": 20, "x_recapture": 20, "z_foolsmate": 20, "z_queenhang": 20, "z_forksq": 20, "z_stalemate": 20, "z_holes": 20, "n_free": 20, "n_mate1": 20, "n_checks": 20, "n_punish": 20, "n_promo": 20, "t_decoy": 20, "t_deflection": 20, "t_overload": 20, "t_intermezzo": 20, "t_xray": 20, "t_interference": 20, "st_space": 20, "st_goodtrade": 20, "st_prophylaxis": 20, "st_kingattack": 20, "e_lucena": 20, "e_philidor": 20, "e_perpetual": 20, "b_greek": 20, "b_legal": 20, "b_queensac": 20, "b_exchsac": 20, "c_mate2": 20, "c_quiet": 20, "c_mate3": 20, "c_sac": 20, "c_defense": 20},
    "playQuests": {"game": {"chapter": 1, "metric": "game", "target": 1, "coins": 50}, "win": {"chapter": 1, "metric": "win", "target": 1, "coins": 50}, "long": {"chapter": 1, "metric": "long", "target": 1, "coins": 50}, "mg": {"chapter": 1, "metric": "mg", "target": 2, "coins": 50}, "kinds": {"chapter": 1, "metric": "kinds", "target": 2, "coins": 50}, "ctwogame": {"chapter": 2, "metric": "game", "target": 5, "coins": 80}, "ctwowin": {"chapter": 2, "metric": "win", "target": 3, "coins": 80}, "ctwolong": {"chapter": 2, "metric": "long", "target": 3, "coins": 80}, "ctwomg": {"chapter": 2, "metric": "mg", "target": 5, "coins": 80}, "ctwokinds": {"chapter": 2, "metric": "kinds", "target": 4, "coins": 80}, "cthreegame": {"chapter": 3, "metric": "game", "target": 20, "coins": 120}, "cthreewin": {"chapter": 3, "metric": "win", "target": 10, "coins": 120}, "cthreelong": {"chapter": 3, "metric": "long", "target": 8, "coins": 120}, "cthreemg": {"chapter": 3, "metric": "mg", "target": 15, "coins": 120}, "cthreemgwin": {"chapter": 3, "metric": "mgwin", "target": 5, "coins": 120}},
    "founderCutoff": null,
    "devBonusCoins": 10000,
    "titleCoins": [10, 20, 40, 80, 150],
    "titleRareCoins": 100,
    "titleDailyCap": 300,
    "titleSeries": {"italian": 5, "ruylopez": 5, "scotch": 5, "sicilian": 5, "carokann": 5, "french": 5, "vienna": 5, "kingsgambit": 5, "benoni": 5, "catalan": 5, "grunfeld": 5, "london": 5, "queensgambit": 5, "evans": 5, "english": 5, "reti": 5, "danish": 5, "pirc": 5, "alekhine": 5, "scandinavian": 5, "dutch": 5, "slav": 5, "kingsindian": 5, "nimzo": 5, "queensindian": 5, "philidor": 5, "petrov": 5, "solve": 5, "daily": 5, "dex": 5, "community": 5, "friends": 5, "coins": 5, "tier": 5, "prating": 5, "ccplayed": 5, "ccwins": 5, "ccrating": 5, "ccstreak": 5, "ccmate": 5, "ccquick": 5, "ccmarathon": 5, "ccwhite": 5, "ccblack": 5, "ccgiant": 5, "ccdraw": 5, "ccblitz": 5, "ccrapid": 5, "ccpromo": 5, "r_night": 1, "r_explorer": 1, "r_onetrick": 1, "r_year": 1, "r_perfect": 1, "r_prodigy": 1, "r_streak": 1, "r_peak": 1, "r_kokoa": 1, "r_milku": 1, "collect": 5}
  }'::jsonb;
$$;
revoke all on function public.economy_params() from public;

create or replace function public._tier_index(p_xp bigint)
returns int language sql immutable set search_path = public as $$
  select count(*)::int from jsonb_array_elements_text(public.economy_params() -> 'tierXpCum') t where p_xp >= t::bigint;
$$;

create or replace function public._kst_today()
returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date; $$;

-- 처음 접근할 때 행을 만든다. 이미 클라이언트가 user_progress에 저장해 둔 값은 '기준선'으로 한 번 인정하되 범위로 자르고, 의심스러운 값은 economy_anomalies에 남긴다.
create or replace function public._economy_ensure(p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_prog jsonb; v_xp bigint := 0; v_coins bigint := 0; v_owned text[] := '{}';
begin
  if exists (select 1 from public.economy where uid = p_uid) then return; end if;
  select progress into v_prog from public.user_progress where id = p_uid;
  if v_prog is not null then
    if jsonb_typeof(v_prog -> 'xp') = 'number' then v_xp := least(greatest((v_prog ->> 'xp')::numeric, 0), 5000000)::bigint; end if;
    if jsonb_typeof(v_prog -> 'coins') = 'number' then v_coins := least(greatest((v_prog ->> 'coins')::numeric, 0), 1000000)::bigint; end if;
    if jsonb_typeof(v_prog -> 'ownedSkins') = 'array' then
      select coalesce(array_agg(s), '{}') into v_owned from (
        select distinct s from jsonb_array_elements_text(v_prog -> 'ownedSkins') s
        where s ~ '^(pc:[a-z]{2,20}:[PNBRQK]|piece:[a-z]{2,20}|board:[a-z]{2,20})$' and s !~ ':openchess(:|$)' limit 200   -- 기념 스킨은 economy_get만 준다
      ) q;
    end if;
    if v_xp > 250000 or v_coins > 50000 then
      insert into public.economy_anomalies(uid, note) values (p_uid, 'baseline xp=' || v_xp || ' coins=' || v_coins || ' (기준선으로 인정했지만 검토 필요)');
    end if;
  end if;
  insert into public.economy(uid, xp, coins, owned_skins) values (p_uid, v_xp, v_coins, v_owned) on conflict (uid) do nothing;
  insert into public.economy_ledger(uid, kind, ref, xp_delta, coins_delta) values (p_uid, 'baseline', null, v_xp, v_coins);
end; $$;

-- XP·코인 변동의 유일한 통로. 티어가 오르면 새 티어 인덱스×50 코인을 함께 지급(한 번에 여러 티어를 올라도 마지막 티어 몫만, 기존 클라이언트 규칙과 같음).
create or replace function public._economy_apply(p_uid uuid, p_xp bigint, p_coins bigint, p_kind text, p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_xp bigint; v_coins bigint; v_owned text[]; v_before int; v_after int; v_reward bigint := 0;
begin
  perform public._economy_ensure(p_uid);
  select xp, coins, owned_skins into v_xp, v_coins, v_owned from public.economy where uid = p_uid for update;
  v_before := public._tier_index(v_xp);
  v_xp := v_xp + p_xp; v_coins := v_coins + p_coins;
  if v_xp < 0 then v_xp := 0; end if;
  if v_coins < 0 then raise exception 'insufficient coins'; end if;
  v_after := public._tier_index(v_xp);
  if v_after > v_before then
    v_reward := v_after * ((public.economy_params() ->> 'tierUpCoinsPerIndex')::bigint);
    v_coins := v_coins + v_reward;
    insert into public.economy_ledger(uid, kind, ref, xp_delta, coins_delta) values (p_uid, 'tier_up', v_after::text, 0, v_reward);
  end if;
  if v_after >= 6 then
    select array_agg(distinct s) into v_owned from unnest(v_owned || array['board:grandmaster', 'piece:grandmaster']) s;
  end if;
  update public.economy set xp = v_xp, coins = v_coins, owned_skins = v_owned, updated_at = now() where uid = p_uid;
  update public.profiles set pub = pub || jsonb_build_object('xp', v_xp) where id = p_uid;
  if p_xp <> 0 or p_coins <> 0 then
    insert into public.economy_ledger(uid, kind, ref, xp_delta, coins_delta) values (p_uid, p_kind, p_ref, p_xp, p_coins);
  end if;
  return jsonb_build_object('xp', v_xp, 'coins', v_coins, 'owned', to_jsonb(v_owned), 'tierUp', nullif(v_reward, 0), 'tierIndex', v_after);
end; $$;

-- 퍼즐의 실제 라인 수(루트에서 사용자 수로 끝나는 잎, 클라이언트 treeLinesOf와 같은 규칙). 개발자 재조정(puzzleOverrides) > 다시 분류본(qtree) > 원본 tree 순(클라이언트 puzzleTreeOf와 같은 순서).
create or replace function public._puzzle_line_count(p_no bigint)
returns int language plpgsql stable security definer set search_path = public as $$
declare v_data jsonb; v_ov jsonb; v_tree jsonb; v_n int;
begin
  select data into v_data from public.puzzles where no = p_no;
  if v_data is null then return 0; end if;
  select value -> 'puzzleOverrides' -> p_no::text into v_ov from public.app_content where key = 'global';
  if v_ov is not null and jsonb_typeof(v_ov -> 'tree') = 'object' then v_tree := v_ov -> 'tree';
  elsif v_ov is not null and jsonb_typeof(v_ov -> 'lines') = 'array' and jsonb_array_length(v_ov -> 'lines') > 0 then return jsonb_array_length(v_ov -> 'lines');
  elsif jsonb_array_length(case when jsonb_typeof(v_data -> 'qtree' -> 'children') = 'array' then v_data -> 'qtree' -> 'children' else '[]'::jsonb end) > 0 then v_tree := v_data -> 'qtree';   -- (v0.8.7 5단계) 다시 분류본(클라이언트 puzzleTreeOf와 같은 순서)
  elsif jsonb_typeof(v_data -> 'tree') = 'object' then v_tree := v_data -> 'tree';
  elsif jsonb_typeof(v_data -> 'lines') = 'array' and jsonb_array_length(v_data -> 'lines') > 0 then return jsonb_array_length(v_data -> 'lines');
  elsif v_data ? 'solution' then return 1;
  else return 0; end if;
  with recursive walk(node, depth) as (
    select v_tree, 0
    union all
    select k, w.depth + 1 from walk w, jsonb_array_elements(case when jsonb_typeof(w.node -> 'children') = 'array' then w.node -> 'children' else '[]'::jsonb end) k
    where w.depth < 80 and (k ->> 'pass') is distinct from 'false'
  )
  select count(*) into v_n from walk w
  where w.depth % 2 = 1 and w.depth > 0 and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(w.node -> 'children') = 'array' then w.node -> 'children' else '[]'::jsonb end) c where (c ->> 'pass') is distinct from 'false'
  );
  return least(v_n, 50);   -- 한 퍼즐의 보상 가능한 라인 수 상한(수십 개짜리 가짜 라인으로 XP를 늘리지 못하게)
end; $$;

-- ============================================================================
-- (v0.8.7 퍼즐 개편 6단계) 퍼즐 레이팅 서버화 — 예전엔 브라우저가 Elo를 계산해 profiles.pub.puzzleRating에 올리고 서버는 0~4000으로 자르기만 했다(BUG-113 때 남긴 한계).
--  · 사용자 레이팅(puzzle_rating_state)과 퍼즐 난이도(puzzle_difficulty)는 서버가 정하고, 공개 프로필의 puzzleRating은 이 값으로 덮어쓴다(_profiles_pub_guard).
--  · 퍼즐마다 첫 결과 한 번만 레이팅에 반영한다(puzzle_rating_events, Lichess와 같은 방식) — 같은 퍼즐을 다시 풀어 레이팅을 올리지 못하게.
--    오늘의 퍼즐은 브라우저가 원래 퍼즐 번호로 보낸다. 내가 만든 퍼즐은 반영하지 않고, 같은 생성자의 퍼즐은 하루 20개까지만 반영한다(BUG-269).
--  · 퍼즐 난이도는 첫 시도 때 브라우저의 정적 추정치(p_hint, 800~1800으로 자름)로 시작해 실제 결과로 움직인다(사용자와 반대 방향 Elo).
--  · 처음 쓰는 계정은 지금 공개 프로필 값(100~3000으로 자름, 없으면 800)을 기준선으로 한 번 인정한다.
-- ============================================================================
create table if not exists public.puzzle_rating_state (
  uid uuid primary key references auth.users(id) on delete cascade,
  rating int not null default 800,
  rated int not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.puzzle_difficulty (
  no bigint primary key,
  rating int not null,
  attempts int not null default 0,
  wins int not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.puzzle_rating_events (
  uid uuid not null references auth.users(id) on delete cascade,
  no bigint not null,
  win boolean not null,
  delta int not null,
  created_at timestamptz not null default now(),
  primary key (uid, no)
);
alter table public.puzzle_rating_state enable row level security;
alter table public.puzzle_difficulty enable row level security;
alter table public.puzzle_rating_events enable row level security;
revoke all on public.puzzle_rating_state from public, anon, authenticated;
revoke all on public.puzzle_difficulty from public, anon, authenticated;
revoke all on public.puzzle_rating_events from public, anon, authenticated;
-- (BUG-271) 하루 레이팅 상승 상한(+300) — 정답이 공개된 문제로 레이팅을 끌어올리는 속도를 묶는다.
alter table public.puzzle_rating_state add column if not exists gain_day date;
alter table public.puzzle_rating_state add column if not exists gain_sum int not null default 0;

create or replace function public._puzzle_rating_ensure(p_uid uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_r int; v_pub jsonb;
begin
  select rating into v_r from public.puzzle_rating_state where uid = p_uid;
  if v_r is not null then return v_r; end if;
  select pub into v_pub from public.profiles where id = p_uid;
  v_r := case when jsonb_typeof(v_pub -> 'puzzleRating') = 'number' then least(3000, greatest(100, round((v_pub ->> 'puzzleRating')::numeric)))::int else 800 end;
  insert into public.puzzle_rating_state(uid, rating) values (p_uid, v_r) on conflict (uid) do nothing;
  select rating into v_r from public.puzzle_rating_state where uid = p_uid;
  return v_r;
end; $$;

-- (BUG-271) 오른 점수(p_delta > 0)를 오늘 남은 상한(+300)까지만 인정하고 기록한다. 호출하는 쪽이 사용자 레이팅 행을 이미 잠근 상태여야 한다.
create or replace function public._puzzle_gain_cap(p_uid uuid, p_delta int)
returns int language plpgsql security definer set search_path = public as $$
declare v_day date; v_sum int; v_d int := p_delta;
begin
  select gain_day, gain_sum into v_day, v_sum from public.puzzle_rating_state where uid = p_uid;
  if v_day is distinct from current_date then v_sum := 0; end if;
  if v_d > 0 then v_d := least(v_d, greatest(0, 300 - v_sum)); end if;
  update public.puzzle_rating_state set gain_day = current_date, gain_sum = v_sum + greatest(v_d, 0) where uid = p_uid;
  return v_d;
end; $$;
revoke all on function public._puzzle_gain_cap(uuid, int) from public, anon, authenticated;

-- Elo 기대 승률·갱신(브라우저 src/lib/puzzleRating.js와 같은 식: K=24, 100~3000). 퍼즐 쪽은 시도가 적을 때 K=16, 20회부터 8.
create or replace function public._puzzle_elo_expected(p_me int, p_opp int)
returns numeric language sql immutable as $$ select 1 / (1 + power(10::numeric, (p_opp - p_me) / 400.0)) $$;

create or replace function public.puzzle_rating_result(p_no bigint, p_win boolean, p_hint int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_data jsonb; v_creator uuid; v_me int; v_pz int; v_att int; v_exp numeric; v_delta int; v_new int; v_ins int;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_no is null or p_win is null then raise exception 'invalid'; end if;
  -- (BUG-269) 퍼즐 번호는 받은 그대로만 쓴다 — 예전엔 본문의 srcNo로 다른 번호에 묶었는데, 내가 올린 퍼즐에 없는 srcNo를 넣으면 '내 퍼즐 제외'를 피할 수 있었다.
  --   오늘의 퍼즐은 브라우저가 원래 번호를 보낸다(daily 복사본은 puzzles 표에 없다).
  select data, creator_uid into v_data, v_creator from public.puzzles where no = p_no;
  if v_data is null or coalesce(jsonb_typeof(v_data -> 'tree' -> 'children'), '') <> 'array' or jsonb_array_length(case when jsonb_typeof(v_data -> 'tree' -> 'children') = 'array' then v_data -> 'tree' -> 'children' else '[]'::jsonb end) = 0 then   -- 트리 없는 유령 번호 거부(null이 끼면 if를 그냥 지나치지 않게 coalesce)
    raise exception 'puzzle not found';
  end if;
  v_me := public._puzzle_rating_ensure(v_uid);
  if v_creator = v_uid then return jsonb_build_object('rating', v_me, 'delta', 0, 'counted', false, 'reason', 'own'); end if;
  select rating into v_me from public.puzzle_rating_state where uid = v_uid for update;   -- (BUG-269) 동시에 온 결과가 서로 덮어쓰지 않게
  if exists (select 1 from public.puzzle_rating_events where uid = v_uid and no = p_no) then
    return jsonb_build_object('rating', v_me, 'delta', 0, 'counted', false, 'reason', 'already');
  end if;
  -- (BUG-269) 한도: 하루 300회·10초 5회, 그리고 같은 생성자(부계정으로 만든 쉬운 퍼즐, 생성자 없는 업로드는 한 묶음)의 퍼즐은 하루 20개까지만 반영.
  if public.rate_limit_hit('prate:d:' || v_uid, 300, 86400) or public.rate_limit_hit('prate:s:' || v_uid, 5, 10)
     or public.rate_limit_hit('prate:c:' || v_uid || ':' || coalesce(v_creator::text, 'none'), 20, 86400) then
    return jsonb_build_object('rating', v_me, 'delta', 0, 'counted', false, 'reason', 'rate');
  end if;
  -- 시작 난이도는 첫 시도의 정적 추정치를 800~1800으로 좁혀 쓴다(BUG-269: 위조 힌트로 얻는 이득을 줄임). 이후엔 실제 결과로만 움직인다.
  insert into public.puzzle_difficulty(no, rating) values (p_no, least(1800, greatest(800, coalesce(p_hint, 1300)))) on conflict (no) do nothing;
  select rating, attempts into v_pz, v_att from public.puzzle_difficulty where no = p_no for update;
  v_exp := public._puzzle_elo_expected(v_me, v_pz);
  v_new := least(3000, greatest(100, round(v_me + 24 * ((case when p_win then 1 else 0 end) - v_exp))))::int;
  v_delta := public._puzzle_gain_cap(v_uid, v_new - v_me);   -- (BUG-271) 하루 상승 상한
  v_new := v_me + v_delta;
  insert into public.puzzle_rating_events(uid, no, win, delta) values (v_uid, p_no, p_win, v_delta) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then return jsonb_build_object('rating', v_me, 'delta', 0, 'counted', false, 'reason', 'already'); end if;
  update public.puzzle_rating_state set rating = v_new, rated = rated + 1, updated_at = now() where uid = v_uid;
  update public.puzzle_difficulty set
    rating = least(3000, greatest(100, round(v_pz + (case when v_att < 20 then 16 else 8 end) * ((case when p_win then 0 else 1 end) - (1 - v_exp)))))::int,
    attempts = attempts + 1, wins = wins + (case when p_win then 1 else 0 end), updated_at = now()
  where no = p_no;
  update public.profiles set pub = pub where id = v_uid;   -- 공개 프로필 puzzleRating을 서버 값으로(가드 트리거가 채운다)
  return jsonb_build_object('rating', v_new, 'delta', v_delta, 'counted', true);
end; $$;

-- 퍼즐 난이도(실제 풀이 결과로 움직인 값)와 시도 수 — 풀이 화면이 정적 추정치 대신 보여 줄 수 있다(시도가 충분할 때).
create or replace function public.puzzle_difficulty_of(p_no bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('rating', d.rating, 'attempts', d.attempts) from public.puzzle_difficulty d where d.no = p_no), 'null'::jsonb)
$$;

-- (v0.8.9) Lichess 전술 퍼즐 기능 삭제 — v0.8.7의 함수와 표를 지운다(기능 전용 표라 다른 곳에서 쓰지 않는다).
drop function if exists public.lichess_puzzle_result(text, boolean);
drop function if exists public.lichess_puzzle_start(text);
drop table if exists public.lichess_puzzle_starts;
drop table if exists public.lichess_rating_events;
drop table if exists public.lichess_puzzles;

-- ---- RPC (브라우저 호출) ----------------------------------------------------
create or replace function public.economy_get()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_row public.economy;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  perform public._economy_ensure(v_uid);
  -- (v0.9.5, 사용자 결정) 초기 개발 단계 기념 OpenChess 스킨: v1.0.0 출시 전에 가입한 계정에만 준다. 가입 시각으로 판정하므로 출시 뒤에 다시 접속해도 받는다.
  --  founderCutoff(economy_params)가 null이면 아직 출시 전이라 모두 대상이다. v1.0.0 때 출시 시각을 넣는다(check-skins가 빠뜨리면 빌드를 막는다).
  update public.economy e set owned_skins = e.owned_skins || 'piece:openchess'::text
    where e.uid = v_uid and not ('piece:openchess' = any(e.owned_skins)) and exists (
      select 1 from auth.users u where u.id = v_uid
        and u.created_at < coalesce((public.economy_params() ->> 'founderCutoff')::timestamptz, 'infinity'::timestamptz));
  select * into v_row from public.economy where uid = v_uid;
  return jsonb_build_object('xp', v_row.xp, 'coins', v_row.coins, 'owned', to_jsonb(v_row.owned_skins), 'tierIndex', public._tier_index(v_row.xp),
    'puzzleRating', public._puzzle_rating_ensure(v_uid));   -- (v0.8.7 6단계) 퍼즐 레이팅도 서버 값
end; $$;

-- 퍼즐 라인을 처음 풀었다고 신고. XP는 서버가 정한다: {13~17 난수 × (기존 별 수+1.2)}. 같은 라인은 한 번만, 퍼즐의 실제 라인 수까지만, 하루 150라인·4초 간격.
-- p_share_msg: 채팅으로 공유받은 퍼즐을 열어 풀었을 때 그 메시지 id — 얻은 XP의 10%를 공유해 준 친구와 푼 사람 모두에게 서버가 더 준다(v0.9.1부터 푼 사람도. 금액을 클라이언트가 정하지 않는다).
--  알림은 공유 한 번에 채팅 메시지 하나다: 라인을 더 풀면 같은 메시지의 share_reward를 올린다.
--  share_reward = { no: 퍼즐 번호, share: 공유 메시지 id, amount: 공유한 사람이 받은 합계, solver: 푼 사람이 받은 합계, lines: 푼 라인 수, pending: 공유한 사람이 아직 못 본 금액, applied: true }
create or replace function public.economy_line_solved(p_no bigint, p_tag text, p_share_msg bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_count int; v_existing int; v_total int; v_stars int; v_gain bigint; v_ref text; v_res jsonb;
  v_sharer uuid; v_reward bigint; v_cur public.economy; v_ins int; v_bonus bigint := 0; v_first jsonb;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_no is null or p_no <= 0 or p_tag is null or length(p_tag) = 0 or length(p_tag) > 200 then raise exception 'invalid'; end if;
  v_count := public._puzzle_line_count(p_no);
  if v_count < 1 then raise exception 'puzzle not found'; end if;
  v_ref := p_no || ':' || p_tag;
  perform public._economy_ensure(v_uid);
  select count(*) into v_existing from public.economy_claims where uid = v_uid and kind = 'line' and ref like p_no || ':%';
  if exists (select 1 from public.economy_claims where uid = v_uid and kind = 'line' and ref = v_ref) or v_existing >= v_count then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'gain', 0, 'duplicate', true);
  end if;
  if public.rate_limit_hit('line:d:' || v_uid, 150, 86400) then raise exception 'daily limit'; end if;
  if public.rate_limit_hit('line:s:' || v_uid, 3, 12) then raise exception 'too fast'; end if;
  v_total := greatest(v_count, v_existing + 1);
  v_stars := case when v_existing <= 0 then 0 when v_existing >= v_total then 3 when v_existing * 2 >= v_total then 2 else 1 end;
  v_gain := floor((13 + floor(random() * 5)) * (v_stars + 1.2))::bigint;
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'line', v_ref) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'gain', 0, 'duplicate', true);
  end if;
  if p_share_msg is not null then
    select from_uid into v_sharer from public.chat_messages where id = p_share_msg and to_uid = v_uid and puzzle_no = p_no and from_uid <> v_uid;
    -- 두 사람의 원장을 늘 같은 순서로 잠근다 — 서로가 보낸 퍼즐을 동시에 풀어도 교착이 생기지 않는다. 이 잠금이 아래 알림 합치기도 한 줄로 세운다.
    if v_sharer is not null then
      perform public._economy_ensure(v_sharer);
      perform 1 from public.economy where uid in (v_uid, v_sharer) order by uid for update;
    end if;
  end if;
  v_res := public._economy_apply(v_uid, v_gain, 0, 'line', v_ref);
  if v_sharer is not null then
    v_reward := greatest(1, round(v_gain * 0.1)); v_bonus := v_reward; v_first := v_res;
    v_res := public._economy_apply(v_uid, v_bonus, 0, 'share_bonus', p_share_msg::text);
    if v_res -> 'tierUp' = 'null'::jsonb then v_res := v_res || jsonb_build_object('tierUp', v_first -> 'tierUp'); end if;   -- 라인 XP로 이미 승급했으면 그 보상 표시를 살린다
    perform public._economy_apply(v_sharer, v_reward, 0, 'share_reward', p_share_msg::text);
    update public.chat_messages set read = false, share_reward = share_reward || jsonb_build_object(
        'amount', (share_reward ->> 'amount')::bigint + v_reward, 'solver', (share_reward ->> 'solver')::bigint + v_bonus, 'lines', (share_reward ->> 'lines')::int + 1,
        'pending', case when read then 0 else (share_reward ->> 'pending')::bigint end + v_reward)
      where from_uid = v_uid and to_uid = v_sharer and share_reward ->> 'share' = p_share_msg::text;
    if not found then
      insert into public.chat_messages(from_uid, to_uid, share_reward) values (v_uid, v_sharer,
        jsonb_build_object('no', p_no, 'share', p_share_msg, 'amount', v_reward, 'solver', v_bonus, 'lines', 1, 'pending', v_reward, 'applied', true));
    end if;
  end if;
  return v_res || jsonb_build_object('gain', v_gain, 'shareBonus', v_bonus, 'duplicate', false);
end; $$;

-- 일일 퀘스트 보상. 슬롯: puzzle·dailypuzzle·cc_0~2(각 10코인), bonus(다섯 슬롯을 모두 받은 날 XP 20+코인 100 — v0.7.3에서 50→100). 하루(KST) 슬롯당 1회.
-- 서버가 확인하는 것: puzzle = 오늘 라인 풀이 신고 1건 이상, dailypuzzle = 오늘의 퍼즐을 푼 기록(선정이 없는 날은 통과). cc_*(chess.com 활동)는 서버가 확인할 수 없어 하루 슬롯당 10코인으로 한정된다.
create or replace function public.economy_claim_quest(p_slot text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_day date := public._kst_today(); v_ref text; v_coins bigint; v_xp bigint := 0; v_pick bigint; v_ins int; v_cur public.economy; v_n int;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_slot is null or p_slot not in ('puzzle', 'dailypuzzle', 'cc_0', 'cc_1', 'cc_2', 'bonus') then raise exception 'invalid slot'; end if;
  perform public._economy_ensure(v_uid);
  v_ref := v_day::text || ':' || p_slot;
  if exists (select 1 from public.economy_claims where uid = v_uid and kind = 'quest' and ref = v_ref) then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true);
  end if;
  if p_slot = 'bonus' then
    select count(*) into v_n from public.economy_claims where uid = v_uid and kind = 'quest' and ref like v_day::text || ':%' and ref <> v_ref;
    if v_n < 5 then raise exception 'quests not complete'; end if;
    v_coins := (public.economy_params() -> 'questBonus' ->> 'coins')::bigint; v_xp := (public.economy_params() -> 'questBonus' ->> 'xp')::bigint;
  else
    v_coins := (public.economy_params() -> 'questCoins' ->> p_slot)::bigint;
    if p_slot = 'puzzle' then
      if not exists (select 1 from public.economy_claims where uid = v_uid and kind = 'line' and created_at >= (v_day::timestamp at time zone 'Asia/Seoul')) then raise exception 'no puzzle solved today'; end if;
    elsif p_slot = 'dailypuzzle' then
      select puzzle_no into v_pick from public.daily_puzzle_picks where date = v_day;
      if v_pick is not null and not exists (select 1 from public.economy_claims where uid = v_uid and kind = 'line' and ref like v_pick || ':%') then raise exception 'daily puzzle not solved'; end if;
    end if;
  end if;
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'quest', v_ref) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true);
  end if;
  return public._economy_apply(v_uid, v_xp, v_coins, 'quest', v_ref) || jsonb_build_object('duplicate', false, 'gainCoins', v_coins, 'gainXp', v_xp);
end; $$;

-- (v0.8.4) 연속 출석: 하루(KST) 첫 접속 기록과 7일째마다 OC 나이트 코인 보상(economy_params.attendWeekCoins).
--  출석한 날은 서버가 기록하고(attendance_days, 클라이언트가 날짜를 정하지 않음), 연속 일수도 서버가 센다. 브라우저는 직접 읽고 쓰지 못한다(RPC만).
--  처음 쓰는 계정은 서버가 확인할 수 있는 예전 기록(오늘의 퍼즐을 그날 푼 날 = 예전 헤더 연속 일수)을 출석한 날로 한 번 옮겨 이어 준다.
--  보상은 연속 일수가 7의 배수가 된 날 1회(economy_claims kind 'attend', ref 날짜).
create table if not exists public.attendance_days (
  uid uuid not null references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (uid, day)
);
alter table public.attendance_days enable row level security;
revoke all on public.attendance_days from public, anon, authenticated;

create or replace function public.attend_check_in()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_day date := public._kst_today(); v_new int; v_streak int; v_best int; v_ins int;
  v_coins bigint := 0; v_res jsonb; v_cur public.economy;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  perform public._economy_ensure(v_uid);
  if not exists (select 1 from public.attendance_days where uid = v_uid) then
    insert into public.attendance_days(uid, day)
    select v_uid, d.date from public.daily_puzzle_picks d
    where d.date < v_day and d.date >= v_day - 400 and d.puzzle_no is not null
      and exists (select 1 from public.economy_claims c where c.uid = v_uid and c.kind = 'line' and c.ref like d.puzzle_no || ':%' and (c.created_at at time zone 'Asia/Seoul')::date = d.date)
    on conflict do nothing;
  end if;
  insert into public.attendance_days(uid, day) values (v_uid, v_day) on conflict do nothing;
  get diagnostics v_new = row_count;
  -- 오늘로 끝나는 연속 일수, 지금까지 가장 긴 연속 일수(날짜 - 순번이 같은 묶음)
  --  최신 날부터 순번 rn(1부터)을 매기면, 오늘로 이어진 날은 day + (rn - 1) = 오늘. 한 번 끊기면 그 뒤로는 모두 오늘보다 작아진다.
  select count(*) into v_streak from (
    select day, row_number() over (order by day desc) as rn from public.attendance_days where uid = v_uid and day <= v_day
  ) x where x.day + (x.rn - 1)::int = v_day;
  select coalesce(max(n), 1) into v_best from (
    select count(*) as n from (select day - (row_number() over (order by day))::int as g from public.attendance_days where uid = v_uid) y group by g
  ) z;
  if v_streak > 0 and v_streak % 7 = 0 then
    insert into public.economy_claims(uid, kind, ref) values (v_uid, 'attend', v_day::text) on conflict do nothing;
    get diagnostics v_ins = row_count;
    if v_ins > 0 then
      v_coins := (public.economy_params() ->> 'attendWeekCoins')::bigint;
      v_res := public._economy_apply(v_uid, 0, v_coins, 'attend', v_day::text);
    end if;
  end if;
  if v_res is null then
    select * into v_cur from public.economy where uid = v_uid;
    v_res := jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins));
  end if;
  return v_res || jsonb_build_object('day', v_day, 'streak', v_streak, 'best', v_best, 'first', v_new > 0, 'gainCoins', v_coins);
end; $$;

-- 레슨 보상: 레슨당 1회. 서버가 아는 레슨만 지급한다 — (v0.7.5) 레슨은 코드에 고정된 커리큘럼(src/lib/lessons/curriculum.js)이라 서버도 같은 목록(economy_params의 seedChapters, 금액 포함)만 쓴다.
-- 예전처럼 공유 콘텐츠(app_content)의 레슨 목록을 우선하면, 서버에 남은 옛 편집기 레슨 때문에 새 레슨 보상이 모두 거부된다(그래서 그 분기를 지웠다 — scripts/check-lessons가 목록 일치를 검사).
-- 모르는 레슨 이름은 거부한다(이름을 마음대로 지어 코인을 만들 수 없게). 문제를 풀었는지는 서버가 확인할 수 없다(레슨 수만큼으로 한정). 시간당 30회 제한.
create or replace function public.economy_claim_chapter(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_amount bigint; v_ins int; v_cur public.economy;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'invalid chapter'; end if;
  -- 호출 횟수는 거부되는 요청도 센다: 예외를 던지면 그 트랜잭션의 카운터 증가까지 취소되므로, 모르는 챕터는 예외 대신 error 값을 돌려준다.
  if public.rate_limit_hit('chapter:' || v_uid, 30, 3600) then return jsonb_build_object('error', 'rate limited'); end if;
  v_amount := (public.economy_params() -> 'seedChapters' ->> p_key)::bigint;
  if v_amount is null then return jsonb_build_object('error', 'unknown chapter'); end if;
  perform public._economy_ensure(v_uid);
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'chapter', p_key) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true);
  end if;
  return public._economy_apply(v_uid, 0, v_amount, 'chapter', p_key) || jsonb_build_object('duplicate', false, 'gainCoins', v_amount);
end; $$;

-- (v0.8.5, 사용자 요청) 업적(칭호) 달성 보상: 칭호마다 1회. 서버가 아는 칭호(economy_params의 titleSeries — src/lib/titles.js TITLE_SERIES와 같은 목록,
--  scripts/check-economy-constants가 대조)만 지급한다. 단계별 금액은 titleCoins[단계-1], 한 단계짜리 히든 칭호는 titleRareCoins.
--  칭호 판정은 클라이언트 지표(chess.com 기록 등)라 서버가 모두 확인할 수는 없다. 그래서 위조로 얻을 수 있는 양을 서버에서 묶는다(BUG-255):
--   · 하루(한국 시간) 칭호 보상 합계는 titleDailyCap까지 — 넘는 칭호는 지급하지 않고 남겨 두며, 클라이언트가 다음 날 다시 청구한다.
--   · N단계는 같은 계열 N-1단계를 이미 받았거나 같은 요청에서 먼저 받을 때만 지급한다(단계를 건너뛴 청구 거부).
--   · 한 번에 여러 칭호를 받는다(배열, 최대 300개). 호출은 시간당 30회.
--  반환: 원장 값 + { paid: [이번에 지급한 id], done: [지급했거나 이미 받은 id], gainCoins, capped }. done에 없는 id는 아직 못 받은 것(다시 청구).
drop function if exists public.economy_claim_title(text);   -- (v0.8.5 개발 중 한 개씩 받던 이름, 배포 전 교체)
create or replace function public.economy_claim_titles(p_ids text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_p jsonb := public.economy_params(); v_cap bigint; v_since timestamptz; v_used bigint; v_id text;
  v_key text; v_tier int; v_n int; v_amount bigint; v_ins int; v_paid text[] := '{}'; v_done text[] := '{}'; v_total bigint := 0; v_capped boolean := false; v_cur public.economy;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_ids is null or cardinality(p_ids) > 300 then raise exception 'invalid titles'; end if;
  if public.rate_limit_hit('title:' || v_uid, 30, 3600) then return jsonb_build_object('error', 'rate limited'); end if;
  perform public._economy_ensure(v_uid);
  perform 1 from public.economy where uid = v_uid for update;   -- 같은 계정의 동시 청구가 하루 한도를 함께 넘지 않게 줄 세운다
  v_cap := (v_p ->> 'titleDailyCap')::bigint;
  v_since := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  select coalesce(sum(case when (v_p -> 'titleSeries' ->> split_part(c.ref, ':', 1))::int = 1 then (v_p ->> 'titleRareCoins')::bigint
      else (v_p -> 'titleCoins' ->> (split_part(c.ref, ':', 2)::int - 1))::bigint end), 0)
    into v_used from public.economy_claims c where c.uid = v_uid and c.kind = 'title' and c.created_at >= v_since;
  for v_id in select x from (select distinct x from unnest(p_ids) x where x ~ '^[a-z_]{1,24}:[1-9]$') d order by split_part(x, ':', 2)::int, x loop
    v_key := split_part(v_id, ':', 1); v_tier := split_part(v_id, ':', 2)::int;
    v_n := (v_p -> 'titleSeries' ->> v_key)::int;
    if v_n is null or v_tier > v_n then continue; end if;
    if exists (select 1 from public.economy_claims where uid = v_uid and kind = 'title' and ref = v_id) then v_done := v_done || v_id; continue; end if;
    if v_tier > 1 and not exists (select 1 from public.economy_claims where uid = v_uid and kind = 'title' and ref = v_key || ':' || (v_tier - 1)) then continue; end if;
    v_amount := case when v_n = 1 then (v_p ->> 'titleRareCoins')::bigint else (v_p -> 'titleCoins' ->> (v_tier - 1))::bigint end;
    if v_used + v_amount > v_cap then v_capped := true; continue; end if;
    insert into public.economy_claims(uid, kind, ref) values (v_uid, 'title', v_id) on conflict do nothing;
    get diagnostics v_ins = row_count;
    v_done := v_done || v_id;
    if v_ins = 0 then continue; end if;
    v_used := v_used + v_amount; v_total := v_total + v_amount; v_paid := v_paid || v_id;
  end loop;
  if v_total = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'paid', '[]'::jsonb, 'done', to_jsonb(v_done), 'gainCoins', 0, 'capped', v_capped);
  end if;
  return public._economy_apply(v_uid, 0, v_total, 'title', left(array_to_string(v_paid, ','), 2000))
    || jsonb_build_object('paid', to_jsonb(v_paid), 'done', to_jsonb(v_done), 'gainCoins', v_total, 'capped', v_capped);
end; $$;

-- (v0.7.6, 사용자 요청) 소셜 탭(예전 퍼즐 탭) 피드의 유산 게시물 — 모든 사용자의 공개 유산(profiles.pub.legacies)을 최신순으로 모아 준다.
-- 반환: { posts: [{ owner, id, entry, savedAt, likes, reposts }], owners: { uid: { username, nickname, mid, photo } } }. 사진은 게시물마다가 아니라 주인당 한 번만 싣는다(사진은 최대 20만 자).
-- 탈퇴 유예 중인 계정은 빼고(profiles select 정책과 같은 기준), p_before(savedAt, ms)보다 오래된 것만 주어 이어 읽는다. 한 번에 최대 40개. 저장 시각이 없는 옛 유산은 0으로 보고 맨 뒤.
-- 항목 모양 검증은 화면(lib/legacyEntry.js normalizeLegacyEntry)이 한다 — 공개 프로필 값이라 누구나 쓸 수 있으므로 여기서는 객체·savedAt 숫자만 거른다.
create or replace function public.social_legacy_feed(p_limit int default 24, p_before bigint default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with lim as (select least(greatest(coalesce(p_limit, 24), 1), 40) as n),
  posts as (
    select pr.id as owner, e.key as id, e.value as entry,
      case when (e.value ->> 'savedAt') ~ '^[0-9]{10,14}$' then (e.value ->> 'savedAt')::bigint else 0 end as saved_at   -- 옛 슬롯 유산은 저장 시각이 없을 수 있다(맨 뒤로)
    from public.profiles pr, jsonb_each(case when jsonb_typeof(pr.pub -> 'legacies') = 'object' then pr.pub -> 'legacies' else '{}'::jsonb end) e
    where pr.deletion_scheduled_at is null and jsonb_typeof(e.value) = 'object'
      and not exists (select 1 from public.user_blocks b where b.blocker = auth.uid() and b.blocked = pr.id)   -- (v0.9.5 BUG-371) 내가 차단한 사람의 게시물 제외
      and (p_before is null or (case when (e.value ->> 'savedAt') ~ '^[0-9]{10,14}$' then (e.value ->> 'savedAt')::bigint else 0 end) < p_before)
    order by saved_at desc limit (select n from lim)
  ),
  liked as (select p.*, coalesce(lc.likes, 0) as likes, coalesce(rc.reposts, 0) as reposts from posts p
    left join public.legacy_like_counts lc on lc.owner_uid = p.owner and lc.slot_key = p.id
    left join public.legacy_repost_counts rc on rc.owner_uid = p.owner and rc.slot_key = p.id)
  select jsonb_build_object(
    'posts', coalesce((select jsonb_agg(jsonb_build_object('owner', owner, 'id', id, 'entry', entry, 'savedAt', nullif(saved_at, 0), 'likes', likes, 'reposts', reposts) order by saved_at desc) from liked), '[]'::jsonb),
    'owners', coalesce((select jsonb_object_agg(pr.id, jsonb_build_object('username', pr.username, 'nickname', nullif(pr.pub ->> 'nickname', ''), 'mid', pr.mid, 'photo', nullif(pr.pub ->> 'photo', '')))
                        from public.profiles pr where pr.id in (select owner from posts)), '{}'::jsonb));
$$;

-- (v0.7.6, 사용자 요청) /user 프로필의 "소셜" 섹션 — 그 사람의 게시물(만든 퍼즐 + 유산, 종류 구분 없이 최신순)과 리포스트(퍼즐·유산, 리포스트한 최신순).
-- 반환: { posts: [{ type: "puzzle", no, puzzle, at, likes, reposts, shares, creator } | { type: "legacy", owner, id, entry, at, likes, reposts }],
--         reposts: [같은 모양, at = 리포스트한 시각], owners: { uid: { username, mid, photo } } (유산 주인 정보) }. at은 밀리초. 각 목록 최대 60개.
-- 비공개 퍼즐은 주인 본인이 볼 때만 싣는다. 탈퇴 유예 중인 계정의 프로필은 비어 있다(profiles select 정책과 같은 기준).
create or replace function public.social_profile(p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select pr.* from public.profiles pr where pr.id = p_uid and (pr.deletion_scheduled_at is null or pr.id = auth.uid())),
  my_puzzles as (
    select jsonb_build_object('type', 'puzzle', 'no', z.no, 'puzzle', z.data || jsonb_build_object('public', z.is_public), 'at', (extract(epoch from z.created_at) * 1000)::bigint,
      'likes', z.likes, 'reposts', z.reposts, 'shares', z.shares, 'creator', z.creator_username) as item, z.created_at as t
    from public.puzzles z where exists (select 1 from me) and z.creator_uid = p_uid and (z.is_public or p_uid = auth.uid())
      and z.data ->> 'study' is null   -- (v0.8.8) 추가 학습 퍼즐(수백 개)이 openchesskr의 게시물 60칸을 모두 차지하지 않게
    order by z.created_at desc limit 60
  ),
  my_legacies as (
    select jsonb_build_object('type', 'legacy', 'owner', p_uid, 'id', e.key, 'entry', e.value,
      'at', case when (e.value ->> 'savedAt') ~ '^[0-9]{10,14}$' then (e.value ->> 'savedAt')::bigint else null end,
      'likes', coalesce(lc.likes, 0), 'reposts', coalesce(rc.reposts, 0)) as item,
      to_timestamp(case when (e.value ->> 'savedAt') ~ '^[0-9]{10,14}$' then (e.value ->> 'savedAt')::bigint / 1000.0 else 0 end) as t
    from me, jsonb_each(case when jsonb_typeof(me.pub -> 'legacies') = 'object' then me.pub -> 'legacies' else '{}'::jsonb end) e
    left join public.legacy_like_counts lc on lc.owner_uid = p_uid and lc.slot_key = e.key
    left join public.legacy_repost_counts rc on rc.owner_uid = p_uid and rc.slot_key = e.key
    where jsonb_typeof(e.value) = 'object'
  ),
  posts as (select item, t from my_puzzles union all select item, t from my_legacies order by t desc limit 60),
  rp_puzzles as (
    select jsonb_build_object('type', 'puzzle', 'no', z.no, 'puzzle', z.data || jsonb_build_object('public', z.is_public), 'at', (extract(epoch from r.reposted_at) * 1000)::bigint,
      'likes', z.likes, 'reposts', z.reposts, 'shares', z.shares, 'creator', z.creator_username) as item, r.reposted_at as t
    from public.puzzle_reposts r join public.puzzles z on z.no = r.no
    where exists (select 1 from me) and r.uid = p_uid and z.is_public
  ),
  rp_legacies as (
    select jsonb_build_object('type', 'legacy', 'owner', r.owner_uid, 'id', r.slot_key, 'entry', o.pub -> 'legacies' -> r.slot_key, 'at', (extract(epoch from r.reposted_at) * 1000)::bigint,
      'likes', coalesce(lc.likes, 0), 'reposts', coalesce(rc.reposts, 0)) as item, r.reposted_at as t, r.owner_uid as owner
    from public.legacy_reposts r join public.profiles o on o.id = r.owner_uid and o.deletion_scheduled_at is null
    left join public.legacy_like_counts lc on lc.owner_uid = r.owner_uid and lc.slot_key = r.slot_key
    left join public.legacy_repost_counts rc on rc.owner_uid = r.owner_uid and rc.slot_key = r.slot_key
    where exists (select 1 from me) and r.uid = p_uid and jsonb_typeof(o.pub -> 'legacies' -> r.slot_key) = 'object'
  ),
  reposts as (select item, t from rp_puzzles union all select item, t from rp_legacies order by t desc limit 60)
  select jsonb_build_object(
    'posts', coalesce((select jsonb_agg(item order by t desc) from posts), '[]'::jsonb),
    'reposts', coalesce((select jsonb_agg(item order by t desc) from reposts), '[]'::jsonb),
    'owners', coalesce((select jsonb_object_agg(pr.id, jsonb_build_object('username', pr.username, 'mid', pr.mid, 'photo', nullif(pr.pub ->> 'photo', '')))
                        from public.profiles pr where pr.id = p_uid or pr.id in (select owner from rp_legacies)), '{}'::jsonb));
$$;

-- (v0.7.6, 사용자 요청) 플레이 퀘스트 — 날마다 초기화하지 않는 한 번짜리 목표, 달성하면 퀘스트당 1회 코인 보상(economy_params의 playQuests).
-- 진행 값은 브라우저가 세지 않고 서버가 직접 센다: 일반 대국 = 서버가 검증해 저장한 끝난 대국(pvp_games game_type 'chess' + bot_games, 20수(양쪽 합) 이상),
-- 미니게임 = 끝난 미니게임 대전(pvp_games game_type coord·knight·rush·attack, 중단 제외). 그래서 보상을 받으려고 숫자를 꾸며 보낼 수 없다.
-- 반환: { game, win, long, mg, mgwin, kinds, claimed: [받은 퀘스트 키] } — 값은 99에서 자른다(화면은 목표치까지만 쓴다).
create or replace function public._play_quest_counts(p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with chess as (
    select jsonb_array_length(g.sans) as plies,
      ((g.status = 'white_won' and g.white_uid = p_uid) or (g.status = 'black_won' and g.black_uid = p_uid)) as won
    from public.pvp_games g
    where g.game_type = 'chess' and g.status in ('white_won', 'black_won', 'draw') and (g.white_uid = p_uid or g.black_uid = p_uid)
    union all
    select coalesce(array_length(b.sans, 1), 0), b.result = 'win' from public.bot_games b where b.uid = p_uid
  ), ok as (select * from chess where plies >= 20),
  mg as (
    select g.game_type, ((g.status = 'white_won' and g.white_uid = p_uid) or (g.status = 'black_won' and g.black_uid = p_uid)) as won from public.pvp_games g
    where g.game_type in ('coord', 'knight', 'rush', 'attack') and g.status in ('white_won', 'black_won', 'draw') and (g.white_uid = p_uid or g.black_uid = p_uid)
  )
  select jsonb_build_object(
    'game', least(99, (select count(*) from ok)),
    'win', least(99, (select count(*) from ok where won)),
    'long', least(99, (select count(*) from ok where plies >= 80)),
    'mg', least(99, (select count(*) from mg)),
    'mgwin', least(99, (select count(*) from mg where won)),   -- (v0.7.8) 3장 "미니게임 대전 승리"
    'kinds', (select count(distinct game_type) from mg));
$$;
create or replace function public.play_quest_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'auth required'; end if;
  return public._play_quest_counts(v_uid) || jsonb_build_object('claimed',
    coalesce((select jsonb_agg(ref order by ref) from public.economy_claims where uid = v_uid and kind = 'playquest'), '[]'::jsonb));
end; $$;
create or replace function public.economy_claim_play_quest(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_q jsonb; v_have bigint; v_ins int; v_cur public.economy; v_counts jsonb; v_prev jsonb;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  if p_key is null or p_key !~ '^[a-z]{1,16}$' then raise exception 'invalid quest'; end if;
  v_q := public.economy_params() -> 'playQuests' -> p_key;
  if v_q is null then return jsonb_build_object('error', 'unknown quest'); end if;
  if public.rate_limit_hit('playquest:' || v_uid, 30, 3600) then return jsonb_build_object('error', 'rate limited'); end if;
  v_counts := public._play_quest_counts(v_uid);
  v_have := (v_counts ->> coalesce(v_q ->> 'metric', p_key))::bigint;
  if coalesce(v_have, 0) < (v_q ->> 'target')::bigint then return jsonb_build_object('error', 'not complete'); end if;
  -- (v0.7.8, 사용자 요청) 장 단위 — 앞 장의 퀘스트를 모두 클리어해야 다음 장 보상을 받을 수 있다(진행 값은 누적이라 앞 장을 건너뛸 수 없게).
  for v_prev in select value from jsonb_each(public.economy_params() -> 'playQuests')
    where coalesce((value ->> 'chapter')::int, 1) < coalesce((v_q ->> 'chapter')::int, 1) loop
    if coalesce((v_counts ->> coalesce(v_prev ->> 'metric', ''))::bigint, 0) < (v_prev ->> 'target')::bigint then return jsonb_build_object('error', 'chapter locked'); end if;
  end loop;
  perform public._economy_ensure(v_uid);
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'playquest', p_key) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true);
  end if;
  return public._economy_apply(v_uid, 0, (v_q ->> 'coins')::bigint, 'playquest', p_key) || jsonb_build_object('duplicate', false, 'gainCoins', (v_q ->> 'coins')::bigint);
end; $$;

-- 오늘의 퍼즐 선정 알림 보상 수령. 금액은 서버가 알림을 만들 때 정한 reward_amount(수정 불가 컬럼) — payload는 사용자가 고칠 수 있어 쓰지 않는다. 알림당 1회.
create or replace function public.economy_claim_notification(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_amount bigint; v_ins int; v_cur public.economy;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  select reward_amount into v_amount from public.notifications where id = p_id and to_uid = v_uid and kind = 'daily_puzzle_selected';
  if not found then raise exception 'notification not found'; end if;
  v_amount := least(greatest(coalesce(v_amount, 0), 0), 10000);
  perform public._economy_ensure(v_uid);
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'notif', p_id::text) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select * into v_cur from public.economy where uid = v_uid;
    return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true);
  end if;
  return public._economy_apply(v_uid, 0, v_amount, 'notification', p_id::text) || jsonb_build_object('duplicate', false, 'gainCoins', v_amount);
end; $$;

-- 스킨 뽑기. 난수·가격·환급·보유 반영을 서버가 한다(lib/gacha.js와 같은 규칙, 상수는 economy_params).
create or replace function public.gacha_pull(p_count int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_params jsonb := public.economy_params(); v_cost bigint; v_row public.economy; v_owned text[]; v_refund bigint := 0;
  v_total int; v_r numeric; v_acc int := 0; v_pool jsonb; v_pick jsonb; v_set text; v_rarity text; v_piece text; v_pieces jsonb := v_params -> 'pieces';
  v_is_new boolean; v_rf bigint; v_had_board boolean; v_results jsonb := '[]'::jsonb; v_board_unlocked jsonb := '[]'::jsonb; i int; k int; v_key text;
  v_has_all boolean;
begin
  if v_uid is null then raise exception 'auth required'; end if;
  v_cost := (v_params -> 'gachaPrice' ->> p_count::text)::bigint;
  if v_cost is null then raise exception 'invalid count'; end if;
  if public.rate_limit_hit('gacha:' || v_uid, 60, 60) then raise exception 'rate limited'; end if;
  perform public._economy_ensure(v_uid);
  select * into v_row from public.economy where uid = v_uid for update;
  if v_row.coins < v_cost then raise exception 'insufficient coins'; end if;
  v_owned := v_row.owned_skins;
  v_pool := v_params -> 'gachaPool';
  select sum((e ->> 'weight')::int) into v_total from jsonb_array_elements(v_pool) e;
  for i in 1..p_count loop
    v_r := random() * v_total; v_acc := 0; v_pick := null;
    for k in 0..jsonb_array_length(v_pool) - 1 loop
      v_acc := v_acc + (v_pool -> k ->> 'weight')::int;
      if v_r < v_acc then v_pick := v_pool -> k; exit; end if;
    end loop;
    if v_pick is null then v_pick := v_pool -> (jsonb_array_length(v_pool) - 1); end if;
    v_set := v_pick ->> 'id'; v_rarity := v_pick ->> 'rarity';
    v_piece := v_pieces ->> least(jsonb_array_length(v_pieces) - 1, floor(random() * jsonb_array_length(v_pieces))::int);
    v_key := 'pc:' || v_set || ':' || v_piece;
    v_is_new := not (v_key = any(v_owned) or ('piece:' || v_set) = any(v_owned));
    v_rf := case when v_is_new then 0 else (v_params ->> 'gachaDupRefund')::bigint end;
    select bool_and(('pc:' || v_set || ':' || (p #>> '{}')) = any(v_owned) or ('piece:' || v_set) = any(v_owned)) into v_has_all from jsonb_array_elements(v_pieces) p;
    v_had_board := ('board:' || v_set) = any(v_owned) or coalesce(v_has_all, false);
    if not (v_key = any(v_owned)) then v_owned := v_owned || v_key; end if;
    v_refund := v_refund + v_rf;
    select bool_and(('pc:' || v_set || ':' || (p #>> '{}')) = any(v_owned) or ('piece:' || v_set) = any(v_owned)) into v_has_all from jsonb_array_elements(v_pieces) p;
    if not v_had_board and (('board:' || v_set) = any(v_owned) or coalesce(v_has_all, false)) then v_board_unlocked := v_board_unlocked || to_jsonb(v_set); end if;
    v_results := v_results || jsonb_build_object('id', v_set, 'piece', v_piece, 'rarity', v_rarity, 'isNew', v_is_new, 'refund', v_rf);
  end loop;
  update public.economy set owned_skins = v_owned where uid = v_uid;
  return public._economy_apply(v_uid, 0, -v_cost + v_refund, 'gacha', p_count::text) ||
    jsonb_build_object('ok', true, 'cost', v_cost, 'refund', v_refund, 'results', v_results, 'boardUnlocked', v_board_unlocked);
end; $$;

-- 개발자 도구(설정 탭의 재화 패널). 개발자/공동개발자만.
create or replace function public.economy_dev_set(p_xp bigint, p_coins bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_cur public.economy;
begin
  if v_uid is null or not public.am_content_editor() then raise exception 'not authorized'; end if;
  perform public._economy_ensure(v_uid);
  select * into v_cur from public.economy where uid = v_uid for update;
  return public._economy_apply(v_uid, greatest(0, least(coalesce(p_xp, v_cur.xp), 100000000)) - v_cur.xp, greatest(0, least(coalesce(p_coins, v_cur.coins), 100000000)) - v_cur.coins, 'dev_set', null);
end; $$;
create or replace function public.economy_dev_bonus()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ins int; v_cur public.economy; v_target bigint := (public.economy_params() ->> 'devBonusCoins')::bigint;
begin
  if v_uid is null or not public.am_content_editor() then raise exception 'not authorized'; end if;
  perform public._economy_ensure(v_uid);
  insert into public.economy_claims(uid, kind, ref) values (v_uid, 'dev', 'bonus') on conflict do nothing;
  get diagnostics v_ins = row_count;
  select * into v_cur from public.economy where uid = v_uid;
  if v_ins = 0 or v_cur.coins >= v_target then return jsonb_build_object('xp', v_cur.xp, 'coins', v_cur.coins, 'owned', to_jsonb(v_cur.owned_skins), 'duplicate', true); end if;
  return public._economy_apply(v_uid, 0, v_target - v_cur.coins, 'dev_bonus', null) || jsonb_build_object('duplicate', false);
end; $$;

-- ---- 가드 트리거 -------------------------------------------------------------
-- user_progress에는 경제 값을 더 이상 저장하지 않는다(옛 클라이언트가 보내도 서버가 지운다).
create or replace function public._user_progress_strip_economy()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.progress is not null and jsonb_typeof(new.progress) = 'object' then
    new.progress := new.progress - 'xp' - 'coins' - 'ownedSkins' - 'devBonusGranted';
  end if;
  return new;
end; $$;
drop trigger if exists user_progress_strip_economy on public.user_progress;
create trigger user_progress_strip_economy before insert or update on public.user_progress for each row execute function public._user_progress_strip_economy();

-- 공개 프로필의 xp는 서버 원장에서만 온다 — 클라이언트가 보낸 값은 무시하고, 퍼즐 레이팅·풀이 수는 범위만 자른다(리더보드가 이 값을 정렬한다).
create or replace function public._profiles_pub_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_xp bigint; v_key text; v_pub jsonb := coalesce(new.pub, '{}'::jsonb);
begin
  -- (v0.7.0 보안 BUG-125) 아이디는 가입 때 정해지면 바꿀 수 없다 — 예전에는 본인 프로필 update로 아이디를 마음대로 바꿀 수 있어, 개발자/공동개발자 판정(아이디 기준)을
  -- 노리고 아직 가입하지 않은 공동개발자 아이디로 바꾸는 식의 사칭이 가능했다. 클라이언트의 프로필 저장(publishProfile)은 같은 아이디를 그대로 다시 보내므로 영향이 없다.
  if tg_op = 'UPDATE' then
    new.username := old.username; new.id := old.id;
    -- (v0.7.2) 탈퇴 예정 시각은 탈퇴 요청·취소 함수만 바꾼다(그 함수가 같은 트랜잭션에서 oc.allow_deletion_flag를 켠다). 클라이언트의 프로필 저장은 값을 건드리지 못한다.
    if coalesce(current_setting('oc.allow_deletion_flag', true), '') <> '1' then new.deletion_scheduled_at := old.deletion_scheduled_at; end if;
  else
    new.deletion_scheduled_at := null;
  end if;
  if jsonb_typeof(v_pub) <> 'object' then v_pub := '{}'::jsonb; end if;
  select xp into v_xp from public.economy where uid = new.id;
  v_pub := v_pub || jsonb_build_object('xp', coalesce(v_xp, 0));
  -- (v0.7.0 보안 BUG-118) 프로필 사진은 업로드한 이미지(data:image, 256px로 줄인 JPEG)만 허용한다. 외부 주소(URL)를 넣으면 그 프로필을 보는 모든 사람의 브라우저가 공격자 서버에서
  -- 이미지를 받아 가 IP·접속 시각이 노출되는 추적이 가능했다. 그 밖의 값은 지운다. 이름·소개글은 길이를 자르고, 프로필 전체 크기에 상한을 둔다.
  if v_pub ? 'photo' then
    if jsonb_typeof(v_pub -> 'photo') <> 'string' or ((v_pub ->> 'photo') <> ''
       and not ((v_pub ->> 'photo') ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$' and length(v_pub ->> 'photo') <= 200000)) then
      v_pub := v_pub || jsonb_build_object('photo', '');
    end if;
  end if;
  if jsonb_typeof(v_pub -> 'nickname') = 'string' then v_pub := v_pub || jsonb_build_object('nickname', left(v_pub ->> 'nickname', 60)); end if;
  if jsonb_typeof(v_pub -> 'bio') = 'string' then v_pub := v_pub || jsonb_build_object('bio', left(v_pub ->> 'bio', 600)); end if;
  -- (v0.9.1 보안 BUG-336) 형식이 틀린 값은 저장하지 않는다. 글자 자리에 객체를 넣으면 그 사람이 나오는 남의 화면(대화 목록, 검색, 순위)이 멈춘다. 앱도 읽을 때 같은 규칙으로 거른다(src/lib/publicProfile.js).
  foreach v_key in array array['nickname', 'displayId', 'bio', 'title', 'chesscom', 'photo'] loop
    if v_pub ? v_key and jsonb_typeof(v_pub -> v_key) <> 'string' then v_pub := v_pub || jsonb_build_object(v_key, ''); end if;
  end loop;
  if jsonb_typeof(v_pub -> 'solvedCount') <> 'number' then v_pub := v_pub - 'solvedCount'; end if;
  foreach v_key in array array['featuredTitles', 'featuredPick', 'lessonsDone', 'solvedNos'] loop
    if v_pub ? v_key and (jsonb_typeof(v_pub -> v_key) <> 'array' or jsonb_path_exists(v_pub -> v_key, 'strict $[*] ? (@.type() != "string" && @.type() != "number")')) then v_pub := v_pub - v_key; end if;
  end loop;
  foreach v_key in array array['mainQuestSummary', 'achv'] loop
    if v_pub ? v_key and (jsonb_typeof(v_pub -> v_key) <> 'object' or jsonb_path_exists(v_pub -> v_key, 'strict $.* ? (@.type() != "number")')) then v_pub := v_pub - v_key; end if;
  end loop;
  if v_pub ? 'firstMoves' and (jsonb_typeof(v_pub -> 'firstMoves') <> 'object'
     or coalesce(jsonb_typeof(v_pub -> 'firstMoves' -> 'white'), 'string') not in ('string', 'null')
     or coalesce(jsonb_typeof(v_pub -> 'firstMoves' -> 'black'), 'object') not in ('object', 'null')
     or jsonb_path_exists(v_pub -> 'firstMoves', 'lax $.black.* ? (@.type() != "string" && @.type() != "null")')) then v_pub := v_pub - 'firstMoves'; end if;
  -- (v0.9.5 보안 BUG-375) 표시 아이디는 내 아이디의 대소문자 표기만 된다. 확인이 없어, API로 다른 사람의 아이디를 넣으면 화면에 그 사람의 @아이디로 보였다.
  if coalesce(v_pub ->> 'displayId', '') <> '' and lower(v_pub ->> 'displayId') <> lower(new.username) then v_pub := v_pub || jsonb_build_object('displayId', ''); end if;
  -- (v0.9.5 BUG-370, BUG-374) 이용 정지 중에는 공개 프로필을 새로 쓰거나 고칠 수 없다. 비우거나 유산을 지우는 것만 된다. 항목을 골라 막지 않고 전부 예전 값으로 두어, 새 항목이 생겨도 빠지지 않는다.
  if tg_op = 'UPDATE' and public._account_suspended(new.id) and jsonb_typeof(old.pub) = 'object' then
    v_pub := coalesce((select jsonb_object_agg(o.key, case
        when o.key = 'legacies' and jsonb_typeof(o.value) = 'object' and jsonb_typeof(v_pub -> 'legacies') = 'object'
          then coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(o.value) e where v_pub -> 'legacies' ? e.key), '{}'::jsonb)
        when v_pub ->> o.key = '' then '""'::jsonb
        else o.value end) from jsonb_each(old.pub) o where v_pub ? o.key), '{}'::jsonb) || jsonb_build_object('xp', v_pub -> 'xp');
  end if;
  -- (v0.9.5 BUG-370) 운영자가 비운 값과 지운 유산은 이용자의 기기에서 다시 올라와도 저장하지 않는다. 다른 값으로 바꾸는 것은 된다.
  foreach v_key in array array['nickname', 'bio', 'photo'] loop
    if coalesce(v_pub ->> v_key, '') <> '' and exists (select 1 from public.moderation_actions m
       where m.target_uid = new.id and m.action = 'clear_' || v_key and m.value_md5 = md5(v_pub ->> v_key)) then v_pub := v_pub || jsonb_build_object(v_key, ''); end if;
  end loop;
  if jsonb_typeof(v_pub -> 'legacies') = 'object' then
    v_pub := v_pub || jsonb_build_object('legacies', (v_pub -> 'legacies') - coalesce((select array_agg(m.ref) from public.moderation_actions m
      where m.target_uid = new.id and m.action = 'remove_legacy' and m.ref is not null), '{}'::text[]));
  end if;
  if length(v_pub::text) > 300000 then raise exception 'profile too large'; end if;
  -- (v0.8.7 6단계) 퍼즐 레이팅은 서버 값(puzzle_rating_state)만. 처음 쓰는 계정은 지금까지의 공개 값(바꾸기 전 old.pub)을 기준선으로 한 번 인정한다.
  if not exists (select 1 from public.puzzle_rating_state where uid = new.id) and exists (select 1 from auth.users where id = new.id) then
    insert into public.puzzle_rating_state(uid, rating)
    values (new.id, case when tg_op = 'UPDATE' and jsonb_typeof(old.pub -> 'puzzleRating') = 'number' then least(3000, greatest(100, round((old.pub ->> 'puzzleRating')::numeric)))::int else 800 end)
    on conflict (uid) do nothing;
  end if;
  v_pub := v_pub || coalesce((select jsonb_build_object('puzzleRating', rating) from public.puzzle_rating_state where uid = new.id), jsonb_build_object('puzzleRating', 800));
  if jsonb_typeof(v_pub -> 'solvedCount') = 'number' then v_pub := v_pub || jsonb_build_object('solvedCount', least(1000000, greatest(0, (v_pub ->> 'solvedCount')::numeric))); end if;
  new.pub := v_pub;
  return new;
end; $$;
drop trigger if exists profiles_pub_guard on public.profiles;
create trigger profiles_pub_guard before insert or update on public.profiles for each row execute function public._profiles_pub_guard();

-- 알림의 보상 금액은 서버가 알림을 만들 때만 정한다(payload는 받는 사람이 고칠 수 있어 쓰지 않는다). 받는 사람은 read·payload만 바꿀 수 있다.
revoke update on public.notifications from anon, authenticated;
grant update (read, payload) on public.notifications to authenticated;

-- ---- 기존 데이터 이월 (이 파일을 다시 실행해도 안전) -------------------------------
-- 이미 user_progress에 있던 XP·코인·스킨을 기준선으로 한 번 인정하고(범위로 자름, 이상치는 economy_anomalies에 기록), 공개 프로필 xp를 원장 값으로 맞춘다.
-- 옛 방식으로 받아 둔 읽지 않은 공유 보상 메시지는 더는 쓰이지 않으므로 읽음 처리한다. 옛 알림의 보상 금액은 payload에서 한 번 옮긴다(상한 10000).
select public._economy_ensure(id) from public.user_progress;
-- (v0.8.7 6단계) 퍼즐 레이팅 서버화 — 지금까지의 공개 값(100~3000으로 자름, 없으면 800)을 기준선으로 한 번 인정한다. 이후 공개 값은 서버 값으로만 바뀐다.
insert into public.puzzle_rating_state(uid, rating)
  select p.id, case when jsonb_typeof(p.pub -> 'puzzleRating') = 'number' then least(3000, greatest(100, round((p.pub ->> 'puzzleRating')::numeric)))::int else 800 end
  from public.profiles p where exists (select 1 from auth.users u where u.id = p.id)
on conflict (uid) do nothing;
update public.profiles p set pub = p.pub || jsonb_build_object('xp', coalesce((select e.xp from public.economy e where e.uid = p.id), 0))
  where coalesce(p.pub ->> 'xp', '') <> coalesce((select e.xp::text from public.economy e where e.uid = p.id), '0');
update public.chat_messages set read = true where share_reward is not null and not read;
-- (BUG-118) 이미 저장된 외부 사진 주소를 정리한다: 가드 트리거가 no-op 갱신에도 실행되므로 사진이 있는 프로필만 한 번 갱신한다.
update public.profiles set pub = pub where coalesce(pub ->> 'photo', '') <> '' and (pub ->> 'photo') !~ '^data:image/(png|jpeg|webp|gif);base64,';
-- (v0.9.5 보안 BUG-375) 이미 저장된, 내 아이디와 다른 표시 아이디를 비운다(화면은 진짜 아이디를 보여 준다).
update public.profiles set pub = pub where coalesce(pub ->> 'displayId', '') <> '' and lower(pub ->> 'displayId') <> lower(username);
-- (v0.9.1 BUG-336) 이미 저장된 잘못된 형식도 가드를 한 번 거쳐 정리한다(글자 자리에 글자가 아닌 값이 있는 프로필만).
update public.profiles set pub = pub where exists (select 1 from unnest(array['nickname', 'displayId', 'bio', 'title', 'chesscom', 'photo']) k where pub ? k and jsonb_typeof(pub -> k) <> 'string')
  or jsonb_typeof(pub -> 'firstMoves') not in ('object', 'null') or jsonb_path_exists(pub -> 'firstMoves', 'lax $.white ? (@.type() == "object" || @.type() == "array")') or jsonb_path_exists(pub -> 'firstMoves', 'lax $.black.* ? (@.type() == "object" || @.type() == "array")')
  or jsonb_typeof(pub -> 'mainQuestSummary') not in ('object', 'null') or jsonb_path_exists(pub -> 'mainQuestSummary', 'lax $.* ? (@.type() != "number")');
update public.notifications set reward_amount = least(greatest(coalesce((payload ->> 'reward')::numeric, 0), 0), 10000)::bigint
  where kind = 'daily_puzzle_selected' and reward_amount is null and jsonb_typeof(payload -> 'reward') = 'number';

-- ============================================================================
-- (v0.7.8, 사용자 요청) 집중 분석 유저 통계 "전체 통계" — Lichess 오프닝 탐색기(lichess DB)의 이 수순 최고 레이팅 대국·최근 대국을 서버가 받을 때마다 쌓는다(빅데이터).
--  · 쓰기·읽기는 서버리스 함수(api/explorer-games.js, service_role)만 — 브라우저는 표·함수에 직접 접근할 수 없다(아래 $acl$ 허용 목록에 없음).
--    서버가 수순을 chess.js로 검증하고 Lichess에서 직접 받은 값만 넣으므로, 브라우저가 가짜 대국을 섞어 넣을 수 없다.
--  · pos_key: 표준 시작부터의 UCI 수순(쉼표 구분, 시작 포지션은 ''). 같은 대국이 여러 수순에 나타나므로 키는 (pos_key, game_id).
--  · explorer_positions.fetched_at: 마지막으로 Lichess에서 받은 시각 — 서버가 이 간격(6시간) 안에는 Lichess를 다시 부르지 않는다(토큰 호출 한도 보호).
-- ============================================================================
create table if not exists public.explorer_positions (
  pos_key text primary key,
  white bigint not null default 0,
  draws bigint not null default 0,
  black bigint not null default 0,
  moves jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);
create table if not exists public.explorer_games (
  pos_key text not null,
  game_id text not null,
  white_name text,
  white_rating int,
  black_name text,
  black_rating int,
  winner text,
  speed text,
  month text,
  next_uci text,
  source text not null default 'recent',
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (pos_key, game_id)
);
create index if not exists idx_explorer_games_pos_rating on public.explorer_games (pos_key, greatest(coalesce(white_rating, 0), coalesce(black_rating, 0)) desc);
create index if not exists idx_explorer_games_pos_seen on public.explorer_games (pos_key, first_seen desc);
alter table public.explorer_positions enable row level security;
alter table public.explorer_games enable row level security;
revoke all on public.explorer_positions from public, anon, authenticated;
revoke all on public.explorer_games from public, anon, authenticated;

-- 서버가 Lichess 응답(전체 승·무·패, 다음 수 통계, 대국 목록)을 저장한다. 대국은 모양을 다시 확인해 넣고, 이미 있으면 last_seen만 갱신한다.
create or replace function public.explorer_record(p_pos text, p_white bigint, p_draws bigint, p_black bigint, p_moves jsonb, p_games jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare g jsonb; v_n int := 0;
begin
  if p_pos is null or length(p_pos) > 1200 or p_pos !~ '^([a-h][1-8][a-h][1-8][qrbn]?(,[a-h][1-8][a-h][1-8][qrbn]?)*)?$' then raise exception 'invalid pos'; end if;
  if coalesce(p_white, 0) < 0 or coalesce(p_draws, 0) < 0 or coalesce(p_black, 0) < 0 then raise exception 'invalid totals'; end if;
  if p_moves is not null and (jsonb_typeof(p_moves) <> 'array' or jsonb_array_length(p_moves) > 30 or length(p_moves::text) > 8000) then raise exception 'invalid moves'; end if;
  if p_games is null or jsonb_typeof(p_games) <> 'array' or jsonb_array_length(p_games) > 12 then raise exception 'invalid games'; end if;
  insert into public.explorer_positions(pos_key, white, draws, black, moves, fetched_at)
    values (p_pos, coalesce(p_white, 0), coalesce(p_draws, 0), coalesce(p_black, 0), coalesce(p_moves, '[]'::jsonb), now())
  on conflict (pos_key) do update set white = excluded.white, draws = excluded.draws, black = excluded.black, moves = excluded.moves, fetched_at = now();
  for g in select * from jsonb_array_elements(p_games) loop
    if coalesce(g ->> 'id', '') !~ '^[A-Za-z0-9]{8}$' then continue; end if;
    insert into public.explorer_games(pos_key, game_id, white_name, white_rating, black_name, black_rating, winner, speed, month, next_uci, source)
    values (p_pos, g ->> 'id', left(g ->> 'white_name', 40), case when (g ->> 'white_rating') ~ '^\d{1,4}$' then (g ->> 'white_rating')::int end,
            left(g ->> 'black_name', 40), case when (g ->> 'black_rating') ~ '^\d{1,4}$' then (g ->> 'black_rating')::int end,
            case when g ->> 'winner' in ('white', 'black') then g ->> 'winner' end,
            case when (g ->> 'speed') ~ '^[a-z]{3,16}$' then g ->> 'speed' end,
            case when (g ->> 'month') ~ '^\d{4}-\d\d$' then g ->> 'month' end,
            case when (g ->> 'next_uci') ~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then g ->> 'next_uci' end,
            case when g ->> 'source' = 'top' then 'top' else 'recent' end)
    on conflict (pos_key, game_id) do update set last_seen = now(),
      source = case when excluded.source = 'top' then 'top' else public.explorer_games.source end;
    v_n := v_n + 1;
  end loop;
  return v_n;
end; $$;

-- 서버가 화면에 줄 값 — 전체 집계 + 쌓인 대국(레이팅 높은 순 p_top개 + 최근 순 p_recent개, 중복 제거) + 쌓인 대국 수.
create or replace function public.explorer_read(p_pos text, p_top int default 30, p_recent int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'position', (select to_jsonb(p) - 'pos_key' from public.explorer_positions p where p.pos_key = p_pos),
    'stored', (select count(*) from public.explorer_games where pos_key = p_pos),
    'games', coalesce((select jsonb_agg(to_jsonb(x) - 'pos_key') from (
        (select * from public.explorer_games where pos_key = p_pos order by greatest(coalesce(white_rating, 0), coalesce(black_rating, 0)) desc limit least(greatest(p_top, 0), 100))
        union
        (select * from public.explorer_games where pos_key = p_pos order by first_seen desc limit least(greatest(p_recent, 0), 100))
      ) x), '[]'::jsonb)
  );
$$;
revoke all on function public.explorer_record(text, bigint, bigint, bigint, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.explorer_read(text, int, int) from public, anon, authenticated;
grant execute on function public.explorer_record(text, bigint, bigint, bigint, jsonb, jsonb) to service_role;
grant execute on function public.explorer_read(text, int, int) to service_role;

-- (v0.7.9, 사용자 요청) 전체 통계 대국을 Lichess로 보내지 않고 OpenChess 안에서 보기·리뷰 — 대국 기보를 PGN으로 저장한다.
--  · 쓰기·읽기는 서버리스 함수(api/lichess.js ?gpgn=1, service_role)만. 서버가 lichess.org에서 받은 PGN을 chess.js로 다시 둬 보고 정리해 넣는다.
--  · explorer_games에 쌓인 대국(id)만 받는다 — 임의 대국 id로 Lichess 기보를 중계·저장할 수 없다.
create table if not exists public.explorer_game_pgns (
  game_id text primary key check (game_id ~ '^[A-Za-z0-9]{8}$'),
  pgn text not null check (length(pgn) between 10 and 30000),
  fetched_at timestamptz not null default now()
);
create index if not exists idx_explorer_games_game on public.explorer_games (game_id);
alter table public.explorer_game_pgns enable row level security;
revoke all on public.explorer_game_pgns from public, anon, authenticated;
create or replace function public.explorer_pgn_read(p_game text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'known', exists (select 1 from public.explorer_games where game_id = p_game),
    'pgn', (select pgn from public.explorer_game_pgns where game_id = p_game)
  );
$$;
create or replace function public.explorer_pgn_save(p_game text, p_pgn text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_game is null or p_game !~ '^[A-Za-z0-9]{8}$' then raise exception 'invalid game'; end if;
  if p_pgn is null or length(p_pgn) < 10 or length(p_pgn) > 30000 then raise exception 'invalid pgn'; end if;
  if not exists (select 1 from public.explorer_games where game_id = p_game) then return false; end if;
  insert into public.explorer_game_pgns(game_id, pgn) values (p_game, p_pgn)
  on conflict (game_id) do update set pgn = excluded.pgn, fetched_at = now();
  return true;
end; $$;
revoke all on function public.explorer_pgn_read(text) from public, anon, authenticated;
revoke all on function public.explorer_pgn_save(text, text) from public, anon, authenticated;
grant execute on function public.explorer_pgn_read(text) to service_role;
grant execute on function public.explorer_pgn_save(text, text) to service_role;

-- ============================================================================
-- (v0.7.8, 사용자 요청) 학습 탭 "추가 학습" — 최근에 본 레슨의 테마(포크·핀·백랭크 메이트 …)에 맞는 실전 포지션을 서버가 받을 때마다 쌓는다(v0.8.9: 포지션과 정답 수순만).
--  · 쓰기·읽기는 서버리스 함수(api/lichess.js ?puzzles=1, service_role)만 — 브라우저는 표·함수에 직접 접근할 수 없다(아래 $acl$ 허용 목록에 없음).
--    서버가 Lichess에서 직접 받은 퍼즐을 chess.js로 다시 두어 보며 검증한 뒤(시작 FEN·정답 SAN) 넣으므로 가짜 퍼즐을 섞어 넣을 수 없다.
--  · 키는 (theme, puzzle_id) — 한 퍼즐이 여러 테마에 걸릴 수 있다.
-- ============================================================================
create table if not exists public.theme_puzzles (
  theme text not null,
  puzzle_id text not null,
  fen text not null,
  sol jsonb not null,
  created_at timestamptz not null default now(),
  primary key (theme, puzzle_id)
);
-- (v0.8.9, 사용자 요청) 레이팅·테마 목록은 더 저장하지 않는다. 지우기 전에 옛 행 중 그 테마가 아닌 퍼즐(BUG-199 이전에 섞인 것)을 먼저 버린다.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'theme_puzzles' and column_name = 'themes') then
    execute 'delete from public.theme_puzzles where not (themes ? theme)';
    execute 'alter table public.theme_puzzles drop column themes, drop column if exists rating';
  end if;
end $$;
alter table public.theme_puzzles enable row level security;
revoke all on public.theme_puzzles from public, anon, authenticated;
grant select on public.theme_puzzles to service_role;   -- (v0.8.8) 추가 학습 퍼즐 등록(api/_lib/studyPuzzles.js)이 받아 둔 퍼즐을 id로 읽는다

create or replace function public.theme_puzzle_record(p_theme text, p_puzzles jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare g jsonb; v_n int := 0;
begin
  if p_theme is null or p_theme !~ '^[A-Za-z0-9_]{2,40}$' then raise exception 'invalid theme'; end if;
  if p_puzzles is null or jsonb_typeof(p_puzzles) <> 'array' or jsonb_array_length(p_puzzles) > 10 then raise exception 'invalid puzzles'; end if;
  for g in select * from jsonb_array_elements(p_puzzles) loop
    if coalesce(g ->> 'id', '') !~ '^[A-Za-z0-9]{4,10}$' then continue; end if;
    if coalesce(g ->> 'fen', '') !~ '^[pnbrqkPNBRQK1-8/]{15,90} [wb] [KQkq-]{1,4} ([a-h][36]|-) \d{1,3} \d{1,4}$' then continue; end if;
    if jsonb_typeof(g -> 'sol') <> 'array' or jsonb_array_length(g -> 'sol') not between 1 and 24 or length((g -> 'sol')::text) > 600 then continue; end if;
    insert into public.theme_puzzles(theme, puzzle_id, fen, sol)
    values (p_theme, g ->> 'id', g ->> 'fen', g -> 'sol')
    on conflict (theme, puzzle_id) do nothing;
    v_n := v_n + 1;
  end loop;
  return v_n;
end; $$;

-- 서버가 화면에 줄 값 — 이 테마의 쌓인 퍼즐 수와 무작위 p_n개
create or replace function public.theme_puzzle_read(p_theme text, p_n int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'stored', (select count(*) from public.theme_puzzles where theme = p_theme),
    'puzzles', coalesce((select jsonb_agg(jsonb_build_object('id', puzzle_id, 'fen', fen, 'sol', sol)) from (
        select * from public.theme_puzzles where theme = p_theme order by random() limit least(greatest(p_n, 0), 30)) x), '[]'::jsonb)
  );
$$;
revoke all on function public.theme_puzzle_record(text, jsonb) from public, anon, authenticated;
revoke all on function public.theme_puzzle_read(text, int) from public, anon, authenticated;
grant execute on function public.theme_puzzle_record(text, jsonb) to service_role;
grant execute on function public.theme_puzzle_read(text, int) to service_role;

-- ============================================================================
-- (v0.8.7, 사용자 요청) 데크메이트 실시간 대전 — 덱·손패는 서버만 안다
-- ============================================================================
-- 데크메이트는 상대 손패가 숨겨진 카드 게임이라 pvp_games(두 참가자가 행 전체를 읽음)에 손패를 둘 수 없다. 그래서:
--  · deckmate_games: 대국별 비공개 상태(FEN, 양쪽 손패·교체 횟수·금지·잠금·되돌리기 재료·차례 시계, seq). 브라우저 역할에는 어떤 권한도 주지 않는다.
--  · deckmate_view(로그인): 참가자에게 자기 손패와 공개 정보만(상대 손패는 장수만) 돌려준다. src/lib/deckmate.js dmView와 같은 모양.
--  · deckmate_init / deckmate_commit(service_role 전용): api/pvp-finish.js의 데크메이트 경로(api/_lib/deckmate.js)가 chess.js와
--    src/lib/deckmate.js로 카드·수를 검증한 뒤에만 부른다. seq가 맞을 때만 쓰므로 두 요청이 겹쳐도 한쪽만 반영된다.
--  · 공개 기록은 pvp_games.sans에 둔 수만 한 칸씩: {c, k:'play', san, cards, from, to, flags, captured, promotion}.
--    (v0.9.0) 시간 역행 카드는 p_turn {k:'undo'}로 와서 마지막 칸을 지운다. 그래서 sans 길이의 홀짝이 늘 차례와 같다.
--    교체·금지·잠금·이모티콘은 sans에 넣지 않고 updated_at만 올려 상대 화면이 deckmate_view를 다시 읽게 한다.
create table if not exists public.deckmate_games (
  game_id bigint primary key references public.pvp_games(id) on delete cascade,
  fen text not null,
  piles jsonb not null,
  swaps int not null default 0,
  seq int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.deckmate_games enable row level security;
revoke all on public.deckmate_games from anon, authenticated;

create or replace function public.deckmate_view(p_game_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games; v_st public.deckmate_games; v_my text; v_op text;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'deckmate' then raise exception 'wrong game type'; end if;
  if v_me = v_game.white_uid then v_my := 'w'; v_op := 'b'; elsif v_me = v_game.black_uid then v_my := 'b'; v_op := 'w'; else raise exception 'not a participant'; end if;
  select * into v_st from public.deckmate_games where game_id = p_game_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'seq', v_st.seq, 'fen', v_st.fen, 'color', v_my,
    'hand', v_st.piles #> array[v_my, 'hand'],
    'swaps', coalesce(v_st.piles #> array[v_my, 'swaps'], '0'::jsonb),
    'attacked', coalesce(v_st.piles #> array[v_my, 'attacked'], 'false'::jsonb), 'rewound', coalesce(v_st.piles #> array[v_my, 'rewound'], 'false'::jsonb),
    -- (v0.9.6) 공격 카드를 다시 쓸 때까지 남은 턴. 규칙이 바뀌기 전에 시작한 대국은 wait가 없다(dmAttackWait와 같은 계산)
    'attack_wait', coalesce(v_st.piles #> array[v_my, 'wait'], case when 'true' in (v_st.piles #>> array[v_my, 'attacked'], v_st.piles #>> array[v_my, 'rewound']) then '3'::jsonb else '0'::jsonb end),
    'can_rewind', coalesce(v_st.piles #>> '{undo,by}' = v_op, false),
    'opp_hand', jsonb_array_length(v_st.piles #> array[v_op, 'hand']),
    -- 양쪽에 걸린 금지 글자와 남은 턴·교체 잠금·마지막 공격 카드·이모티콘 — 공개 정보
    'bans', coalesce(v_st.piles -> 'bans', '{}'::jsonb), 'lock', coalesce(v_st.piles -> 'lock', '{}'::jsonb),
    'ev', v_st.piles -> 'ev', 'emote', coalesce(v_st.piles -> 'emote', '{}'::jsonb),
    -- (v0.8.9) 차례 시계 { at, ms }와 서버 시각(ms) — 브라우저 시계가 틀려도 남은 시간이 맞게
    'clock', v_st.piles -> 'clock', 'now', floor(extract(epoch from clock_timestamp()) * 1000));
end; $$;

-- 처음 상태 — 이미 있으면 그대로(두 참가자가 동시에 열어도 한 번만).
create or replace function public.deckmate_init(p_game_id bigint, p_fen text, p_piles jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.pvp_games where id = p_game_id and game_type = 'deckmate') then raise exception 'wrong game type'; end if;
  insert into public.deckmate_games(game_id, fen, piles) values (p_game_id, p_fen, p_piles) on conflict (game_id) do nothing;
  -- (v0.8.9, 사용자 요청) 데크메이트는 한 차례 30초(api/_lib/deckmate.js dm_timeout) — 대국 전체 시계는 쓰지 않는다
  update public.pvp_games set white_ms = null, black_ms = null where id = p_game_id and white_ms is not null;
end; $$;

-- 검증된 한 동작 반영 — p_turn이 수면 sans에 한 칸, {k:'undo'}면 마지막 칸을 지움(시간 역행), 없으면 교체·금지·잠금·이모티콘. p_status가 있으면 대국 종료.
create or replace function public.deckmate_commit(p_game_id bigint, p_seq int, p_fen text, p_piles jsonb, p_swaps int, p_turn jsonb, p_status text, p_reason text)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_game public.pvp_games; v_st public.deckmate_games; v_white_turn boolean; v_inc_sec int; v_elapsed_ms bigint; v_mover_ms int; v_remaining_ms int;
begin
  if p_status is not null and p_status not in ('white_won', 'black_won', 'draw') then raise exception 'invalid status'; end if;
  v_game := public._pvp_resolve_timeout(p_game_id);   -- 행 잠금 + 시간 초과면 먼저 확정
  if v_game.id is null then raise exception 'game not found'; end if;
  if v_game.game_type <> 'deckmate' then raise exception 'wrong game type'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  select * into v_st from public.deckmate_games where game_id = p_game_id for update;
  if not found or v_st.seq <> p_seq then raise exception 'stale state'; end if;
  update public.deckmate_games set fen = p_fen, piles = p_piles, swaps = p_swaps, seq = seq + 1, updated_at = now() where game_id = p_game_id;
  if p_turn ->> 'k' = 'undo' then
    if jsonb_array_length(v_game.sans) = 0 then raise exception 'nothing to undo'; end if;
    update public.pvp_games set sans = sans - (-1), updated_at = now() where id = p_game_id returning * into v_game;
  elsif p_turn is not null then
    v_white_turn := (jsonb_array_length(v_game.sans) % 2) = 0;
    if v_game.white_ms is not null and v_game.black_ms is not null then
      v_inc_sec := coalesce(nullif(split_part(v_game.time_control, '-', 2), '')::int, 0);
      v_mover_ms := case when v_white_turn then v_game.white_ms else v_game.black_ms end;
      v_elapsed_ms := extract(epoch from (now() - v_game.clock_synced_at)) * 1000;
      v_remaining_ms := greatest(v_mover_ms - v_elapsed_ms, 0) + (v_inc_sec * 1000);
      update public.pvp_games set sans = sans || jsonb_build_array(p_turn), updated_at = now(),
          white_ms = case when v_white_turn then v_remaining_ms else white_ms end,
          black_ms = case when v_white_turn then black_ms else v_remaining_ms end,
          clock_synced_at = now()
        where id = p_game_id returning * into v_game;
    else
      update public.pvp_games set sans = sans || jsonb_build_array(p_turn), updated_at = now() where id = p_game_id returning * into v_game;
    end if;
  else
    update public.pvp_games set updated_at = now() where id = p_game_id returning * into v_game;   -- 상대 화면이 교체·금지·잠금을 알아채게
  end if;
  if p_status is not null then
    update public.pvp_games set status = p_status, result_reason = p_reason, updated_at = now() where id = p_game_id returning * into v_game;
  end if;
  return v_game;
end; $$;

create or replace function public.deckmate_forfeit(p_game_id bigint)
returns public.pvp_games language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_game public.pvp_games;
begin
  if v_me is null then raise exception 'auth required'; end if;
  select * into v_game from public.pvp_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if v_game.game_type <> 'deckmate' then raise exception 'wrong game type'; end if;
  if v_me is distinct from v_game.white_uid and v_me is distinct from v_game.black_uid then raise exception 'not a participant'; end if;
  if v_game.status <> 'active' then return v_game; end if;
  update public.pvp_games set status = case when v_me = v_game.white_uid then 'black_won' else 'white_won' end,
      result_reason = 'deckmate_forfeit', updated_at = now()
    where id = p_game_id returning * into v_game;
  return v_game;
end; $$;

-- ============================================================================
-- 함수 실행 권한 최종 확정 (v0.7.0 보안, BUG-108·118) — 기본 차단 + 허용 목록
-- ============================================================================
-- PostgreSQL은 새 함수에 PUBLIC 실행 권한을 기본으로 주고 Supabase도 anon/authenticated에 기본 부여한다. 그래서 위에서 'service_role에만 준다'고
-- 적은 함수도 revoke를 빼먹으면 일반 로그인 사용자가 /rest/v1/rpc/…로 직접 부를 수 있었다(pvp_finish_verified로 대국 결과 위조 — BUG-108).
-- 이 블록이 이 파일의 모든 public 함수(확장 제공 함수 제외)의 권한을 한 번에 정한다: PUBLIC은 항상 회수, anon·authenticated는 아래 허용 목록에
-- 있는 함수만 실행 가능, service_role은 전부 실행 가능. 목록에 없는 함수(내부 보조 함수·서버 전용 함수)는 브라우저에서 호출할 수 없다.
-- 주의: 표의 컬럼 기본값(default)에 쓰이는 함수(profiles.mid의 gen_mid)도 INSERT를 한 사용자 권한으로 실행되므로 허용 목록에 있어야 한다(없으면 프로필 저장이 permission denied).
-- 브라우저가 부르는 새 RPC를 추가하면 여기에도 함께 올려야 하고(scripts/check-sql-function-acl.mjs가 빠진 것을 잡는다), 서버 전용 함수는 올리지 않는다.
do $acl$
declare
  r record;
  v_anon text[] := array[
    'am_content_editor', 'daily_puzzle_pick_ensure_today', 'leaderboard_top', 'puzzle_rating_leaderboard', 'minigame_leaderboard',
    'profile_rank', 'profile_recent_games', 'profiles_search_by_mid_prefix', 'puzzle_line_avg_solve_ms',
    'puzzle_popularity_all', 'puzzle_rank', 'puzzle_solve', 'social_legacy_feed', 'social_profile',
    'search_puzzles_prefix', 'username_available', 'my_deletion_pending', 'push_unregister'
  ];
  v_auth text[] := array[
    'gen_mid',
    'attack_finish', 'attack_forfeit', 'attack_next', 'attack_progress',
    'attack_report', 'attack_start', 'chat_blocked_between',
    'chat_clear_conversation', 'chat_edit_message', 'chat_rooms', 'claim_username',
    'pvp_heartbeat', 'coord_click', 'coord_finish', 'coord_forfeit', 'coord_reveal_next',
    'puzzle_rating_result', 'puzzle_difficulty_of',
    'daily_puzzle_cache_put', 'daily_puzzle_pick_run', 'request_account_deletion', 'cancel_account_deletion', 'my_account_deletion', 'record_consent', 'my_consent', 'friend_accept', 'friend_remove',
    'friend_request', 'friend_request_by_mid', 'friend_suggestions', 'game_analysis_put',
    'knight_forfeit', 'knight_move_ping', 'knight_report',
    'knight_resolve_round', 'knight_start_round', 'minigame_my_best', 'legacy_like_toggle', 'legacy_repost_toggle', 'minigame_submit_best',
    'move_note_vote', 'move_notes_cap', 'puzzle_claim_creator',
    'puzzle_delete', 'puzzle_like_toggle', 'puzzle_reassign_creator', 'puzzle_repost_toggle',
    'puzzle_set_name', 'puzzle_set_visibility', 'puzzle_share_inc',
    'economy_claim_chapter', 'economy_claim_titles', 'economy_claim_play_quest', 'play_quest_status', 'economy_claim_notification', 'economy_claim_quest', 'attend_check_in', 'economy_dev_bonus', 'economy_dev_set', 'economy_get', 'economy_line_solved', 'gacha_pull', 'pvp_check_flag', 'pvp_draw_accept', 'pvp_draw_decline', 'pvp_draw_offer',
    'pvp_finish', 'pvp_invite_cancel', 'pvp_invite_friend', 'pvp_invite_respond',
    'pvp_move', 'pvp_queue_join', 'pvp_queue_leave', 'pvp_rematch_decline',
    'pvp_rematch_offer', 'push_register', 'report_set_status', 'reports_for_dev', 'rush_forfeit',
    'rush_ping', 'rush_report', 'rush_resolve_round', 'rush_start_round',
    'deckmate_view', 'deckmate_forfeit',
    'touch_presence', 'set_presence_activity', 'user_report', 'moderate', 'my_suspension', 'my_supporter',
    'feedback_send', 'feedback_for_dev', 'feedback_reply', 'feedback_set_status'
  ];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public', r.sig);
    if r.proname = any(v_anon) then
      execute format('grant execute on function %s to anon, authenticated, service_role', r.sig);
    elsif r.proname = any(v_auth) then
      execute format('revoke all on function %s from anon', r.sig);
      execute format('grant execute on function %s to authenticated, service_role', r.sig);
    else
      execute format('revoke all on function %s from anon, authenticated', r.sig);
      execute format('grant execute on function %s to service_role', r.sig);
    end if;
  end loop;
end $acl$;

-- ============================================================================
-- (v0.8.3, 사용자 요청) 퍼즐 테마 정리 — 기물 희생하기(sacrifice)·게임 끝내기(checkmate)만 남긴다
-- ============================================================================
-- 없앤 테마(우위 점하기 advantage·실수 응징하기 punish)만 붙은 퍼즐은 영구 삭제하고(사용자 결정),
-- 그 퍼즐 번호에 딸린 풀이 기록·좋아요·리포스트(게시물)·라인 풀이 시간·채팅 공유 카드도 함께 지운다.
-- 기준은 클라이언트 isSupportedPuzzle과 같다: 퍼즐 본문(id)이 있는데 지원 테마가 하나도 없으면 삭제(테마가 없던
-- 옛 퍼즐은 예전 화면이 실수 응징하기로 보여 줬으므로 포함). 카운터만 먼저 생긴 빈 행('{}')은 건드리지 않는다.
-- 두 테마가 섞인 퍼즐은 남기고 없앤 테마 태그만 떼어 낸다. 몇 번 실행해도 결과가 같다(멱등).
do $puzzle_theme_cleanup$
declare
  v_nos bigint[];
begin
  -- 주의: themes가 없거나 배열이 아니면 비교 결과가 NULL이 되어 조건 전체가 NULL(=거짓)로 빠지므로 모두 coalesce(…, false)로 감싼다.
  select coalesce(array_agg(no), '{}') into v_nos from public.puzzles p
  where p.data ? 'id'   -- 퍼즐 본문이 있는 행만(카운터만 먼저 생긴 빈 행 '{}'은 제외). 테마가 아예 없는 옛 퍼즐은 예전 화면이 실수 응징하기로 취급했다.
    and not coalesce(jsonb_typeof(p.data -> 'themes') = 'array' and (p.data -> 'themes') ?| array['sacrifice', 'checkmate', 'study'], false)
    and coalesce(p.data ->> 'theme', '') not in ('sacrifice', 'checkmate');   -- (v0.8.8) 'study' = 추가 학습 퍼즐, 남긴다

  if cardinality(v_nos) > 0 then
    delete from public.puzzle_solvers          where no = any(v_nos);
    delete from public.puzzle_solve_events     where no = any(v_nos);
    delete from public.puzzle_likes            where no = any(v_nos);
    delete from public.puzzle_reposts          where no = any(v_nos);
    delete from public.puzzle_line_solve_times where no = any(v_nos);
    delete from public.chat_messages           where puzzle_no = any(v_nos);
    delete from public.puzzles                 where no = any(v_nos);   -- daily_puzzle_picks.puzzle_no는 on delete set null
  end if;

  -- 두 테마가 섞인 퍼즐: 없앤 테마 태그만 뗀다(옛 단수 theme 필드도).
  update public.puzzles p set data = jsonb_set(p.data, '{themes}', coalesce((
      select jsonb_agg(t) from jsonb_array_elements_text(p.data -> 'themes') as t where t not in ('advantage', 'punish')
    ), '[]'::jsonb))
  where coalesce(jsonb_typeof(p.data -> 'themes') = 'array' and (p.data -> 'themes') ?| array['advantage', 'punish'], false);
  update public.puzzles p set data = p.data - 'theme' where coalesce(p.data ->> 'theme', '') in ('advantage', 'punish');

  -- 오늘의 퍼즐 캐시: 없앤 테마로 만들어진 날짜는 지운다(클라이언트가 지원 테마로 다시 만든다).
  delete from public.daily_puzzle_cache c
  where not coalesce(jsonb_typeof(c.data -> 'themes') = 'array' and (c.data -> 'themes') ?| array['sacrifice', 'checkmate'], false);

  -- 개발자 지정 오늘의 퍼즐: 예전 행은 "마지막 수 = 상대의 실수(실수 응징하기)" 뜻으로 저장돼 있어, 새 뜻
  -- ("마지막 수 = 풀이자가 찾을 수")으로 읽으면 다른 퍼즐이 된다 — v0.8.3 이전에 만든 행은 지운다.
  delete from public.daily_puzzles_dev where created_at < timestamptz '2026-12-12 00:00:00+09';
end $puzzle_theme_cleanup$;

-- ============================================================================
-- (v0.8.5, 사용자 요청) 일일 퍼즐 데이터 초기화 — 이 파일을 여러 번 실행해도 딱 한 번만 실행된다(oc_once 표지)
-- ============================================================================
-- 일일 퍼즐이 "퍼즐 번호 하나 + 라인 하나"(src/lib/dailyLine.js)로 바뀌어, 예전 형식 데이터를 모두 비우고 새로 시작한다.
--  · daily_puzzle_picks(날짜별 선정 기록 — 비우면 모든 공개 퍼즐이 다시 후보가 된다), daily_puzzle_cache(옛 형식 계산 결과),
--    daily_puzzles_dev(개발자 지정 날짜)를 비운다. 오늘 몫은 첫 접속 때 daily_puzzle_pick_ensure_today가 다시 뽑는다.
--  · 예전 클라이언트가 일일 퍼즐을 puzzles 표에 복사해 올린 행(data.isDaily = true)과 그 번호의 풀이 기록·좋아요·리포스트·
--    라인 풀이 시간·채팅 공유 카드를 지운다(공개 퍼즐 목록에 원래 퍼즐과 같은 내용이 하나 더 섞여 있었다).
--  · 선정 알림(notifications 'daily_puzzle_selected')은 받을 보상이 남아 있을 수 있어 그대로 둔다.
--  · 사람마다의 일일 퍼즐 연속 기록은 클라이언트가 지운다(dailyPuzzleStreak에 버전 표시가 없으면 비움 — normalizeDailyStreak).
create table if not exists public.oc_once (
  key text primary key,
  done_at timestamptz not null default now()
);
alter table public.oc_once enable row level security;
revoke all on public.oc_once from anon, authenticated;

do $daily_puzzle_reset$
declare
  v_nos bigint[];
begin
  if exists (select 1 from public.oc_once where key = 'v0.8.5_daily_puzzle_reset') then return; end if;

  select coalesce(array_agg(no), '{}') into v_nos from public.puzzles p where coalesce(p.data ->> 'isDaily', '') = 'true';
  if cardinality(v_nos) > 0 then
    delete from public.puzzle_solvers          where no = any(v_nos);
    delete from public.puzzle_solve_events     where no = any(v_nos);
    delete from public.puzzle_likes            where no = any(v_nos);
    delete from public.puzzle_reposts          where no = any(v_nos);
    delete from public.puzzle_line_solve_times where no = any(v_nos);
    delete from public.chat_messages           where puzzle_no = any(v_nos);
    delete from public.puzzles                 where no = any(v_nos);
  end if;

  delete from public.daily_puzzle_picks where true;
  delete from public.daily_puzzle_cache where true;
  delete from public.daily_puzzles_dev where true;

  insert into public.oc_once(key) values ('v0.8.5_daily_puzzle_reset');
end $daily_puzzle_reset$;

-- ============================================================================
-- pg_cron 스케줄 등록 — 반드시 아래 순서를 지킬 것:
--   1) Supabase 대시보드 → Database → Extensions 에서 "pg_cron"을 먼저 켠다(SQL로는 보통 켤 수
--      없다 — shared_preload_libraries 설정이 필요해 인스턴스 차원에서 대시보드로만 켤 수 있음).
--   2) 켠 뒤, 아래 select cron.schedule(...) 블록만 SQL Editor에서 다시 실행한다.
-- 이름이 같은 스케줄을 다시 등록하면 cron.schedule이 그냥 갱신하므로, pg_cron이 이미 켜져 있는
-- 상태에서는 이 파일 전체를 몇 번을 다시 실행해도 안전하다(멱등). 아직 pg_cron을 안 켰다면 이
-- 블록만 오류가 나고 그 위의 나머지 문장들은 이미 다 반영된 상태이니, 1번을 하고 이 블록만 다시
-- 돌리면 된다.
-- ============================================================================
select cron.schedule(
  'daily_puzzle_pick_nightly',
  '50 14 * * *', -- UTC 14:50 = KST 23:50
  $$ select public.daily_puzzle_pick_run(); $$
);
-- (v0.7.2) 탈퇴 유예(1주)가 지난 계정을 매시간 말소한다.
select cron.schedule(
  'account_deletion_purge_hourly',
  '10 * * * *',
  $$ select public.purge_due_account_deletions(); $$
);
-- (v0.7.7 BUG-064) 보관 기간(처리 완료 후 1년, 미처리 2년)이 지난 신고를 매일 지운다.
select cron.schedule(
  'user_reports_purge_daily',
  '20 18 * * *', -- UTC 18:20 = KST 03:20
  $$ select public.purge_old_reports(); $$
);
-- (v0.9.7, BUG-342) 아이디를 정하지 않고 30일이 지난 소셜 가입을 매일 지운다.
select cron.schedule(
  'unfinished_signups_purge_daily',
  '30 18 * * *', -- UTC 18:30 = KST 03:30
  $$ select public.purge_unfinished_signups(); $$
);
-- (v0.9.7) 보관 기간(처리 완료 후 1년, 처리 전 2년)이 지난 의견을 매일 지운다.
select cron.schedule(
  'user_feedback_purge_daily',
  '50 18 * * *', -- UTC 18:50 = KST 03:50
  $$ select public.purge_old_feedback(); $$
);
-- (v0.9.6) 보관 기간(5년)이 지난 결제 기록을 매일 지운다.
select cron.schedule(
  'supporter_payments_purge_daily',
  '40 18 * * *', -- UTC 18:40 = KST 03:40
  $$ select public.purge_old_payments(); $$
);
