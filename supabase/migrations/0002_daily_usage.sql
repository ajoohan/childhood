-- 부모 계정 2단계: 하루 대화 횟수를 서버에서 센다 (docs/parent-accounts.md)
-- 기기마다 따로 세면 휴대폰에서 다 쓰고 태블릿에서 다시 0부터 쓸 수 있었다.
--  - usage_daily   : 아이별·날짜별 대화 횟수. 대화 내용은 없다. 30일이 지나면 지운다.
--  - count_message : 한 번 세고, 부모가 정한 하루 횟수(account_state의 settings.limitPerDay)를 넘으면 세지 않고 거절한다.
-- 앱 서버가 부모의 로그인 토큰을 그대로 붙여 부른다. 그래서 비밀 키(service_role)가 필요 없고, 틀린 토큰은 여기서 걸린다.

create table public.usage_daily (
  parent_id uuid not null references auth.users (id) on delete cascade,
  kid_id text not null check (kid_id ~ '^[A-Za-z0-9_-]{1,32}$'),
  day date not null,
  messages integer not null default 0 check (messages >= 0),
  primary key (parent_id, kid_id, day)
);
alter table public.usage_daily enable row level security;

create policy usage_daily_select_own on public.usage_daily
  for select to authenticated using ((select auth.uid()) = parent_id);
-- 쓰기는 count_message로만 한다. 직접 고치면 횟수를 0으로 되돌릴 수 있다.
revoke all on table public.usage_daily from public, anon, authenticated;
grant select on table public.usage_daily to authenticated;

create or replace function public.count_message(kid text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Seoul')::date;
  saved jsonb;
  lim integer;
  who text;
  used integer;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select data into saved from public.account_state where parent_id = uid;
  -- 0이나 숫자가 아닌 값은 "제한 없음"이다(앱과 같다).
  if jsonb_typeof(saved -> 'settings' -> 'limitPerDay') = 'number' then
    lim := nullif(least(greatest(floor((saved -> 'settings' ->> 'limitPerDay')::numeric), 0), 100000)::integer, 0);
  end if;
  -- 계정에 없는 아이 id는 한 칸으로 모은다. id를 바꿔 가며 제한을 피하거나 행을 끝없이 만들 수 없다.
  who := case when coalesce(saved -> 'kids' ? kid, false) and kid ~ '^[A-Za-z0-9_-]{1,32}$' then kid else 'other' end;

  delete from public.usage_daily where parent_id = uid and day < today - 30;

  insert into public.usage_daily as u (parent_id, kid_id, day, messages) values (uid, who, today, 1)
  on conflict (parent_id, kid_id, day) do update set messages = u.messages + 1
    where lim is null or u.messages < lim
  returning u.messages into used;

  if used is null then
    return jsonb_build_object('allowed', false, 'limit', lim);
  end if;
  return jsonb_build_object('allowed', true, 'limit', lim, 'used', used);
end;
$$;

revoke all on function public.count_message(text) from public, anon;
grant execute on function public.count_message(text) to authenticated;
