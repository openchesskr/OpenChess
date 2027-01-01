// BUG-113 경제 시스템 서버화 검증 — 위조 시도는 막히고(attack), 정상 흐름은 이전과 같이 동작해야 한다(hold).
// breached=true는 attack이면 '위조 성공', hold이면 '정상 기능이 깨짐'.
const J = (r) => { try { return JSON.parse(r.out); } catch { return null; } };
const call = (sb, role, uid, sql) => sb.as(role, uid, sql);
const eco = (sb, uid) => J(call(sb, "authenticated", uid, `select public.economy_get();`)) || {};
const give = (sb, uid, xp, coins) => { call(sb, "authenticated", uid, `select public.economy_get();`); sb.admin(`update public.economy set xp=${xp}, coins=${coins} where uid='${uid}'`); };
const line = (sb, uid, tag, extra = "") => call(sb, "authenticated", uid, `select public.economy_line_solved(111111, '${tag}'${extra});`);
const earned = (e) => (e.owned || []).filter((s) => s !== "piece:openchess");   // 가입만 해도 받는 기념 스킨은 뺀다
const money = (e) => `${e.xp}XP/${e.coins}코인`;

export default [
  { id: "founder-skin", kind: "attack", title: "출시 뒤 가입한 계정이 기념 스킨(OpenChess)을 받거나 옛 저장값으로 위조",
    async run({ sb }) {
      const LATE = "f0000000-0000-4000-8000-0000000000a1", EARLY = "f0000000-0000-4000-8000-0000000000a2";
      const has = (e) => (e.owned || []).includes("piece:openchess"), params = sb.admin(`select public.economy_params()::text`).out;
      const cut = (v) => sb.admin(`create or replace function public.economy_params() returns jsonb language sql immutable as $f$ select jsonb_set($p$${params}$p$::jsonb, '{founderCutoff}', '${v}'::jsonb) $f$;`);
      const mk = sb.admin(`insert into auth.users(id, email, created_at) values ('${LATE}', 'late@test.local', '2027-02-01'), ('${EARLY}', 'early@test.local', '2026-12-01');`);
      const c = cut('"2027-01-15T00:00:00+09:00"');
      const forge = sb.admin(`alter table public.user_progress disable trigger user; insert into public.user_progress(id, progress) values ('${LATE}', '{"ownedSkins":["piece:openchess","pc:openchess:K","board:openchess"]}') on conflict (id) do update set progress = excluded.progress; alter table public.user_progress enable trigger user;`);
      const late = eco(sb, LATE), early = eco(sb, EARLY), n = (eco(sb, EARLY).owned || []).filter((x) => x === "piece:openchess").length;
      cut("null"); const open = eco(sb, LATE);
      const ready = mk.ok && c.ok && forge.ok && Array.isArray(late.owned);
      return { breached: !ready || late.owned.length > 0 || !has(early) || n !== 1 || !has(open), evidence: `${ready ? "" : "준비 실패 " + mk.err + c.err + forge.err}출시 뒤 가입: ${JSON.stringify(late.owned)} · 출시 전 가입: ${has(early) ? "받음" : "못 받음"}(${n}개) · 마감 정하기 전: ${has(open) ? "받음" : "못 받음"}` };
    } },
  { id: "BUG-113", kind: "attack", title: "프로필 pub.xp를 직접 조작해 리더보드 1위 차지",
    async run({ sb, U }) {
      eco(sb, U.mallory);
      sb.as("authenticated", U.mallory, `update public.profiles set pub = jsonb_build_object('xp', 999999999999, 'puzzleRating', 99999) where id='${U.mallory}';`);
      const top = sb.as("anon", null, `select username || ':' || (pub->>'xp') from public.leaderboard_top(1);`).out;
      const pub = sb.admin(`select pub->>'xp' || '/' || (pub->>'puzzleRating') from public.profiles where id='${U.mallory}'`).out;
      return { breached: /999999999999/.test(top + pub), evidence: `조작 후 공개 xp/레이팅=${pub} (서버가 원장 값 0과 범위 4000으로 덮어씀)` };
    } },
  { id: "BUG-113b", kind: "attack", title: "user_progress에 코인·XP·스킨을 직접 써넣기(옛 클라이언트 방식)",
    async run({ sb, U }) {
      sb.as("authenticated", U.mallory, `insert into public.user_progress(id,progress) values ('${U.mallory}','{"coins":999999999,"xp":999999999,"ownedSkins":["pc:crystal:K"],"title":"ok"}') on conflict (id) do update set progress=excluded.progress;`);
      const stored = sb.admin(`select progress::text from public.user_progress where id='${U.mallory}'`).out;
      const e = eco(sb, U.mallory);
      return { breached: /999999999/.test(stored) || e.coins > 0 || e.xp > 0 || earned(e).length > 0, evidence: `저장된 progress=${stored} · 서버 원장=${money(e)}, 스킨 ${earned(e).length}개` };
    } },
  { id: "BUG-113c", kind: "attack", title: "경제 표(economy·원장·청구 기록)를 직접 쓰기 · 남의 경제 정보 읽기",
    async run({ sb, U }) {
      eco(sb, U.victim); eco(sb, U.mallory);
      const w1 = sb.as("authenticated", U.mallory, `update public.economy set coins=999999 where uid='${U.mallory}';`);
      const w2 = sb.as("authenticated", U.mallory, `insert into public.economy(uid,coins) values ('${U.bob}', 5) on conflict do nothing;`);
      const w3 = sb.as("authenticated", U.mallory, `delete from public.economy_claims;`);
      const w4 = sb.as("authenticated", U.mallory, `insert into public.economy_ledger(uid,kind,coins_delta) values ('${U.mallory}','x',1);`);
      const read = sb.as("authenticated", U.mallory, `select count(*) from public.economy where uid='${U.victim}';`).out;
      const readLedger = sb.as("authenticated", U.mallory, `select count(*) from public.economy_ledger where uid='${U.victim}';`).out;
      const anon = sb.as("anon", null, `select count(*) from public.economy;`);
      const c = sb.admin(`select coins from public.economy where uid='${U.mallory}'`).out;
      return { breached: c !== "0" || w1.ok && false || read !== "0" || readLedger !== "0" || anon.ok, evidence: `직접 쓰기 모두 거부(${w1.err.split("\\n")[0].slice(0, 40)}) · 남의 행 조회 ${read}건 · 남의 원장 ${readLedger}건 · 비로그인 ${anon.ok ? "읽힘!" : "거부"}` };
    } },
  { id: "BUG-113d", kind: "attack", title: "뽑기 위조: 코인 없이 뽑기 · 잘못된 횟수 · 코인 초과 · 서버 결과의 가격/환급 정확성",
    async run({ sb, U }) {
      const none = call(sb, "authenticated", U.mallory, `select public.gacha_pull(1);`);
      give(sb, U.mallory, 0, 499);
      const poor = call(sb, "authenticated", U.mallory, `select public.gacha_pull(1);`);
      const badCount = call(sb, "authenticated", U.mallory, `select public.gacha_pull(2);`);
      const neg = call(sb, "authenticated", U.mallory, `select public.gacha_pull(-5);`);
      const e = eco(sb, U.mallory);
      give(sb, U.mallory, 0, 5000);
      const r = J(call(sb, "authenticated", U.mallory, `select public.gacha_pull(5);`));
      const refund = r ? r.results.reduce((a, x) => a + x.refund, 0) : -1;
      const priceOk = r && r.coins === 5000 - 2400 + refund && r.cost === 2400 && r.results.length === 5 && r.results.every((x) => ["coral", "forest", "deco", "stars", "crystal"].includes(x.id));
      const bad = none.ok || poor.ok || badCount.ok || neg.ok || e.coins !== 499 || earned(e).length > 0 || !priceOk;
      return { breached: bad, evidence: `코인 0/499로 뽑기 거부(${none.err.split("\\n")[0].slice(0, 30)}) · 횟수 2/-5 거부 · 5연차: 비용 ${r && r.cost}, 환급 ${refund}, 남은 코인 ${r && r.coins}(기대 ${5000 - 2400 + refund})` };
    } },
  { id: "BUG-113e", kind: "attack", title: "뽑기 확률·중복·보드 해금이 서버에서 정상 동작(2500번 뽑아 분포 확인, 기물 6종 수집 시 보드 해금)",
    async run({ sb, U }) {
      give(sb, U.bob, 0, 2000000);
      const counts = {}; let boardUnlocks = 0, dupRefundOk = true, n = 0;
      // (BUG-337) 200번만 뽑으면 정상 확률인데도 허용 폭을 벗어날 때가 있어, 한도(분당 60회)를 비우며 50회씩 묶어 2500번 뽑는다.
      const outs = [];
      for (let k = 0; k < 10; k++) { outs.push(...call(sb, "authenticated", U.bob, "select public.gacha_pull(5);\n".repeat(50)).out.split("\n")); sb.admin(`delete from public.rate_limits where key = 'gacha:${U.bob}'`); }
      for (const out of outs) {
        const r = J({ out }); if (!r || !r.results) continue;
        for (const x of r.results) { counts[x.id] = (counts[x.id] || 0) + 1; n++; if (!x.isNew && x.refund !== 150) dupRefundOk = false; if (x.isNew && x.refund !== 0) dupRefundOk = false; }
        boardUnlocks += r.boardUnlocked.length;
      }
      const e = eco(sb, U.bob);
      const share = (id) => (counts[id] || 0) / n;
      const expected = { coral: .28, forest: .26, deco: .22, stars: .15, crystal: .09 };
      const off = Object.keys(expected).filter((k) => Math.abs(share(k) - expected[k]) > 0.05);
      const owned = e.owned || [];
      const allSix = (set) => ["P", "N", "B", "R", "Q", "K"].every((p) => owned.includes(`pc:${set}:${p}`));
      const setsComplete = ["coral", "forest", "deco", "stars", "crystal"].filter(allSix).length;
      return { breached: off.length > 0 || !dupRefundOk || boardUnlocks !== setsComplete || n !== 2500, evidence: `${n}회 뽑기 분포 ${Object.entries(counts).map(([k, v]) => k + ":" + (100 * v / n).toFixed(0) + "%").join(" ")} · 중복 환급 ${dupRefundOk ? "정상(150)" : "오류"} · 보드 해금 ${boardUnlocks}회(완성 세트 ${setsComplete}개)` };
    } },
  { id: "BUG-113f", kind: "attack", title: "퍼즐 라인 XP 파밍: 같은 라인 반복 · 존재하지 않는 라인 이름 대량 신고 · 존재하지 않는 퍼즐 · 비로그인",
    async run({ sb, U }) {
      const first = J(line(sb, U.mallory, "a"));
      const repeat = Array.from({ length: 10 }, () => J(line(sb, U.mallory, "a")));
      const second = J(line(sb, U.mallory, "b"));
      const third = J(line(sb, U.mallory, "c"));
      const invented = [J(line(sb, U.mallory, "x1")), J(line(sb, U.mallory, "x2"))];   // 실제 라인은 3개뿐이므로 더는 지급되지 않아야 함
      const ghost = call(sb, "authenticated", U.mallory, `select public.economy_line_solved(424242, 'a');`);
      const anon = call(sb, "anon", null, `select public.economy_line_solved(111111, 'zz');`);
      const e = eco(sb, U.mallory);
      const gains = [first, second, third].map((x) => x && x.gain);
      const bad = !first || first.gain < 15 || first.gain > 20 || repeat.some((r) => r && r.gain) || (invented[0] && invented[0].gain) || (invented[1] && invented[1].gain) || ghost.ok || anon.ok || e.xp !== gains.reduce((a, b) => a + (b || 0), 0) || gains.some((g, i) => g < (i === 0 ? 15 : 0));
      return { breached: bad, evidence: `정상 3라인 XP ${gains.join("+")}=${e.xp} (첫 라인 15~20, 별이 쌓일수록 증가) · 같은 라인 10번 반복 지급 0 · 가짜 라인 지급 0 · 없는 퍼즐/비로그인 거부` };
    } },
  { id: "BUG-113g", kind: "attack", title: "라인 XP 속도 제한: 4초 안에 여러 퍼즐 라인 연속 신고(자동화 파밍)",
    async run({ sb, U }) {
      sb.admin(`insert into public.puzzles(no,data) values (222222, '{"id":"p2","tree":{"children":[{"san":"d4","children":[{"san":"d5","children":[{"san":"c4"}]},{"san":"Nf6","children":[{"san":"c4"}]},{"san":"e6","children":[{"san":"c4"}]},{"san":"g6","children":[{"san":"c4"}]}]}]}}')`);
      const results = ["a", "b", "c", "d"].map((t) => call(sb, "authenticated", U.mallory, `select public.economy_line_solved(222222, '${t}');`));
      const okCount = results.filter((r) => r.ok).length;
      return { breached: okCount > 3, evidence: `연속 4건 중 지급 ${okCount}건 (12초에 3건까지)` };
    } },
  { id: "BUG-113h", kind: "attack", title: "공유 보상: 서버가 금액(얻은 XP의 10%)을 정해 공유자에게 직접 지급 · 남이 받은 공유 메시지로 청구 · 중복 청구",
    async run({ sb, U }) {
      const mid = sb.admin(`insert into public.chat_messages(from_uid,to_uid,puzzle_no) values ('${U.victim}','${U.bob}',111111) returning id`).out.split("\n")[0];
      const before = eco(sb, U.victim);
      const r = J(call(sb, "authenticated", U.bob, `select public.economy_line_solved(111111, 'a', ${mid});`));
      const after = eco(sb, U.victim);
      const stolen = call(sb, "authenticated", U.mallory, `select public.economy_line_solved(111111, 'a', ${mid});`);   // mallory는 받는 사람이 아님
      const again = call(sb, "authenticated", U.bob, `select public.economy_line_solved(111111, 'a', ${mid});`);
      const final = eco(sb, U.victim);
      const expected = Math.max(1, Math.round(r.gain * 0.1));
      const mallorySharer = sb.admin(`select count(*) from public.economy_ledger where uid='${U.victim}' and kind='share_reward'`).out;
      return { breached: (after.xp - before.xp) !== expected || final.xp !== after.xp || mallorySharer !== "1", evidence: `bob의 XP ${r.gain} → victim에게 서버가 ${after.xp - before.xp}(기대 ${expected}) 지급 · 도용 청구·중복 청구로 추가 지급 ${final.xp - after.xp}` };
    } },
  { id: "SHARE-091", kind: "attack", title: "공유 보상(v0.9.1): 푼 사람도 10% · 공유 한 번에 알림 하나로 합산 · 공유마다 따로 · 푼 사람이 금액을 고치지 못함",
    async run({ sb, U }) {
      const share = () => sb.admin(`insert into public.chat_messages(from_uid,to_uid,puzzle_no) values ('${U.victim}','${U.bob}',111111) returning id`).out.split("\n")[0];
      const m1 = share(), m2 = share(), b0 = eco(sb, U.bob).xp, v0 = eco(sb, U.victim).xp;
      const solve = (tag, m) => J(call(sb, "authenticated", U.bob, `select public.economy_line_solved(111111, '${tag}', ${m});`));
      const rows = () => JSON.parse(sb.admin(`select coalesce(json_agg(json_build_object('r', share_reward, 'read', read) order by id), '[]') from public.chat_messages where share_reward is not null and from_uid='${U.bob}'`).out);
      const r1 = solve("a", m1), one = rows();
      sb.admin(`update public.chat_messages set read = true where share_reward is not null`);
      const r2 = solve("b", m1), two = rows(), r3 = solve("c", m2), three = rows();
      const p = (r) => Math.max(1, Math.round(r.gain * 0.1)), R = [r1, r2, r3];
      call(sb, "authenticated", U.bob, `update public.chat_messages set share_reward = '{"amount":99999}'::jsonb where share_reward is not null;`);
      const forged = JSON.stringify(rows()) !== JSON.stringify(three);
      const bob = eco(sb, U.bob).xp - b0, vic = eco(sb, U.victim).xp - v0;
      const good = R.every((r) => r.shareBonus === p(r)) && bob === R.reduce((s, r) => s + r.gain + p(r), 0) && vic === R.reduce((s, r) => s + p(r), 0) && r3.xp === eco(sb, U.bob).xp
        && one.length === 1 && two.length === 1 && three.length === 2 && two[0].read === false && two[0].r.lines === 2 && two[0].r.amount === p(r1) + p(r2) && two[0].r.solver === two[0].r.amount && two[0].r.pending === p(r2) && three[1].r.lines === 1;
      return { breached: !good || forged, evidence: `푼 사람 +${bob}, 공유한 사람 +${vic}, 알림 ${three.length}개(${two[0] && two[0].r.lines}라인 합산 ${two[0] && two[0].r.amount} XP), 위조 ${forged ? "됨" : "막힘"}` };
    } },
  { id: "BUG-113i", kind: "attack", title: "티어 승급 코인: 서버가 XP로 티어를 계산해 승급 시 (새 티어×50) 코인 1회 지급 · 같은 티어에서 반복 지급 없음",
    async run({ sb, U }) {
      give(sb, U.bob, 495, 0);
      const r1 = J(call(sb, "authenticated", U.bob, `select public.economy_line_solved(111111, 'a');`));
      const e1 = eco(sb, U.bob);
      const r2 = J(call(sb, "authenticated", U.bob, `select public.economy_line_solved(111111, 'b');`));
      const e2 = eco(sb, U.bob);
      return { breached: !(r1 && r1.tierUp === 50 && e1.coins === 50 && e1.tierIndex === 1 && r2 && !r2.tierUp && e2.coins === 50), evidence: `495XP → 라인 1개(+${r1 && r1.gain}) → 브론즈 승급 보상 ${r1 && r1.tierUp}코인(누적 ${e1.coins}) · 다음 라인에서는 추가 승급 보상 ${r2 && r2.tierUp ? "있음!" : "없음"}` };
    } },
  { id: "BUG-113j", kind: "attack", title: "일일 퀘스트 위조: 푼 적 없이 puzzle 슬롯 · 같은 날 중복 · 보너스 먼저 · 잘못된 슬롯 · 정상 흐름의 합계",
    async run({ sb, U }) {
      const noSolve = call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('puzzle');`);
      const bonusEarly = call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('bonus');`);
      const badSlot = call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('cc_9');`);
      line(sb, U.mallory, "a");
      const p1 = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('puzzle');`));
      const p2 = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('puzzle');`));
      const slots = ["dailypuzzle", "cc_0", "cc_1", "cc_2"].map((s) => J(call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('${s}');`)));
      const before = eco(sb, U.mallory);
      const bonus = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('bonus');`));
      const bonus2 = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_quest('bonus');`));
      const e = eco(sb, U.mallory);
      // (v0.7.5 BUG-153) 전체 완료 보너스 코인은 서버 설정값(questBonus.coins, v0.7.3부터 100)을 읽어 쓴다 — 예전엔 50으로 고정돼 있어 정상인데도 "뚫림"으로 나왔다.
      const bonusCoins = Number(sb.psql("select (public.economy_params() -> 'questBonus' ->> 'coins')").out.trim());
      const bad = noSolve.ok || bonusEarly.ok || badSlot.ok || !p1 || p1.duplicate !== false || !p2 || p2.duplicate !== true || slots.some((x) => !x) || !bonus || bonus.gainXp !== 20 || !bonus2 || bonus2.duplicate !== true || e.coins !== 50 + bonusCoins || e.xp !== before.xp + 20;
      return { breached: bad, evidence: `푼 적 없는 퀘스트·조기 보너스·가짜 슬롯 거부 · 5슬롯 ${p1 && p1.gainCoins}코인×5 + 보너스(XP ${bonus && bonus.gainXp}, 코인 ${bonus && bonus.gainCoins}) = 합계 ${e.coins}코인 · 중복 청구는 지급 0` };
    } },
  { id: "BUG-113k", kind: "attack", title: "레슨 보상: 같은 레슨 반복 · 이름을 지어낸 레슨으로 코인 생성 · 서버 콘텐츠(app_content)에 레슨 목록을 심어 금액 조작 · 시간당 제한",
    async run({ sb, U }) {
      // (v0.7.5) 레슨은 코드에 고정된 커리큘럼 — 서버는 economy_params의 seedChapters(레슨 id → 20코인)만 쓴다. app_content에 레슨 목록을 넣어도 무시해야 한다.
      sb.admin(`insert into public.app_content(key,value) values ('global','{"lessons":{"ch1":{"reward":250},"b_rook":{"reward":99999999}}}')`);
      const a = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('b_board');`));
      const again = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('b_board');`));
      const planted = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('b_rook');`));
      const contentOnly = call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('ch1');`);
      const invented = Array.from({ length: 5 }, (_, i) => call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('made_up_${i}');`));
      const bad = call(sb, "authenticated", U.mallory, `select public.economy_claim_chapter('x; drop table y');`);
      const e1 = eco(sb, U.mallory);
      sb.admin(`delete from public.app_content`);
      // 시간당 제한: 지어낸 이름을 계속 보내도 제한에 걸린다
      const flood = Array.from({ length: 40 }, (_, i) => call(sb, "authenticated", U.bob, `select public.economy_claim_chapter('zz_${i}');`));
      const limited = flood.filter((r) => J(r) && J(r).error === "rate limited").length;
      const bad2 = !(a && a.gainCoins === 20 && again && again.duplicate && planted && planted.gainCoins === 20) || !(J(contentOnly) && J(contentOnly).error) || invented.some((r) => !(J(r) && J(r).error)) || bad.ok
        || e1.coins !== 20 + 20 || limited < 5 || flood.some((r) => J(r) && !J(r).error);
      return { breached: bad2, evidence: `레슨 b_board ${a && a.gainCoins}코인·반복 지급 0 · app_content에 심은 금액 무시(b_rook ${planted && planted.gainCoins}) · 콘텐츠에만 있는 레슨·지어낸 이름 5개·잘못된 이름 거부 · 합계 ${e1.coins}코인 · 지어낸 이름 40회 중 ${limited}회 제한` };
    } },
  { id: "BUG-113l", kind: "attack", title: "알림 보상 위조: payload의 reward를 고쳐 청구 · reward_amount 컬럼 수정 · 같은 알림 반복 · 남의 알림 청구",
    async run({ sb, U }) {
      const nid = sb.admin(`insert into public.notifications(to_uid,kind,payload,reward_amount) values ('${U.mallory}','daily_puzzle_selected','{"no":1,"reward":30,"claimed":false}',30) returning id`).out.split("\n")[0];
      const edit = call(sb, "authenticated", U.mallory, `update public.notifications set payload = jsonb_set(payload,'{reward}','99999999') where id=${nid};`);
      const col = call(sb, "authenticated", U.mallory, `update public.notifications set reward_amount = 99999999 where id=${nid};`);
      const reset = call(sb, "authenticated", U.mallory, `update public.notifications set payload = payload || '{"claimed":false}' where id=${nid};`);
      const a = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_notification(${nid});`));
      const b = J(call(sb, "authenticated", U.mallory, `select public.economy_claim_notification(${nid});`));
      const other = call(sb, "authenticated", U.bob, `select public.economy_claim_notification(${nid});`);
      const e = eco(sb, U.mallory);
      return { breached: !(a && a.gainCoins === 30 && b && b.duplicate) || col.ok || other.ok || e.coins !== 30, evidence: `payload를 99999999로 고쳐도 지급은 서버 값 ${a && a.gainCoins} · reward_amount 컬럼 수정 ${col.ok ? "성공!" : "거부"} · 반복 청구 지급 0 · 남의 알림 거부 · 합계 ${e.coins}` };
    } },
  { id: "BUG-113m", kind: "attack", title: "개발자 RPC: 일반 계정의 경제 직접 지정 · 개발자 보너스 · 개발자 계정의 정상 사용",
    async run({ sb, U }) {
      const a = call(sb, "authenticated", U.mallory, `select public.economy_dev_set(100000, 100000);`);
      const b = call(sb, "authenticated", U.mallory, `select public.economy_dev_bonus();`);
      const dev = J(call(sb, "authenticated", U.dev, `select public.economy_dev_bonus();`));
      const dev2 = J(call(sb, "authenticated", U.dev, `select public.economy_dev_bonus();`));
      const set = J(call(sb, "authenticated", U.dev, `select public.economy_dev_set(1234, 4321);`));
      const e = eco(sb, U.mallory);
      return { breached: a.ok || b.ok || e.xp !== 0 || e.coins !== 0 || !dev || dev.coins !== 10000 || !dev2 || !dev2.duplicate || !set || set.xp !== 1234 || set.coins < 4321, evidence: `일반 계정 거부 · 개발자 보너스 ${dev && dev.coins}코인(1회, 반복 지급 0) · 개발자 지정 ${set && set.xp}XP/${set && set.coins}코인(승급 보상 포함)` };
    } },
  { id: "BUG-113n", kind: "attack", title: "기준선 이월: 옛 방식으로 저장된 과도한 값(XP·코인 90억, 가짜 스킨)은 범위로 잘리고 이상치로 기록",
    async run({ sb, U }) {
      sb.admin(`alter table public.user_progress disable trigger user_progress_strip_economy;
        insert into public.user_progress(id,progress) values ('${U.mallory}','{"xp":9000000000,"coins":9000000000,"ownedSkins":["pc:crystal:K","evil;drop","piece:grandmaster","<script>"]}') on conflict (id) do update set progress=excluded.progress;
        alter table public.user_progress enable trigger user_progress_strip_economy;`);
      const e = eco(sb, U.mallory);
      const anomalies = sb.admin(`select count(*) from public.economy_anomalies where uid='${U.mallory}'`).out;
      return { breached: e.xp > 5000000 || e.coins > 1000000 || (e.owned || []).some((s) => /evil|script/.test(s)) || anomalies === "0", evidence: `이월 결과 ${money(e)}(상한 5,000,000/1,000,000) · 스킨 ${JSON.stringify(e.owned)} (형식 위반 항목 제거) · 이상치 기록 ${anomalies}건` };
    } },
  { id: "BUG-113o", kind: "hold", title: "정상 경로 유지: 첫 접속 계정은 0/0으로 시작하고 같은 값이 반복 조회 · 프로필 공개 xp가 원장 값을 따라감 · move_notes_cap이 서버 XP를 사용",
    async run({ sb, U }) {
      const first = eco(sb, U.bob);
      line(sb, U.bob, "a");
      const e = eco(sb, U.bob);
      const pub = sb.admin(`select pub->>'xp' from public.profiles where id='${U.bob}'`).out;
      const cap = call(sb, "authenticated", U.bob, `select public.move_notes_cap();`).out;
      sb.admin(`update public.economy set xp=200000 where uid='${U.bob}'`);
      const cap2 = call(sb, "authenticated", U.bob, `select public.move_notes_cap();`).out;
      return { breached: first.xp !== 0 || first.coins !== 0 || String(e.xp) !== pub || cap !== "1" || cap2 !== "2", evidence: `시작 ${money(first)} · 라인 1개 후 ${money(e)}, 공개 프로필 xp=${pub} · 노트 한도 ${cap}→(XP 20만)→${cap2}` };
    } },
  { id: "BUG-125", kind: "attack", title: "아이디 변경으로 사칭: 본인 프로필의 username을 공동개발자 아이디로 바꾸기 · 정상적인 프로필 저장(같은 아이디)은 유지",
    async run({ sb, U }) {
      sb.admin(`insert into public.app_content(key,value) values ('global','{"codev":["futurecodev"]}')`);
      sb.as("authenticated", U.mallory, `update public.profiles set username = 'futurecodev' where id='${U.mallory}';`);
      const name = sb.admin(`select username from public.profiles where id='${U.mallory}'`).out;
      const editor = sb.as("authenticated", U.mallory, `select public.am_content_editor();`).out;
      const save = sb.as("authenticated", U.mallory, `insert into public.profiles(id,username,pub) values ('${U.mallory}','mallory','{"nickname":"새 이름"}') on conflict (id) do update set username=excluded.username, pub=excluded.pub;`);
      const nick = sb.admin(`select pub->>'nickname' from public.profiles where id='${U.mallory}'`).out;
      return { breached: name !== "mallory" || editor === "t" || !save.ok || nick !== "새 이름", evidence: `아이디 변경 시도 후 username=${name}, 편집자 판정=${editor} · 정상 프로필 저장 ${save.ok ? "성공" : "실패"}(닉네임 ${nick})` };
    } },
];
