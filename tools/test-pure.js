#!/usr/bin/env node
/* 순수 함수 회귀 — 무빌드·무의존.  node tools/test-pure.js
 *
 * js/geo.js 와 js/gmaps.js 는 DOM 도 네트워크도 타지 않는다. 그래서 화면 없이 확인할 수 있고,
 * 확인할 수 있으니 확인한다. 이 둘이 이 앱에서 가장 조용히 틀릴 수 있는 코드다 —
 * 좌표를 잘못 뽑아도 화면은 멀쩡해 보이고 핀만 엉뚱한 곳에 찍힌다.
 */
const GEO = require('../js/geo.js');
const GM  = require('../js/gmaps.js');
const API = require('../api/gmaps.js');   // canonical() 만 쓴다
const U   = require('../js/util.js');
const MORE = require('../js/more.js');
const MORE_API = require('../api/more.js');
const WORLD = require('../js/worldmap.js');

let pass = 0, fail = 0;
const eq = (got, want, msg) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`  x ${msg}\n      받음 ${JSON.stringify(got)}\n      기대 ${JSON.stringify(want)}`); }
};
const near = (got, want, tol, msg) => {
  const ok = got != null && Math.abs(got - want) <= tol;
  if (ok) pass++; else { fail++; console.log(`  x ${msg}\n      받음 ${got}  기대 ${want}±${tol}`); }
};

// ── GEO ────────────────────────────────────────────────────────────────
// 오사카성 → 도톤보리. 손으로 낸 직선 약 3.06km (dLat 2.07km · dLng 2.25km)
near(GEO.dist({lat:34.6873,lng:135.5259}, {lat:34.6687,lng:135.5013}), 3062, 40, '오사카성→도톤보리 직선거리');
eq(GEO.dist({lat:0,lng:0}, {lat:0,lng:0}), 0, '같은 점은 0');
eq(GEO.dist(null, {lat:0,lng:0}), null, '한쪽이 없으면 null');
eq(GEO.dist({lat:0,lng:0}, {lat:200,lng:0}), null, '범위 밖이면 null');
// 적도에서 경도 1도 ≈ 111.3km
near(GEO.dist({lat:0,lng:0}, {lat:0,lng:1}), 111319, 300, '적도 경도 1도');

eq(GEO.label(0), '0m', '0m');
eq(GEO.label(423), '420m', '1km 미만은 10m 단위');
eq(GEO.label(940), '940m', '950 미만은 m');
eq(GEO.label(999), '1.0km', '★999m 는 1000m 가 아니라 1.0km 다');
eq(GEO.label(3160), '3.2km', '10km 미만은 소수점 한 자리');
eq(GEO.label(38400), '38km', '10km 이상은 정수');
eq(GEO.label(null), '', '없으면 빈 문자열');

eq(GEO.ok({lat:34.6,lng:135.5}), true, '정상 좌표');
eq(GEO.ok({lat:34.6}), false, 'lng 없음');
eq(GEO.ok({lat:'34.6',lng:135}), false, '문자열은 안 받는다');

/* ── 나라·도시는 **사람이 적는다** ─────────────────────────────────────────
   전에는 통화에서 나라를 유추하고 좌표를 15km 로 묶어 도시를 어림했다. 간사이공항이
   오사카·교토와 나란히 '한 지역' 으로 서는 것을 막을 반경이 없었다(공항 35km·교토 42km,
   그 7km 창은 간사이에만 맞는 값). 어림을 다듬는 대신 한 번 적는 쪽으로 갔다. */
eq(U.flag('JP'), '🇯🇵', '나라코드로 국기를 찾는다');
eq(U.flag('ZZ'), '', '모르는 나라는 국기 없음 — 지어내지 않는다');
eq(U.flag(''), '', '안 적었으면 국기 없음');
eq(U.countryName('TW'), '대만', '나라 이름');
eq(U.guessCountry('JPY'), 'JP', '통화로 나라를 미리 골라 준다');
eq(U.guessCountry('EUR'), '', '★유로는 나라가 하나가 아니다 — 비워 둔다');
eq(U.guessCountry('USD'), '', '★달러도 미국 밖에서 쓴다 — 비워 둔다');
eq(U.cityList('오사카, 교토'), ['오사카', '교토'], '쉼표로 나눈다');
eq(U.cityList(' 오사카 · 교토 , '), ['오사카', '교토'], '가운뎃점도, 앞뒤 공백도 걷는다');
eq(U.cityList(''), [], '안 적었으면 없음');
eq(U.cityList(null), [], 'null 도 없음');
/* 나라 목록은 코드가 두 글자 대문자여야 한다 — 표의 제약과 같은 규칙(place.sql) */
eq(U.COUNTRY.every(([c, n, f]) => /^[A-Z]{2}$/.test(c) && n && f), true,
   '★나라 목록의 코드는 전부 두 글자 대문자');
eq(new Set(U.COUNTRY.map(c => c[0])).size, U.COUNTRY.length, '나라코드가 겹치지 않는다');
/* ★한 여행이 두 나라를 걸치는 일이 있다(방콕+프놈펜) — 나라는 쉼표로 이은 목록이다.
   자동으로 뽑는 길도 재 봤지만(MapTiler 역지오코딩) 도시는 못 쓴다:
   간사이공항이 '다지리초' 로 나와서 좌표로 묶던 것과 같은 답이 된다. 나라만 확실하다. */
eq(U.codeList('JP,TH'), ['JP', 'TH'], '쉼표로 이은 나라');
eq(U.flags('JP,TH'), ['🇯🇵', '🇹🇭'], '국기도 여럿');
eq(U.codeList(' jp , TH , JP '), ['JP', 'TH'], '소문자·공백·중복을 걷는다');
/* ★★모르는 코드를 **버리지 않는다.** 이 목록이 고르개의 값을 되읽는 데도 쓰여서,
   아직 새 util.js 를 안 받은 브라우저로 여행 설정을 열었다 저장하면 그 나라가
   말없이 지워졌다 — 실제로 'MV,AE' 가 'AE' 가 됐다(2026-09-02). */
eq(U.codeList('JP,ZZ,TH'), ['JP', 'ZZ', 'TH'], '★모르는 코드도 값으로는 남는다');
eq(U.flags('JP,ZZ,TH'), ['🇯🇵', '🇹🇭'], '국기는 아는 것만 그린다');
eq(U.codeList('MV, aE , 대한민국, X, TOOLONG'), ['MV', 'AE'],
   '모양이 안 맞는 것만 버린다 — 표의 제약과 같은 규칙');
eq(U.codeList(''), [], '안 적었으면 없음');
eq(U.flags(null), [], 'null 도 없음');

// ★사람이 읽을 이름이 아닌 것을 장소명에 넣지 않는다
eq(GM.parse('https://www.google.com/maps/place/?q=place_id:ChIJN1t_tDeuEmsRUsoyG83frY4'), null,
   '★place_id 는 이름이 아니다 — 좌표도 없으면 실패로 본다');
eq(GM.parse('https://www.google.com/maps/search/?api=1&query=%EC%98%A4%EC%82%AC%EC%B9%B4%EC%84%B1').name,
   '오사카성', '한글 장소명은 그대로 읽는다');

// ── MONEY: 현금 지갑 ────────────────────────────────────────────────────
// ★환전은 지출이 아니다(돈을 바꾼 것뿐). 그 현금으로 산 것이 지출이다.
// ★여러 번 뽑으면 환율이 다르다 — 보유 현금의 **가중평균**으로 센다.
const MONEY = require('../js/money.js');
const row = (o) => ({ id: o.id, cost: o.c, cost_cur: o.cur || 'JPY', fx: o.fx ?? null, settle: o.s ?? null });

// ₩470,000 → ¥50,000 (9.4원/엔) 을 뽑고 ¥1,000 짜리를 현금으로 먹었다
{
  const r = [ row({id:'x', c:50000, fx:9.4, s:'exchange'}), row({id:'a', c:1000, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(Math.round(t.sum), 9400, '★현금 결제는 환전 환율로 — ¥1,000 = ₩9,400');
  eq(t.cnt, 1, '★환전은 지출 건수에 안 들어간다');
  eq(Math.round(t.cash.bal), 49000, '지갑에 ¥49,000 남는다');
  eq(Math.round(t.cash.rate * 100) / 100, 9.4, '남은 돈의 환율도 9.4');
}
// 두 번 나눠 뽑으면 평균 환율로 센다 (¥50,000@9.4 + ¥50,000@10.0 → 9.7)
{
  const r = [ row({id:'e1', c:50000, fx:9.4, s:'exchange'}),
              row({id:'e2', c:50000, fx:10,  s:'exchange'}),
              row({id:'a',  c:10000, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(Math.round(t.sum), 97000, '★가중평균 9.7원/엔 — 마지막 환율(10)도 첫 환율(9.4)도 아니다');
  eq(Math.round(t.cash.bal), 90000, '지갑 ¥90,000');
}
// 지갑이 모자라면 지어내지 않는다
{
  const r = [ row({id:'e', c:1000, fx:9.4, s:'exchange'}), row({id:'a', c:5000, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(t.miss, 1, '★안 적은 환전이 있으면 그 줄은 모른다고 남긴다');
  eq(t.sum, 0, '모르는 줄은 합계에 안 들어간다');
}
// 사람이 적은 환율이 값을 정한다 — 그래도 현금은 주머니에서 나간다
{
  const r = [ row({id:'e', c:50000, fx:9.4, s:'exchange'}), row({id:'a', c:1000, fx:12, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(t.sum, 12000, '★fx 를 직접 적었으면 얼마로 칠지는 그게 먼저다');
  eq(Math.round(t.cash.bal), 49000,
     '★★그래도 지갑에서는 나간다 — 환율은 값을 정하지 돈이 나갔나를 정하지 않는다');
  eq(Math.round(t.cash.rate * 100) / 100, 9.4,
     '남은 돈의 평균은 안 흔들린다 — 원가는 지갑 환율로 뗀다');
}
/* 실제로 겪은 것: ¥4,000 환전 → ¥970 현금(환율 채워짐) → 남은 돈이 ¥4,000 그대로였다 */
{
  const r = [ row({id:'e', c:4000, fx:8.6245, s:'exchange'}),
              row({id:'a', c:970,  fx:8.6245, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(Math.round(t.cash.bal), 3030, '★¥4,000 에서 ¥970 을 쓰면 ¥3,030 이 남는다');
  eq(Math.round(t.sum), 8366, '¥970 = ₩8,366');
}
// 지갑이 못 대는 현금(잔액 부족)은 적어 둔 환율로 친다
{
  const r = [ row({id:'e', c:500, fx:9.4, s:'exchange'}), row({id:'a', c:1000, fx:12, s:'cash'}) ];
  const t = MONEY.total(r);
  eq(t.sum, 12000, '지갑이 모자라면 적어 둔 환율로');
  eq(Math.round(t.cash.bal), 500, '못 뗐으니 지갑은 그대로');
}
// 카드(기본)는 지갑을 건드리지 않는다
{
  const r = [ row({id:'e', c:50000, fx:9.4, s:'exchange'}), row({id:'a', c:1000, fx:8.7}) ];
  const t = MONEY.total(r);
  eq(t.sum, 8700, '카드는 제 환율로');
  eq(Math.round(t.cash.bal), 50000, '★카드로 긁어도 현금은 그대로 있다');
}
// 원화로 낸 줄은 환율이 필요 없다
eq(MONEY.total([row({id:'a', c:30000, cur:'KRW'})]).sum, 30000, '원화 결제는 그대로');
eq(MONEY.SETTLE, 'KRW', '정산 통화는 원화');

/* 센트가 있는 돈은 센트까지 — $116.37 이 $116 으로 보이면 영수증과 대조가 안 된다 */
eq(U.money(116.37, 'USD'), '$116.37', '★달러는 센트까지');
eq(U.money(116, 'USD'), '$116', '센트가 0 이면 .00 을 달지 않는다');
eq(U.money(1234.567, 'USD'), '$1,234.57', '셋째 자리는 반올림');
eq(U.money(12.5, 'EUR'), '€12.5', '유로도 센트가 있다');
eq(U.money(1960, 'JPY'), '¥1,960', '엔은 소수점을 쓰지 않는다');
eq(U.money(8366.4, 'KRW'), '₩8,366', '원도 소수점을 쓰지 않는다 — 반올림');
eq(U.money(50000, 'VND'), '₫50,000', '동도 정수');
eq(U.money(null, 'USD'), '', '값이 없으면 빈 문자열');

/* ★★id 없는 줄을 넘기면 셈이 조용히 부푼다 — per 맵의 키가 전부 undefined 라
   한 칸에 덮어써지고, 합계가 '마지막 줄 × 줄 수' 가 된다.
   실제로 DB.trips.shape() 가 id 를 안 골라서 홈 카드에 ₩1,132,209(실제 ₩621,366)가
   떴다(2026-09-02). 셈을 부르는 쪽이 id 를 빠뜨리지 못하게 여기서 못박는다. */
{
  const withId = [row({id:'a', c:10000, cur:'KRW'}), row({id:'b', c:20000, cur:'KRW'})];
  eq(MONEY.total(withId).sum, 30000, 'id 가 있으면 줄마다 따로 센다');
  const noId = withId.map(r => { const x = { ...r }; delete x.id; return x; });
  eq(MONEY.total(noId).sum !== 30000, true,
     '★id 가 없으면 합계가 틀린다 — 부르는 쪽이 id 를 꼭 골라야 한다는 뜻');
}
/* ★하루 띠·홈 카드·비용 탭이 **같은 rows 집합**을 세는지. 장소 줄만 세면 결제 줄에
   붙은 돈이 통째로 빠진다 — 실제로 하루 띠가 ₩595,238 → ₩177,238 로 떨어졌다. */
{
  const parent = row({ id: 'p', c: null, cur: 'KRW' });
  const kid = { ...row({ id: 'k', c: 428000, cur: 'KRW' }), parent_id: 'p' };
  const stopsOnly = [parent];
  eq(MONEY.total(stopsOnly).sum, 0, '장소 줄만 세면 0 — 그 자리 돈은 결제 줄에 있다');
  eq(MONEY.total([parent, kid]).sum, 428000, '★결제 줄까지 세야 하루 합계가 맞는다');
}
/* 부르는 쪽 세 곳이 실제로 id 를 고르는지 원문에서 확인한다 (셈은 맞는데 입력이 빠지는 사고) */
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/db.js'), 'utf8');
  const cols = (re) => ((src.match(re) || [])[1] || '').split(',');
  const pick = {
    shape: cols(/shape:\s*async[\s\S]*?\.select\('([^']+)'\)/),
    /* ★`const trips = {` 부터 찾는다 — items.list 도 같은 이름이라 그냥 찾으면 남의 것을 문다 */
    list: cols(/const trips = \{[\s\S]*?list:\s*async[\s\S]*?\.select\('([^']+)'\)/),
  };
  eq(pick.shape.includes('id'), true, '★DB.trips.shape() 는 id 를 골라야 한다');
  /* ★칸 목록을 손으로 적는 자리라 표에 칸을 더하면 여기가 뒤처진다 — 실제로 두 번 그랬다
     (shape 의 id, list 의 country·cities). 화면이 쓰는 칸을 여기서 못 박는다. */
  ['id', 'name', 'start_on', 'end_on', 'base_cur', 'country', 'cities', 'owner_id']
    .forEach(c => eq(pick.list.includes(c), true, `★DB.trips.list() 는 ${c} 를 골라야 한다`));
}

// ── MONEY.shares: 각자 냄은 **인원(qty)** 으로 나눈다 ────────────────────
// ★동행자 수로 나누면 셋 중 둘만 기차를 탄 경우가 틀어진다.
{
  const crew = ['A', 'B', 'C'];
  // 셋이 각자 카드로 찍었다 → 셋에게 하나씩
  eq(MONEY.shares({ split: true, qty: 3 }, 9000, crew).map(s => [s.id, s.krw]),
     [['A',3000],['B',3000],['C',3000]], '★인원 = 동행자 수면 각자에게 붙는다');
  // 셋 중 둘만 탔다 → 누구였는지 모른다. 지어내지 않는다
  eq(MONEY.shares({ split: true, qty: 2 }, 6000, crew), [{ id: null, group: 2, krw: 6000 }],
     '★인원이 동행자 수와 다르면 누구인지 모른다 — 한 칸으로 남긴다');
  // 각자 냄이 아니면 낸 사람 하나
  eq(MONEY.shares({ payer_id: 'A' }, 5000, crew), [{ id: 'A', krw: 5000 }], '보통 줄은 낸 사람에게');
  eq(MONEY.shares({}, 5000, crew), [{ id: null, krw: 5000 }], '안 적었으면 주인 없음');
}

// ── U: 정산 통화 ───────────────────────────────────────────────────────
eq(U.SETTLE, 'KRW', '정산 통화는 원화 하나 — 여행의 base_cur 는 현지통화다');

// ── U: 장소구분 범례 ────────────────────────────────────────────────────
// ★app·plan·map·cost 네 파일에 같은 표가 복사돼 있던 것을 util 로 모았다(2026-09-03).
//   다시 흩어지면 한 화면에서만 색이 어긋나므로, **네 파일에 사본이 없는지** 여기서 지킨다.
eq(U.KINDS.length, 6, '장소구분은 여섯');
eq(U.KINDS.join(','), '숙소,식사,관광,이동,쇼핑,기타', '범례의 차례까지 고정 — 비용 화면이 이 차례로 센다');
U.KINDS.forEach(k => eq(/^k-[a-z]+$/.test(U.kvar(k)), true, `${k} 에 색 이름이 있다`));
eq(U.kvar('식사'), 'k-eat', '식사는 k-eat');
eq(U.kvar('없는구분'), 'k-etc', '모르는 구분은 k-etc 로 떨어진다 — 색 없는 점을 찍지 않는다');
{
  const fs = require('fs'), path = require('path');
  const copies = ['app.js', 'plan.js', 'map.js', 'cost.js'].filter(f =>
    /^\s*const\s+(KVAR|KINDS)\s*=/m.test(
      fs.readFileSync(path.join(__dirname, '../js/' + f), 'utf8')));
  eq(copies.length, 0, `★범례 사본이 다시 생기지 않았다 (생겼다면: ${copies.join(' ') || '없음'})`);
}

// ── api/gmaps.js: 단축 링크 정규화 (SSRF 방어선) ────────────────────────
// ★폰 공유 링크에는 추적 파라미터가 붙는다. 전에 이걸 403 으로 막아서
//   **폰에서 붙여넣은 링크는 자동 채움이 한 번도 안 됐다.**
const C = API.canonical;
eq(C('https://maps.app.goo.gl/AbCd1234'), 'https://maps.app.goo.gl/AbCd1234', '기본형');
eq(C('https://maps.app.goo.gl/AbCd1234?g_st=ic'), 'https://maps.app.goo.gl/AbCd1234', '★iOS 공유 파라미터를 버린다');
eq(C('https://maps.app.goo.gl/AbCd1234?g_st=iw'), 'https://maps.app.goo.gl/AbCd1234', '★안드로이드 공유 파라미터');
eq(C('https://maps.app.goo.gl/AbCd1234/?utm_source=x#f'), 'https://maps.app.goo.gl/AbCd1234', '★끝 슬래시·조각도 버린다');
eq(C('https://goo.gl/maps/AbCd1234?x=1'), 'https://goo.gl/maps/AbCd1234', '옛 단축 형식');
eq(C('http://maps.app.goo.gl/AbCd1234'), null, 'http 는 안 받는다');
eq(C('https://maps.app.goo.gl.evil.com/AbCd1234'), null, '★호스트를 앞에 붙인 사칭');
eq(C('https://maps.app.goo.gl/AbCd1234/../../x'), null, '경로 탈출');
eq(C('https://evil.com/maps/AbCd1234'), null, '남의 호스트');
eq(C('https://maps.app.goo.gl/ab'), null, '너무 짧은 코드');
eq(C('https://www.google.com/maps/place/X'), null, '전체 URL 은 서버가 안 받는다 (브라우저가 파싱한다)');

// ── api/gmaps.js: 따라가도 되는 곳인가 (SSRF 방어선 둘째 겹) ────────────
// ★★2026-09-29. 옛 규칙이 끝에 슬래시를 요구해서, 구글의 첫 리다이렉트인
//   `https://maps.google.com?q=…`(경로 없음)를 '구글 밖' 으로 판정했다 —
//   그래서 폰 단축 링크가 한 번도 안 펼쳐졌다.
const H = API.hopOk;
eq(H('https://maps.google.com?q=x'), true, '★경로가 없어도 구글이면 따라간다 (이게 실제로 오는 모양이다)');
eq(H('https://www.google.com/maps?q=x'), true, '경로가 있는 보통 모양');
eq(H('https://google.co.kr/maps'), true, '나라 도메인(2단)');
eq(H('https://evilgoogle.com/'), false, '★앞에 붙인 사칭');
eq(H('https://google.com.evil.com/'), false, '★뒤에 붙인 사칭 — 호스트를 끝까지 못박는다');
eq(H('https://evil.com/?a=google.com'), false, '★주소 안에 google.com 이 있어도 호스트가 아니면 안 된다');
eq(H('http://maps.google.com/'), false, 'http 는 안 따라간다');
eq(H('not a url'), false, '주소가 아니면 안 따라간다');

// ── GM: 경로 없는 전체 URL 도 읽는다 (2026-09-29) ───────────────────────
eq(GM.parse('https://maps.google.com?q=Osaka+Castle').name, 'Osaka Castle',
   '★경로가 없어도 파싱한다 — 전에는 여기서 null 이라 이름 한 자도 못 건졌다');
// ★폰 단축 링크를 끝까지 따라가면 나오는 마지막 주소(2026-09-25 실측). **좌표가 없다** —
//   고쳐도 이름까지가 끝이라는 것을 못박아 둔다. 좌표는 브라우저 주소를 붙여야 들어온다.
const mob = GM.parse('https://www.google.com/maps?q=%EA%B4%91%EB%B3%B5%EC%A4%91%EC%95%99%EB%A1%9C+33'
                   + '&ftid=0x3568e900465013ef:0xbd6d467cd430faa6&entry=gps');
eq(mob.name, '광복중앙로 33', '  폰 링크에서 건지는 것은 이름(주소)뿐');
eq([mob.lat, mob.lng], [null, null], '★그리고 좌표는 링크에 아예 없다 — ftid 는 좌표가 아니다');

// ── GM: 전체 URL ───────────────────────────────────────────────────────
// ★핵심 — @ 는 지도 중심이고 !3d/!4d 가 핀이다. 둘이 다른 URL 로 확인한다.
const full = 'https://www.google.com/maps/place/%EC%98%A4%EC%82%AC%EC%B9%B4%EC%84%B1/'
           + '@34.6800000,135.5100000,15z/data=!3m1!4b1!4m6!3m5!1s0x6000e0f2:0x2'
           + '!8m2!3d34.6873153!4d135.5259!16s%2Fg%2F11c';
const r1 = GM.parse(full);
eq(r1.name, '오사카성', '장소명을 디코딩한다');
eq(r1.lat, 34.6873153, '★@ 가 아니라 !3d 를 쓴다');
eq(r1.lng, 135.5259,   '★@ 가 아니라 !4d 를 쓴다');
eq(r1.approx, false, '핀 좌표라 approx 아님');

// 이름에 `+` 와 홑따옴표가 들어오는 경우 (해외 구성종목처럼 실제로 온다)
const r2 = GM.parse("https://www.google.com/maps/place/McDonald's+Dotonbori/@34.66,135.50,17z/data=!8m2!3d34.6688!4d135.5010");
eq(r2.name, "McDonald's Dotonbori", '+ 는 공백, 홑따옴표는 그대로 (이스케이프는 화면의 몫)');
eq(r2.lat, 34.6688, '홑따옴표가 있어도 좌표는 뽑는다');

// !3d 쌍이 여럿일 때 !8m2 블록을 고른다
const many = 'https://www.google.com/maps/place/X/@1,1,10z/data=!3d11.1!4d22.2!8m2!3d33.3!4d44.4';
eq(GM.parse(many).lat, 33.3, '!8m2 블록을 먼저 고른다');

// ── 플러스코드(!20s) ───────────────────────────────────────────────────
// ★둘 다 2026-09-25에 실제로 받은 링크다. `!3d`/`!4d` 도 `@` 도 없고 `!20s` 만 있었다.
const pc1 = GM.parse('https://www.google.com/maps/place/%EC%9D%B4%EC%9E%AC%EB%AA%A8%ED%94%BC%EC%9E%90/'
          + 'data=!4m4!3m3!1s0x3568e900465013ef:0xbd6d467cd430faa6!16s%2Fg%2F11wtj6qplb!20s8Q7F422J%2BX63GH5C');
eq(pc1.lat, 35.1023871, '★!3d 도 @ 도 없으면 !20s 플러스코드로 좌표를 낸다 (부산 중구)');
eq(pc1.lng, 129.0305543, '  경도도 같이');
eq(pc1.approx, false, '★플러스코드는 그 장소의 칸이라 approx 가 아니다 (@ 와 다르다)');

eq(GM.parse('https://www.google.com/maps/place/X/data=!3m1!4b1!4m4!3m3!1s0x1:0x2'
          + '!20s8Q7F32WV%2BC2VPVRF!18m1!1e1').lat, 35.0961199, '  같은 날 받은 두 번째 링크 (부산 영도)');

// 순서 — 핀이 있으면 플러스코드를 안 본다
eq(GM.parse('https://www.google.com/maps/place/X/@1,1,17z/data=!8m2!3d34.6688!4d135.5010!20s8Q7F422J%2BX63GH5C').lat,
   34.6688, '★!3d 가 있으면 플러스코드보다 먼저다');
// 플러스코드는 @ 보다 먼저 — @ 는 지도 중심이고 이건 장소의 칸이다
const pc2 = GM.parse('https://www.google.com/maps/place/X/@34.6,135.5,17z/data=!20s8Q7F422J%2BX63GH5C');
eq(pc2.lat, 35.1023871, '★플러스코드가 @(지도 중심) 보다 먼저다');
eq(pc2.approx, false, '  그래서 approx 도 안 선다');

// 못 푸는 것은 안 푼다
eq(GM.parse('https://www.google.com/maps/place/X/data=!20s422J%2BX6').lat, null,
   '★짧은 코드(기준 지점이 있어야 풀린다)는 안 받는다 — 반쯤 풀어 엉뚱한 데 찍지 않는다');
eq(GM.parse('https://www.google.com/maps/place/X/data=!20sABCDEFGH%2BIJ').lat, null,
   '  코드 알파벳에 없는 글자(A·B·D·E·I…)가 섞이면 안 받는다');
eq(GM.parse('https://www.google.com/maps/place/X/data=!20s8Q7F422J').lat, null,
   '  + 가 없으면 플러스코드가 아니다');

// 핀이 없으면 @ 로 떨어지되 approx 를 세운다
const r3 = GM.parse('https://www.google.com/maps/@34.6937,135.5023,15z');
eq(r3.lat, 34.6937, '핀이 없으면 @ 를 쓴다');
eq(r3.approx, true, '★그때는 approx — 화면이 그렇게 적어야 한다');
eq(r3.name, null, '이름 없음');

// ?q= / ?query=
eq(GM.parse('https://www.google.com/maps/search/?api=1&query=34.6873%2C135.5259').lat, 34.6873, 'query 의 좌표');
eq(GM.parse('https://maps.google.com/?q=Osaka+Castle').name, 'Osaka Castle', 'q 의 이름');

// ── GM: 단축 링크 ──────────────────────────────────────────────────────
eq(GM.needsServer('https://maps.app.goo.gl/AbCd1234'), true, '단축 링크는 서버가 필요');
eq(GM.parse('https://maps.app.goo.gl/AbCd1234'), { needsServer: true, url: 'https://maps.app.goo.gl/AbCd1234' }, '단축은 펼치지 않고 넘긴다');
eq(GM.needsServer('https://www.google.com/maps/place/X/@1,1,10z'), false, '전체 URL 은 서버 불필요');

// ── GM: 좌표 붙여넣기 · 실패 ───────────────────────────────────────────
eq(GM.parse('34.6873, 135.5259'), { name: null, lat: 34.6873, lng: 135.5259, approx: false, url: null }, '좌표만 붙여넣기');
eq(GM.parse('그냥 메모'), null, '지도 링크가 아니면 null');
eq(GM.parse(''), null, '빈 문자열');
eq(GM.parse('https://naver.me/abc'), null, '남의 지도는 안 받는다');
eq(GM.parse('https://www.google.com/maps/place//@,,17z'), null, '이름도 좌표도 없으면 null');

// ── GM: URL 만들기 ─────────────────────────────────────────────────────
eq(GM.dirUrl({lat:34.6873,lng:135.5259}, {lat:34.6687,lng:135.5013}),
   'https://www.google.com/maps/dir/?api=1&origin=34.6873,135.5259&destination=34.6687,135.5013',
   '길찾기 URL');
eq(GM.dirUrl({lat:34.6,lng:135.5}, null), null, '한쪽이 없으면 길찾기도 없다');
eq(GM.placeUrl({ map_url: 'https://maps.app.goo.gl/Z', lat: 1, lng: 2 }),
   'https://maps.app.goo.gl/Z', '★원본 링크가 있으면 그것을 연다 (파싱이 틀렸어도 원본은 맞다)');
eq(GM.placeUrl({ lat: 34.6873, lng: 135.5259 }),
   'https://www.google.com/maps/search/?api=1&query=34.6873%2C135.5259', '원본이 없으면 좌표로 연다');
eq(GM.placeUrl({}), null, '좌표도 링크도 없으면 열 곳이 없다');
/* ★★href 로 나가는 값이라 **웹 주소만** 통과한다(2026-09-10). map_url 은 사람이 적은
   것을 그대로 담는 자리이고, 여행은 동행자와 같은 표를 본다 — 적은 사람이 내가
   아닐 수 있다. 막되 버리지 않는다: 좌표가 있으면 좌표 검색으로 떨어진다. */
eq(GM.placeUrl({ map_url: 'javascript:alert(1)', lat: 34.6873, lng: 135.5259 }),
   'https://www.google.com/maps/search/?api=1&query=34.6873%2C135.5259',
   '★javascript: 는 href 로 안 나간다 — 좌표 검색으로 떨어진다');
eq(GM.placeUrl({ map_url: 'javascript:alert(1)' }), null,
   '★좌표도 없으면 링크 자체가 없다 — 위험한 주소를 그대로 내주느니 단추를 안 단다');
eq(GM.placeUrl({ map_url: ' data:text/html,<script>x</script> ', lat: 1, lng: 2 }),
   'https://www.google.com/maps/search/?api=1&query=1%2C2', 'data: 도 막는다');
eq(GM.placeUrl({ map_url: 'http://maps.google.com/?q=1,2', lat: 9, lng: 9 }),
   'http://maps.google.com/?q=1,2', 'http 는 통과한다 — 옛 줄에 그대로 남아 있다');
eq(GM.webUrl('  https://maps.app.goo.gl/Z  '), 'https://maps.app.goo.gl/Z',
   '앞뒤 공백은 걷는다');
eq(GM.webUrl('오사카성'), null, '주소가 아닌 글자는 주소가 아니다');
eq(GM.webUrl('/t/abc'), null, '상대 주소도 막는다 — 여기 오는 것은 늘 남의 사이트다');

/* ── MORE: 더모아 ──────────────────────────────────────────────────────
   ★★기대값을 **손으로 짓지 않았다.** 2026-09-03 themore.app 이 화면에 띄운 표를 그대로
     옮겨 적은 것이다(신한 1회차 1,382.50 · 매매기준율 1,369.40 · 비자 JPY 0.0063175122).
     한 번은 기대값을 지어냈다가 멀쩡한 코드를 틀렸다고 판정할 뻔했다 — 출처가 있는
     숫자만 여기 둔다.
   ★버림이 세 번 들어가는 셈이라 **원 단위로** 맞아야 한다. 근사로는 999 경계를 못 지킨다. */
const TT = 1382.5, MID = 1369.4, JPY = 0.0063175122;

// 사이트 USD 표(보정 0%) — [긁을 금액, 청구금액]
const MUSD = [[4.29,5996],[5.00,6993],[5.71,7991],[6.42,8987],[7.15,9998],[7.86,10996],
  [8.57,11993],[9.28,12990],[9.99,13973],[10.72,14998],[11.43,15995],[12.14,16993],
  [12.85,17989],[13.57,18987],[14.29,19998],[15.00,20995],[15.71,21993],[16.42,22989],
  [17.14,23986],[17.86,24998],[18.57,25995],[19.28,26991],[19.99,27975],[20.71,28986],
  [21.43,29997],[22.14,30995],[22.85,31991],[23.57,32989],[24.28,33986],[25.00,34997]];
// 사이트 JPY 표(보정 3%) — [긁을 금액, 청구금액, 수익률]
const MJPY = [[659,5990,29.7],[768,6989,24.6],[877,7988,20.8],[988,8986,17.9],[1099,9999,15.8],
  [1208,10997,13.9],[1317,11996,12.2],[1428,12995,10.9],[1537,13993,9.7],[1647,14991,8.7],
  [1756,15990,7.8],[1867,16989,7.1],[1976,17987,6.3],[2085,18986,5.7],[2196,19999,5.2],
  [2305,20997,4.7],[2416,21996,4.3],[2525,22994,3.8],[2634,23993,3.4],[2743,24992,3.0],
  [2854,25990,2.8],[2963,26988,2.4],[3073,27987,2.2],[3182,28986,1.9],[3294,29999,1.7],
  [3404,30997,1.5],[3513,31995,1.3],[3622,32994,1.0],[3733,33993,0.9],[3842,34992,0.7]];

eq(MORE.targets().length, 30, '표는 서른 줄 — 5,999원부터 34,999원까지');
eq(MORE.targets()[0], 5999, '첫 줄은 5,999원');

let mu = 0, mj = 0;
MORE.targets().forEach((t, i) => {
  const s1 = MORE.solve(t, 1, TT, 'USD', 0);
  if (s1 && s1.foreign === MUSD[i][0] && MORE.bill(s1.foreign, 1, TT, MID).krw === MUSD[i][1]) mu++;
  const s2 = MORE.solve(t, JPY, TT, 'JPY', 3);
  const b2 = s2 && MORE.bill(s2.foreign, JPY, s2.rate, MID);
  if (s2 && s2.foreign === MJPY[i][0] && b2.krw === MJPY[i][1]
      && b2.gain.toFixed(1) === MJPY[i][2].toFixed(1)) mj++;
});
eq(mu, 30, '★USD 서른 줄이 themore.app 실측과 원 단위로 같다 (보정 0%)');
eq(mj, 30, '★JPY 서른 줄이 실측과 같다 — 결제외화·청구금액·수익률 (보정 3%)');

/* ★★수수료를 소수로 두면 여기가 깨진다. `1.011 * 1000` 은 float 에서 1010.9999… 라
   센트 한 자리가 밀리고, 서른 줄 중 딱 두 줄만 조용히 틀렸었다.
   10.00 USD 는 5,000원대가 아니라 **14,001원**이라 13,999 를 넘는다 — 그래서 답이 9.99 다. */
eq(MORE.bill(10, 1, TT, MID).krw, 14001, '★10.00 USD 는 14,001원 (버림 자리가 밀리면 13,987 이 나온다)');
eq(MORE.solve(13999, 1, TT, 'USD', 0).foreign, 9.99, '★13,999원 목표의 답은 10.00 이 아니라 9.99');

const b = MORE.bill(4.29, 1, TT, MID);
eq([b.krw, b.point, b.real], [5996, 1992, 4004], '4.29 USD → 청구·적립·실부담');
eq(b.gain.toFixed(1), '31.8', '4.29 USD 이득률');
const m50 = MORE.bill(3.58, 1, TT, MID);
eq([m50.krw, m50.point, m50.real], [4998, 0, 4998], '4,998원 — 5,000원 미만은 한 푼도 안 쌓인다');
eq(MORE.bill(3.59, 1, TT, MID).point, 24, '5,012원 — 넘기는 순간 잔돈의 2배가 쌓인다');

eq(MORE.bill(0, 1, TT, MID), null, '금액이 없으면 null — 지어내지 않는다');
eq(MORE.bill(10, 0, TT, MID), null, '비자 환율이 없으면 null');
eq(MORE.bill(10, 1, 0, MID), null, '신한 환율이 없으면 null');
eq(MORE.solve(5999, 1, 0, 'USD', 0), null, '환율이 없으면 답도 없다');
eq(MORE.solve(10, 1, TT, 'USD', 0), null, '★한 센트(약 14원)도 못 들어가는 목표면 null — 0 을 답이라고 하지 않는다');
eq(MORE.solve(5999, 1, TT, 'USD', 0).foreign, 4.29, '답은 정확한 소수여야 한다 (9.279999… 같은 먼지가 남으면 안 된다)');
const mf = MORE.solve(12999, 1, TT, 'USD', 0).foreign;
eq(mf === +mf.toFixed(2), true, '★센트 단위로 딱 떨어진다 (928 × 0.01 = 9.279999999999999 를 잡는다)');

/* 보정은 환율을 위로 올린다 → 같은 목표에 **덜** 긁는다. 방향이 뒤집히면 위험한 쪽으로 틀린다. */
eq(MORE.solve(5999, JPY, TT, 'JPY', 3).foreign < MORE.solve(5999, JPY, TT, 'JPY', 0).foreign,
   true, '★보정을 주면 긁을 금액이 줄어든다');

/* ★★util.js 가 화면에 찍는 자릿수와 어긋나면 계산기가 제 답과 다른 금액을 보여준다.
   (MORE 가 NT$132.45 를 답으로 내도 U.money 는 NT$132 로 찍는다) */
/* ★고르개에 실제로 서는 열여섯을 그대로 훑는다(U.CURS) — 손으로 베껴 두면
   통화를 하나 더할 때 목록만 늘고 이 검사는 옛 열여섯을 계속 본다. */
let dz = [];
U.CURS.forEach(c => {
  const shown = /[.]/.test(U.money(1.25, c));
  if (shown !== (MORE.digits(c) > 0)) dz.push(c);
});
eq(dz, [], '★MORE.digits 와 U.money 의 소수 자릿수가 통화마다 일치한다');

/* ★★고를 수 있는 통화는 **기호를 안다.** SIGN 에 없으면 U.money 가 'NT$1,200' 대신
   '1,200 XXX' 로 코드를 뒤에 붙이는데, 고르개에 세워 놓고 그렇게 찍을 이유가 없다.
   (반대는 괜찮다 — SIGN 은 옛 줄에 남은 GBP·AUD·CAD 까지 알아야 한다.) */
eq(U.CURS.filter(c => /[0-9,]\s[A-Z]{3}$/.test(U.money(1200, c))), [],
   '★고르개의 열여섯은 전부 통화 기호를 갖는다');
eq(U.CURS.length, new Set(U.CURS).size, 'U.CURS 에 같은 통화가 두 번 서지 않는다');

/* 날짜 칸 — 폰이 방콕·하와이 시각이어도 기준은 서울의 아침 고시다. */
const kst = h => Date.UTC(2026, 8, 3, h - 9, 30);      // 한국시간 h시 30분
eq(MORE.kstDay(kst(0)),  '2026-09-03', '한국시간 0:30 은 그날');
eq(MORE.kstDay(kst(23)), '2026-09-03', '한국시간 23:30 도 그날');
eq(MORE.kstDay(Date.UTC(2026, 8, 2, 15, 30)), '2026-09-03', '★UTC 로 9/2 15:30 은 한국의 9/3 이다');
eq(MORE.kstDay(Date.UTC(2026, 8, 2, 14, 30)), '2026-09-02', 'UTC 9/2 14:30 은 아직 한국의 9/2');

/* ── 신한 고시표 파싱 ──────────────────────────────────────────────────
   ★실제 응답에서 다섯 줄만 떼어 왔다(2026-09-03 1회차). 지어낸 값이 아니다. */
const SHFIX = {"dataBody":{"고시일자":"20260903","고시시간_display":"08:19:40","고시회차":1,"R_RIBF3730_1":[
  {"통화CODE":"USD","통화CODE_display":"미국 달러","전신환매도환율":1382.5,"매매기준환율":1369.4},
  {"통화CODE":"JPY","통화CODE_display":"일본 100엔","전신환매도환율":870.42,"매매기준환율":862.15},
  {"통화CODE":"EUR","통화CODE_display":"유럽 유로","전신환매도환율":1602.13,"매매기준환율":1586.59},
  {"통화CODE":"XAU","통화CODE_display":"GOLD (1g)","전신환매도환율":193219.99,"매매기준환율":191306.93},
  {"통화CODE":"VND","통화CODE_display":"베트남 100동","전신환매도환율":5.31,"매매기준환율":5.25}]}};

const SH = MORE_API.parse(SHFIX);
eq([SH.on, SH.at, SH.round], ['2026-09-03', '08:19:40', 1], '고시 일자·시각·회차');
eq([SH.tt, SH.mid], [1382.5, 1369.4], '★USD 전신환매도·매매기준 — themore 가 주던 값과 같다');
eq(SH.usd.USD, 1, '달러의 대미환산은 1');
/* ★★단위를 놓치면 환산액이 조용히 100배가 된다. '일본 100엔' 의 100 을 읽어야 한다. */
near(SH.usd.JPY, 0.0062958, 1e-7, '★엔은 100엔 고시다 — 1엔당으로 고쳐 읽는다');
near(SH.usd.VND, 0.000038338, 1e-9, '★동도 100동 고시다');
near(SH.usd.EUR, 1.1586, 1e-4, '유로는 1유로 고시');
eq(SH.usd.XAU, undefined, '금은 통화가 아니다 — 목록에서 뺀다');
eq(MORE_API.parse({}), null, '빈 응답이면 null');
eq(MORE_API.parse({ dataBody: { R_RIBF3730_1: [] } }), null, '줄이 없으면 null');
eq(MORE_API.parse({ dataBody: { R_RIBF3730_1: [{ '통화CODE': 'JPY', '매매기준환율': 862 }] } }), null,
   '★USD 가 없으면 null — 기준이 없으면 아무것도 못 센다');

/* 거래 일시 → 어느 날 고시가 적용되나. 신한 1회차는 아침 8시 20분쯤 나오므로
   9시 전에 긁은 건은 **전날** 고시로 청구된다 — themore 도 같은 선을 긋는다.
   ★하와이·미국에서는 한국시간 새벽에도 가게가 열려 있어 실제로 걸리는 경우다. */
eq(MORE.fxDay('2026-09-03T09:00'), '2026-09-03', '한국시간 9시는 그날 고시');
eq(MORE.fxDay('2026-09-03T08:59'), '2026-09-02', '★9시 1분 전이면 전날 고시다');
eq(MORE.fxDay('2026-09-03T23:59'), '2026-09-03', '밤 늦게도 그날 고시');
eq(MORE.fxDay('2026-09-01T03:00'), '2026-08-31', '달을 넘어가도 하루만 물러난다');
eq(MORE.fxDay('2026-01-01T00:00'), '2025-12-31', '해를 넘어가도 마찬가지');
eq(MORE.fxDay(''), null, '안 적었으면 null');
eq(MORE.fxDay('2026-09-03'), null, '시각이 없으면 null — 9시 전인지 알 수 없다');
eq(MORE.kstNow(Date.UTC(2026, 8, 2, 15, 5)), '2026-09-03T00:05', 'kstNow 는 한국시간이다');

/* ── 통화별 소수점 자릿수 ─────────────────────────────────────────────
   ★**긁어 달라고 말할 수 있는 자리까지만** 낸다. themore 는 ISO 4217 을 따라 TWD·IDR 을
     두 자리로 두지만, 대만 단말은 NT$136.31 을 못 받고 루피아는 소수를 쓰지 않는다 —
     '136.31 긁어 주세요' 는 답이 아니다. 그래서 그 둘만 일부러 다르게 간다.
   ★TWD 는 1달러가 43원쯤이라 정수로 끊으면 999 에 최대 43원 못 미친다(포인트 86 손해).
     그래도 못 내는 금액을 알려 주는 것보다 낫다. */
const MDIG = { KRW:0, JPY:0, VND:0, TWD:0, IDR:0,
  USD:2, EUR:2, CNY:2, HKD:2, THB:2, SGD:2, MYR:2, PHP:2, AED:2,
  GBP:2, AUD:2, CAD:2, CHF:2, NZD:2, MOP:2, MVR:2, INR:2 };
let dbad = [];
Object.entries(MDIG).forEach(([c, d]) => { if (MORE.digits(c) !== d) dbad.push(c); });
eq(dbad, [], '★통화 22개의 소수점 자릿수가 정해 둔 대로다');
/* ₹1 이 14.58원이라 정수로 끊으면 999 에 최대 14원 못 미친다. 인도 영수증은
   파이사까지 찍히므로 두 자리를 그대로 둔다 — TWD·IDR 과 다른 판단이다. */
eq(MORE.digits('INR'), 2, '인도 루피는 두 자리');
eq([MORE.digits('TWD'), MORE.digits('IDR')], [0, 0],
   '★TWD·IDR 은 themore(2자리)와 **일부러 다르다** — 단말이 소수를 못 받는다');
eq(MORE.digits('ZZZ'), 2, '모르는 통화는 두 자리로 — 대부분이 그렇다');

/* ── 안전 여유 ────────────────────────────────────────────────────────
   비자 환율을 신한 대미환산율로 갈음할 때, **고른 금액을 진짜 비자 환율로 청구해도**
   목표를 넘지 않아야 한다. 넘으면 999 를 놓쳐 포인트가 통째로 날아간다.
   ★[통화, 신한 대미환산(교차), 비자] — 둘 다 2026-09-03 아침 값 실측이다. */
const MPAIR = [
  ['JPY', 6.2958229882e-3, 0.0063175122], ['EUR', 1.1586023076e+0, 1.160998839],
  ['THB', 3.0122681466e-2, 0.0302297158], ['TWD', 3.1495545494e-2, 0.0315069788],
  ['HKD', 1.2752300277e-1, 0.1275541468], ['SGD', 7.8678253250e-1, 0.7877729639],
  ['CNY', 1.4881700015e-1, 0.1488046627], ['AED', 2.7225792318e-1, 0.2723012199],
  ['MYR', 2.4718854973e-1, 0.2477084469], ['PHP', 1.5977800497e-2, 0.0160071712],
  ['IDR', 5.6302030086e-5, 0.0000563507], ['VND', 3.8337958230e-5, 0.0000382658],
  ['GBP', 1.3482474076e+0, 1.352998647],  ['AUD', 7.1659851030e-1, 0.717799282],
  ['CAD', 7.2225792318e-1, 0.7229605264],
];
let mover = 0, mrows = 0, mworst = 1;
MPAIR.forEach(([c, auto, real]) => {
  MORE.targets().forEach(t => {
    const s2 = MORE.solve(t, MORE.hedge(auto), TT, c, 0);   // 갈음 환율로 금액을 고르고
    if (!s2) return;
    const b2 = MORE.bill(s2.foreign, real, TT, MID);        // 진짜 비자 환율로 청구해 본다
    mrows += 1;
    if (b2.krw > t) mover += 1;
    mworst = Math.min(mworst, b2.point / ((t % 1000) * 2));
  });
});
eq(mrows, 450, '통화 15개 × 목표 30줄');
eq(mover, 0, '★★갈음 환율로 골라도 450줄 전부 목표 이하 — 999 를 넘지 않는다');
eq(mworst > 0.7, true, '그러면서 포인트는 최대치의 70% 아래로 안 떨어진다');
/* 여유를 빼면 넘는 줄이 생겨야 한다 — 안 생기면 이 검사가 아무것도 안 지키는 것이다 */
let bare = 0;
MPAIR.forEach(([c, auto, real]) => MORE.targets().forEach(t => {
  const s2 = MORE.solve(t, auto, TT, c, 0);
  if (s2 && MORE.bill(s2.foreign, real, TT, MID).krw > t) bare += 1;
}));
eq(bare > 0, true, '★여유를 빼면 목표를 넘는 줄이 실제로 생긴다 (여유가 일을 하고 있다)');

/* ── 여권 위의 세계지도 ────────────────────────────────────────────────
   그려 둔 길(js/worldmap.js 의 d)과 점을 찍는 투영(at)은 **같은 눈금으로** 만든
   것이어야 한다. 둘이 어긋나면 공항이 바다 한가운데 찍히는데, 화면은 멀쩡해 보이고
   잘못된 것도 모른다. 보여 주는 창(viewBox)과 투영을 맞대 본다. */
{
  const [, vy, vw, vh] = WORLD.vb.split(' ').map(Number);
  eq(vw, 1000, '지도 폭은 1000');
  near(WORLD.at(74, 0).y, vy, 0.6, '★창 위변은 북위 74도다 (투영과 창이 맞다)');
  near(WORLD.at(-56, 0).y, vy + vh, 0.6, '★창 아랫변은 남위 56도다');
  eq(WORLD.at(0, -180).x, 0, '서경 180도가 왼쪽 끝');
  eq(WORLD.at(0, 180).x, 1000, '동경 180도가 오른쪽 끝');
  eq(WORLD.at(0, 0).x, 500, '본초자오선이 한가운데');
  /* 위도가 높을수록 위에 있어야 한다 — 부호를 뒤집으면 지도가 뒤집힌다 */
  eq(WORLD.at(40, 0).y < WORLD.at(10, 0).y, true, '북쪽이 위에 그려진다');
  /* ★+null 은 0 이라 Number.isFinite 를 통과한다 — 안 적은 좌표가 기니 만(0,0)에
     찍히는 길이다. 빈 값은 점을 안 낸다. */
  eq(WORLD.at(null, 1), null, '★좌표가 없으면 null — 기니 만에 찍지 않는다');
  eq(WORLD.at('', 1), null, '빈 문자도 null');
  eq(WORLD.at(37.46, 126.44) !== null, true, '인천공항은 점이 나온다');
  /* 다녀온 공항이 전부 창 안에 드는가 — 밖으로 나가면 안 보이기만 한다 */
  const far = [[21.32, -157.92], [38.78, -9.14], [-8.75, 115.17], [4.19, 73.53], [36.08, -115.15]];
  const out = far.filter(([la, ln]) => {
    const p = WORLD.at(la, ln);
    return p.y < vy || p.y > vy + vh || p.x < 0 || p.x > vw;
  });
  eq(out, [], '★호놀룰루·리스본·발리·몰디브·라스베가스가 모두 창 안에 든다');
  eq(WORLD.d.length > 4000 && WORLD.d.startsWith('M'), true, '지도 길이 비어 있지 않다');
}

/* ── 그날 안의 차례 ───────────────────────────────────────────────────
   ★차례가 seq 하나로 정해지면서(2026-09-17) 이 셈이 **화면의 순서 그 자체**가 됐다.
     틀리면 줄이 엉뚱한 자리에 앉는데, 그건 눈으로만 보이고 오류로는 안 보인다. */
{
  const day = [
    { id: 'a', seq: 10, at_time: '09:00' },
    { id: 'b', seq: 20, at_time: '12:00' },
    { id: 'c', seq: 30, at_time: null },
  ];
  eq(U.seqAt(day, '10:30'), 15, '★시각을 보고 두 줄 사이에 끼운다');
  eq(U.seqAt(day, '08:00'), 0, '  제일 이른 시각은 맨 앞(첫 줄보다 열 칸 앞)');
  eq(U.seqAt(day, '23:00'), 25, '  늦은 시각은 시각 없는 줄 **앞**에 선다');
  eq(U.seqAt(day, null), 40, '★시각을 안 적으면 맨 뒤 — 정한 줄들 뒤에 선다');
  eq(U.seqAt([], '09:00'), 10, '  빈 날의 첫 줄');
  eq(U.seqAt(day, '09:00'), 15, '  같은 시각이면 그 줄 **뒤** — 같은 시각끼리는 적은 차례가 남는다');

  /* ★사이가 없으면 앞 줄 바로 다음 수를 준다 — 같은 수가 되어도 시각이 가른다 */
  eq(U.seqAt([{ seq: 10, at_time: '09:00' }, { seq: 11, at_time: '10:00' }], '09:30'), 11,
     '★사이가 없으면 같은 수를 주고 시각에 맡긴다(끼우기는 그래도 맞는 답이 나온다)');

  /* ★끌어 옮기는 쪽은 같은 수를 못 쓴다 — 시각이 도로 이기기 때문이다. null 로 말한다 */
  eq(U.seqBetween(10, 30), 20, '가운데 수');
  eq(U.seqBetween(null, 10), 0, '맨 앞으로');
  eq(U.seqBetween(30, null), 40, '맨 뒤로');
  eq(U.seqBetween(null, null), 10, '혼자면 10');
  eq(U.seqBetween(10, 11), null, '★사이가 없으면 null — 지어내지 않고 다시 매기라고 말한다');
  eq(U.seqBetween(10, 12), 11, '  한 칸이라도 남으면 쓴다');
}

/* ── 아웃박스 ─────────────────────────────────────────────────────────
   ★★**데이터를 잃을 수 있는 유일한 모듈**인데 여기 한 줄도 없었다(2026-09-17에 넣었다).
     끊긴 곳에서 적은 것이 이 큐에만 있으므로, 여기가 조용히 틀리면 사람은 적었다고
     믿고 앱은 갖고 있지 않다 — 화면에는 아무 표도 안 난다.
   ★js/outbox.js 는 DOM 을 안 만진다. 만지는 것은 localStorage·navigator·DB 셋뿐이라
     그 셋만 가짜로 세우면 화면 없이 돌릴 수 있다 — geo·money 와 같은 방법이다.
   ⚠ flush 가 비동기라 이 묶음만 async 다. 그래서 **맺음말도 이 안에서** 낸다 —
     위 묶음들은 전부 동기라 여기 닿기 전에 이미 다 돌았다. */
(async function outbox() {
  /* 가짜 localStorage. limit 을 주면 그 수를 넘을 때 던진다 — 한도를 흉내 내는 것이
     이 묶음의 절반이다(진짜 한도는 5MB 라 테스트에서 채울 수 없다). */
  function store(limit) {
    const m = new Map();
    return {
      get length() { return m.size; },
      key: i => [...m.keys()][i],
      getItem: k => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => {
        if (limit && !m.has(k) && m.size >= limit) throw new Error('QuotaExceededError');
        m.set(k, String(v));
      },
      removeItem: k => { m.delete(k); },
      _m: m,
    };
  }
  const put = (obj) => { Object.defineProperty(global, 'localStorage', { value: obj, configurable: true }); };
  /* node 의 navigator 는 접근자라 대입이 안 먹는다 — defineProperty 로 덮는다 */
  const online = (v) => Object.defineProperty(global, 'navigator', { value: { onLine: v }, configurable: true });

  put(store());
  online(true);
  global.addEventListener = () => {};
  const Outbox = require('../js/outbox.js');

  // ── 큐 접기: 아직 못 보낸 줄을 또 고치면 쌓인 create 를 고친다 ──────────
  const tmp = Outbox.tmpId();
  Outbox.queue({ kind: 'create', tempId: tmp, tripId: 'T', row: { name: '난바', on_date: '2026-08-29', seq: 1 } });
  Outbox.queue({ kind: 'update', id: tmp, tripId: 'T', row: { name: '난바 쵸우츠가히', on_date: '2026-08-29', seq: 1 } });
  eq(Outbox.count(), 1, '★못 보낸 줄을 고치면 큐가 안 늘어난다');
  eq(Outbox.apply('T', [])[0].name, '난바 쵸우츠가히', '  고친 값이 얹힌다');
  eq(Outbox.apply('T', [])[0]._pending, true, '  아직 못 보냈다고 표가 붙는다');
  Outbox.queue({ kind: 'delete', id: tmp, tripId: 'T' });
  eq(Outbox.count(), 0, '★못 보낸 줄을 지우면 큐에서 통째로 빠진다(없는 행을 지우러 가지 않는다)');

  // ── apply: 서버 목록 위에 얹고 **서버와 같은 규칙으로** 정렬한다 ────────
  const base = [
    { id: 'a', on_date: '2026-08-29', at_time: '11:00', seq: 20, name: '규카츠' },
    { id: 'b', on_date: '2026-08-29', at_time: null, seq: 30, name: '시각 없는 줄' },
    { id: 'c', on_date: '2026-08-30', at_time: '09:00', seq: 10, name: '이튿날' },
  ];
  const t2 = Outbox.tmpId();
  Outbox.queue({ kind: 'create', tempId: t2, tripId: 'T', row: { on_date: '2026-08-29', at_time: '10:00', seq: 15, name: '새 줄' } });
  Outbox.queue({ kind: 'delete', id: 'c', tripId: 'T' });
  Outbox.queue({ kind: 'create', tempId: Outbox.tmpId(), tripId: 'X', row: { on_date: '2026-08-29', name: '남의 여행' } });
  const merged = Outbox.apply('T', base);
  eq(merged.map(r => r.name), ['새 줄', '규카츠', '시각 없는 줄'],
     '★차례(seq)대로 끼어들고 · 지운 줄은 빠지고 · 남의 여행은 안 섞인다');
  /* ★★서버와 **같은 규칙**인지 본다: 차례가 먼저고 시각은 가르는 열쇠일 뿐이다.
     한쪽만 고치면 끊긴 동안 넣은 줄이 연결되는 순간 자리를 옮긴다. */
  /* ⚠ 쌓인 것이 없는 여행으로 묻는다 — 위 묶음이 'T' 에 하나 남겨 두었다 */
  eq(Outbox.apply('Z', [
       { id: 'x', on_date: '2026-08-29', at_time: '22:00', seq: 10 },
       { id: 'y', on_date: '2026-08-29', at_time: '08:00', seq: 20 },
     ]).map(r => r.id), ['x', 'y'],
     '★끌어 옮겨 시각과 어긋난 줄도 **차례가 이긴다**(시각으로 되돌리지 않는다)');

  // ── retriable: '다시 하면 될 것' 과 '진짜 거절' 을 가른다 ───────────────
  // ★2026-09-28에 실제로 맞은 오류가 이 표의 첫 줄이다. 전에는 이 갈래가 없어서
  //   잠시 뒤면 될 오류가 '서버가 거절' 로 떨어졌고, 적어 둔 것이 버려졌다.
  online(true);
  const RE = Outbox.retriable;
  eq(RE(new Error('여행을 못 불러왔습니다: JWT issued at future [PGRST303]')), true,
     '★실측 — 토큰이 너무 새것이라 막힌 것이라 잠시 뒤면 저절로 된다');
  eq(RE(new Error('일정을 받지 못했습니다: JWT expired [PGRST301]')), true, '  만료도 갱신하면 된다');
  eq(RE(new Error('Failed to fetch')), true, '  끊긴 것은 당연히 다시 하면 된다');
  eq(RE(new Error('Too Many Requests')), true, '  상한에 걸린 것은 쉬면 풀린다');
  eq(RE(new Error('Service Unavailable')), true, '  서버가 잠깐 못 받는 것');
  eq(RE(new Error('new row violates row-level security policy [42501]')), false,
     '★RLS 는 다시 보내도 같다 — 버리고 무엇이 버려졌는지 알려야 한다');
  eq(RE(new Error('duplicate key value violates unique constraint [23505]')), false,
     '  제약 위반도 다시 보내도 같다');
  eq(RE(new Error('만들어졌지만 되읽지 못했습니다 [PGRST116]')), false, '  정책을 고쳐야 할 것');
  eq(RE(new Error('trip 스키마가 Data API 에 노출되지 않았습니다 [PGRST106]')), false,
     '  설정을 사람이 고쳐야 할 것');
  eq(RE(new Error('알 수 없는 오류')), false, '★모르는 오류는 안 넣는다 — 허용 목록이다');
  eq(RE(null), false, '  오류가 없으면 다시 할 것도 없다');

  // ── flush: 순서대로 보내고, 끊기면 **거기서 멈춘다** ────────────────────
  const sentLog = [];
  global.DB = { items: {
    create: async (tripId, row) => { sentLog.push('c:' + row.name); },
    update: async (id, row) => { sentLog.push('u:' + id); },
    remove: async (id) => {
      sentLog.push('d:' + id);
      if (id === 'c') throw new Error('Failed to fetch');     // 여기서 끊긴다
    },
  } };
  let r = await Outbox.flush();
  eq(sentLog, ['c:새 줄', 'd:c'], '★끊기면 그 자리에서 멈춘다(뒤엣것을 먼저 보내지 않는다)');
  eq([r.sent, r.failed, r.dropped.length], [1, 2, 0], '  보낸 하나 · 남은 둘 · 버린 것 없음');
  eq(Outbox.count(), 2, '  실패한 것은 큐에 그대로 남는다');

  // ── 잠시 뒤면 될 오류는 **버리지 않는다** (2026-09-28) ─────────────────
  global.DB.items.remove = async () => {
    throw new Error('일정을 지우지 못했습니다: JWT issued at future [PGRST303]');
  };
  r = await Outbox.flush();
  eq([Outbox.count(), r.dropped.length], [2, 0],
     '★PGRST303 은 큐에 그대로 두고 아무것도 안 버린다(전에는 여기서 사라졌다)');

  // ── 서버가 거절한 것은 다시 보내도 같다 — 빼고 알린다 ──────────────────
  global.DB.items.remove = async () => { throw new Error('violates row-level security policy'); };
  r = await Outbox.flush();
  eq([Outbox.count(), r.dropped.length], [0, 1], '★서버가 거절한 것은 큐에서 빼고 무엇이 버려졌는지 알린다');

  // ── 요약: 맨 뒤엣것의 이름을 댄다 ───────────────────────────────────────
  Outbox.queue({ kind: 'create', tempId: Outbox.tmpId(), tripId: 'T', row: { name: '첫 줄' } });
  Outbox.queue({ kind: 'create', tempId: Outbox.tmpId(), tripId: 'T', row: { name: '마지막 줄' } });
  eq(Outbox.summary(), { n: 2, what: '마지막 줄' }, '★방금 한 일이 큐의 끝이고 사람이 궁금한 것도 그것이다');
  Outbox.queue({ kind: 'delete', id: 'zz', tripId: 'T' });
  eq(Outbox.summary().what, '지운 것', '  지우기는 이름이 없다 — 지어내지 않는다');

  // ── 로컬 사본: 오가고, 옛 형식도 읽고, 지우면 없다 ──────────────────────
  put(store());
  Outbox.cacheSet('T1', [{ id: 'x' }]);
  eq(Outbox.cacheGet('T1'), [{ id: 'x' }], '사본이 오간다');
  localStorage.setItem('trip_cache_items_OLD', JSON.stringify([{ id: 'y' }]));
  eq(Outbox.cacheGet('OLD'), [{ id: 'y' }], '★옛 형식(배열 그대로)도 읽는다 — 이미 깔린 브라우저에 그 꼴로 남아 있다');
  Outbox.cacheDrop('T1');
  eq(Outbox.cacheGet('T1'), null, '지운 사본은 없다');

  // ── ★사본은 쌓이지 않는다 — 최근 것만 남는다 ────────────────────────────
  put(store());
  for (let i = 0; i < 20; i += 1) Outbox.cacheSet('T' + i, [{ i }]);
  const left = [...localStorage._m.keys()].filter(k => k.startsWith('trip_cache_items_'));
  eq(left.length, 12, '★스무 여행을 열어도 사본은 열두 벌만 남는다(한도에 닿기 전에 스스로 턴다)');
  eq(Outbox.cacheGet('T19') != null, true, '  제일 최근에 연 여행은 남아 있다');

  // ── 한도에 걸리면 버리고 다시 해 본다 — 조용히 포기하지 않는다 ──────────
  put(store(3));
  eq(Outbox.cacheSet('A', [{ i: 1 }]), true, '  자리가 있으면 그냥 쓴다');
  Outbox.cacheSet('B', [{ i: 2 }]);
  Outbox.cacheSet('C', [{ i: 3 }]);
  eq(Outbox.cacheSet('D', [{ i: 4 }]), true, '★한도에 걸려도 오래된 것을 버리고 결국 쓴다');
  eq(Outbox.cacheGet('D'), [{ i: 4 }], '  방금 적은 것이 들어 있다');

  // ── 홈의 사본: 목록과 모양을 한 덩이로, 모양만 못 받으면 옛것을 지킨다 ──
  put(store());
  eq(Outbox.homeGet(), null, '아직 아무것도 안 받았으면 없다');
  Outbox.homeSet([{ id: 'T' }], [{ id: 'i1', trip_id: 'T' }]);
  eq(Outbox.homeGet().trips, [{ id: 'T' }], '목록이 남는다');
  Outbox.homeSet([{ id: 'T' }, { id: 'U' }], null);
  eq(Outbox.homeGet().shape, [{ id: 'i1', trip_id: 'T' }],
     '★모양만 못 받았으면(null) 갖고 있던 것을 지우지 않는다 — 화면이 하는 판단과 같다');
  eq(Outbox.homeGet().trips.length, 2, '  목록은 새것으로 바뀐다');

  // ── ───────────────────────────────────────────────────────────────────
  // ── 광저우 지도 자료 ──────────────────────────────────────────────────
  /* ★2026-12-26 에 지도가 통째로 안 떴다. P 에 날짜 칸 하나가 빠지면
     DAYS.forEach 가 undefined 를 읽고 지도 초기화가 거기서 멈춘다 —
     핀 하나가 아니라 지도 전체가 죽는다. 문법 검사도 위의 테스트들도
     그걸 못 잡았다(이 파일은 DOM 을 타서 require 할 수 없다). 그래서 글로 읽어 본다.
     빠진 원인은 들여쓰기였다 — 배열 닫는 '    ],' 가 한 번 8칸이 되자
     다음 수정이 배열의 끝을 못 찾고 다음 날짜까지 집어삼켰다. */
  {
    const fs = require('fs');
    const gjs = fs.readFileSync(__dirname + '/../js/guangzhou.js', 'utf8');
    const gh = fs.readFileSync(__dirname + '/../guangzhou.html', 'utf8');
    const block = (name) => {
      const i = gjs.indexOf('  var ' + name + ' = {');
      return gjs.slice(i, gjs.indexOf('\n  };', i));
    };
    const DAYS = ['fri', 'sat', 'sun', 'mon'];
    ['P', 'E'].forEach((name) => {
      const b = block(name);
      DAYS.forEach((d) => {
        eq(b.indexOf('\n    ' + d + ': [') >= 0, true,
           `★${name} 에 ${d} 칸이 있다 — 하나라도 없으면 지도가 통째로 안 뜬다`);
      });
    });
    eq(/\n {5,}\],/.test(gjs), false,
       '★배열 닫는 괄호는 전부 4칸이다 — 깊어지면 다음 수정이 배열의 끝을 잘못 찾는다');

    /* ★번호만 봐서는 못 잡는다. 26일 핀이 27일 장소로 통째로 덮였는데도
       번호가 1~15 로 다시 매겨져 있어 번호 대조는 멀쩡히 통과했다.
       그러니 **장소 이름**으로 맞춰 본다. */
    const ID = { fri: 'd25', sat: 'd26', sun: 'd27', mon: 'd28' };
    const pb = block('P');
    const strip = (x) => x.replace(/^\(선택\)\s*/, '').replace(/[\s()·]/g, '');
    DAYS.forEach((d) => {
      const i = pb.indexOf('\n    ' + d + ': [');
      const seg = pb.slice(i, pb.indexOf('\n    ],', i));
      const k = gh.indexOf('id="' + ID[d] + '"');
      const nx = [25, 26, 27, 28].map((n) => gh.indexOf('id="d' + n + '"')).filter((x) => x > k);
      const hseg = gh.slice(k, nx.length ? Math.min.apply(null, nx) : gh.length);
      const rx = /\{ n: '([^']*)',[^}]*?name: '([^']*)'/g;
      let m;
      while ((m = rx.exec(seg)) !== null) {
        const n = m[1];
        if (!/^\d+$/.test(n)) continue;   /* 번호가 아닌 핀(공항 · 숙소 · 후보)은 칸 대조에서 뺀다 */
        const want = strip(m[2]).slice(0, 3);
        const cell = hseg.match(new RegExp('data-n="' + n + '"[^>]*>[\\s\\S]*?<h3>([\\s\\S]*?)</h3>'));
        const got = cell ? strip(cell[1].replace(/<[^>]*>/g, '')) : '(그 번호의 칸이 없다)';
        eq(got.indexOf(want) >= 0, true,
           `★${d} ${n}번 핀이 일정의 그 칸과 같은 곳이다 — 핀 '${want}' · 일정 '${got.slice(0, 12)}'`);
      }
    });
  }

  console.log(fail
    ? `\nFAIL - ${pass} 통과 / ${fail} 실패`
    : `PASS - ${pass}개 전부 통과`);
  process.exit(fail ? 1 : 0);
})();
